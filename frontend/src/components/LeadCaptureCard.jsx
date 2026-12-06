import { useEffect, useState } from 'react';
import { Gift, MessageSquare, PhoneCall } from 'lucide-react';
import { apiFetch, formatGhs } from '../api';
import { OFFER_TYPES, offerHeadline } from '../utils/leadOffer';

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

function draftFromSettings(settings) {
  return {
    offerType: settings?.offerType || 'amount',
    discountGhs: String(settings?.discountGhs ?? 10),
    discountPercent: String(settings?.discountPercent ?? 10),
    giftText: settings?.giftText || '',
    mode: settings?.mode === 'enquiry' ? 'enquiry' : 'code',
    enquiryTitle: settings?.enquiryTitle || 'Get a free call back',
  };
}

function offerFromDraft(d) {
  if (d.offerType === 'percent') return { type: 'percent', percent: Number(d.discountPercent) || 0 };
  if (d.offerType === 'free_delivery') return { type: 'free_delivery' };
  if (d.offerType === 'gift') return { type: 'gift', gift: d.giftText.trim() || 'gift' };
  return { type: 'amount', amountGhs: Number(d.discountGhs) || 0 };
}

function draftProblem(d) {
  if (d.mode === 'enquiry') return d.enquiryTitle.trim() ? '' : 'Write what the button offers, e.g. "Book a free house check".';
  if (d.offerType === 'amount' && !(Number(d.discountGhs) >= 1 && Number(d.discountGhs) <= 200)) return 'Pick an amount from ₵1 to ₵200.';
  if (d.offerType === 'percent' && !(Number(d.discountPercent) >= 5 && Number(d.discountPercent) <= 50)) return 'Pick from 5% to 50%.';
  if (d.offerType === 'gift' && !d.giftText.trim()) return 'Say what the gift is.';
  return '';
}

