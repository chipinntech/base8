import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Save,
  Shield,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../api';

export default function MetaSetupView({ customer, onCustomerUpdated, onRefreshMeta }) {
  const [useCustomMeta, setUseCustomMeta] = useState(false);
  const [metaAdAccountId, setMetaAdAccountId] = useState('');
  const [metaPixelId, setMetaPixelId] = useState('');
  const [metaAccessToken, setMetaAccessToken] = useState('');
  const [monthlyBudget, setMonthlyBudget] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (!customer) return;
    setUseCustomMeta(Boolean(customer.useCustomMeta));
    setMetaAdAccountId(customer.useCustomMeta ? customer.metaAdAccountId || '' : '');
    setMetaPixelId(customer.useCustomMeta ? customer.metaPixelId || '' : '');
    setMetaAccessToken('');
    setMonthlyBudget(String(customer.monthlyBudget ?? 2000));
  }, [customer]);

  async function handleSave(e) {
    if (e) e.preventDefault();
    if (!customer) return;
    setSaving(true);
    setStatusMsg('');
    try {
      const updated = await apiFetch(`/api/customers/${customer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          useCustomMeta,
          metaAdAccountId: useCustomMeta ? metaAdAccountId.trim() : '',
          metaPixelId: useCustomMeta ? metaPixelId.trim() : '',
          monthlyBudget: Number(monthlyBudget || 0),
          ...(useCustomMeta && metaAccessToken.trim() ? { metaAccessToken: metaAccessToken.trim() } : {}),
        }),
      });
      onCustomerUpdated(updated);
      setMetaAccessToken('');
      setStatusMsg(useCustomMeta ? 'Custom Meta account connected.' : 'Switched to Base 8 mode.');
      if (onRefreshMeta) onRefreshMeta();
      setTimeout(() => setStatusMsg(''), 3000);
    } catch (err) {
      alert(`Error: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleMode(customMode) {
    setUseCustomMeta(customMode);
    if (!customMode) {
      setSaving(true);
      try {
        const updated = await apiFetch(`/api/customers/${customer.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ useCustomMeta: false }),
        });
        onCustomerUpdated(updated);
        setStatusMsg('Switched to Base 8 Automated Mode.');
        if (onRefreshMeta) onRefreshMeta();
        setTimeout(() => setStatusMsg(''), 3000);
      } finally {
        setSaving(false);
      }
    }
  }

  if (!customer) return null;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Top Bar with Mode Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-emerald-600" />
          <h3 className="text-sm font-bold text-slate-950">Meta API &amp; Pixel</h3>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              !useCustomMeta
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
            }`}
          >
            {!useCustomMeta ? 'Base 8 Managed' : 'Custom Account'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => handleToggleMode(!useCustomMeta)}
          className={`text-xs font-bold px-3.5 py-1.5 rounded-xl transition-all cursor-pointer shrink-0 shadow-xs ${
            !useCustomMeta
              ? 'bg-slate-900 hover:bg-slate-800 text-white'
              : 'border border-slate-300 hover:bg-slate-100 text-slate-700 bg-white'
          }`}
        >
          {!useCustomMeta ? 'Connect My Own Meta Account' : 'Switch to Base 8 Managed'}
        </button>
      </div>

      {statusMsg && (
        <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* 2-Column Split: Form on Left, Guide on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-3.5"
        >
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
            <span className="text-xs font-bold text-slate-900">
              {!useCustomMeta ? 'Base 8 Delivery Pipeline' : 'Your Custom Meta Credentials'}
            </span>
            <span className="text-[10px] font-medium text-slate-400 flex items-center gap-1">
              {!useCustomMeta ? <Lock className="w-3 h-3 text-emerald-600" /> : <KeyRound className="w-3 h-3 text-indigo-600" />}
              {!useCustomMeta ? 'Keys Protected' : 'Custom Input'}
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">Meta Ad Account ID</label>
                {!useCustomMeta && (
                  <span className="text-[10px] text-slate-400">Locked by Base 8</span>
                )}
              </div>
              <input
                type="text"
                disabled={!useCustomMeta}
                placeholder={!useCustomMeta ? 'act_•••••••••••• (Base 8 Verified Engine)' : 'act_1234567890'}
                value={!useCustomMeta ? 'act_•••••••••••• (Base 8 Verified Engine)' : metaAdAccountId}
                onChange={(e) => setMetaAdAccountId(e.target.value)}
                className={`w-full text-xs px-3.5 py-2 rounded-xl border font-mono transition-all ${
                  !useCustomMeta
                    ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed select-none'
                    : 'bg-white text-slate-900 border-slate-300 focus:border-indigo-600 focus:outline-none'
                }`}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">Meta Pixel / Dataset ID</label>
                {!useCustomMeta && (
                  <span className="text-[10px] text-slate-400">Locked by Base 8</span>
                )}
              </div>
              <input
                type="text"
                disabled={!useCustomMeta}
                placeholder={!useCustomMeta ? '1605•••••••••••• (Base 8 Master Pixel)' : 'e.g. 1605458181623597'}
                value={!useCustomMeta ? '1605•••••••••••• (Base 8 Master Pixel)' : metaPixelId}
                onChange={(e) => setMetaPixelId(e.target.value)}
                className={`w-full text-xs px-3.5 py-2 rounded-xl border font-mono transition-all ${
                  !useCustomMeta
                    ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed select-none'
                    : 'bg-white text-slate-900 border-slate-300 focus:border-indigo-600 focus:outline-none'
                }`}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">System User Access Token</label>
                {!useCustomMeta && (
                  <span className="text-[10px] text-slate-400">Protected</span>
                )}
              </div>
              <input
                type="password"
                disabled={!useCustomMeta}
                placeholder={
                  !useCustomMeta
                    ? '••••••••••••••••••••••••••••••••'
                    : customer.hasMetaToken
                    ? '•••••••••••••••••••• (leave blank to keep existing)'
                    : 'EAA...'
                }
                value={!useCustomMeta ? '••••••••••••••••••••••••••••••••' : metaAccessToken}
                onChange={(e) => setMetaAccessToken(e.target.value)}
                className={`w-full text-xs px-3.5 py-2 rounded-xl border font-mono transition-all ${
                  !useCustomMeta
                    ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed select-none'
                    : 'bg-white text-slate-900 border-slate-300 focus:border-indigo-600 focus:outline-none'
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Monthly Target Ad Spend (GHS ₵)
              </label>
              <input
                type="number"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                className="w-full max-w-xs text-xs px-3.5 py-2 rounded-xl border border-slate-200 font-mono focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              {!useCustomMeta
                ? 'Base 8 manages ad delivery & Pixel tracking automatically.'
                : 'Ads will route through your custom Meta account.'}
            </span>

            {!useCustomMeta ? (
              <button
                type="button"
                onClick={() => handleToggleMode(true)}
                className="text-xs font-bold px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white shadow-xs cursor-pointer transition-colors"
              >
                Connect My Own Keys
              </button>
            ) : (
              <button
                type="submit"
                disabled={saving || !metaAdAccountId.trim()}
                className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white shadow-xs cursor-pointer transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Keys'}</span>
              </button>
            )}
          </div>
        </form>

        {/* Right Column: How to Get Your Keys (Clean & Simple) */}
        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100 text-xs font-bold text-slate-900">
            <Shield className="w-4 h-4 text-emerald-600" />
            <span>How to Get Your Meta Keys</span>
          </div>

          <div className="space-y-2.5 text-xs">
            {/* Step 1 */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-slate-950 text-white text-[9px] flex items-center justify-center font-bold">1</span>
                  Ad Account ID
                </span>
                <a
                  href="https://adsmanager.facebook.com"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] text-indigo-600 font-semibold hover:underline inline-flex items-center gap-0.5"
                >
                  <span>Ads Manager</span>
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] text-slate-500 pl-5 leading-normal">
                Open Ads Manager and copy your account number starting with <code className="bg-slate-200 px-1 py-0.2 rounded font-mono text-[10px] font-bold">act_...</code> from the top-left menu.
              </p>
            </div>

            {/* Step 2 */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-slate-950 text-white text-[9px] flex items-center justify-center font-bold">2</span>
                  Meta Pixel ID
                </span>
                <a
                  href="https://business.facebook.com/events_manager2"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] text-indigo-600 font-semibold hover:underline inline-flex items-center gap-0.5"
                >
                  <span>Events Manager</span>
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] text-slate-500 pl-5 leading-normal">
                Open Events Manager, click Data Sources, and copy your 15-digit Pixel/Dataset ID.
              </p>
            </div>

            {/* Step 3 */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-slate-950 text-white text-[9px] flex items-center justify-center font-bold">3</span>
                  Access Token
                </span>
                <a
                  href="https://business.facebook.com/settings/system-users"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] text-indigo-600 font-semibold hover:underline inline-flex items-center gap-0.5"
                >
                  <span>System Users</span>
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] text-slate-500 pl-5 leading-normal">
                In Business Settings → System Users, generate a token with <code className="bg-slate-200 px-1 py-0.2 rounded font-mono text-[10px]">ads_management</code> &amp; <code className="bg-slate-200 px-1 py-0.2 rounded font-mono text-[10px]">ads_read</code>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
