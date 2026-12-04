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
  Menu,
  MessageCircle,
  Play,
  Rocket,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import Base8Logo from './Base8Logo';
import ConversionFunnelGraphic from './ConversionFunnelGraphic';
import heroBg from '../assets/hero_base8_bg.jpg';

// Optional: Base 8 sales WhatsApp number for the Growth Partner plan, e.g. 233XXXXXXXXX
const SALES_WHATSAPP = String(import.meta.env.VITE_SALES_WHATSAPP || '').replace(/\D/g, '');

const FAQS = [
  {
    q: 'How is Base 8 different from clicking "Boost Post" on Instagram?',
    a: 'Boosting a post mostly buys likes and views. Base 8 sends people from your ad to a fast store page where they can order in one tap, tracks which ad each order came from, and tells Meta which buyers actually paid, so your ads keep finding more people like them.',
  },
  {
    q: 'How much does it cost?',
    a: 'Your store and dashboard are free. When you advertise, you top up your ad wallet with MoMo or card; Base 8 keeps a 10% service margin on the ad budget (built into the exchange rate) and the rest goes to Meta. Order follow-up and broadcast SMS cost ₵0.05 each. If you delete a campaign, the unspent budget comes back to your wallet.',
  },
  {
    q: 'Do I need my own Meta ad account or Ads Manager skills?',
    a: 'No. Campaigns run on the Base 8 ad account, so you only need a product, photos and a WhatsApp number. If you already have your own ad account and pixel, you can connect them in Settings.',
  },
  {
    q: 'How fast can I get started?',
    a: 'A few minutes. Add your store name, product photos and prices, and your store link (/f/your-brand) is live. Orders arrive with the buyer’s details and you get an SMS for each one.',
  },
  {
    q: 'Why do you ask me to mark orders as "Delivered & Paid"?',
    a: 'That is how Meta learns who your real buyers are. Base 8 reports every order placed, but only tells Meta about a purchase once you confirm it was delivered and paid. Ads trained on real buyers waste less money on fake or unreachable orders.',
  },
  {
    q: 'What if my ads are not working?',
    a: 'When you launch, Base 8 works out the most you can afford to pay per order. It switches off weak ad images and pauses a campaign that costs more than your break-even, and sends you an SMS. Often the fix is the offer itself (price, photos, delivery promise); our Growth Partner plan helps with that.',
  },
];

const STEPS = [
  {
    title: 'Build your store',
    body: 'Add products, prices, sizes and delivery areas. Your mobile store link is ready to share.',
  },
  {
    title: 'Launch an ad from your wallet',
    body: 'Top up with MoMo or card, pick your area and budget, upload up to 3 images. Base 8 sets up the Meta campaign for you.',
  },
  {
    title: 'Get orders on WhatsApp',
    body: 'Buyers order in one tap. You get an SMS, and unconfirmed orders get a follow-up if you turn it on.',
  },
  {
    title: 'Mark delivered, spend smarter',
    body: 'Each delivered order teaches Meta who your buyers are, so your ads keep finding people who actually pay.',
  },
];

const PLANS = [
  {
    name: 'Starter',
    tagline: 'Do it yourself',
    price: '₵0',
    period: '/ month',
    note: 'You only pay when you advertise',
    features: [
      'Free mobile store with WhatsApp, MoMo and pay-on-delivery orders',
      'Launch Meta ads from your wallet, starting with small budgets',
      '10% Base 8 service margin on ad budget, the rest goes to Meta',
      'Profit calculator and automatic budget protection',
      'Order follow-up and customer broadcast SMS at ₵0.05 each',
      'Unspent budget refunded to your wallet when you delete a campaign',
    ],
    cta: 'Start free',
    highlight: false,
  },
  {
    name: 'Growth Partner',
    tagline: 'Done with you',
    price: '₵350',
    period: '/ month',
    note: '+ ₵400 one-time setup · ad budget separate (₵1,000+/month recommended)',
    features: [
      'Everything in Starter, with the same 10% margin on ad budget',
      'We review and sharpen your offer: price, bundles, delivery promise',
      'We write your ad text and prepare your ad images',
      'We set up, watch and adjust your campaigns every week',
      'Weekly WhatsApp check-in with your numbers and next steps',
      'Limited to 5 new sellers a month',
    ],
    cta: 'Apply for a spot',
    highlight: true,
  },
];