// How the offer looks to buyers on the store, so sellers see it before saving
function OfferPreview({ offer }) {
  return (
    <div className="rounded-2xl bg-[#F8F6F4] border border-slate-200/80 p-3">
      <div className="text-[11px] font-medium text-slate-500 mb-2">Buyers see this on your store</div>
      <div className="flex items-center gap-3 rounded-2xl border border-[#E6DCE0] bg-white p-3 shadow-sm">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF0E6] text-[#EA6422]">
          <Gift className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-extrabold leading-snug text-[#1D1417]">{offerHeadline(offer)}</div>
          <div className="text-[11px] text-[#7A6B70]">We text you the code</div>
        </div>
        <span className="elite-gradient shrink-0 rounded-xl px-3 py-2 text-[11px] font-extrabold text-white">Get code</span>
      </div>
    </div>
  );
}

// How the call-back request looks to visitors
function EnquiryPreview({ title }) {
  return (
    <div className="rounded-2xl bg-[#F8F6F4] border border-slate-200/80 p-3">
      <div className="text-[11px] font-medium text-slate-500 mb-2">Visitors see this on your store</div>
      <div className="flex items-center gap-3 rounded-2xl border border-[#E6DCE0] bg-white p-3 shadow-sm">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF0E6] text-[#EA6422]">
          <PhoneCall className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-extrabold leading-snug text-[#1D1417]">{title || 'Get a free call back'}</div>
          <div className="text-[11px] text-[#7A6B70]">Leave your number and we call you</div>
        </div>
        <span className="elite-gradient shrink-0 rounded-xl px-3 py-2 text-[11px] font-extrabold text-white">Call me</span>
      </div>
    </div>
  );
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
export default function LeadCaptureCard({ customer, compact = false, onSettingsChanged }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(() => draftFromSettings(null));

  useEffect(() => {
    if (!customer?.id) return;
    let cancelled = false;
    apiFetch(`/api/customers/${customer.id}/leads`)
      .then((res) => {
        if (cancelled) return;
        setInfo(res);
        setDraft(draftFromSettings(res.settings));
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
      setDraft(draftFromSettings(res.leadCapture));
      onSettingsChanged?.(res.leadCapture);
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
  const saved = draftFromSettings(settings);
  const draftChanged = JSON.stringify(saved) !== JSON.stringify(draft);
  const problem = draftProblem(draft);
  const setField = (field, value) => setDraft((d) => ({ ...d, [field]: value }));
  const saveOffer = () =>
    save(
      draft.mode === 'enquiry'
        ? { leadMode: 'enquiry', leadEnquiryTitle: draft.enquiryTitle }
        : {
            leadMode: 'code',
            leadOfferType: draft.offerType,
            leadDiscountGhs: Number(draft.discountGhs),
            leadDiscountPercent: Number(draft.discountPercent),
            leadGiftText: draft.giftText,
          }
    );
  const smsCostPerLead = Number((Number(smsPriceGhs || 0.05) * 3).toFixed(2));

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-[#84CC16]/15 text-[#3f6212] flex items-center justify-center">
            <Gift className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">Store pop-up</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {saved.mode === 'enquiry'
                ? 'Visitors leave their name and number to get a call back. You get a text right away, and the lead lands in your pipeline.'
                : 'Visitors not ready to buy leave their number for a first-order code. They get it by text, a reminder on day 2 and a last call on day 5.'}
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

      {enabled && (
        <div className="space-y-3">
          <div>
            <div className="text-[11px] font-medium text-slate-500 mb-1.5">What visitors get</div>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100" role="radiogroup" aria-label="What visitors get">
              {[
                ['code', 'A first-order code', 'For quick buys'],
                ['enquiry', 'A call back', 'For high-value items'],
              ].map(([id, label, hint]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={draft.mode === id}
                  onClick={() => setField('mode', id)}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    draft.mode === id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className="block">{label}</span>
                  <span className="block text-[10px] font-medium text-slate-500">{hint}</span>
                </button>
              ))}
            </div>
          </div>

          {draft.mode === 'enquiry' && (
            <>
              <div>
                <label htmlFor="lead-enquiry-title" className="block text-[11px] font-medium text-slate-500 mb-1">What the button offers</label>
                <input
                  id="lead-enquiry-title"
                  type="text"
                  maxLength={60}
                  placeholder="e.g. Book a free house check"
                  value={draft.enquiryTitle}
                  onChange={(e) => setField('enquiryTitle', e.target.value)}
                  className="w-full max-w-sm text-sm px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-400"
                />
              </div>
              <p className="text-[11px] text-slate-500">The pop-up asks for their name and phone, plus the questions you set in the Form tab.</p>
              <EnquiryPreview title={draft.enquiryTitle} />
            </>
          )}

          {draft.mode === 'code' && (
          <>
          <div>
            <div className="text-[11px] font-medium text-slate-500 mb-1.5">Your offer</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100" role="radiogroup" aria-label="Offer type">
              {OFFER_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={draft.offerType === t.id}
                  onClick={() => setField('offerType', t.id)}
                  className={`h-9 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    draft.offerType === t.id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {draft.offerType === 'amount' && (
            <div>
              <label htmlFor="lead-amount" className="block text-[11px] font-medium text-slate-500 mb-1">Amount off (₵)</label>
              <input
                id="lead-amount"
                type="number"
                min="1"
                max="200"
                inputMode="numeric"
                value={draft.discountGhs}
                onChange={(e) => setField('discountGhs', e.target.value)}
                className="w-28 text-sm px-3 py-2 rounded-xl border border-slate-200 bg-white tabular-nums focus:outline-none focus:border-slate-400"
              />
            </div>
          )}
          {draft.offerType === 'percent' && (
            <div>
              <label htmlFor="lead-percent" className="block text-[11px] font-medium text-slate-500 mb-1">Percent off (5 to 50)</label>
              <input
                id="lead-percent"
                type="number"
                min="5"
                max="50"
                inputMode="numeric"
                value={draft.discountPercent}
                onChange={(e) => setField('discountPercent', e.target.value)}
                className="w-28 text-sm px-3 py-2 rounded-xl border border-slate-200 bg-white tabular-nums focus:outline-none focus:border-slate-400"
              />
            </div>
          )}
          {draft.offerType === 'free_delivery' && (
            <p className="text-[11px] text-slate-500">
              The order total stays the same. The order and your SMS alert say the buyer has free delivery, so don't charge them for it.
            </p>
          )}
          {draft.offerType === 'gift' && (
            <div>
              <label htmlFor="lead-gift" className="block text-[11px] font-medium text-slate-500 mb-1">What's the gift?</label>
              <input
                id="lead-gift"
                type="text"
                maxLength={40}
                placeholder="e.g. pair of socks"
                value={draft.giftText}
                onChange={(e) => setField('giftText', e.target.value)}
                className="w-full max-w-xs text-sm px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-400"
              />
            </div>
          )}

          <OfferPreview offer={offerFromDraft(draft)} />
          </>
          )}

          {problem && draftChanged && <p className="text-[11px] font-semibold text-rose-600">{problem}</p>}
          {draftChanged && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving || Boolean(problem)}
                onClick={saveOffer}
                className="h-9 px-4 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setDraft(saved)}
                className="h-9 px-3 rounded-full text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {draft.mode === 'enquiry' ? (
            <p className="text-[11px] text-slate-500">
              Each request costs about {formatGhs(Number(smsPriceGhs || 0.05) * 2)} from your wallet: a text alert to you and a
              thank-you text to them. Follow up from the Pipeline tab.
            </p>
          ) : (
          <p className="text-[11px] text-slate-500">
            Each code works once on a first order, and money off is at most half the order. Codes keep the offer they were
            given if you change it later. Texts cost about {formatGhs(smsCostPerLead)} per lead from your wallet.
          </p>
          )}
        </div>
      )}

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

      {compact ? null : leads.length === 0 ? (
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
