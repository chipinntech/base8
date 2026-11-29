-- ============================================================================
-- BASE8 PRODUCTION POSTGRESQL SCHEMA (SUPABASE)
-- Multi-Tenant Campus eCommerce Engine & Meta Conversions Attribution
-- ============================================================================

-- Enable pgcrypto for UUIDs & encrypted credentials
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. MERCHANTS TABLE
CREATE TABLE IF NOT EXISTS public.merchants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  whatsapp_number TEXT NOT NULL,
  city TEXT DEFAULT 'Accra, Ghana',
  funnel_slug TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. PRODUCTS TABLE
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

-- 3. ORDERS TABLE
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID REFERENCES public.merchants(id) ON DELETE CASCADE NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  campus_hostel TEXT NOT NULL,
  items TEXT NOT NULL,
  amount_ghs NUMERIC(10, 2) NOT NULL,
  source TEXT DEFAULT 'Campus Funnel',
  status TEXT DEFAULT 'Confirmed (WhatsApp)', -- 'Confirmed (WhatsApp)', 'Out for Delivery', 'Delivered & Paid', 'Cancelled'
  meta_event_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 4. CAMPAIGNS TABLE
CREATE TABLE IF NOT EXISTS public.campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID REFERENCES public.merchants(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  channel TEXT DEFAULT 'Meta Andromeda + Groups',
  status TEXT DEFAULT 'ACTIVE',
  media_type TEXT DEFAULT 'image',
  media_url TEXT,
  location TEXT DEFAULT 'Accra, Ghana',
  budget NUMERIC(10, 2) DEFAULT 2500,
  duration_days INT DEFAULT 14,
  spend NUMERIC(10, 2) DEFAULT 0,
  impressions INT DEFAULT 0,
  reach INT DEFAULT 0,
  clicks INT DEFAULT 0,
  leads INT DEFAULT 0,
  orders INT DEFAULT 0,
  sales_ghs NUMERIC(10, 2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 5. STOREFRONT_SETTINGS TABLE
CREATE TABLE IF NOT EXISTS public.storefront_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID REFERENCES public.merchants(id) ON DELETE CASCADE UNIQUE NOT NULL,
  template TEXT DEFAULT 'oben-drop', -- 'oben-drop' | 'boutique-grid'
  color_mode TEXT DEFAULT 'gradient', -- 'solid' | 'gradient'
  primary_color TEXT DEFAULT '#059669',
  secondary_color TEXT DEFAULT '#0d9488',
  store_name TEXT NOT NULL,
  tagline TEXT,
  headline TEXT,
  subheadline TEXT,
  offer_badge TEXT DEFAULT 'Campus Hostel Drop',
  price_ghs NUMERIC(10, 2) DEFAULT 280,
  cta_text TEXT DEFAULT 'Order on WhatsApp',
  hero_image TEXT,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 6. META_CREDENTIALS TABLE (ENCRYPTED)
CREATE TABLE IF NOT EXISTS public.meta_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID REFERENCES public.merchants(id) ON DELETE CASCADE UNIQUE NOT NULL,
  ad_account_id TEXT,
  pixel_id TEXT,
  access_token_encrypted TEXT,
  mode TEXT DEFAULT 'demo', -- 'demo' | 'live'
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Strict multi-tenant isolation: Merchants only access their own records
-- ============================================================================
ALTER TABLE public.merchants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meta_credentials ENABLE ROW LEVEL SECURITY;

-- Merchants policies
CREATE POLICY "Merchants can read their own profile" ON public.merchants
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Merchants can update their own profile" ON public.merchants
  FOR UPDATE USING (auth.uid() = user_id);

-- Products policies
CREATE POLICY "Merchants manage their products" ON public.products
  FOR ALL USING (
    merchant_id IN (SELECT id FROM public.merchants WHERE user_id = auth.uid())
  );

-- Public can view products for storefront rendering
CREATE POLICY "Public can view merchant products" ON public.products
  FOR SELECT USING (true);

-- Storefront Settings policies
CREATE POLICY "Public can view storefront settings" ON public.storefront_settings
  FOR SELECT USING (true);

CREATE POLICY "Merchants manage their storefront settings" ON public.storefront_settings
  FOR ALL USING (
    merchant_id IN (SELECT id FROM public.merchants WHERE user_id = auth.uid())
  );

-- Orders policies
CREATE POLICY "Merchants manage their orders" ON public.orders
  FOR ALL USING (
    merchant_id IN (SELECT id FROM public.merchants WHERE user_id = auth.uid())
  );

-- Public can insert new orders via /f/:slug
CREATE POLICY "Public can insert orders" ON public.orders
  FOR INSERT WITH CHECK (true);

-- Campaigns policies
CREATE POLICY "Merchants manage their campaigns" ON public.campaigns
  FOR ALL USING (
    merchant_id IN (SELECT id FROM public.merchants WHERE user_id = auth.uid())
  );
