import { useCallback, useEffect, useState } from 'react';
import {
  ChevronsUpDown,
  Home,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Plus,
  Radio,
  RefreshCw,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from './api';
import { AuthProvider, useAuth } from './context/AuthContext';
import BusinessOwnerView from './components/BusinessOwnerView';
import StorefrontView from './components/StorefrontView';
import MetaSetupView from './components/MetaSetupView';
import SettingsView from './components/SettingsView';
import PublicFunnel from './components/PublicFunnel';
import PublicLandingPage from './components/pages/PublicLandingPage';
import PublicLeadForm from './components/PublicLeadForm';
import LandingPage from './components/LandingPage';
import LoginPage from './components/LoginPage';
import Base8Logo from './components/Base8Logo';
import CampaignsView from './components/CampaignsView';
import LeadsView from './components/LeadsView';
import VerificationModal from './components/VerificationModal';
import DashboardSkeleton from './components/DashboardSkeleton';

function parseRoute() {
  const pathname = window.location.pathname || '/';
  const params = new URLSearchParams(window.location.search || '');

  const formMatch = pathname.match(/^\/form\/([^/]+)\/?$/);
  if (formMatch) {
    return { type: 'form', slug: formMatch[1] };
  }

  const pageMatch = pathname.match(/^\/p\/([^/]+)\/([^/]+)\/?$/);
  if (pageMatch) {
    return { type: 'page', slug: decodeURIComponent(pageMatch[1]), page: decodeURIComponent(pageMatch[2]) };
  }

  const funnelMatch = pathname.match(/^\/f\/([^/]+)$/);
  if (funnelMatch) {
    return { type: 'funnel', slug: funnelMatch[1], ref: params.get('ref') || '' };
  }
  if (pathname === '/login') {
    return { type: 'login', mode: params.get('mode') === 'signup' ? 'signup' : 'login' };
  }
  if (pathname === '/dashboard' || pathname === '/home' || pathname === '/app') {
    return { type: 'dashboard' };
  }
  return { type: 'landing' };
}

function MainApp() {
  const { user, session, merchant, loading: authLoading, signOut } = useAuth();
  const [route, setRoute] = useState(parseRoute);
  const [customers, setCustomers] = useState([]);
  const [activeCustomerId, setActiveCustomerId] = useState('');
  const [activeTab, setActiveTab] = useState('owner');
  const [groups, setGroups] = useState([]);
  const [metaData, setMetaData] = useState(null);
  const [metaLoading, setMetaLoading] = useState(false);
  const [metaError, setMetaError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newWhatsapp, setNewWhatsapp] = useState('');
  const [newCity, setNewCity] = useState('Accra, Ghana');

  const navigate = useCallback((to) => {
    window.history.pushState({}, '', to);
    setRoute(parseRoute());
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPop = () => {
      setRoute(parseRoute());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Verification is optional - merchants can click verify badge anytime without forced popup
  useEffect(() => {
    sessionStorage.removeItem('base8_show_verification');
  }, []);

  // Fetch strictly the authenticated user's workspace customers list
  useEffect(() => {
    if (route.type !== 'dashboard' || !user) return;

    const params = new URLSearchParams();
    if (user.id) params.set('userId', user.id);
    if (user.email) params.set('email', user.email);

    apiFetch(`/api/customers?${params.toString()}`)
      .then((list) => {
        setCustomers(list);
        if (list.length > 0) {
          setActiveCustomerId((prev) => {
            if (prev && list.some((c) => c.id === prev)) return prev;
            if (merchant?.id && list.some((c) => c.id === merchant.id)) return merchant.id;
            return list[0].id;
          });
        }
      })
      .catch((err) => {
        console.error('[Base8 App] Failed to load customers:', err);
      });
  }, [route.type, user, merchant]);

  const loadCustomerData = useCallback(async (custId) => {
    if (!custId) return;
    setMetaLoading(true);
    setMetaError('');
    try {
      const [grpList, meta] = await Promise.all([
        apiFetch(`/api/groups?customerId=${encodeURIComponent(custId)}`),
        apiFetch(`/api/customers/${encodeURIComponent(custId)}/meta`).catch((err) => {
          setMetaError(err.message);
          return null;
        }),
      ]);
      setGroups(grpList);
      if (meta) setMetaData(meta);
    } finally {
      setMetaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (route.type === 'dashboard' && user && activeCustomerId) {
      loadCustomerData(activeCustomerId);
    }
  }, [route.type, user, activeCustomerId, loadCustomerData]);

  // Handle return from Paystack hosted checkout callback (e.g. ?reference=T12345&trxref=T12345)
  useEffect(() => {
    if (route.type !== 'dashboard' || !activeCustomerId) return;
    const params = new URLSearchParams(window.location.search || '');
    const reference = params.get('reference') || params.get('trxref');
    if (!reference) return;

    // Cleanly remove reference from URL bar so it doesn't re-trigger on refresh
    window.history.replaceState({}, '', window.location.pathname);

    apiFetch('/api/wallet/paystack/verify', {
      method: 'POST',
      body: JSON.stringify({
        reference,
        customerId: activeCustomerId,
      }),
    })
      .then((res) => {
        if (res.customer) {
          setCustomers((prev) =>
            prev.map((c) => (c.id === res.customer.id ? res.customer : c))
          );
        }
        loadCustomerData(activeCustomerId);
      })
      .catch((err) => {
        console.warn('[Paystack Callback Verification]:', err.message);
      });
  }, [route.type, activeCustomerId, loadCustomerData]);

  async function handleLogout() {
    await signOut();
    navigate('/');
  }

  async function handleCreateCustomer(e) {
    e.preventDefault();
    if (!newName.trim() || !newWhatsapp.trim() || !user) return;
    const created = await apiFetch('/api/customers', {
      method: 'POST',
      body: JSON.stringify({
        name: newName.trim(),
        whatsappNumber: newWhatsapp.trim(),
        city: newCity.trim(),
        userId: user.id,
        userEmail: user.email,
      }),
    });
    setCustomers((prev) => [...prev, created]);
    setActiveCustomerId(created.id);
    setNewName('');
    setNewWhatsapp('');
    setShowNewCustomer(false);
  }

  function handleCustomerUpdated(updated) {
    setCustomers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  }

  // 1. Live Public Storefront Funnel
  if (route.type === 'funnel') {
    return <PublicFunnel slug={route.slug} refCode={route.ref} />;
  }

  // 1a. Landing page made in the AI page builder
  if (route.type === 'page') {
    return <PublicLandingPage storeSlug={route.slug} pageSlug={route.page} />;
  }

  // 1b. Lead form link shared by a store
  if (route.type === 'form') {
    return <PublicLeadForm slug={route.slug} />;
  }

  // 2. High-Converting Landing Page
  if (route.type === 'landing') {
    return <LandingPage isLoggedIn={Boolean(user)} onNavigate={navigate} />;
  }

  // 3. Login & Registration Portal
  if (route.type === 'login') {
    return <LoginPage initialMode={route.mode || 'login'} onNavigate={navigate} />;
  }

  // 4. Protected Dashboard Routes
  if (route.type === 'dashboard') {
    // If auth state is still resolving, show clean skeleton state
    if (authLoading) {
      return <DashboardSkeleton />;
    }

    // If not authenticated, render login page smoothly
    if (!user) {
      return <LoginPage initialMode="login" onNavigate={navigate} />;
    }

    const activeCustomer =
      customers.find((c) => c.id === activeCustomerId) ||
      merchant ||
      customers[0] ||
      null;

    const productsCount = Array.isArray(activeCustomer?.funnel?.products)
      ? activeCustomer.funnel.products.length
      : 0;
    const ordersCount = Array.isArray(activeCustomer?.funnel?.ordersList)
      ? activeCustomer.funnel.ordersList.length
      : 0;

    const navItems = [
      { id: 'owner', label: 'Dashboard', short: 'Home', icon: LayoutDashboard, badge: null },
      { id: 'campaigns', label: 'Campaigns', short: 'Ads', icon: Megaphone, badge: 'Meta' },
      { id: 'inventory', label: 'Products & Orders', short: 'Orders', icon: ShoppingBag, badge: ordersCount > 0 ? String(ordersCount) : (productsCount > 0 ? String(productsCount) : null) },
      { id: 'leads', label: 'Leads & Pipeline', short: 'Leads', icon: Users, badge: null },
      { id: 'storefront', label: 'Webpage & Store', short: 'Store', icon: Store, badge: 'Live' },
      { id: 'meta', label: 'Meta API & Pixel', short: 'Meta', icon: Radio, badge: null },
      { id: 'settings', label: 'Settings', short: 'Settings', icon: SlidersHorizontal, badge: null },
    ];

    const clientInitials = activeCustomer?.name
      ? activeCustomer.name
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase()
      : 'B8';

    const SidebarContent = (
      <div className="flex flex-col h-full bg-[#07090C] border-r border-white/10 text-white w-68 sm:w-72 select-none">
        {/* Brand Header */}
        <div className="px-5 h-16 flex items-center justify-between border-b border-white/10">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="cursor-pointer hover:opacity-90 transition-opacity flex items-center gap-2.5"
          >
            <Base8Logo size={32} theme="dark" />
            <span className="text-[10px] font-mono font-black tracking-widest uppercase px-2 py-0.5 rounded bg-[#84CC16] text-black border border-black shadow-xs transform -skew-x-6">
              ENGINE
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Workspace Merchant Switcher */}
        <div className="p-4 border-b border-white/10">
          <div className="flex items-center justify-between mb-2 px-0.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Workspace
            </span>
            <button
              type="button"
              onClick={() => setShowNewCustomer(true)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#84CC16] hover:text-[#99f31d] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Store</span>
            </button>
          </div>

          <div className="relative group">
            <div className="flex items-center gap-3 p-2.5 rounded-xl border border-white/10 hover:border-white/20 bg-[#12171F] transition-all cursor-pointer shadow-2xs">
              <div className="w-9 h-9 rounded-lg bg-slate-900 border border-white/15 text-[#84CC16] font-black text-sm flex items-center justify-center shrink-0">
                {clientInitials}
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-sm font-bold text-white truncate block leading-tight">
                  {activeCustomer?.name || 'My Store'}
                </span>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                  <span className="truncate">{activeCustomer?.city || 'Accra, Ghana'}</span>
                  <span>•</span>
                  <span className="text-[#84CC16] font-bold inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#84CC16] animate-pulse" />
                    Live
                  </span>
                </div>
              </div>
              <ChevronsUpDown className="w-4 h-4 text-slate-400 group-hover:text-white shrink-0" />
            </div>

            <select
              value={activeCustomerId}
              onChange={(e) => setActiveCustomerId(e.target.value)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              title="Switch Workspace Client"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                  {c.name} ({c.city})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Main Navigation with Increased Text Size and Generous Spacing */}
        <nav className="flex-1 px-3.5 py-4 space-y-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-white/10 text-white border-l-3 border-[#84CC16] font-bold shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-5 h-5 ${isActive ? 'text-[#84CC16]' : 'text-slate-400'}`} />
                  <span className="tracking-wide">{item.label}</span>
                </div>
                {item.badge && (
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#84CC16]/20 text-[#84CC16] border border-[#84CC16]/30">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User Footer Profile & Actions with Generous Spacing */}
        <div className="p-3.5 border-t border-white/10 bg-[#0A0D10] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#161D27] border border-white/15 text-white font-bold text-xs flex items-center justify-center shrink-0">
              {user?.email ? user.email[0].toUpperCase() : 'U'}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate max-w-[140px]" title={user?.email}>
                {user?.email || 'Store Owner'}
              </div>
              {activeCustomer?.verificationStatus === 'verified' ? (
                <button
                  type="button"
                  onClick={() => setShowVerificationModal(true)}
                  className="text-[10px] text-[#84CC16] hover:text-[#a3e635] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
                  title="Phone and Ghana Card checked by Base 8"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#84CC16]" /> Verified Merchant
                </button>
              ) : activeCustomer?.verificationStatus === 'pending' ? (
                <button
                  type="button"
                  onClick={() => setShowVerificationModal(true)}
                  className="text-[10px] text-slate-300 hover:text-white font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
                  title="Your Ghana Card is being checked"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-300" /> Under review
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowVerificationModal(true)}
                  className="text-[10px] text-amber-400 hover:text-amber-300 font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
                  title="Unverified — Tap to verify phone and Ghana Card"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" /> Unverified
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              title="Go to Homepage"
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Log out"
              className="p-2 rounded-xl text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );

    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block sticky top-0 h-screen shrink-0">{SidebarContent}</aside>

        {/* Mobile Sidebar Drawer */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setSidebarOpen(false)}
            />
            <div className="relative z-10 h-full">{SidebarContent}</div>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Clean White Top Bar */}
          <header className="h-14 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-3 sm:px-8 flex items-center justify-between gap-2 sticky top-0 z-20">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu"
                className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>

              {/* Phone: store name in the top bar (the sidebar is hidden) */}
              <div className="sm:hidden min-w-0">
                <span className="block text-sm font-bold text-slate-900 truncate">{activeCustomer?.name || 'My Store'}</span>
                <span className="block text-[10px] text-slate-500 truncate">
                  {navItems.find((n) => n.id === activeTab)?.label || 'Dashboard'}
                </span>
              </div>

              <div className="hidden sm:flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900">{activeCustomer?.name || 'Store Dashboard'}</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Live
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-600 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-200/80">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {user.email}
              </span>
              <button
                type="button"
                onClick={() => loadCustomerData(activeCustomerId)}
                disabled={metaLoading}
                aria-label="Sync Meta"
                className="inline-flex items-center gap-1.5 text-xs font-bold px-3 sm:px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${metaLoading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Sync Meta</span>
                <span className="sm:hidden">Sync</span>
              </button>
            </div>
          </header>

          {/* New Client Modal */}
          {showNewCustomer && (
            <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-900/40 backdrop-blur-xs">
              <form
                onSubmit={handleCreateCustomer}
                className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">Add New Store Client</h3>
                  <button
                    type="button"
                    onClick={() => setShowNewCustomer(false)}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Business Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Accra Glow Skincare"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    WhatsApp Number (with country code)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="233241234567"
                    value={newWhatsapp}
                    onChange={(e) => setNewWhatsapp(e.target.value)}
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
                  <input
                    type="text"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewCustomer(false)}
                    className="text-xs font-medium px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="text-xs font-semibold px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                  >
                    Create Client
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Page Body */}
          <main className="flex-1 p-3 pb-28 sm:px-6 sm:py-4 sm:pb-28 lg:pb-4 max-w-7xl w-full mx-auto">
            {activeTab === 'owner' && (
              <BusinessOwnerView
                customer={activeCustomer}
                metaData={metaData}
                metaError={metaError}
                groups={groups}
                onNavigate={setActiveTab}
                onCustomerUpdated={handleCustomerUpdated}
              />
            )}

            {activeTab === 'campaigns' && (
              <CampaignsView
                customer={activeCustomer}
                metaData={metaData}
                onCustomerUpdated={handleCustomerUpdated}
                onNavigate={setActiveTab}
              />
            )}

            {(activeTab === 'storefront' || activeTab === 'funnel' || activeTab === 'inventory') && (
              <StorefrontView
                customer={activeCustomer}
                onCustomerUpdated={handleCustomerUpdated}
                initialTab={activeTab === 'inventory' ? 'products' : 'webpage'}
                standaloneSection={activeTab === 'inventory'}
              />
            )}

            {activeTab === 'leads' && <LeadsView customer={activeCustomer} />}

            {activeTab === 'meta' && (
              <MetaSetupView
                customer={activeCustomer}
                onCustomerUpdated={handleCustomerUpdated}
                onRefreshMeta={() => loadCustomerData(activeCustomerId)}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                customer={activeCustomer}
                onCustomerUpdated={handleCustomerUpdated}
              />
            )}
          </main>

          {/* Phone & tablet bottom navigation */}
          <nav
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
            aria-label="Main"
          >
            <div className="grid grid-cols-6 max-w-xl mx-auto">
              {navItems
                .filter((item) => item.id !== 'meta')
                .map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id || (item.id === 'storefront' && activeTab === 'funnel');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      window.scrollTo({ top: 0 });
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                      isActive ? 'text-slate-950' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span
                      className={`flex items-center justify-center w-10 h-7 rounded-full transition-colors ${
                        isActive ? 'bg-[#84CC16]/25' : ''
                      }`}
                    >
                      <Icon className={`w-5 h-5 ${isActive ? 'text-[#3f6212]' : ''}`} />
                    </span>
                    {item.short}
                  </button>
                );
              })}
            </div>
          </nav>

          {showVerificationModal && activeCustomer && (
            <VerificationModal
              customer={activeCustomer}
              isOpen={showVerificationModal}
              onClose={() => setShowVerificationModal(false)}
              onVerified={(updated) => {
                handleCustomerUpdated(updated);
              }}
            />
          )}
        </div>
      </div>
    );
  }

  return <LandingPage isLoggedIn={Boolean(user)} onNavigate={navigate} />;
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
