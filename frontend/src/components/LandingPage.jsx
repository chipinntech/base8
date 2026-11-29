import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Cpu,
  Flame,
  Globe,
  Layers,
  Link2,
  Lock,
  MessageCircle,
  Play,
  Rocket,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Truck,
  Zap,
} from 'lucide-react';
import Base8Logo from './Base8Logo';
import ConversionFunnelGraphic from './ConversionFunnelGraphic';
import heroBg from '../assets/hero_base8_bg.jpg';

const FAQS = [
  {
    q: 'How is Base 8 different from clicking "Boost Post" on Instagram?',
    a: 'Boosting posts optimizes for cheap vanity likes from people who never buy. Base 8 connects directly to Meta’s Andromeda AI retrieval engine, pairs it with an ultra-fast checkout funnel, and logs verified WhatsApp & MoMo purchases with server-side CAPI event deduplication.',
  },
  {
    q: 'How fast can a business get up and running?',
    a: 'Under 3 minutes. Enter your brand name, drop your product photo & GHS price, and your live storefront link (/f/your-brand) is active with instant WhatsApp order generation and Meta Pixel tracking.',
  },
  {
    q: 'How does the Meta Conversions API (CAPI) help my business?',
    a: 'Standard browser tracking loses 30–40% of sales due to iOS 14.5+ and mobile ad-blockers. Base 8 fires server-side CAPI events directly to Meta’s graph servers for every purchase, training Meta’s AI algorithm to find your exact buyers across campus and retail.',
  },
  {
    q: 'Do I need technical skills or Meta Ads Manager experience?',
    a: 'Zero. You get a clean, executive dashboard showing Ad Spend, Verified Link Clicks, WhatsApp Orders, and Revenue in GHS—no confusing spreadsheets, no agency retainers.',
  },
  {
    q: 'How do campus WhatsApp groups and courier dispatch work?',
    a: 'Base 8 provides /go trackable links for vetted campus group admins with real-time click tracking. When orders arrive, hostel locations (e.g. Pentagon Block B, Legon, Unity Hall, KNUST) are pre-filled for immediate bike dispatch.',
  },
];

const CASE_STUDIES = [
  {
    name: 'Kente & Co. Apparel',
    tag: 'Legon & East Legon',
    roas: '6.4x',
    metric: '₵11,760 Sales',
    orders: '42 Orders in 14 Days',
    image: 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80',
    quote: 'We stopped wasting cash on influencers. Andromeda targeting brought students who actually paid on arrival.',
  },
  {
    name: 'Legon Sneaker Plug',
    tag: 'Campus Streetwear',
    roas: '7.8x',
    metric: '₵18,400 Sales',
    orders: '56 Pairs Dispatched',
    image: 'https://images.unsplash.com/photo-1552374196-1ab2a1c593e8?auto=format&fit=crop&w=800&q=80',
    quote: 'The 1-tap WhatsApp checkout eliminated back-and-forth price DMs. Buyers order directly to their hostel.',
  },
  {
    name: 'East Legon Glow & Fragrance',
    tag: 'Retail & Beauty',
    roas: '5.9x',
    metric: '₵14,250 Sales',
    orders: '88 MoMo Checkouts',
    image: 'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=80',
    quote: 'The dual Pixel + CAPI tracking trained our ads in 3 days. Our cost per purchase dropped from ₵45 to ₵14.',
  },
  {
    name: 'KNUST Vintage Drops',
    tag: 'Kumasi Campus',
    roas: '6.9x',
    metric: '₵12,890 Sales',
    orders: '64 Hoodies Sold Out',
    image: 'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=800&q=80',
    quote: 'Every drop sells out within 48 hours. The group tracking links let us track which campus halls buy the most.',
  },
];