export default function LandingPage({ isLoggedIn, onNavigate }) {
  const [openFaq, setOpenFaq] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white text-slate-900 selection:bg-[#84CC16] selection:text-black font-sans antialiased overflow-x-clip">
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
          </button>

          <nav className="hidden md:flex items-center gap-8 text-xs uppercase tracking-widest font-black text-slate-700">
            <a href="#how-it-works" className="hover:text-emerald-700 transition-colors">
              How It Works
            </a>
            <a href="#engine" className="hover:text-emerald-700 transition-colors">
              Features
            </a>
            <a href="#pricing" className="hover:text-emerald-700 transition-colors">
              Pricing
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
              className="text-xs uppercase tracking-wider font-bold text-slate-700 hover:text-black px-2 sm:px-3.5 py-2 transition-colors cursor-pointer"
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
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav className="md:hidden border-t border-slate-200 bg-white px-4 py-2" aria-label="Sections">
            {[
              ['#how-it-works', 'How It Works'],
              ['#engine', 'Features'],
              ['#pricing', 'Pricing'],
              ['#faq', 'FAQ'],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className="block py-3 text-sm uppercase tracking-widest font-black text-slate-700 hover:text-emerald-700 border-b border-slate-100 last:border-b-0"
              >
                {label}
              </a>
            ))}
            {isLoggedIn && (
              <button
                type="button"
                onClick={() => onNavigate('/dashboard')}
                className="w-full flex items-center justify-between py-3 text-sm uppercase tracking-widest font-black text-black cursor-pointer"
              >
                Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </nav>
        )}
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
              <span>Built for Ghanaian sellers on Instagram, Facebook &amp; WhatsApp</span>
            </div>

            {/* Headline with Refined Scale & Spacing */}
            <h1 className="text-4xl sm:text-5xl lg:text-[60px] font-black uppercase tracking-tight text-slate-950 leading-[1.02]">
              TURN AD MONEY INTO <span className="text-[#4d7c0f]">PAID ORDERS.</span>
              <span className="block max-w-xl text-lg sm:text-xl lg:text-2xl text-slate-800 mt-4 font-bold tracking-tight leading-snug normal-case">
                Meta ads, a fast WhatsApp store and honest numbers, so every cedi you spend is traced to a real, delivered order.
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
                <span>Start Free · Open Your Store</span>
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
                <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" /> Meta ads without Ads Manager
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" /> Pixel + Conversions API tracking
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" /> WhatsApp, MoMo &amp; pay on delivery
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
                  <span className="text-xs font-mono text-slate-400 ml-2">base8 / dashboard — example store</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#84CC16] bg-[#84CC16]/10 px-3 py-1 rounded-full border border-[#84CC16]/30">
                  <span className="w-2 h-2 rounded-full bg-[#84CC16] animate-pulse" />
                  EXAMPLE DASHBOARD
                </div>
              </div>

              {/* Grid Mockup Layout */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                {/* Left Metrics Stream */}
                <div className="lg:col-span-4 space-y-3.5">
                  <div className="bg-[#171D24] border border-white/10 rounded-2xl p-4">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Total Revenue Generated</div>
                    <div className="text-3xl font-black text-white mt-1">₵11,760.00</div>
                    <div className="text-xs text-[#84CC16] font-bold mt-1">▲ 6.4x return on ad spend</div>
                  </div>
                  <div className="bg-[#171D24] border border-white/10 rounded-2xl p-4">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Paid Ad Spend</div>
                    <div className="text-2xl font-black text-slate-200 mt-1">₵1,840.50</div>
                    <div className="text-xs text-slate-400 mt-1">2,222 link clicks</div>
                  </div>
                  <div className="bg-[#171D24] border border-white/10 rounded-2xl p-4">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Cost per order</div>
                    <div className="text-2xl font-black text-[#84CC16] mt-1">₵43.82</div>
                    <div className="text-xs text-slate-400 mt-1">Break-even: ₵90.00 · Profitable</div>
                  </div>
                </div>

                {/* Right Device Simulation */}
                <div className="lg:col-span-8 bg-[#12171E] border border-white/10 rounded-2xl p-6 relative overflow-hidden">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <div className="text-xs font-mono uppercase tracking-wider text-[#84CC16] font-bold">YOUR MOBILE STORE</div>
                      <div className="text-lg font-bold text-white mt-0.5">Example: hoodie drop</div>
                    </div>
                    <div className="text-xs font-mono px-3 py-1 bg-white/10 rounded-lg text-slate-300">
                      /f/your-brand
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
                        <div className="text-xl font-black text-white">Heavyweight Hoodie</div>
                        <div className="text-2xl font-black text-[#84CC16] mt-1">₵280.00</div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#84CC16]" /> Hostel &amp; doorstep delivery areas
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#84CC16]" /> MTN MoMo, Telecel &amp; Pay on Delivery
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-[#84CC16] text-black font-black text-center text-xs uppercase tracking-wider shadow-md">
                        Order in one tap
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
      {/* 4. BLACK SECTION: HOW IT WORKS + FOUNDING SELLERS */}
      {/* ========================================================================= */}
      <section id="how-it-works" className="py-24 bg-[#0A0D10] text-white relative border-t-4 border-black">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#84CC16]/20 border border-[#84CC16]/40 text-[#84CC16] text-xs font-mono font-bold tracking-widest uppercase mb-4">
              HOW IT WORKS
            </div>
            <h2 className="text-4xl sm:text-6xl font-black uppercase tracking-tight text-white leading-none">
              FROM AD TO PAID ORDER IN 4 STEPS.
            </h2>
            <p className="text-base sm:text-xl text-slate-400 mt-4 font-medium">
              No Ads Manager, no agency retainer. Just your products, your phone and a wallet top-up.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {STEPS.map((step, idx) => (
              <div
                key={step.title}
                className="rounded-3xl bg-[#141A21] border border-white/10 hover:border-[#84CC16] transition-all duration-300 p-6 shadow-2xl"
              >
                <div className="w-10 h-10 rounded-xl bg-[#84CC16] text-black font-black flex items-center justify-center">
                  {idx + 1}
                </div>
                <h3 className="text-xl font-black uppercase text-white mt-5 leading-tight">{step.title}</h3>
                <p className="text-sm text-slate-400 mt-3 leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>

          {/* Founding sellers callout */}
          <div className="mt-16 text-center">
            <div className="inline-block bg-[#161D24] border border-white/10 rounded-2xl px-6 py-4 max-w-2xl">
              <span className="text-slate-300 text-sm font-medium">
                We are onboarding our first Ghanaian sellers now. Your results could be the first story on this page.{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/login?mode=signup')}
                  className="text-[#84CC16] hover:text-[#9BE725] font-black underline ml-1 cursor-pointer"
                >
                  Open your free store →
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
              WHAT YOU GET
            </div>
            <h2 className="text-4xl sm:text-6xl font-black uppercase tracking-tight text-black leading-none">
              BUILT TO MAKE EVERY CEDI COUNT.
            </h2>
            <p className="text-base sm:text-xl text-slate-600 mt-4 font-semibold">
              Everything between someone seeing your ad and you receiving the money, in one place.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="rounded-3xl bg-white border-2 border-slate-200 hover:border-black p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-all">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#84CC16]/20 border-2 border-[#84CC16] flex items-center justify-center text-black mb-6">
                  <Rocket className="w-6 h-6 text-black" />
                </div>
                <h3 className="text-xl font-black uppercase text-black leading-tight">
                  1. Smart Meta campaigns
                </h3>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed font-medium">
                  Pick your area, budget and images; Base 8 builds the campaign. As your orders grow it moves Meta from finding visitors, to finding people who order, to finding people who pay.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-mono text-emerald-800 font-bold">
                ✓ Up to 3 images tested per campaign
              </div>
            </div>
            <div className="rounded-3xl bg-white border-2 border-slate-200 hover:border-black p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-all">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#84CC16]/20 border-2 border-[#84CC16] flex items-center justify-center text-black mb-6">
                  <Layers className="w-6 h-6 text-black" />
                </div>
                <h3 className="text-xl font-black uppercase text-black leading-tight">
                  2. A store built for phones
                </h3>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed font-medium">
                  A light, mobile-first store with sizes, colours, delivery areas and quantity, made for buyers on mobile data. Orders go straight to you with all the details.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-mono text-emerald-800 font-bold">
                ✓ WhatsApp, MoMo &amp; pay on delivery
              </div>
            </div>
            <div className="rounded-3xl bg-white border-2 border-slate-200 hover:border-black p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-all">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#84CC16]/20 border-2 border-[#84CC16] flex items-center justify-center text-black mb-6">
                  <BarChart3 className="w-6 h-6 text-black" />
                </div>
                <h3 className="text-xl font-black uppercase text-black leading-tight">
                  3. Pixel + Conversions API
                </h3>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed font-medium">
                  Orders are reported to Meta from the browser and from our server, so fewer sales are lost to iPhone privacy settings and ad blockers. Purchases are only reported once you mark them delivered.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-mono text-emerald-800 font-bold">
                ✓ Meta learns from real buyers
              </div>
            </div>
            <div className="rounded-3xl bg-white border-2 border-slate-200 hover:border-black p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-all">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#84CC16]/20 border-2 border-[#84CC16] flex items-center justify-center text-black mb-6">
                  <ShieldCheck className="w-6 h-6 text-black" />
                </div>
                <h3 className="text-xl font-black uppercase text-black leading-tight">
                  4. Budget protection
                </h3>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed font-medium">
                  Set your product cost and Base 8 works out the most you can pay per order. Weak images are switched off and losing campaigns paused, and you get an SMS.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-mono text-emerald-800 font-bold">
                ✓ SMS alert if a campaign is paused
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
                WHY IT WORKS
              </div>
              <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight text-white leading-none">
                WHY TRADITIONAL SOCIAL COMMERCE FAILS.
              </h2>
              <p className="text-sm sm:text-base text-slate-300 mt-4 leading-relaxed font-medium">
                Sending ad traffic to your Instagram profile loses many buyers in DM back-and-forth, and Meta never learns who bought. Base 8 shortens the path and closes the loop:
              </p>

              <div className="mt-8 space-y-4">
                <div className="p-5 rounded-2xl bg-[#141A21] border border-white/10 flex items-start gap-3.5">
                  <div className="w-7 h-7 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0 font-black text-xs">
                    ✕
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">Old Way: &quot;Check DM for price&quot;</div>
                    <div className="text-xs text-slate-400 mt-1">People ghost after asking the price. No tracking, so Meta can’t learn and the budget is wasted.</div>
                  </div>
                </div>

                <div className="p-5 rounded-2xl bg-[#141A21] border-2 border-[#84CC16]/60 flex items-start gap-3.5 shadow-lg shadow-[#84CC16]/5">
                  <div className="w-7 h-7 rounded-lg bg-[#84CC16] text-black flex items-center justify-center shrink-0 font-black text-xs">
                    ✓
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">Base 8: Instant WhatsApp &amp; MoMo Order</div>
                    <div className="text-xs text-slate-300 mt-1 font-medium">Price, size, colour, location and total in one tap. You get an SMS, and Meta learns when the order is delivered and paid.</div>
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
      {/* 6B. PRICING */}
      {/* ========================================================================= */}
      <section id="pricing" className="py-24 bg-slate-50 border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#84CC16]/20 border border-[#84CC16] text-black text-xs font-mono font-black tracking-widest uppercase mb-4">
              PRICING
            </div>
            <h2 className="text-4xl sm:text-5xl font-black uppercase tracking-tight text-black leading-none">
              START FREE. PAY WHEN YOU ADVERTISE.
            </h2>
            <p className="text-base sm:text-lg text-slate-600 mt-4 font-semibold">
              No subscription to get started. Want us to do the heavy lifting? Become a Growth Partner.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`rounded-3xl p-8 flex flex-col ${
                  plan.highlight
                    ? 'bg-[#0A0D10] text-white border-2 border-[#84CC16] shadow-[0_20px_50px_rgba(132,204,22,0.18)]'
                    : 'bg-white text-slate-900 border-2 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-2xl font-black uppercase">{plan.name}</h3>
                  <span
                    className={`text-[11px] font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                      plan.highlight ? 'bg-[#84CC16] text-black' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {plan.tagline}
                  </span>
                </div>
                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="text-5xl font-black">{plan.price}</span>
                  <span className={plan.highlight ? 'text-slate-400 font-semibold' : 'text-slate-500 font-semibold'}>
                    {plan.period}
                  </span>
                </div>
                <p className={`text-xs mt-2 font-medium ${plan.highlight ? 'text-slate-400' : 'text-slate-500'}`}>
                  {plan.note}
                </p>
                <ul className="mt-6 space-y-3 flex-1">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-sm">
                      <Check className={`w-4 h-4 mt-0.5 shrink-0 stroke-[2.5] ${plan.highlight ? 'text-[#84CC16]' : 'text-emerald-600'}`} />
                      <span className={plan.highlight ? 'text-slate-200' : 'text-slate-700'}>{f}</span>
                    </li>
                  ))}
                </ul>
                {plan.highlight && SALES_WHATSAPP ? (
                  <a
                    href={`https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent('Hi Base 8, I would like to apply for the Growth Partner plan for my business.')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-8 inline-flex items-center justify-center gap-2 text-sm font-black uppercase tracking-wider px-6 py-3.5 rounded-xl bg-[#84CC16] hover:bg-[#74b810] text-black transition-colors"
                  >
                    {plan.cta} <ArrowRight className="w-4 h-4" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate(isLoggedIn ? '/dashboard' : '/login?mode=signup')}
                    className={`mt-8 inline-flex items-center justify-center gap-2 text-sm font-black uppercase tracking-wider px-6 py-3.5 rounded-xl transition-colors cursor-pointer ${
                      plan.highlight
                        ? 'bg-[#84CC16] hover:bg-[#74b810] text-black'
                        : 'bg-slate-950 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {plan.highlight ? 'Sign up, then message us' : plan.cta} <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <p className="text-center text-xs text-slate-500 mt-8 max-w-2xl mx-auto">
            Ad budgets are paid to Meta in US dollars. Base 8’s 10% service margin is built into the exchange rate shown
            when you launch a campaign. Results depend on your product, price and offer; we never promise a fixed return.
          </p>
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
            Open your free store today and launch your first ad when you are ready.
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
            FREE STORE · TOP UP WITH MOMO OR CARD · PAY ONLY WHEN YOU ADVERTISE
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
              © {new Date().getFullYear()} Base 8 · Ghana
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
