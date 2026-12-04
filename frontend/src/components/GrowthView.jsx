import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Bot, Megaphone, RefreshCw, Send, Target, TrendingUp } from 'lucide-react';
import { apiFetch, formatGhs } from '../api';

const MODE_INFO = {
  traffic: { label: 'Stage 1 · Learning', tone: 'bg-amber-50 text-amber-800 border-amber-200' },
  leads: { label: 'Stage 2 · Optimising for orders', tone: 'bg-blue-50 text-blue-800 border-blue-200' },
  sales: { label: 'Stage 3 · Optimising for paid sales', tone: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

const VERDICT_TONE = {
  profitable: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  promising: 'bg-blue-50 text-blue-800 border-blue-200',
  learning: 'bg-slate-50 text-slate-700 border-slate-200',
  losing: 'bg-red-50 text-red-700 border-red-200',
  no_target: 'bg-slate-50 text-slate-500 border-slate-200',
};

function Stat({ label, value, hint }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
      <p className="text-[11px] font-semibold text-slate-500">{label}</p>
      <p className="text-xl font-black text-slate-900 font-mono mt-1">{value}</p>
      {hint && <p className="text-[10px] text-slate-400 mt-0.5">{hint}</p>}
    </div>
  );
}

export default function GrowthView({ customer, onCustomerUpdated }) {
  const [perf, setPerf] = useState(null);
  const [audience, setAudience] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [notice, setNotice] = useState('');

  const [productCost, setProductCost] = useState('');
  const [deliveryCost, setDeliveryCost] = useState('');

  const [bcAudience, setBcAudience] = useState('delivered');
  const [bcMessage, setBcMessage] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!customer?.id) return;
    setLoading(true);
    setError('');
    try {
      const [p, a] = await Promise.all([
        apiFetch(`/api/customers/${customer.id}/performance`),
        apiFetch(`/api/customers/${customer.id}/broadcast/audience`),
      ]);
      setPerf(p);
      setAudience(a);
      setProductCost(p.growthSettings.productCostGhs ? String(p.growthSettings.productCostGhs) : '');
      setDeliveryCost(p.growthSettings.deliveryCostGhs ? String(p.growthSettings.deliveryCostGhs) : '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [customer?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const flash = (msg) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3500);
  };

  async function saveSettings(partial) {
    setSavingSettings(true);
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/growth-settings`, {
        method: 'PATCH',
        body: JSON.stringify(partial),
      });
      setPerf((prev) => (prev ? { ...prev, growthSettings: res.growthSettings } : prev));
      if (onCustomerUpdated && res.customer) onCustomerUpdated(res.customer);
      flash('Saved');
    } catch (err) {
      flash(err.message);
    } finally {
      setSavingSettings(false);
    }
  }

  async function sendBroadcast(e) {
    e.preventDefault();
    const count = bcAudience === 'all' ? audience?.all : audience?.delivered;
    const cost = (Number(audience?.smsPriceGhs || 0) * Number(count || 0)).toFixed(2);
    if (!window.confirm(`Send this SMS to ${count} past customers? GH₵ ${cost} will be taken from your wallet.`)) return;
    setSending(true);
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/broadcast`, {
        method: 'POST',
        body: JSON.stringify({ audience: bcAudience, message: bcMessage }),
      });
      if (onCustomerUpdated && res.customer) onCustomerUpdated(res.customer);
      setBcMessage('');
      flash(`Broadcast sending to ${res.broadcast.recipients} customers`);
      load();
    } catch (err) {
      flash(err.message);
    } finally {
      setSending(false);
    }
  }

  if (loading && !perf) {
    return <div className="p-6 text-sm text-slate-500">Loading growth data…</div>;
  }
  if (error && !perf) {
    return (
      <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
        <AlertCircle className="w-4 h-4" /> {error}
      </div>
    );
  }
  if (!perf) return null;

  const { totals, stats, nextOptimization, growthSettings, pixel } = perf;
  const mode = MODE_INFO[nextOptimization.mode] || MODE_INFO.traffic;
  const sellingPrice = Number(customer?.funnel?.priceGhs || 0);
  const breakEven = Math.max(0, sellingPrice - Number(productCost || 0) - Number(deliveryCost || 0));
  const bcCount = bcAudience === 'all' ? audience?.all || 0 : audience?.delivered || 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-600" /> Growth
          </h1>
          <p className="text-xs text-slate-500">What your ads really cost per paid order, and the tools that cut that cost.</p>
        </div>
        <button
          type="button"
          onClick={load}
          className="text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-slate-900 text-white text-xs font-semibold">{notice}</div>
      )}

      {/* Optimisation stage */}
      <div className={`p-4 rounded-2xl border ${mode.tone}`}>
        <p className="text-xs font-black">{mode.label}</p>
        <p className="text-xs mt-1">{nextOptimization.reason}</p>
        <p className="text-[11px] mt-2 opacity-80">
          New campaigns use this stage automatically. Mark orders “Delivered &amp; Paid” in your store’s order list:
          that is what teaches Meta who your real buyers are.
          {!pixel.dedicated && ' Your store does not have its own pixel yet, so campaigns stay in stage 1 until one is connected.'}
        </p>
      </div>

      {/* Honest numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Ad spend" value={formatGhs(totals.spend)} hint="All Base 8 campaigns" />
        <Stat
          label="Cost per delivered order"
          value={totals.costPerDeliveredOrder !== null ? formatGhs(totals.costPerDeliveredOrder) : '—'}
          hint={`${totals.deliveredOrders} delivered from ads`}
        />
        <Stat
          label="Cost per order placed"
          value={totals.costPerOrder !== null ? formatGhs(totals.costPerOrder) : '—'}
          hint={`${totals.placedOrders} placed from ads`}
        />
        <Stat
          label="Delivery rate"
          value={stats.deliveryRate !== null ? `${Math.round(stats.deliveryRate * 100)}%` : '—'}
          hint={stats.deliveryRate !== null ? 'Delivered ÷ (delivered + cancelled)' : 'Shows after 5 completed orders'}
        />
      </div>

      {/* Profit calculator */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3">
        <p className="text-sm font-black text-slate-900 flex items-center gap-2">
          <Target className="w-4 h-4 text-emerald-600" /> Profit calculator
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <span className="block text-[11px] font-semibold text-slate-600 mb-1">Store price (₵)</span>
            <div className="text-sm px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono">{sellingPrice || '—'}</div>
          </div>
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-600 mb-1">Product cost (₵)</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={productCost}
              onChange={(e) => setProductCost(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600 font-mono"
            />
          </label>
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-600 mb-1">Delivery you pay (₵)</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={deliveryCost}
              onChange={(e) => setDeliveryCost(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600 font-mono"
            />
          </label>
          <button
            type="button"
            disabled={savingSettings}
            onClick={() => saveSettings({ productCostGhs: Number(productCost || 0), deliveryCostGhs: Number(deliveryCost || 0) })}
            className="text-xs font-bold px-3 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            Save as default
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50">
            <span className="text-slate-600">Break-even ad cost per delivered order</span>
            <p className="font-mono font-black text-lg text-slate-900">{breakEven > 0 ? formatGhs(breakEven) : '—'}</p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50">
            <span className="text-emerald-800">Healthy target (keeps about 40% of your margin)</span>
            <p className="font-mono font-black text-lg text-emerald-900">{breakEven > 0 ? formatGhs(breakEven * 0.6) : '—'}</p>
          </div>
        </div>
      </div>

      {/* Campaign table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <p className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-emerald-600" /> Campaigns by real results
          </p>
        </div>
        {perf.campaigns.length === 0 ? (
          <p className="p-4 text-xs text-slate-500">No campaigns yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th className="px-4 py-2 font-semibold">Campaign</th>
                  <th className="px-4 py-2 font-semibold">Spend</th>
                  <th className="px-4 py-2 font-semibold">Orders</th>
                  <th className="px-4 py-2 font-semibold">Delivered</th>
                  <th className="px-4 py-2 font-semibold">Cost / delivered</th>
                  <th className="px-4 py-2 font-semibold">Break-even</th>
                  <th className="px-4 py-2 font-semibold">Verdict</th>
                </tr>
              </thead>
              <tbody>
                {perf.campaigns.map((c) => (
                  <tr key={c.id} className="border-t border-slate-100 align-top">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{c.name}</p>
                      <p className="text-[10px] text-slate-500">
                        {c.status} · {MODE_INFO[c.optimizationMode]?.label.split('·')[1]?.trim() || 'Learning'}
                        {c.variants > 1 ? ` · ${c.variants} ad images` : ''}
                      </p>
                      {c.autoActions[0] && (
                        <p className="text-[10px] text-slate-500 mt-1 flex items-start gap-1">
                          <Bot className="w-3 h-3 mt-px shrink-0" /> {c.autoActions[0].detail}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono">{formatGhs(c.spend)}</td>
                    <td className="px-4 py-3 font-mono">{c.placedOrders}</td>
                    <td className="px-4 py-3 font-mono">{c.deliveredOrders}</td>
                    <td className="px-4 py-3 font-mono">{c.costPerDeliveredOrder !== null ? formatGhs(c.costPerDeliveredOrder) : '—'}</td>
                    <td className="px-4 py-3 font-mono">{c.maxCostPerOrderGhs ? formatGhs(c.maxCostPerOrderGhs) : '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block text-[10px] font-bold px-2 py-1 rounded-lg border ${VERDICT_TONE[c.verdict.key]}`}>
                        {c.verdict.label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="px-4 py-3 text-[10px] text-slate-400 border-t border-slate-100">
          Orders count when buyers arrive from a Base 8 ad link to your store. Judge campaigns after 5–7 days: Meta needs time to learn.
        </p>
      </div>

      {/* Automation */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
        <p className="text-sm font-black text-slate-900 flex items-center gap-2">
          <Bot className="w-4 h-4 text-emerald-600" /> Automation
        </p>
        <label className="flex items-start gap-3 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={growthSettings.autoRules}
            disabled={savingSettings}
            onChange={(e) => saveSettings({ autoRules: e.target.checked })}
            className="mt-0.5"
          />
          <span>
            <strong>Protect my budget.</strong> Every hour, switch off ad images that get far fewer clicks than the best one, and
            pause a campaign (with an SMS to you) if orders cost well above your break-even after 48 hours.
          </span>
        </label>
        <div className="flex items-start gap-3 text-xs text-slate-700">
          <input
            id="b8-followup"
            type="checkbox"
            checked={growthSettings.autoFollowUp}
            disabled={savingSettings}
            onChange={(e) => saveSettings({ autoFollowUp: e.target.checked })}
            className="mt-0.5 cursor-pointer"
          />
          <label htmlFor="b8-followup" className="cursor-pointer">
            <strong>Follow up unconfirmed orders.</strong> If you haven’t confirmed an order, the buyer gets one SMS with your
            WhatsApp link (08:00–20:00 only). {formatGhs(perf.smsPriceGhs)} per SMS from your wallet.
          </label>
          <select
            value={growthSettings.followUpDelayMinutes}
            disabled={savingSettings}
            onChange={(e) => saveSettings({ followUpDelayMinutes: Number(e.target.value) })}
            className="ml-auto text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white"
            aria-label="Follow-up delay"
          >
            <option value={30}>after 30 min</option>
            <option value={60}>after 1 hour</option>
            <option value={180}>after 3 hours</option>
            <option value={720}>after 12 hours</option>
          </select>
        </div>
      </div>

      {/* Broadcast */}
      <form onSubmit={sendBroadcast} className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3">
        <div>
          <p className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Send className="w-4 h-4 text-emerald-600" /> Message past customers
          </p>
          <p className="text-[11px] text-slate-500">
            Repeat buyers cost nothing in ads. One broadcast every 24 hours; your store name is added at the start.
          </p>
        </div>
        <div className="flex gap-2">
          {[
            ['delivered', `Paid customers (${audience?.delivered ?? 0})`],
            ['all', `Everyone who ordered (${audience?.all ?? 0})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setBcAudience(key)}
              className={`flex-1 py-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                bcAudience === key ? 'bg-emerald-50 border-emerald-500 text-emerald-800' : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <textarea
          value={bcMessage}
          onChange={(e) => setBcMessage(e.target.value.slice(0, 300))}
          rows={3}
          placeholder="e.g. New stock just landed! 10% off for returning customers this weekend. Order: base8growth.vercel.app/f/your-store"
          className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600"
        />
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>{bcMessage.length}/300 · Cost: {formatGhs(Number(audience?.smsPriceGhs || 0) * bcCount)}</span>
          {audience?.nextAllowedAt && <span>Next broadcast after {new Date(audience.nextAllowedAt).toLocaleString()}</span>}
        </div>
        <button
          type="submit"
          disabled={sending || bcMessage.trim().length < 10 || bcCount === 0 || Boolean(audience?.nextAllowedAt)}
          className="w-full text-sm font-bold py-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
        >
          {sending ? 'Sending…' : `Send to ${bcCount} customers`}
        </button>
      </form>
    </div>
  );
}