export default function LandingPage({ isLoggedIn, onNavigate }) {
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <div className="min-h-screen bg-white text-slate-900 selection:bg-[#84CC16] selection:text-black font-sans antialiased overflow-x-hidden">
      {/* ========================================================================= */}
      {/* 1. TOP NAVBAR (CLEAN WHITE WITH SHARP BLACK & GREEN ACCENTS) */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-18 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="cursor-pointer flex items-center gap-2.5 group"
          >
            <Base8Logo size={36} theme="light" />
            <span className="hidden sm:inline-block text-[10px] font-mono uppercase tracking-widest text-black bg-[#84CC16] px-2 py-0.5 rounded font-black border border-black shadow-xs transform -skew-x-6">
              ENGINE v2.4
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-8 text-xs uppercase tracking-widest font-black text-slate-700">
            <a href="#case-studies" className="hover:text-emerald-700 transition-colors">
              Case Studies
            </a>
            <a href="#engine" className="hover:text-emerald-700 transition-colors">
              The Engine
            </a>
            <a href="#funnel" className="hover:text-emerald-700 transition-colors">
              Conversion Funnels
            </a>
            <a href="#faq" className="hover:text-emerald-700 transition-colors">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {isLoggedIn && (
              <button
                type="button"
                onClick={() => onNavigate('/dashboard')}
                className="hidden md:inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-black bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-xl transition-colors cursor-pointer border border-slate-300 shadow-2xs"
              >
                <span>Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="text-xs uppercase tracking-wider font-bold text-slate-700 hover:text-black px-3.5 py-2 transition-colors cursor-pointer"
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/login?mode=signup')}
              className="text-xs uppercase tracking-wider font-black px-4 sm:px-5 py-2.5 rounded-xl bg-[#84CC16] hover:bg-[#74b810] text-black transition-all shadow-[0_4px_14px_rgba(132,204,22,0.35)] cursor-pointer"
            >
              Sign Up
            </button>
          </div>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* 2. HERO SECTION WITH BACKGROUND IMAGE & WHITE-DOMINANT HIGH-IMPACT DESIGN */}
      {/* ========================================================================= */}
      <section className="relative pt-24 pb-28 sm:pt-32 lg:pt-36 lg:pb-40 overflow-hidden border-b border-slate-200">
        {/* Real High-Impact Geometric Background Image (100% Raw & Clear) */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          <img
            src={heroBg}
            alt="Base8 Commerce Engine"
            className="w-full h-full object-cover object-center"
          />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-8 relative z-10">
          <div className="max-w-2xl lg:max-w-3xl text-left pt-4 sm:pt-8">
            {/* Eyebrow Pill */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900/[0.05] border border-slate-900/10 text-slate-800 text-xs font-semibold tracking-wide mb-6 backdrop-blur-xs">
              <Zap className="w-3.5 h-3.5 text-lime-600 fill-lime-600" />
              <span>Built for Rapid Commerce &amp; DTC Scale</span>
            </div>

            {/* Headline with Refined Scale & Spacing */}
            <h1 className="text-4xl sm:text-5xl lg:text-[60px] font-black uppercase tracking-tight text-slate-950 leading-[1.02]">
              GROW <span className="text-[#4d7c0f]">10X FASTER.</span>
              <span className="block text-2xl sm:text-3xl lg:text-[38px] text-slate-800 mt-3 font-extrabold tracking-tight leading-tight">
                THE MOST RUTHLESSLY EFFECTIVE SALES ENGINE ON PLANET EARTH.
              </span>
            </h1>

            {/* Hero CTAs - Clean, Executive & Professional */}
            <div className="mt-8 sm:mt-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('/login?mode=signup')}
                className="group w-full sm:w-auto inline-flex items-center justify-center gap-2.5 text-sm sm:text-base font-semibold px-6 sm:px-7 py-3.5 sm:py-4 rounded-xl bg-slate-950 hover:bg-slate-900 text-white shadow-md hover:shadow-xl transition-all cursor-pointer border border-slate-800"
              >
                <span className="w-2 h-2 rounded-full bg-[#84CC16] animate-pulse" />
                <span>Sign Up Free · Launch Brand</span>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-white group-hover:translate-x-1 transition-all" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="inline-flex items-center justify-center gap-2 text-sm font-medium px-5 py-3.5 sm:py-4 rounded-xl bg-white hover:bg-slate-50 text-slate-800 hover:text-black border border-slate-200/90 hover:border-slate-300 transition-all cursor-pointer shadow-xs"
              >
                <span>Log In</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600">
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" /> Live Meta Andromeda AI Sync
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" /> Server-Side CAPI Tracking
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" /> Instant WhatsApp MoMo Checkout
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 3. MULTI-DEVICE HARDWARE SHOWCASE (CLEAN WHITE CARD WITH DARK STUDIO BEZEL) */}
      {/* ========================================================================= */}
      <section className="relative -mt-12 sm:-mt-16 pb-24 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-8">
          <div className="relative rounded-3xl bg-white p-3 sm:p-5 border-2 border-slate-900 shadow-[0_20px_60px_rgba(0,0,0,0.15)]">
            {/* Dark Studio Bezel */}
            <div className="rounded-2xl bg-[#0F1419] border border-white/10 p-4 sm:p-8 overflow-hidden text-white">
              <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-6">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-red-500" />
                  <span className="w-3 h-3 rounded-full bg-amber-500" />
                  <span className="w-3 h-3 rounded-full bg-emerald-500" />
                  <span className="text-xs font-mono text-slate-400 ml-2">base8.gh/dashboard — Silas Kwarteng (act_2297424280829555)</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#84CC16] bg-[#84CC16]/10 px-3 py-1 rounded-full border border-[#84CC16]/30">
                  <span className="w-2 h-2 rounded-full bg-[#84CC16] animate-pulse" />
                  LIVE META ANDROMEDA ENGINE
                </div>
              </div>

              {/* Grid Mockup Layout */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                {/* Left Metrics Stream */}
                <div className="lg:col-span-4 space-y-3.5">
                  <div className="bg-[#171D24] border border-white/10 rounded-2xl p-4">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Total Revenue Generated</div>
                    <div className="text-3xl font-black text-white mt-1">₵11,760.00</div>
                    <div className="text-xs text-[#84CC16] font-bold mt-1">▲ 6.4x Verified ROAS</div>
                  </div>
                  <div className="bg-[#171D24] border border-white/10 rounded-2xl p-4">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Paid Ad Spend</div>
                    <div className="text-2xl font-black text-slate-200 mt-1">₵1,840.50</div>
                    <div className="text-xs text-slate-400 mt-1">2,222 Verified Link Clicks</div>
                  </div>
                  <div className="bg-[#171D24] border border-white/10 rounded-2xl p-4">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Conversion Efficiency</div>
                    <div className="text-2xl font-black text-[#84CC16] mt-1">₵43.82 / Order</div>
                    <div className="text-xs text-slate-400 mt-1">Direct to WhatsApp Dispatch</div>
                  </div>
                </div>

                {/* Right Device Simulation */}
                <div className="lg:col-span-8 bg-[#12171E] border border-white/10 rounded-2xl p-6 relative overflow-hidden">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <div className="text-xs font-mono uppercase tracking-wider text-[#84CC16] font-bold">LIVE STOREFRONT ENGINE</div>
                      <div className="text-lg font-bold text-white mt-0.5">Kente &amp; Co. Apparel — High-Conversion Drop</div>
                    </div>
                    <div className="text-xs font-mono px-3 py-1 bg-white/10 rounded-lg text-slate-300">
                      /f/kente-launch-pack
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-xl overflow-hidden bg-slate-900 border border-white/10 aspect-video sm:aspect-square relative">
                      <img
                        src="https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80"
                        alt="Product Showcase"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-red-600 text-white font-black text-[10px] uppercase">
                        Selling Fast (14 Left)
                      </div>
                    </div>

                    <div className="flex flex-col justify-between py-1 space-y-3">
                      <div>
                        <div className="text-xs text-slate-400">Campus Streetwear Collection</div>
                        <div className="text-xl font-black text-white">Kente Accent Heavyweight Hoodie</div>
                        <div className="text-2xl font-black text-[#84CC16] mt-1">₵280.00</div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#84CC16]" /> Legon, KNUST &amp; UCC Hostel Dispatch
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#84CC16]" /> MTN MoMo, Telecel &amp; Pay on Delivery
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-[#84CC16] text-black font-black text-center text-xs uppercase tracking-wider shadow-md">
                        1-Tap WhatsApp Checkout (Pre-filled)
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 4. BLACK SECTION: "BECOME OUR NEXT SUCCESS STORY" (CONTRAST CASE STUDIES) */}
      {/* ========================================================================= */}
      <section id="case-studies" className="py-24 bg-[#0A0D10] text-white relative border-t-4 border-black">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#84CC16]/20 border border-[#84CC16]/40 text-[#84CC16] text-xs font-mono font-bold tracking-widest uppercase mb-4">
              CASE STUDIES
            </div>
            <h2 className="text-4xl sm:text-6xl font-black uppercase tracking-tight text-white leading-none">
              BECOME OUR NEXT SUCCESS STORY.
            </h2>
            <p className="text-base sm:text-xl text-slate-400 mt-4 font-medium">
              Real Ghanaian merchants using Base 8 to dominate their niche with automated ads and campus funnel dispatch.
            </p>
          </div>

          {/* Cards Showcase */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {CASE_STUDIES.map((study, idx) => (
              <div
                key={idx}
                className="group rounded-3xl bg-[#141A21] border border-white/10 hover:border-[#84CC16] transition-all duration-300 overflow-hidden flex flex-col justify-between shadow-2xl"
              >
                <div className="relative aspect-4/3 overflow-hidden bg-slate-900">
                  <img
                    src={study.image}
                    alt={study.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141A21] via-transparent to-transparent" />
                  <div className="absolute top-3 left-3 bg-black/90 px-3 py-1 rounded-full text-[11px] font-mono text-[#84CC16] font-black border border-white/10">
                    {study.roas} ROAS
                  </div>
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                      {study.tag}
                    </div>
                    <h3 className="text-xl font-black uppercase text-white mt-1 leading-tight">
                      {study.name}
                    </h3>
                    <div className="text-lg font-black text-[#84CC16] mt-2">
                      {study.metric}
                    </div>
                    <div className="text-xs text-slate-300 font-mono mt-0.5">
                      {study.orders}
                    </div>
                    <p className="text-xs text-slate-400 mt-3 italic leading-relaxed border-t border-white/5 pt-3">
                      &quot;{study.quote}&quot;
                    </p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-white/5 flex items-center justify-between text-xs font-mono font-bold text-[#84CC16]">
                    <span>Verified Merchant</span>
                    <ShieldCheck className="w-4 h-4 text-[#84CC16]" />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Center Callout Strip */}
          <div className="mt-16 text-center">
            <div className="inline-block bg-[#161D24] border border-white/10 rounded-2xl px-6 py-4">
              <span className="text-slate-300 text-sm font-medium">
                Want these numbers for your business?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/login?mode=signup')}
                  className="text-[#84CC16] hover:text-[#9BE725] font-black underline ml-1 cursor-pointer"
                >
                  Create your free store now →
                </button>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 5. WHITE SECTION: "ENGINEERED FOR RAW REVENUE" (CONVERSION ARCHITECTURE) */}
      {/* ========================================================================= */}
      <section id="engine" className="py-24 bg-slate-50 text-slate-900 relative border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#84CC16]/20 border border-[#84CC16] text-black text-xs font-mono font-black tracking-widest uppercase mb-4">
              THE CONVERSION ARCHITECTURE
            </div>
            <h2 className="text-4xl sm:text-6xl font-black uppercase tracking-tight text-black leading-none">
              ENGINEERED FOR RAW REVENUE.
            </h2>
            <p className="text-base sm:text-xl text-slate-600 mt-4 font-semibold">
              Every millisecond and pixel is optimized to turn cold scrollers into confirmed paid orders.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Feature 1 */}
            <div className="rounded-3xl bg-white border-2 border-slate-200 hover:border-black p-8 flex flex-col justify-between shadow-sm hover:shadow-md transition-all">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#84CC16]/20 border-2 border-[#84CC16] flex items-center justify-center text-black mb-6">
                  <Cpu className="w-6 h-6 text-black" />
                </div>
                <h3 className="text-2xl font-black uppercase text-black leading-tight">
                  1. Meta Andromeda AI &amp; Advantage+
                </h3>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed font-medium">
                  No more manually guessing audience interests. Base 8 syncs with Meta&apos;s latest Graph API v22.0, letting Andromeda AI automatically locate buyers who buy clothes, sneakers, and beauty products in your city.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-mono text-emerald-800 font-bold">
                ✓ Auto-optimized Bid &amp; Creative
              </div>
            </div>

            {/* Feature 2 */}
            <div className="rounded-3xl bg-white border-2 border-slate-200 hover:border-black p-8 flex flex-col justify-between shadow-sm hover:shadow-md transition-all">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#84CC16]/20 border-2 border-[#84CC16] flex items-center justify-center text-black mb-6">
                  <Layers className="w-6 h-6 text-black" />
                </div>
                <h3 className="text-2xl font-black uppercase text-black leading-tight">
                  2. Sub-500ms Mobile Checkout
                </h3>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed font-medium">
                  Standard Shopify sites take 6 seconds on mobile data in Ghana. Base 8 single-product and boutique funnels load under 500ms, featuring expandable size guides, color swatches, and hostel dropdowns.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-mono text-emerald-800 font-bold">
                ✓ Zero Drop-off on Mobile 3G/4G
              </div>
            </div>

            {/* Feature 3 */}
            <div className="rounded-3xl bg-white border-2 border-slate-200 hover:border-black p-8 flex flex-col justify-between shadow-sm hover:shadow-md transition-all">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#84CC16]/20 border-2 border-[#84CC16] flex items-center justify-center text-black mb-6">
                  <MessageCircle className="w-6 h-6 text-black" />
                </div>
                <h3 className="text-2xl font-black uppercase text-black leading-tight">
                  3. Dual CAPI + Pixel Tracking
                </h3>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed font-medium">
                  Every order simultaneously fires browser Pixel events AND server-side Meta Conversions API (CAPI) events. Meta receives 100% accurate conversion attribution, training your ads to get cheaper over time.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-mono text-emerald-800 font-bold">
                ✓ Immune to iOS 14.5+ &amp; AdBlockers
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 6. BLACK SECTION: CONVERSION FUNNEL COMPARISON */}
      {/* ========================================================================= */}
      <section id="funnel" className="py-24 bg-[#0A0D10] text-white border-y border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#84CC16]/20 border border-[#84CC16]/40 text-[#84CC16] text-xs font-mono font-bold tracking-widest uppercase mb-4">
                THE MATHEMATICAL PROOF
              </div>
              <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight text-white leading-none">
                WHY TRADITIONAL SOCIAL COMMERCE FAILS.
              </h2>
              <p className="text-sm sm:text-base text-slate-300 mt-4 leading-relaxed font-medium">
                Sending traffic straight to your Instagram profile loses up to 98% of potential buyers in DM back-and-forth. Base 8 streamlines the entire process into a high-octane conversion machine:
              </p>

              <div className="mt-8 space-y-4">
                <div className="p-5 rounded-2xl bg-[#141A21] border border-white/10 flex items-start gap-3.5">
                  <div className="w-7 h-7 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0 font-black text-xs">
                    ✕
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">Old Way: &quot;Check DM for price&quot;</div>
                    <div className="text-xs text-slate-400 mt-1">Tire-kickers ghost after asking price. Zero pixel attribution. Wasted ad budget.</div>
                  </div>
                </div>

                <div className="p-5 rounded-2xl bg-[#141A21] border-2 border-[#84CC16]/60 flex items-start gap-3.5 shadow-lg shadow-[#84CC16]/5">
                  <div className="w-7 h-7 rounded-lg bg-[#84CC16] text-black flex items-center justify-center shrink-0 font-black text-xs">
                    ✓
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">Base 8: Instant WhatsApp &amp; MoMo Order</div>
                    <div className="text-xs text-slate-300 mt-1 font-medium">Size, color, hostel room, and GHS total pre-filled. Server logs CAPI purchase and triggers rider dispatch.</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex justify-center">
              <ConversionFunnelGraphic theme="dark" />
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 7. GIANT SABRI SUBY "HIT THE DAMN BUTTON" CTA SECTION (CLEAN WHITE + LIME) */}
      {/* ========================================================================= */}
      <section className="py-24 bg-white text-center relative overflow-hidden border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-8 relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#84CC16]/20 border-2 border-[#84CC16] text-black text-xs font-mono font-black tracking-widest uppercase mb-6">
            READY TO SCALE?
          </div>

          <h2 className="text-4xl sm:text-6xl lg:text-7xl font-black uppercase tracking-tight text-black leading-none">
            STOP GUESSING. START SELLING.
          </h2>

          <p className="text-base sm:text-xl text-slate-700 max-w-2xl mx-auto mt-6 font-semibold">
            Join the new wave of high-growth merchants turning Meta Andromeda &amp; campus groups into consistent revenue.
          </p>

          <div className="mt-10">
            <button
              type="button"
              onClick={() => onNavigate(isLoggedIn ? '/dashboard' : '/login?mode=signup')}
              className="inline-flex items-center justify-center gap-3 text-xl sm:text-2xl font-black uppercase tracking-wider px-12 py-6 rounded-2xl bg-[#84CC16] hover:bg-[#74b810] text-black transition-all transform hover:scale-105 shadow-[0_15px_40px_rgba(132,204,22,0.45)] border-2 border-black cursor-pointer"
            >
              <span>HIT THE BUTTON &amp; GET STARTED</span>
              <ArrowRight className="w-7 h-7" />
            </button>
          </div>

          <div className="mt-6 text-xs font-mono uppercase tracking-widest text-slate-500 font-bold">
            NO CREDIT CARD REQUIRED · SETUP IN UNDER 3 MINUTES · FREE TO START
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 8. FAQ ACCORDION SECTION (LIGHT/OFF-WHITE WITH GREEN INDICATORS) */}
      {/* ========================================================================= */}
      <section id="faq" className="py-24 bg-slate-50 border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 sm:px-8">
          <div className="text-center mb-14">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-200 text-slate-800 text-xs font-mono font-bold tracking-widest uppercase mb-3">
              FAQ
            </div>
            <h2 className="text-3xl sm:text-4xl font-black uppercase text-black">
              FREQUENTLY ASKED QUESTIONS
            </h2>
          </div>

          <div className="space-y-3.5">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xs transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full px-6 py-5 flex items-center justify-between text-left gap-4 cursor-pointer"
                  >
                    <span className="text-base font-bold text-slate-900">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-emerald-600 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 9. HIGH-END CONTRAST BLACK FOOTER */}
      {/* ========================================================================= */}
      <footer className="py-12 bg-[#0A0D10] text-white text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <Base8Logo size={32} theme="dark" />
            <span className="font-mono text-slate-400">
              © {new Date().getFullYear()} Base 8 Engine · Accra, Ghana
            </span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold uppercase tracking-wider text-[11px] transition-colors cursor-pointer"
            >
              Merchant Login
            </button>
            <button
              type="button"
              onClick={() => onNavigate(isLoggedIn ? '/dashboard' : '/login?mode=signup')}
              className="px-4 py-2 rounded-xl bg-[#84CC16] hover:bg-[#74b810] text-black font-black uppercase tracking-wider text-[11px] transition-colors cursor-pointer shadow-sm"
            >
              Get Started Free
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
