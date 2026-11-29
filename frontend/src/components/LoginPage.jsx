import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  Mail,
  Phone,
  Rocket,
  ShieldCheck,
  Store,
  Zap,
} from 'lucide-react';
import Base8Logo from './Base8Logo';
import loginHero from '../assets/login_hero.jpg';
import { useAuth } from '../context/AuthContext';

export default function LoginPage({ initialMode = 'login', onNavigate }) {
  const { signIn, signUp, signInWithGoogle } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [brandName, setBrandName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (mode === 'signup') {
        if (!brandName.trim() || !phone.trim() || !email.trim() || !password) {
          throw new Error('Please fill in all required fields.');
        }
        await signUp({
          email: email.trim(),
          password,
          brandName: brandName.trim(),
          phone: phone.trim(),
        });
        sessionStorage.setItem('base8_show_verification', 'true');
      } else {
        if (!email.trim() || !password) {
          throw new Error('Please enter your email and password.');
        }
        await signIn({
          email: email.trim(),
          password,
        });
      }
      onNavigate('/dashboard');
    } catch (err) {
      console.error('[LoginPage Auth Error]:', err);
      setError(err.message || 'Authentication failed. Please verify your credentials.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setGoogleLoading(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err.message || 'Google sign-in failed.');
      setGoogleLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#07090C] text-slate-100 flex flex-col lg:flex-row selection:bg-[#84CC16] selection:text-black font-sans antialiased">
      {/* ========================================================================= */}
      {/* LEFT COLUMN: HERO IMAGE & BRAND INFLUENCE */}
      {/* ========================================================================= */}
      <div className="relative lg:w-1/2 min-h-[380px] lg:min-h-screen flex flex-col justify-between p-6 sm:p-10 lg:p-14 overflow-hidden border-b lg:border-b-0 lg:border-r border-white/10">
        {/* Background Skyscraper Architecture Image */}
        <img
          src={loginHero}
          alt="Base8 Enterprise Architecture"
          className="absolute inset-0 w-full h-full object-cover object-center filter brightness-[0.88] contrast-[1.05]"
        />

        {/* Ambient Dark Gradient Overlays for Readability */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#07090C] via-[#07090C]/65 to-[#07090C]/35" />
        <div className="absolute inset-0 bg-[#07090C]/30 backdrop-blur-[0.5px]" />

        {/* Diagonal Lime Energy Accent Line */}
        <div className="hidden lg:block absolute top-0 right-0 w-1.5 h-full bg-gradient-to-b from-transparent via-[#84CC16] to-transparent opacity-80" />

        {/* Top Header on Left: Base8 Logo */}
        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="cursor-pointer flex items-center gap-3 group"
          >
            <Base8Logo size={34} theme="dark" />
            <span className="text-[10px] font-mono uppercase tracking-widest text-black bg-[#84CC16] px-2.5 py-0.5 rounded font-black border border-black shadow-xs transform -skew-x-6">
              ENGINE v2.4
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="lg:hidden inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-slate-300 hover:text-white px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#84CC16]" /> Home
          </button>
        </div>

        {/* Bottom Influential Brand Building Message */}
        <div className="relative z-10 mt-auto pt-16 space-y-4 max-w-lg">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#84CC16]/20 border border-[#84CC16] text-[#84CC16] text-[11px] font-mono font-black tracking-widest uppercase">
            <Zap className="w-3.5 h-3.5 fill-[#84CC16]" />
            THE ARCHITECTURE OF SCALE
          </div>

          <h1 className="text-3xl sm:text-4xl xl:text-5xl font-black uppercase tracking-tight text-white leading-tight">
            BUILD A BRAND THAT <span className="text-[#84CC16]">RULES THE MARKET.</span>
          </h1>

          <p className="text-sm sm:text-base text-slate-200/90 leading-relaxed font-medium">
            Great brands aren't built on vanity likes or social media noise. They are built on direct WhatsApp conversions, automated Meta AI scaling, and ruthless execution.
          </p>

          <div className="pt-2 flex items-center gap-6 text-xs font-mono text-slate-300 border-t border-white/15">
            <div>
              <span className="block text-white font-black text-sm">GHS 280,000+</span>
              <span className="text-[10px] uppercase text-slate-400">Campus GMV</span>
            </div>
            <div className="h-7 w-px bg-white/20" />
            <div>
              <span className="block text-white font-black text-sm">140+ MERCHANTS</span>
              <span className="text-[10px] uppercase text-slate-400">Active Stores</span>
            </div>
            <div className="h-7 w-px bg-white/20" />
            <div>
              <span className="block text-[#84CC16] font-black text-sm">15-SEC CHECKOUT</span>
              <span className="text-[10px] uppercase text-slate-400">MoMo Velocity</span>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* RIGHT COLUMN: CLEAN, SIMPLE, HIGH-IMPACT AUTH */}
      {/* ========================================================================= */}
      <div className="lg:w-1/2 flex flex-col justify-center px-6 sm:px-12 lg:px-16 py-10 sm:py-16 relative z-10 bg-[#07090C]">
        {/* Subtle Ambient Glow */}
        <div className="absolute top-1/3 right-10 w-96 h-96 bg-[#84CC16]/5 blur-[120px] pointer-events-none rounded-full" />

        <div className="w-full max-w-md mx-auto space-y-6 relative z-10">
          {/* Top Bar for Desktop */}
          <div className="hidden lg:flex items-center justify-between pb-1">
            <span className="text-xs font-mono uppercase tracking-widest text-slate-400">
              {mode === 'signup' ? 'Step 1 of 2 · Quick Launch' : 'Merchant Portal'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#84CC16]" /> Back to Home
            </button>
          </div>

          {/* Segmented Mode Switcher */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-black/60 border border-white/10">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-2.5 text-xs font-mono font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
                mode === 'login'
                  ? 'bg-[#84CC16] text-black shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`py-2.5 text-xs font-mono font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
                mode === 'signup'
                  ? 'bg-[#84CC16] text-black shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Register Brand
            </button>
          </div>

          {/* Clean Header */}
          <div>
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white">
              {mode === 'signup' ? 'LAUNCH YOUR BRAND' : 'WELCOME BACK'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              {mode === 'signup'
                ? 'Enter your store details. Products & payments are configured inside.'
                : 'Sign in to access your revenue dashboard and live orders.'}
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-semibold text-red-300 flex items-start gap-2">
              <span className="text-red-400 font-black">✕</span>
              <span>{error}</span>
            </div>
          )}

          {/* Google Login Button */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={googleLoading}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs uppercase tracking-wider border border-slate-200 transition-all shadow-xs cursor-pointer disabled:opacity-50 active:scale-[0.99]"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>{googleLoading ? 'CONNECTING...' : 'CONTINUE WITH GOOGLE'}</span>
          </button>

          {/* Simple Divider */}
          <div className="relative flex items-center justify-center my-3">
            <div className="border-t border-white/10 w-full" />
            <span className="bg-[#07090C] px-3 text-[10px] font-mono uppercase tracking-widest text-slate-500 shrink-0">
              OR WITH EMAIL
            </span>
          </div>

          {/* Clean Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <>
                {/* Brand Name */}
                <div>
                  <label className="block text-xs font-mono font-bold uppercase tracking-wider text-slate-300 mb-1">
                    Brand / Store Name <span className="text-[#84CC16]">*</span>
                  </label>
                  <div className="relative">
                    <Store className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. Legon Sneaker Plug"
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      className="w-full text-sm pl-10 pr-4 py-2.5 rounded-xl bg-black/60 border border-white/15 text-white placeholder-slate-500 focus:outline-none focus:border-[#84CC16] transition-colors"
                    />
                  </div>
                </div>

                {/* WhatsApp Phone */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300">
                      WhatsApp Number <span className="text-[#84CC16]">*</span>
                    </label>
                    <span className="text-[10px] font-mono text-[#84CC16]">For customer orders</span>
                  </div>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      placeholder="e.g. 0241234567"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full text-sm pl-10 pr-4 py-2.5 rounded-xl bg-black/60 border border-white/15 text-white placeholder-slate-500 focus:outline-none focus:border-[#84CC16] transition-colors"
                    />
                  </div>
                </div>
              </>
            )}

            {/* Email Address */}
            <div>
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-slate-300 mb-1">
                Email Address <span className="text-[#84CC16]">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  placeholder="founder@yourbrand.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full text-sm pl-10 pr-4 py-2.5 rounded-xl bg-black/60 border border-white/15 text-white placeholder-slate-500 focus:outline-none focus:border-[#84CC16] transition-colors"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-slate-300 mb-1">
                Password <span className="text-[#84CC16]">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full text-sm pl-10 pr-4 py-2.5 rounded-xl bg-black/60 border border-white/15 text-white placeholder-slate-500 focus:outline-none focus:border-[#84CC16] transition-colors"
                />
              </div>
            </div>

            {/* Tactical Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 text-sm font-black uppercase tracking-wider py-3.5 px-6 rounded-xl bg-[#84CC16] hover:bg-[#74b810] text-black transition-all shadow-[0_6px_0_#4d7c0f] hover:shadow-[0_8px_0_#4d7c0f] active:translate-y-1 active:shadow-[0_2px_0_#4d7c0f] border-2 border-black cursor-pointer disabled:opacity-50"
            >
              <Rocket className="w-4 h-4 fill-black" />
              <span>
                {loading
                  ? 'Authenticating...'
                  : mode === 'signup'
                  ? 'Launch Brand Now'
                  : 'Enter Dashboard'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Toggle bottom link */}
          <div className="text-center text-xs text-slate-400 pt-2">
            {mode === 'signup' ? (
              <p>
                Already have a brand account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-[#84CC16] font-bold hover:underline cursor-pointer"
                >
                  Sign In
                </button>
              </p>
            ) : (
              <p>
                Don't have a store yet?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="text-[#84CC16] font-bold hover:underline cursor-pointer"
                >
                  Register your brand
                </button>
              </p>
            )}
          </div>

          {/* Clean trust footer */}
          <div className="pt-4 border-t border-white/10 flex items-center justify-between text-[10px] font-mono text-slate-500">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#84CC16]" /> 256-Bit Encrypted
            </span>
            <span>Meta Andromeda &amp; Supabase</span>
          </div>
        </div>
      </div>
    </div>
  );
}
