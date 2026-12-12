import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Globe,
  HelpCircle,
  IdCard,
  Image as ImageIcon,
  Info,
  Instagram,
  Key,
  Layers,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Save,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  User,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { apiFetch, formatGhs } from '../api';
import WhatsAppAdsSetup from './WhatsAppAdsSetup';

export default function SettingsView({ customer, onCustomerUpdated }) {
  const [activeSubTab, setActiveSubTab] = useState('profile'); // 'profile' | 'meta-partner'

  // General Store Profile
  const [storeName, setStoreName] = useState('');
  const [contactName, setContactName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [city, setCity] = useState('');
  const [currency, setCurrency] = useState('GHS');
  const [monthlyBudget, setMonthlyBudget] = useState('4500');

  // MoMo & Payouts
  const [momoProvider, setMomoProvider] = useState('MTN Mobile Money');
  const [momoNumber, setMomoNumber] = useState('');
  const [momoAccountName, setMomoAccountName] = useState('');

  // Engine Preferences
  const [autoWhatsAppNotify, setAutoWhatsAppNotify] = useState(true);
  const [pixelLeadTracking, setPixelLeadTracking] = useState(true);
  const [sameDayCourierAlert, setSameDayCourierAlert] = useState(true);

  // Branded Meta Page (Partner Access)
  const [useBrandedPage, setUseBrandedPage] = useState(false);
  const [brandedPageName, setBrandedPageName] = useState('');
  const [brandedPageId, setBrandedPageId] = useState('');
  const [brandedInstagram, setBrandedInstagram] = useState('');
  const [businessManagerId, setBusinessManagerId] = useState('');
  const [copiedId, setCopiedId] = useState(false);

  // Save states
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (!customer) return;
    setStoreName(customer.name || '');
    setContactName(customer.contactName || '');
    setWhatsappNumber(customer.whatsappNumber || '');
    setCity(customer.city || 'Accra, Ghana');
    setCurrency(customer.currency || 'GHS');
    setMonthlyBudget(String(customer.monthlyBudget || 4500));
    setMomoNumber(customer.whatsappNumber || '0241112233');
    setMomoAccountName(customer.contactName || customer.name || 'Merchant Account');

    // Branded Meta Page info
    setUseBrandedPage(Boolean(customer.useBrandedPage));
    setBrandedPageName(customer.brandedPageName || customer.name || '');
    setBrandedPageId(customer.brandedPageId || '');
    setBrandedInstagram(customer.brandedInstagram || customer.businessSocialHandle || '');

    // Fetch Partner Info from backend
    apiFetch('/api/meta/partner-info')
      .then((data) => {
        if (data.businessManagerId) {
          setBusinessManagerId(data.businessManagerId);
        }
      })
      .catch(() => {});
  }, [customer]);

  if (!customer) return null;

  const copyBusinessId = () => {
    navigator.clipboard.writeText(businessManagerId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2500);
  };

  async function handleSave(e) {
    if (e) e.preventDefault();
    setSaving(true);
    setSaveSuccess(false);

    try {
      const updated = await apiFetch(`/api/customers/${customer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: storeName,
          contactName,
          whatsappNumber,
          city,
          monthlyBudget: Number(monthlyBudget),
          useBrandedPage,
          brandedPageName,
          brandedPageId,
          brandedInstagram,
        }),
      });
      onCustomerUpdated(updated);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      alert(`Error updating settings: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Top Banner with Sub-Navigation */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Store className="w-4 h-4 text-emerald-600" />
            Store &amp; Meta Account Settings
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure your brand identity, MoMo payout routing, and custom Facebook &amp; Instagram Meta Partner access.
          </p>
        </div>

        {/* Sub-Tab Navigation */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setActiveSubTab('profile')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              activeSubTab === 'profile'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            General Profile
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('meta-partner')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'meta-partner'
                ? 'bg-slate-950 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Instagram className="w-3.5 h-3.5 text-pink-500" />
            <span>Branded Meta Page</span>
            <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold bg-pink-100 text-pink-700">
              Partner
            </span>
          </button>
        </div>
      </div>

      {saveSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-900 flex items-center gap-2 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Settings successfully updated and synchronized!</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: GENERAL PROFILE & PAYOUTS */}
      {/* ========================================================================= */}
      {activeSubTab === 'profile' && (
        <form onSubmit={handleSave} className="space-y-5">
          {/* Merchant Profile */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                1. Merchant &amp; Campus Profile
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Business / Brand Name
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 focus:border-slate-950 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Founder / Manager Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 focus:border-slate-950 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Order WhatsApp Line
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="233240000001"
                    className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 font-mono focus:border-slate-950 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary Delivery City / Region
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Accra & Kumasi Metro"
                    className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 focus:border-slate-950 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Financials & Payouts */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                2. Mobile Money &amp; Payout Settings
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  MoMo Provider
                </label>
                <select
                  value={momoProvider}
                  onChange={(e) => setMomoProvider(e.target.value)}
                  className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-slate-950 focus:outline-none"
                >
                  <option value="MTN Mobile Money">MTN Mobile Money</option>
                  <option value="Telecel Cash">Telecel Cash</option>
                  <option value="AT Money">AT Money</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  MoMo Number
                </label>
                <input
                  type="text"
                  value={momoNumber}
                  onChange={(e) => setMomoNumber(e.target.value)}
                  placeholder="024XXXXXXX"
                  className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 font-mono focus:border-slate-950 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Account Holder Name
                </label>
                <input
                  type="text"
                  value={momoAccountName}
                  onChange={(e) => setMomoAccountName(e.target.value)}
                  placeholder="Name as registered on SIM"
                  className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 focus:border-slate-950 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Automated Engine Triggers */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                3. Automated Sales Engine Triggers
              </h3>
            </div>

            <div className="space-y-3">
              <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50/60 cursor-pointer hover:bg-slate-50 transition-colors">
                <input
                  type="checkbox"
                  checked={autoWhatsAppNotify}
                  onChange={(e) => setAutoWhatsAppNotify(e.target.checked)}
                  className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <div>
                  <span className="text-xs font-bold text-slate-900 block">
                    Automatic Order Prefill on WhatsApp
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Pre-fills customer WhatsApp chats with selected colors, sizes, and hostel room numbers automatically.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50/60 cursor-pointer hover:bg-slate-50 transition-colors">
                <input
                  type="checkbox"
                  checked={pixelLeadTracking}
                  onChange={(e) => setPixelLeadTracking(e.target.checked)}
                  className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <div>
                  <span className="text-xs font-bold text-slate-900 block">
                    Instant Meta Andromeda Lead Sync
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Automatically fires Meta Pixel &amp; CAPI conversion events whenever students tap to order.
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Submit Button */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 text-xs font-bold px-6 py-2.5 rounded-full bg-slate-950 hover:bg-slate-800 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: BRANDED META PAGE (PARTNER SETUP WALKTHROUGH) */}
      {/* ========================================================================= */}
      {activeSubTab === 'meta-partner' && (
        <div className="space-y-5">
          <WhatsAppAdsSetup customer={customer} onCustomerUpdated={onCustomerUpdated} />

          {/* Educational Hero Banner */}
          <div className="relative overflow-hidden bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white rounded-3xl p-6 sm:p-7 shadow-md space-y-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-xs text-[10px] font-bold tracking-wider uppercase text-pink-300 border border-white/15">
                <Sparkles className="w-3 h-3" />
                Optional Branded Identity
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300 bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-800/60">
                <ShieldCheck className="w-3 h-3" /> Zero Password Sharing
              </span>
            </div>

            <h3 className="text-lg sm:text-xl font-black tracking-tight text-white leading-snug">
              Display Ads Under Your Official Facebook Page &amp; Instagram Handle
            </h3>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl font-normal">
              By default, Base 8 launches your ads through our verified network with your brand name prominent in the headline. If you prefer the ad header itself to show <strong>your own Instagram profile (@yourbrand)</strong> and <strong>Facebook Page</strong>, grant Base 8 advertiser access through Meta Business Suite in 4 simple clicks.
            </p>
          </div>

          {/* 1-Click Copy Partner ID Card */}
          <div className="bg-white rounded-2xl border-2 border-indigo-100 p-5 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[10px] uppercase tracking-wider font-bold text-indigo-600 block">
                  Base 8 Meta Partner Account
                </span>
                <h4 className="text-sm font-bold text-slate-950 mt-0.5">
                  Base 8 Business Manager ID
                </h4>
                <p className="text-xs text-slate-500">
                  You will enter this ID into Meta Business Suite to grant ad-creation access.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="font-mono text-sm font-bold bg-slate-100 border border-slate-200 px-3 py-2 rounded-xl text-slate-900 select-all">
                  {businessManagerId || 'Not available yet'}
                </div>
                <button
                  type="button"
                  disabled={!businessManagerId}
                  onClick={copyBusinessId}
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-colors cursor-pointer"
                >
                  {copiedId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId ? 'Copied!' : 'Copy Partner ID'}</span>
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">
                Official Meta Business Manager: <strong>Base8 marketing</strong>
              </span>
              <a
                href="https://business.facebook.com/settings/partners"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-bold hover:underline"
              >
                <span>Open Meta Business Settings</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Step-by-Step Interactive Walkthrough */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-600" />
                Where to Find &amp; Set this up in Meta Business Suite
              </h4>
              <span className="text-[10px] text-slate-400 font-medium">Takes ~90 seconds</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Step 1 */}
              <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center">
                    1
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    Open Meta Business Settings
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed pl-7">
                  Log in on your desktop or browser at <a href="https://business.facebook.com/settings" target="_blank" rel="noreferrer" className="text-indigo-600 underline font-semibold">business.facebook.com/settings</a> with the Facebook account that owns your brand page.
                </p>
              </div>

              {/* Step 2 */}
              <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center">
                    2
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    Navigate to Partners
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed pl-7">
                  In the left sidebar menu, look under <strong>Users</strong> and click <strong>Partners</strong>.
                </p>
              </div>

              {/* Step 3 */}
              <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center">
                    3
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    Add Base 8 as Partner
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed pl-7">
                  Click the blue <strong>Add</strong> button → Choose <strong>&quot;Give a partner access to your assets&quot;</strong> → Paste Base 8&apos;s ID (<code className="bg-slate-200 px-1 py-0.2 rounded font-mono text-[10px]">{businessManagerId}</code>).
                </p>
              </div>

              {/* Step 4 */}
              <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center">
                    4
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    Assign Page &amp; Instagram
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed pl-7">
                  Under <strong>Pages</strong>, select your Facebook Page and toggle <strong>&quot;Create Ads&quot;</strong>. Under <strong>Instagram Accounts</strong>, toggle <strong>&quot;Ads&quot;</strong>, then click <strong>Save Changes</strong>.
                </p>
              </div>
            </div>
          </div>

          {/* Form to Save Branded Page Information */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-sm font-bold text-slate-950">
                  Link Your Social Identity to Base 8
                </h4>
                <p className="text-xs text-slate-500">
                  Enter your handles below so campaigns will be tagged with your page assets.
                </p>
              </div>

              {/* Toggle to enable/disable */}
              <label className="flex items-center gap-2 cursor-pointer">
                <span className="text-xs font-bold text-slate-700">Enable Branded Ads</span>
                <input
                  type="checkbox"
                  checked={useBrandedPage}
                  onChange={(e) => setUseBrandedPage(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Facebook Page Name
                </label>
                <div className="relative">
                  <Globe className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={brandedPageName}
                    onChange={(e) => setBrandedPageName(e.target.value)}
                    placeholder="e.g. Kente & Co. Apparel"
                    className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Facebook Page ID or Page URL
                </label>
                <div className="relative">
                  <IdCard className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={brandedPageId}
                    onChange={(e) => setBrandedPageId(e.target.value)}
                    placeholder="e.g. 102938475619283 or facebook.com/kente"
                    className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 font-mono text-[11px] focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Instagram Business Handle
                </label>
                <div className="relative">
                  <Instagram className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-pink-500" />
                  <input
                    type="text"
                    value={brandedInstagram}
                    onChange={(e) => setBrandedInstagram(e.target.value)}
                    placeholder="@kente_atelier"
                    className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 font-mono focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <span className="text-[10px] text-slate-400 block mt-1">
                  When linked, your Meta ads will appear natively as sponsored Instagram feed and stories from @{brandedInstagram.replace('@', '') || 'yourbrand'}.
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Requires no passwords or client API tokens.</span>
              </div>

              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-2 text-xs font-bold px-6 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Linking...' : 'Save & Link Branded Page'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
