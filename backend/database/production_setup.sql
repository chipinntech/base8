-- ============================================================================
-- BASE8 MASTER PRODUCTION DATABASE SETUP (SUPABASE POSTGRESQL)
-- Run this in your Supabase SQL Editor: https://supabase.com/dashboard/project/cstvacneehbaxszdmlfu/sql
-- ============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 2. SCHEMA & TABLES
-- ============================================================================

-- A. MERCHANTS (Workspaces)
CREATE TABLE IF NOT EXISTS public.merchants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  whatsapp_number TEXT NOT NULL,
  city TEXT DEFAULT 'Accra, Ghana',
  funnel_slug TEXT UNIQUE NOT NULL,
  verification_status TEXT DEFAULT 'unverified', -- 'unverified' | 'verified'
  ghana_card_number TEXT,
  business_social_handle TEXT,
  wallet_balance NUMERIC(12, 2) DEFAULT 0.00,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- B. PRODUCTS
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID REFERENCES public.merchants(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  price_ghs NUMERIC(10, 2) NOT NULL,
  image_url TEXT NOT NULL,
  category TEXT DEFAULT 'General',
  badge TEXT,
  in_stock BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- C. ORDERS
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID REFERENCES public.merchants(id) ON DELETE CASCADE NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  items TEXT NOT NULL,
  amount_ghs NUMERIC(10, 2) NOT NULL,
  source TEXT DEFAULT 'Storefront',
  status TEXT DEFAULT 'Confirmed (WhatsApp)', -- 'Confirmed (WhatsApp)', 'Out for Delivery', 'Delivered & Paid', 'Cancelled'
  meta_event_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- D. CAMPAIGNS
CREATE TABLE IF NOT EXISTS public.campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID REFERENCES public.merchants(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  channel TEXT DEFAULT 'Facebook, Instagram & WhatsApp Status (Advantage+)',
  status TEXT DEFAULT 'ACTIVE', -- 'ACTIVE' | 'PAUSED' | 'COMPLETED'
  media_type TEXT DEFAULT 'image', -- 'image' | 'video'
  media_url TEXT,
  location TEXT DEFAULT 'Accra, Ghana',
  budget NUMERIC(10, 2) DEFAULT 500.00,
  duration_days INT DEFAULT 7,
  spend NUMERIC(10, 2) DEFAULT 0.00,
  impressions INT DEFAULT 0,
  reach INT DEFAULT 0,
  clicks INT DEFAULT 0,
  leads INT DEFAULT 0,
  orders INT DEFAULT 0,
  sales_ghs NUMERIC(10, 2) DEFAULT 0.00,
  meta_campaign_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- E. STOREFRONT SETTINGS
CREATE TABLE IF NOT EXISTS public.storefront_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID REFERENCES public.merchants(id) ON DELETE CASCADE UNIQUE NOT NULL,
  template TEXT DEFAULT 'luxury-boutique',
  color_mode TEXT DEFAULT 'gradient',
  primary_color TEXT DEFAULT '#059669',
  secondary_color TEXT DEFAULT '#0d9488',
  store_name TEXT NOT NULL,
  tagline TEXT DEFAULT 'Official Boutique',
  headline TEXT,
  subheadline TEXT DEFAULT 'Order directly on WhatsApp with MoMo or Pay on Delivery across Ghana.',
  offer_badge TEXT DEFAULT 'Nationwide Delivery',
  price_ghs NUMERIC(10, 2) DEFAULT 250.00,
  cta_text TEXT DEFAULT 'Order on WhatsApp',
  hero_image TEXT,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- F. META CREDENTIALS (ENCRYPTED / PROTECTED)
CREATE TABLE IF NOT EXISTS public.meta_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID REFERENCES public.merchants(id) ON DELETE CASCADE UNIQUE NOT NULL,
  use_custom_meta BOOLEAN DEFAULT false,
  ad_account_id TEXT,
  pixel_id TEXT,
  access_token_encrypted TEXT,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================================
-- 3. SUPABASE STORAGE BUCKETS (PRODUCT IMAGES & CAMPAIGN CREATIVES)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('campaign-media', 'campaign-media', true)
ON CONFLICT (id) DO NOTHING;

-- Public can view images via Supabase CDN
DROP POLICY IF EXISTS "Public can view product images" ON storage.objects;
CREATE POLICY "Public can view product images" ON storage.objects
  FOR SELECT USING (bucket_id IN ('product-images', 'campaign-media'));

-- Authenticated merchants can upload images
DROP POLICY IF EXISTS "Authenticated users can upload media" ON storage.objects;
CREATE POLICY "Authenticated users can upload media" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id IN ('product-images', 'campaign-media')
    AND auth.role() = 'authenticated'
  );

-- ============================================================================
-- 4. PERFORMANCE INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_merchants_user_id ON public.merchants(user_id);
CREATE INDEX IF NOT EXISTS idx_merchants_slug ON public.merchants(funnel_slug);
CREATE INDEX IF NOT EXISTS idx_products_merchant_id ON public.products(merchant_id);
CREATE INDEX IF NOT EXISTS idx_orders_merchant_id ON public.orders(merchant_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_merchant_id ON public.campaigns(merchant_id);

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.merchants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meta_credentials ENABLE ROW LEVEL SECURITY;

-- MERCHANTS
DROP POLICY IF EXISTS "Merchants can read their own profile" ON public.merchants;
CREATE POLICY "Merchants can read their own profile" ON public.merchants
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Merchants can update their own profile" ON public.merchants;
CREATE POLICY "Merchants can update their own profile" ON public.merchants
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Merchants can insert their own profile" ON public.merchants;
CREATE POLICY "Merchants can insert their own profile" ON public.merchants
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- PRODUCTS
DROP POLICY IF EXISTS "Merchants manage their products" ON public.products;
CREATE POLICY "Merchants manage their products" ON public.products
  FOR ALL USING (
    merchant_id IN (SELECT id FROM public.merchants WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Public can view merchant products" ON public.products;
CREATE POLICY "Public can view merchant products" ON public.products
  FOR SELECT USING (true);

-- STOREFRONT SETTINGS
DROP POLICY IF EXISTS "Public can view storefront settings" ON public.storefront_settings;
CREATE POLICY "Public can view storefront settings" ON public.storefront_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Merchants manage their storefront settings" ON public.storefront_settings;
CREATE POLICY "Merchants manage their storefront settings" ON public.storefront_settings
  FOR ALL USING (
    merchant_id IN (SELECT id FROM public.merchants WHERE user_id = auth.uid())
  );

-- ORDERS
DROP POLICY IF EXISTS "Merchants manage their orders" ON public.orders;
CREATE POLICY "Merchants manage their orders" ON public.orders
  FOR ALL USING (
    merchant_id IN (SELECT id FROM public.merchants WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Public can insert orders" ON public.orders;
CREATE POLICY "Public can insert orders" ON public.orders
  FOR INSERT WITH CHECK (true);

-- CAMPAIGNS
DROP POLICY IF EXISTS "Merchants manage their campaigns" ON public.campaigns;
CREATE POLICY "Merchants manage their campaigns" ON public.campaigns
  FOR ALL USING (
    merchant_id IN (SELECT id FROM public.merchants WHERE user_id = auth.uid())
  );

-- META CREDENTIALS
DROP POLICY IF EXISTS "Merchants manage their meta credentials" ON public.meta_credentials;
CREATE POLICY "Merchants manage their meta credentials" ON public.meta_credentials
  FOR ALL USING (
    merchant_id IN (SELECT id FROM public.merchants WHERE user_id = auth.uid())
  );

-- ============================================================================
-- 6. SINGLE WORKSPACE ON SIGNUP TRIGGER
-- ============================================================================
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

  -- Clean URL slug
  v_slug := lower(regexp_replace(v_brand_name, '[^a-zA-Z0-9]+', '-', 'g'));
  v_slug := trim(both '-' from v_slug);
  IF length(v_slug) = 0 THEN
    v_slug := 'boutique';
  END IF;
  v_slug := v_slug || '-' || substr(md5(random()::text), 1, 6);

  -- Insert strictly ONE workspace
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

  -- Insert storefront settings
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
