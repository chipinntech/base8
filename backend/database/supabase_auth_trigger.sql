-- ============================================================================
-- BASE8 SUPABASE AUTH & AUTO-STOREFRONT PROVISIONING (SINGLE WORKSPACE & KYC)
-- Run this in your Supabase SQL Editor: https://supabase.com/dashboard/project/cstvacneehbaxszdmlfu/sql
-- ============================================================================

-- 1. Ensure extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Safely add missing columns to match schema
ALTER TABLE public.merchants ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.merchants ADD COLUMN IF NOT EXISTS verification_status TEXT DEFAULT 'unverified';
ALTER TABLE public.merchants ADD COLUMN IF NOT EXISTS ghana_card_number TEXT;
ALTER TABLE public.merchants ADD COLUMN IF NOT EXISTS business_social_handle TEXT;
ALTER TABLE public.merchants ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

ALTER TABLE public.storefront_settings ADD COLUMN IF NOT EXISTS subheadline TEXT;
ALTER TABLE public.storefront_settings ADD COLUMN IF NOT EXISTS offer_badge TEXT DEFAULT 'Nationwide Delivery';
ALTER TABLE public.storefront_settings ADD COLUMN IF NOT EXISTS cta_text TEXT DEFAULT 'Order on WhatsApp';

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS media_type TEXT DEFAULT 'image';
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS duration_days INT DEFAULT 14;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS reach INT DEFAULT 0;
ALTER TABLE public.campaigns ADD COLUMN IF NOT EXISTS leads INT DEFAULT 0;

-- 3. Grant schema permissions
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgres, anon, authenticated, service_role;

-- 4. Enable RLS on merchants & Add Policies (Strict Workspace Isolation)
ALTER TABLE public.merchants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Merchants can read their own profile" ON public.merchants;
CREATE POLICY "Merchants can read their own profile" ON public.merchants
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Merchants can update their own profile" ON public.merchants;
CREATE POLICY "Merchants can update their own profile" ON public.merchants
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Merchants can insert their own profile" ON public.merchants;
CREATE POLICY "Merchants can insert their own profile" ON public.merchants
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- 5. FUNCTION: Handle New User Signup & Auto-Generate Exactly 1 Initial Workspace Storefront
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_brand_name TEXT;
  v_phone TEXT;
  v_slug TEXT;
  v_merchant_id UUID;
BEGIN
  -- Extract brand name and phone from signup metadata
  v_brand_name := COALESCE(
    NEW.raw_user_meta_data->>'brand_name',
    NEW.raw_user_meta_data->>'name',
    'My Brand'
  );

  v_phone := COALESCE(
    NEW.raw_user_meta_data->>'phone',
    NEW.raw_user_meta_data->>'whatsapp_number',
    '233240000000'
  );

  -- Generate clean URL-safe slug
  v_slug := lower(regexp_replace(v_brand_name, '[^a-zA-Z0-9]+', '-', 'g'));
  v_slug := trim(both '-' from v_slug);
  IF length(v_slug) = 0 THEN
    v_slug := 'boutique';
  END IF;
  v_slug := v_slug || '-' || substr(md5(random()::text), 1, 6);

  -- Insert strictly ONE merchant record linked to auth.users.id
  INSERT INTO public.merchants (
    user_id,
    name,
    whatsapp_number,
    city,
    funnel_slug,
    verification_status
  ) VALUES (
    NEW.id,
    v_brand_name,
    v_phone,
    'Accra, Ghana',
    v_slug,
    'unverified'
  )
  RETURNING id INTO v_merchant_id;

  -- Automatically initialize default storefront settings (Nationwide Luxury Boutique)
  INSERT INTO public.storefront_settings (
    merchant_id,
    store_name,
    tagline,
    headline,
    subheadline,
    offer_badge,
    price_ghs,
    cta_text
  ) VALUES (
    v_merchant_id,
    v_brand_name,
    'Official Boutique',
    v_brand_name || ' — Official Boutique',
    'Order directly on WhatsApp with MoMo or Pay on Delivery across Ghana.',
    'Nationwide Delivery',
    250.00,
    'Order on WhatsApp'
  );

  RETURN NEW;
END;
$$;

-- 6. TRIGGER: Execute whenever a new user is inserted into auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
