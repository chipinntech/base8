import { useEffect, useState } from 'react';
import { Gift, MessageSquare } from 'lucide-react';
import { apiFetch, formatGhs } from '../api';

const STATUS_LABEL = {
  waiting: { text: 'Code not used yet', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  ordered: { text: 'Ordered', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  expired: { text: 'Code expired', cls: 'bg-slate-100 text-slate-500 border-slate-200' },
};

function formatPhone(p) {
  const d = String(p || '');
  return d.startsWith('233') && d.length === 12 ? `0${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8)}` : d;
}

function timeAgo(iso) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className="mt-0.5 text-lg font-black text-slate-950 tabular-nums">{value}</div>
    </div>
  );
}

/**
 * Lead capture on the dashboard: switch the first-order code on or off, set its value, and see who
 * left a number and who went on to order.
 */
export default function LeadCaptureCard({ customer }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [discountInput, setDiscountInput] = useState('10');

  useEffect(() => {
    if (!customer?.id) return;
    let cancelled = false;
    apiFetch(`/api/customers/${customer.id}/leads`)
      .then((res) => {
        if (cancelled) return;
        setInfo(res);
        setDiscountInput(String(res.settings?.discountGhs ?? 10));
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [customer?.id]);

  const save = async (patch) => {
    setSaving(true);
    setError('');
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/growth-settings`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setInfo((prev) => ({ ...prev, settings: res.leadCapture }));
      setDiscountInput(String(res.leadCapture?.discountGhs ?? discountInput));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!info) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
        <h3 className="text-sm font-bold text-slate-900">Lead capture</h3>
        <p className="mt-1 text-xs text-slate-500">{error || 'Loading...'}</p>
      </div>
    );
  }

  const { settings, summary, leads, smsPriceGhs } = info;
  const enabled = Boolean(settings?.enabled);
  const discountChanged = Number(discountInput) !== Number(settings?.discountGhs);
  const smsCostPerLead = Number((Number(smsPriceGhs || 0.05) * 3).toFixed(2));

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-[#84CC16]/15 text-[#3f6212] flex items-center justify-center">
            <Gift className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">Lead capture</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Visitors not ready to buy leave their number for a first-order code. They get it by text, a reminder on
              day 2 and a last call on day 5.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Lead capture on or off"
          disabled={saving}
          onClick={() => save({ leadCaptureEnabled: !enabled })}
          className={`relative shrink-0 w-[51px] h-[31px] rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
            enabled ? 'bg-emerald-500' : 'bg-slate-300'
          }`}
        >
          <span
            className={`absolute top-[2px] left-[2px] w-[27px] h-[27px] rounded-full bg-white shadow transition-transform ${
              enabled ? 'translate-x-5' : ''
            }`}
          />
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="lead-discount" className="block text-[11px] font-medium text-slate-500 mb-1">
            Code value (₵)
          </label>
          <input
            id="lead-discount"
            type="number"
            min="1"
            max="200"
            inputMode="numeric"
            value={discountInput}
            onChange={(e) => setDiscountInput(e.target.value)}
            className="w-28 text-sm px-3 py-2 rounded-xl border border-slate-200 bg-white tabular-nums focus:outline-none focus:border-slate-400"
          />
        </div>
        {discountChanged && (
          <button
            type="button"
            disabled={saving || !(Number(discountInput) >= 1)}
            onClick={() => save({ leadDiscountGhs: Number(discountInput) })}
            className="h-9 px-4 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            Save
          </button>
        )}
        <p className="text-[11px] text-slate-500 basis-full">
          A code takes at most half off an order and works once. Texts cost about {formatGhs(smsCostPerLead)} per lead
          from your wallet.
        </p>
      </div>

      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Stat label="Leads (7 days)" value={summary.last7d} />
        <Stat label="All leads" value={summary.total} />
        <Stat label="Ordered" value={summary.ordered} />
        <Stat
          label="Lead → order"
          value={summary.conversionRate === null ? '–' : `${Math.round(summary.conversionRate * 100)}%`}
        />
      </div>

      {leads.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 p-4 text-center">
          <MessageSquare className="w-5 h-5 text-slate-400 mx-auto" />
          <div className="mt-1 text-xs font-semibold text-slate-800">No leads yet</div>
          <div className="text-[11px] text-slate-500">
            {enabled
              ? 'People who ask for a code on your store will show here.'
              : 'Turn this on and visitors will see the offer after 15 seconds on your store.'}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {leads.slice(0, 8).map((l) => {
            const badge = STATUS_LABEL[l.status] || STATUS_LABEL.expired;
            return (
              <div key={l.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    {l.name ? `${l.name} · ` : ''}
                    <span className="tabular-nums">{formatPhone(l.phone)}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {l.source} · {timeAgo(l.createdAt)}
                    {l.optedOut ? ' · stopped texts' : ''}
                  </div>
                </div>
                <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${badge.cls}`}>
                  {badge.text}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
