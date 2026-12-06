import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Code2,
  Download,
  MessageCircle,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, formatGhs } from '../api';
import { offerShort } from '../utils/leadOffer';
import LeadCaptureCard from './LeadCaptureCard';

// Pipeline stages, in order. The server keeps the same list (backend/index.js: LEAD_STAGES).
const STAGES = [
  { id: 'new', label: 'New', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  { id: 'contacted', label: 'Contacted', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  { id: 'qualified', label: 'Qualified', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  { id: 'visit', label: 'Visit booked', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  { id: 'offer', label: 'Offer made', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  { id: 'won', label: 'Won', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { id: 'lost', label: 'Lost', cls: 'bg-white text-slate-400 border-slate-200' },
];
// The open steps, short enough to sit in one row; Won and Lost are their own buttons
const OPEN_STAGES = STAGES.filter((s) => !['won', 'lost'].includes(s.id)).map((s) => ({
  ...s,
  short: { visit: 'Visit', offer: 'Offer' }[s.id] || s.label,
}));
const STAGE = Object.fromEntries(STAGES.map((s) => [s.id, s]));
const CLOSED = new Set(['won', 'lost']);
const MANUAL_SOURCES = ['Phone call', 'WhatsApp', 'Walk-in', 'Referral', 'Facebook or Instagram', 'Event', 'Other'];

function localPhone(p) {
  const d = String(p || '');
  return d.startsWith('233') && d.length === 12 ? `0${d.slice(3)}` : d;
}

function prettyPhone(p) {
  const d = localPhone(p);
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : d;
}

function timeAgo(iso) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function dayStart(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Whole days from today to `iso` (negative when it is in the past). */
function daysFromToday(iso) {
  return Math.round((dayStart(new Date(iso)) - dayStart()) / 86400000);
}

function followUpLabel(iso) {
  const days = daysFromToday(iso);
  if (days < 0) return { text: `Overdue ${-days}d`, cls: 'text-rose-600' };
  if (days === 0) return { text: 'Today', cls: 'text-amber-700' };
  if (days === 1) return { text: 'Tomorrow', cls: 'text-slate-600' };
  return {
    text: new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
    cls: 'text-slate-600',
  };
}

function isDue(lead) {
  return !CLOSED.has(lead.stage) && lead.nextAt && daysFromToday(lead.nextAt) <= 0;
}

/** yyyy-mm-dd for a date input, `days` from today. */
function dateInputValue(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Follow-ups are saved for 9am on the chosen day (Ghana time is UTC). */
function dateToIso(value) {
  return value ? `${value}T09:00:00.000Z` : null;
}

function smsParts(text) {
  const n = String(text || '').length;
  if (n === 0) return 0;
  return n <= 160 ? 1 : Math.ceil(n / 153);
}

function StagePill({ stage }) {
  const s = STAGE[stage] || STAGE.new;
  return <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${s.cls}`}>{s.label}</span>;
}

// Small figure card, like the dashboard's Ad spend and Link clicks cards
function MiniStat({ label, value, note }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-2xs min-w-0">
      <span className="text-[11px] font-semibold text-slate-500 truncate block">{label}</span>
      <p className="text-base sm:text-xl font-black text-slate-950 mt-1 font-mono tabular-nums truncate">{value}</p>
      {note && <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 truncate">{note}</p>}
    </div>
  );
}

// Same look as the dashboard's Total sales and Total orders cards
function StatCard({ label, value, note, icon: Icon, iconCls = 'bg-slate-100 text-slate-700', valueCls = 'text-slate-950' }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">{label}</span>
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${iconCls}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <p className={`text-2xl sm:text-3xl font-black mt-2 font-mono tabular-nums tracking-tight ${valueCls}`}>{value}</p>
      {note && <p className="text-xs text-slate-500 mt-2.5">{note}</p>}
    </div>
  );
}

const inputCls =
  'w-full text-sm px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-400';
const labelCls = 'block text-[11px] font-medium text-slate-500 mb-1';

/**
 * A panel: slides in from the right on computers (full height), up from the bottom on phones.
 * `header` stays fixed under the title (actions, tabs); only the body scrolls.
 */
function Sheet({ title, header, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-slate-900/40 backdrop-blur-xs">
      <div className="absolute inset-0" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="panel-in relative flex w-full flex-col max-h-[92vh] sm:max-h-none sm:h-full sm:max-w-[460px] rounded-t-3xl sm:rounded-none sm:rounded-l-2xl bg-white shadow-2xl"
      >
        <div className="shrink-0 border-b border-slate-100">
          <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
            <div className="min-w-0">{title}</div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {header && <div className="px-5 pb-3 space-y-3">{header}</div>}
        </div>
        <div className="thin-scrollbar flex-1 overflow-y-auto px-5 py-4 pb-8 space-y-4">{children}</div>
      </div>
    </div>
  );
}

// One block inside a panel: a small title row and its content, always the same shape
function Block({ icon: Icon, title, meta, children }) {
  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 min-h-5">
        <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider inline-flex items-center gap-1.5">
          {Icon && <Icon className="h-3.5 w-3.5" />}
          {title}
        </h4>
        {meta}
      </div>
      {children}
    </section>
  );
}

const QUICK_DAYS = [
  ['Today', 0],
  ['Tomorrow', 1],
  ['In 3 days', 3],
  ['Next week', 7],
];

/** Quick day buttons; a date box only when they want another day. */
function FollowUpPicker({ value, onChange }) {
  const quickValues = QUICK_DAYS.map(([, days]) => dateInputValue(days));
  const [showDate, setShowDate] = useState(() => Boolean(value) && !quickValues.includes(value));
  const chip = (active) =>
    `h-9 px-3 rounded-full border text-xs font-semibold cursor-pointer ${
      active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:border-slate-400'
    }`;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {QUICK_DAYS.map(([label, days]) => {
          const v = dateInputValue(days);
          return (
            <button
              key={label}
              type="button"
              onClick={() => {
                setShowDate(false);
                onChange(v);
              }}
              className={chip(!showDate && value === v)}
            >
              {label}
            </button>
          );
        })}
        <button type="button" onClick={() => setShowDate(true)} className={chip(showDate)}>
          Other day
        </button>
      </div>
      {showDate && (
        <input
          type="date"
          aria-label="Follow-up date"
          value={value}
          min={dateInputValue(0)}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputCls} max-w-[200px]`}
        />
      )}
    </div>
  );
}

// ─── Add a lead by hand: four things, the rest under "More details" ──────────────────
function AddLeadSheet({ customerId, defaultValueGhs, onClose, onAdded }) {
  const [form, setForm] = useState({
    phone: '',
    name: '',
    interest: '',
    nextDate: dateInputValue(1),
    source: 'Phone call',
    area: '',
    valueGhs: '',
    stage: 'new',
    note: '',
  });
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await apiFetch(`/api/customers/${customerId}/leads`, {
        method: 'POST',
        body: JSON.stringify({
          phone: form.phone,
          name: form.name,
          interest: form.interest,
          source: form.source,
          area: form.area,
          // Left empty: the server uses the store's usual deal value
          ...(form.valueGhs !== '' ? { valueGhs: Number(form.valueGhs) } : {}),
          stage: form.stage,
          nextAt: CLOSED.has(form.stage) ? null : dateToIso(form.nextDate),
          note: form.note,
        }),
      });
      onAdded(res.lead);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <Sheet title={<h3 className="text-sm font-bold text-slate-900">Add a lead</h3>} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label htmlFor="add-phone" className={labelCls}>Phone</label>
          <input id="add-phone" required autoFocus type="tel" inputMode="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="024 123 4567" className={`${inputCls} font-mono`} />
        </div>
        <div>
          <label htmlFor="add-name" className={labelCls}>Name</label>
          <input id="add-name" required value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Mr Mensah" className={inputCls} />
        </div>
        <div>
          <label htmlFor="add-interest" className={labelCls}>What they need</label>
          <input id="add-interest" value={form.interest} onChange={(e) => set('interest', e.target.value)} placeholder="e.g. 6 rooms, Tanoso" className={inputCls} />
        </div>
        {!CLOSED.has(form.stage) && (
          <div>
            <div className={labelCls}>Follow up</div>
            <FollowUpPicker value={form.nextDate} onChange={(v) => set('nextDate', v)} />
          </div>
        )}

        {!more ? (
          <button type="button" onClick={() => setMore(true)} className="h-9 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
            + More details
          </button>
        ) : (
          <div className="space-y-3 rounded-2xl border border-slate-200 p-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="add-source" className={labelCls}>Came from</label>
                <select id="add-source" value={form.source} onChange={(e) => set('source', e.target.value)} className={inputCls}>
                  {MANUAL_SOURCES.map((src) => (
                    <option key={src}>{src}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="add-stage" className={labelCls}>Stage</label>
                <select id="add-stage" value={form.stage} onChange={(e) => set('stage', e.target.value)} className={inputCls}>
                  {STAGES.map((st) => (
                    <option key={st.id} value={st.id}>{st.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="add-area" className={labelCls}>Area</label>
                <input id="add-area" value={form.area} onChange={(e) => set('area', e.target.value)} placeholder="e.g. Ayeduase" className={inputCls} />
              </div>
              <div>
                <label htmlFor="add-value" className={labelCls}>Deal value (₵)</label>
                <input
                  id="add-value"
                  type="number"
                  min="0"
                  inputMode="decimal"
                  value={form.valueGhs}
                  onChange={(e) => set('valueGhs', e.target.value)}
                  placeholder={defaultValueGhs > 0 ? String(defaultValueGhs) : 'e.g. 1500'}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="add-note" className={labelCls}>Note</label>
              <textarea id="add-note" rows={2} value={form.note} onChange={(e) => set('note', e.target.value)} className={inputCls} />
            </div>
          </div>
        )}

        {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}
        <button type="submit" disabled={saving} className="w-full h-11 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-50">
          {saving ? 'Adding...' : 'Add lead'}
        </button>
      </form>
    </Sheet>
  );
}

// ─── One lead: stage, details, follow-up, texts, notes, history ─────────────────────
function LeadSheet({ customerId, storeName, lead, smsPriceGhs, nurtureEnabled, onChange, onDeleted, onClose }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [details, setDetails] = useState(() => ({
    name: lead.name,
    area: lead.area,
    interest: lead.interest,
    valueGhs: lead.valueGhs ? String(lead.valueGhs) : '',
  }));
  const [nextDate, setNextDate] = useState(lead.nextAt ? lead.nextAt.slice(0, 10) : dateInputValue(1));
  const [nextNote, setNextNote] = useState(lead.nextNote || '');
  const [note, setNote] = useState('');
  const [sms, setSms] = useState('');
  const [lostOpen, setLostOpen] = useState(false);
  const [askNext, setAskNext] = useState(false); // right after a stage change: "Follow up when?" 
  const [lostReason, setLostReason] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tab, setTab] = useState('overview');

  const firstName = (lead.name || '').split(' ')[0] || 'there';
  const store = storeName || 'us';
  const templates = [
    ['Checking in', `Hello ${firstName}, this is ${store}. Just checking in on your request. When is a good time to talk?`],
    ['Visit reminder', `Hello ${firstName}, a reminder from ${store}: we are coming for the visit as agreed. Call or reply if the time changes.`],
    ['Offer follow-up', `Hello ${firstName}, ${store} here. Did you get a chance to think about our offer? Happy to answer any questions.`],
  ];

  const detailsChanged =
    details.name !== lead.name ||
    details.area !== lead.area ||
    details.interest !== lead.interest ||
    Number(details.valueGhs || 0) !== Number(lead.valueGhs || 0);

  const patch = async (key, body, after) => {
    setBusy(key);
    setError('');
    try {
      const res = await apiFetch(`/api/customers/${customerId}/leads/${lead.id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      onChange(res.lead);
      after?.(res.lead);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const sendSms = async () => {
    setBusy('sms');
    setError('');
    try {
      const res = await apiFetch(`/api/customers/${customerId}/leads/${lead.id}/sms`, {
        method: 'POST',
        body: JSON.stringify({ message: sms }),
      });
      onChange(res.lead);
      setSms('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    setBusy('delete');
    try {
      await apiFetch(`/api/customers/${customerId}/leads/${lead.id}`, { method: 'DELETE' });
      onDeleted(lead.id);
    } catch (err) {
      setError(err.message);
      setBusy('');
    }
  };

  const parts = smsParts(sms);
  const closed = CLOSED.has(lead.stage);
  const autoOn = Boolean(lead.nurture?.on);
  const showAuto = !closed && !lead.optedOut && (nurtureEnabled || autoOn);
  const noteCount = (lead.activity || []).filter((a) => a.type === 'note').length;
  const actionCls =
    'h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold cursor-pointer';

  return (
    <Sheet
      onClose={onClose}
      title={
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-base font-bold text-slate-950 truncate">{lead.name || prettyPhone(lead.phone)}</h3>
            <StagePill stage={lead.stage} />
          </div>
          <div className="text-[11px] text-slate-500 truncate mt-0.5">
            <span className="font-mono">{prettyPhone(lead.phone)}</span> · {lead.source} · {timeAgo(lead.createdAt)}
          </div>
        </div>
      }
      header={
        <>
          <div className="grid grid-cols-3 gap-2">
            <a href={`tel:${localPhone(lead.phone)}`} className={`${actionCls} border-slate-200 text-slate-800 hover:bg-slate-50`}>
              <Phone className="h-4 w-4" /> Call
            </a>
            <a
              href={`https://wa.me/${lead.phone}`}
              target="_blank"
              rel="noreferrer"
              className={`${actionCls} border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`}
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
            <button type="button" onClick={() => setTab('texts')} className={`${actionCls} border-slate-200 text-slate-800 hover:bg-slate-50`}>
              <MessageSquare className="h-4 w-4" /> Text
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100" role="tablist" aria-label="Lead sections">
            {[
              ['overview', 'Overview'],
              ['texts', 'Texts'],
              ['notes', noteCount ? `Notes · ${noteCount}` : 'Notes'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`h-8 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  tab === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      }
    >
      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      {tab === 'overview' && (
        <>
          {/* Where the deal is */}
          <Block title="Stage" meta={closed && lead.stage === 'won' && lead.wonAt ? <span className="text-[11px] text-emerald-700 font-semibold">Won {timeAgo(lead.wonAt)}</span> : null}>
            <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-100" role="radiogroup" aria-label="Stage">
              {OPEN_STAGES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={lead.stage === s.id}
                  disabled={Boolean(busy)}
                  onClick={() => {
                    if (s.id === lead.stage) return;
                    setLostOpen(false);
                    patch('stage', { stage: s.id }, () => setAskNext(true));
                  }}
                  className={`h-9 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
                    lead.stage === s.id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {s.short}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={Boolean(busy) || lead.stage === 'won'}
                onClick={() => {
                  setLostOpen(false);
                  setAskNext(false);
                  patch('stage', { stage: 'won' });
                }}
                className={`h-9 rounded-full text-xs font-semibold cursor-pointer disabled:cursor-default ${
                  lead.stage === 'won' ? 'bg-emerald-600 text-white' : 'border border-emerald-200 text-emerald-800 hover:bg-emerald-50 disabled:opacity-50'
                }`}
              >
                {lead.stage === 'won' ? 'Won' : 'Mark won'}
              </button>
              <button
                type="button"
                disabled={Boolean(busy) || lead.stage === 'lost'}
                onClick={() => {
                  setAskNext(false);
                  setLostOpen(true);
                }}
                className={`h-9 rounded-full text-xs font-semibold cursor-pointer disabled:cursor-default ${
                  lead.stage === 'lost' ? 'bg-slate-200 text-slate-600' : 'border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50'
                }`}
              >
                {lead.stage === 'lost' ? 'Lost' : 'Mark lost'}
              </button>
            </div>
            {askNext && !closed && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">Moved to {STAGE[lead.stage]?.label}. Follow up when?</span>
                  <button type="button" onClick={() => setAskNext(false)} className="h-8 px-2 text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
                    Not now
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_DAYS.map(([label, days]) => (
                    <button
                      key={label}
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() =>
                        patch('next', { nextAt: dateToIso(dateInputValue(days)), nextNote }, (l) => {
                          setNextDate(l.nextAt.slice(0, 10));
                          setAskNext(false);
                        })
                      }
                      className="h-9 px-3 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-slate-400 cursor-pointer disabled:opacity-50"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {lostOpen && (
              <div className="space-y-2">
                <input
                  aria-label="Why was it lost"
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
                  placeholder="Why? e.g. price, bought elsewhere (optional)"
                  maxLength={120}
                  className={inputCls}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => patch('stage', { stage: 'lost', lostReason }, () => setLostOpen(false))}
                    className="h-9 px-4 rounded-full bg-slate-950 text-white text-xs font-semibold cursor-pointer"
                  >
                    Mark lost
                  </button>
                  <button type="button" onClick={() => setLostOpen(false)} className="h-9 px-3 text-xs font-semibold text-slate-500 cursor-pointer">
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </Block>

          {/* When to get back to them */}
          {!closed && (
            <Block
              icon={CalendarClock}
              title="Next follow-up"
              meta={lead.nextAt ? <span className={`text-[11px] font-semibold ${followUpLabel(lead.nextAt).cls}`}>{followUpLabel(lead.nextAt).text}</span> : null}
            >
              <FollowUpPicker value={nextDate} onChange={setNextDate} />
              <input
                aria-label="What to do"
                value={nextNote}
                onChange={(e) => setNextNote(e.target.value)}
                placeholder="What to do, e.g. confirm visit time"
                maxLength={120}
                className={inputCls}
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(busy) || !nextDate}
                  onClick={() => patch('next', { nextAt: dateToIso(nextDate), nextNote })}
                  className="h-9 px-4 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busy === 'next' ? 'Saving...' : lead.nextAt ? 'Update follow-up' : 'Set follow-up'}
                </button>
                {lead.nextAt && (
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => patch('next', { nextAt: null }, () => setNextNote(''))}
                    className="h-9 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Mark done
                  </button>
                )}
              </div>
            </Block>
          )}

          {/* Who they are and what they want */}
          <Block title="About them">
            {lead.answers?.length > 0 && (
              <dl className="rounded-xl bg-slate-50 divide-y divide-slate-200/70">
                {lead.answers.map((a) => (
                  <div key={a.question} className="flex items-start justify-between gap-3 px-3 py-2 text-xs">
                    <dt className="text-slate-500">{a.question}</dt>
                    <dd className="font-semibold text-slate-900 text-right">{a.answer}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="lead-name" className={labelCls}>Name</label>
                <input id="lead-name" value={details.name} onChange={(e) => setDetails((d) => ({ ...d, name: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label htmlFor="lead-area" className={labelCls}>Area</label>
                <input id="lead-area" value={details.area} onChange={(e) => setDetails((d) => ({ ...d, area: e.target.value }))} placeholder="e.g. Tanoso" className={inputCls} />
              </div>
              <div className="col-span-2">
                <label htmlFor="lead-interest" className={labelCls}>What they need</label>
                <textarea id="lead-interest" rows={2} value={details.interest} onChange={(e) => setDetails((d) => ({ ...d, interest: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label htmlFor="lead-value" className={labelCls}>Deal value (₵)</label>
                <input id="lead-value" type="number" min="0" inputMode="decimal" value={details.valueGhs} onChange={(e) => setDetails((d) => ({ ...d, valueGhs: e.target.value }))} className={`${inputCls} tabular-nums`} />
              </div>
              <div className="flex items-end">
                {detailsChanged && (
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => patch('details', { ...details, valueGhs: details.valueGhs === '' ? 0 : Number(details.valueGhs) })}
                    className="h-9 w-full rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busy === 'details' ? 'Saving...' : 'Save changes'}
                  </button>
                )}
              </div>
            </div>
            {lead.code && (
              <div className="text-[11px] text-slate-500">
                Store code <span className="font-mono font-bold text-slate-800">{lead.code}</span> for {offerShort(lead.offer)}:{' '}
                {lead.status === 'waiting' ? 'not used yet' : lead.status === 'ordered' ? 'ordered' : 'expired'}
              </div>
            )}
          </Block>
        </>
      )}

      {tab === 'texts' && (
        <>
          {showAuto && (
            <Block
              title="Automatic texts"
              meta={
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => patch('nurture', { nurture: !autoOn })}
                  className={`h-8 px-3.5 rounded-full text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                    autoOn ? 'border border-slate-200 text-slate-700 hover:bg-slate-50' : 'bg-slate-950 text-white hover:bg-slate-800'
                  }`}
                >
                  {autoOn ? 'Stop' : 'Start'}
                </button>
              }
            >
              {autoOn ? (
                <div className="space-y-1.5">
                  <div className="flex gap-1" aria-hidden="true">
                    {Array.from({ length: lead.nurture.total || 0 }).map((_, i) => (
                      <span key={i} className={`h-1.5 flex-1 rounded-full ${i < lead.nurture.sent ? 'bg-slate-900' : 'bg-slate-200'}`} />
                    ))}
                  </div>
                  <p className="text-xs text-slate-600">
                    {lead.nurture.nextAt
                      ? `${lead.nurture.sent} of ${lead.nurture.total} sent · next ${followUpLabel(lead.nurture.nextAt).text.toLowerCase()}`
                      : `All ${lead.nurture.total} sent`}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Off for this person.</p>
              )}
            </Block>
          )}

          <Block icon={MessageSquare} title="Send a text">
            {lead.optedOut ? (
              <p className="text-xs text-slate-500">They stopped texts from your store. Call or WhatsApp them instead.</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {templates.map(([label, text]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setSms(text)}
                      className="h-8 px-3 rounded-full border border-slate-200 text-[11px] font-semibold text-slate-600 hover:border-slate-400 cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <textarea aria-label="Message" rows={4} maxLength={459} value={sms} onChange={(e) => setSms(e.target.value)} placeholder="Write a message" className={inputCls} />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {sms.length}/459 · {parts || 0} SMS · {formatGhs(parts * Number(smsPriceGhs || 0.05))}
                  </span>
                  <button
                    type="button"
                    disabled={Boolean(busy) || !sms.trim()}
                    onClick={sendSms}
                    className="h-9 px-4 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busy === 'sms' ? 'Sending...' : 'Send text'}
                  </button>
                </div>
              </>
            )}
          </Block>

          {lead.messagesSent > 0 && (
            <p className="text-[11px] text-slate-400 text-center">Sent texts show under Notes, with everything else that happened.</p>
          )}
        </>
      )}

      {tab === 'notes' && (
        <>
          <Block title="Add a note">
            <div className="flex gap-2">
              <input
                aria-label="Note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && note.trim()) patch('note', { note }, () => setNote(''));
                }}
                placeholder="e.g. Landlord wants to talk to his wife first"
                maxLength={500}
                className={`${inputCls} flex-1`}
              />
              <button
                type="button"
                disabled={Boolean(busy) || !note.trim()}
                onClick={() => patch('note', { note }, () => setNote(''))}
                className="h-10 px-4 rounded-xl bg-slate-950 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-40"
              >
                Add
              </button>
            </div>
          </Block>

          <Block title="History">
            {(lead.activity || []).length === 0 ? (
              <p className="text-xs text-slate-500">Nothing yet.</p>
            ) : (
              <ol className="relative space-y-3 before:absolute before:left-[3px] before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
                {(lead.activity || []).map((a) => (
                  <li key={a.id} className="relative flex gap-3 text-xs">
                    <span
                      className={`relative mt-1.5 h-[7px] w-[7px] shrink-0 rounded-full ring-2 ring-white ${
                        a.type === 'note' ? 'bg-slate-900' : a.type === 'sms' ? 'bg-sky-500' : a.type === 'stage' || a.type === 'ordered' ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-slate-800 whitespace-pre-wrap break-words">{a.type === 'sms' ? `Text sent: ${a.text}` : a.text}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{timeAgo(a.at)}</div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Block>

          <div className="pt-1 text-center">
            <button
              type="button"
              disabled={busy === 'delete'}
              onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}
              className={`inline-flex items-center gap-1.5 h-9 text-xs font-semibold cursor-pointer ${confirmDelete ? 'text-rose-700' : 'text-slate-400 hover:text-rose-600'}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {confirmDelete ? 'Tap again to delete this lead for good' : 'Delete lead'}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

// The usual deal value: set once, new leads start with it
function DefaultValueCard({ customerId, value, onSaved }) {
  const [draft, setDraft] = useState(value > 0 ? String(value) : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const changed = Number(draft || 0) !== Number(value || 0);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await apiFetch(`/api/customers/${customerId}/growth-settings`, {
        method: 'PATCH',
        body: JSON.stringify({ leadDefaultValueGhs: Number(draft || 0) }),
      });
      onSaved(res.leadCapture);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
      <div>
        <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Usual deal value</span>
        <p className="text-xs text-slate-500 mt-1">
          What one sale is usually worth, e.g. ₵1,500 for a meter. Every new lead starts with it, so you only change it when a deal is bigger or smaller.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₵</span>
          <input
            type="number"
            min="0"
            inputMode="decimal"
            aria-label="Usual deal value in cedis"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setSaved(false);
            }}
            placeholder="1500"
            className={`${inputCls} w-36 pl-7 tabular-nums`}
          />
        </div>
        {changed && (
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="h-9 px-4 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        )}
        {!changed && saved && <span className="text-xs font-semibold text-emerald-700">Saved</span>}
      </div>
      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}
    </div>
  );
}

function Switch({ on, onClick, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`relative shrink-0 w-[51px] h-[31px] rounded-full transition-colors cursor-pointer disabled:opacity-60 ${on ? 'bg-emerald-500' : 'bg-slate-300'}`}
    >
      <span className={`absolute top-[2px] left-[2px] w-[27px] h-[27px] rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
    </button>
  );
}

const SUGGESTED_QUESTIONS = [
  { label: 'Which area are you in?', type: 'text' },
  { label: 'What do you need?', type: 'text' },
  { label: 'When do you want it?', type: 'choice', options: 'This week, This month, Just checking' },
];

function formDraft(form) {
  return {
    title: form?.title || '',
    intro: form?.intro || '',
    questions: (form?.questions || []).map((q) => ({ ...q, options: (q.options || []).join(', ') })),
  };
}

// The code a seller pastes into their own website (WordPress, Wix, Squarespace, plain HTML).
// The frame grows to fit the form; if the site strips the script, the frame still works at a fixed height.
function embedCode(origin, slug, title) {
  const id = `base8-form-${slug}`;
  const safeTitle = String(title || 'Contact form').replace(/"/g, '&quot;');
  return [
    `<iframe id="${id}" src="${origin}/form/${slug}?embed=1" title="${safeTitle}" loading="lazy"`,
    `  style="width:100%;max-width:480px;height:640px;border:0;display:block;margin:0 auto"></iframe>`,
    `<script>`,
    `window.addEventListener("message",function(e){if(e.origin==="${origin}"&&e.data&&e.data.base8Form==="${slug}"){document.getElementById("${id}").style.height=e.data.height+"px"}});`,
    `</script>`,
  ].join('\n');
}

function EmbedCard({ slug, title }) {
  const [copied, setCopied] = useState(false);
  const [preview, setPreview] = useState(false);
  const [height, setHeight] = useState(560);
  const origin = window.location.origin;
  const code = embedCode(origin, slug, title);

  // The preview frame tells us its height the same way it will on their site
  useEffect(() => {
    if (!preview) return undefined;
    const onMsg = (e) => {
      if (e.origin === origin && e.data?.base8Form === slug) setHeight(e.data.height);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [preview, origin, slug]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked: the code is on screen to copy by hand
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
      <div>
        <span className="text-xs font-bold text-slate-700 uppercase tracking-wider inline-flex items-center gap-1.5">
          <Code2 className="h-3.5 w-3.5" /> Put it on your website
        </span>
        <p className="text-xs text-slate-500 mt-1">
          Copy this code and paste it where you want the form. In WordPress use a "Custom HTML" block, in Wix an "Embed code" box.
        </p>
      </div>
      <pre className="thin-scrollbar max-h-36 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-200 font-mono whitespace-pre-wrap break-all">
        {code}
      </pre>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={copy} className="h-10 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
          {copied ? 'Copied' : 'Copy code'}
        </button>
        <button
          type="button"
          onClick={() => setPreview((p) => !p)}
          aria-expanded={preview}
          className="h-10 rounded-full border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
        >
          {preview ? 'Hide preview' : 'See how it looks'}
        </button>
      </div>
      {preview && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
          <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2">On your website</div>
          <iframe
            title="Form preview"
            src={`${origin}/form/${slug}?embed=1`}
            style={{ height }}
            className="block w-full max-w-[480px] mx-auto border-0"
          />
        </div>
      )}
    </div>
  );
}

// ─── Form: the questions asked on the form link and in the store pop-up ──────────────
function FormBuilder({ customerId, slug, form, onSaved }) {
  const [draft, setDraft] = useState(() => formDraft(form));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const changed = JSON.stringify(draft) !== JSON.stringify(formDraft(form));
  const link = `${window.location.origin}/form/${slug}`;

  const save = async (patch) => {
    setSaving(true);
    setError('');
    try {
      const res = await apiFetch(`/api/customers/${customerId}/lead-form`, { method: 'PATCH', body: JSON.stringify(patch) });
      onSaved(res.form);
      if (patch.questions) setDraft(formDraft(res.form));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const saveDraft = () =>
    save({
      title: draft.title,
      intro: draft.intro,
      questions: draft.questions.map((q) => ({
        id: q.id,
        label: q.label,
        type: q.type,
        required: q.required,
        options: q.type === 'choice' ? q.options.split(',').map((o) => o.trim()).filter(Boolean) : [],
      })),
    });

  const setQ = (i, patch) => setDraft((d) => ({ ...d, questions: d.questions.map((q, k) => (k === i ? { ...q, ...patch } : q)) }));
  const moveQ = (i, dir) =>
    setDraft((d) => {
      const qs = [...d.questions];
      const j = i + dir;
      if (j < 0 || j >= qs.length) return d;
      [qs[i], qs[j]] = [qs[j], qs[i]];
      return { ...d, questions: qs };
    });
  const addQ = (q = { label: '', type: 'text', options: '' }) =>
    setDraft((d) => ({
      ...d,
      questions: [...d.questions, { id: `q${Date.now().toString(36)}`, required: false, options: '', ...q }],
    }));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked: the link is on screen to copy by hand
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Form link</span>
            <p className="text-xs text-slate-500 mt-1">
              Share it in your ads, bio and WhatsApp status. People fill it in and land in your Leads.
            </p>
          </div>
          <Switch on={form.enabled} disabled={saving} label="Form link on or off" onClick={() => save({ enabled: !form.enabled })} />
        </div>
        {form.enabled ? (
          <>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs font-mono text-slate-800 break-all">{link}</div>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" onClick={copy} className="h-10 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                {copied ? 'Copied' : 'Copy link'}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`${draft.title || form.title}: ${link}`)}`}
                target="_blank"
                rel="noreferrer"
                className="h-10 inline-flex items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold"
              >
                WhatsApp
              </a>
              <a href={link} target="_blank" rel="noreferrer" className="h-10 inline-flex items-center justify-center rounded-full border border-slate-200 text-slate-700 text-xs font-semibold">
                Open
              </a>
            </div>
          </>
        ) : (
          <p className="text-[11px] text-slate-500">Off. Turn it on to get your link.</p>
        )}
      </div>

      {form.enabled && <EmbedCard slug={slug} title={form.title} />}

      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">What the form says</span>
        <div>
          <label htmlFor="form-title" className={labelCls}>Heading</label>
          <input id="form-title" maxLength={80} value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} placeholder="e.g. Book a free house check" className={inputCls} />
        </div>
        <div>
          <label htmlFor="form-intro" className={labelCls}>One line under it</label>
          <input id="form-intro" maxLength={300} value={draft.intro} onChange={(e) => setDraft((d) => ({ ...d, intro: e.target.value }))} placeholder="e.g. We come, check your house and tell you what you need. Free." className={inputCls} />
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-medium text-slate-500">Questions (name and phone are always asked)</div>
          {draft.questions.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-200 p-3 text-center text-[11px] text-slate-500">
              No extra questions. Add one or two, not more: short forms get filled.
            </div>
          )}
          {draft.questions.map((q, i) => (
            <div key={q.id} className="rounded-xl border border-slate-200 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-400 tabular-nums w-4">{i + 1}</span>
                <input
                  aria-label={`Question ${i + 1}`}
                  maxLength={100}
                  value={q.label}
                  onChange={(e) => setQ(i, { label: e.target.value })}
                  placeholder="e.g. How many rooms in the house?"
                  className={`${inputCls} flex-1`}
                />
              </div>
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-lg" role="radiogroup" aria-label={`Answer type for question ${i + 1}`}>
                {[
                  ['text', 'They type'],
                  ['choice', 'They pick one'],
                ].map(([t, label]) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={q.type === t}
                    onClick={() => setQ(i, { type: t })}
                    className={`min-h-8 text-[11px] font-bold rounded-md cursor-pointer ${q.type === t ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {q.type === 'choice' && (
                <input
                  aria-label={`Answers to pick from for question ${i + 1}`}
                  value={q.options}
                  onChange={(e) => setQ(i, { options: e.target.value })}
                  placeholder="Answers, with commas: 1-4 rooms, 5-8 rooms, 9 or more"
                  className={inputCls}
                />
              )}
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer min-h-8">
                  <input type="checkbox" checked={q.required} onChange={(e) => setQ(i, { required: e.target.checked })} className="h-4 w-4" />
                  Must answer
                </label>
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => moveQ(i, -1)} className="h-8 w-8 rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer">↑</button>
                  <button type="button" aria-label="Move down" disabled={i === draft.questions.length - 1} onClick={() => moveQ(i, 1)} className="h-8 w-8 rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer">↓</button>
                  <button
                    type="button"
                    aria-label="Remove question"
                    onClick={() => setDraft((d) => ({ ...d, questions: d.questions.filter((_, k) => k !== i) }))}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
          {draft.questions.length < 6 && (
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => addQ()} className="h-9 px-3.5 rounded-full border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer">
                + Add question
              </button>
              {SUGGESTED_QUESTIONS.filter((sq) => !draft.questions.some((q) => q.label === sq.label)).map((sq) => (
                <button
                  key={sq.label}
                  type="button"
                  onClick={() => addQ({ ...sq })}
                  className="h-9 px-3 rounded-full border border-dashed border-slate-300 text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  + {sq.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}
        {changed && (
          <div className="flex items-center gap-2">
            <button type="button" disabled={saving} onClick={saveDraft} className="h-10 px-5 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
              {saving ? 'Saving...' : 'Save form'}
            </button>
            <button type="button" onClick={() => setDraft(formDraft(form))} className="h-10 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
              Cancel
            </button>
          </div>
        )}
        <p className="text-[11px] text-slate-500">The store's call-back pop-up asks these same questions.</p>
      </div>
    </div>
  );
}

// ─── Automatic follow-up texts ───────────────────────────────────────────────────────
// Texts sent on set days: follow-up texts for new leads, and thank-you and referral texts after a sale
const STEP_CARDS = {
  nurture: {
    endpoint: 'lead-nurture',
    key: 'nurture',
    title: 'Automatic follow-up texts',
    intro: 'New leads from the pop-up and form get these texts on these days, until you mark them Won or Lost. You can stop them for one person in their lead.',
    after: 'after they ask',
    max: 4,
    maxDay: 60,
    vars: '',
  },
  afterSale: {
    endpoint: 'after-sale',
    key: 'afterSale',
    title: 'After a sale',
    intro: 'When an order is marked Delivered & Paid, or you mark a lead Won, the buyer gets these texts. Use them to say thank you and ask for referrals. Only sales from when you turn this on.',
    after: 'after they buy',
    max: 3,
    maxDay: 90,
    vars: ' {link} becomes your form link (or your store if the form is off), so friends can ask for a call back.',
  },
};

function NurtureCard({ customerId, nurture, smsPriceGhs, onSaved, kind = 'nurture' }) {
  const cfg = STEP_CARDS[kind];
  const toDraft = (n) => (n?.steps || []).map((st) => ({ day: String(st.day), text: st.text }));
  const [draft, setDraft] = useState(() => toDraft(nurture));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const changed = JSON.stringify(draft) !== JSON.stringify(toDraft(nurture));

  const save = async (patch) => {
    setSaving(true);
    setError('');
    try {
      const res = await apiFetch(`/api/customers/${customerId}/${cfg.endpoint}`, { method: 'PATCH', body: JSON.stringify(patch) });
      onSaved(res[cfg.key]);
      if (patch.steps) setDraft(toDraft(res[cfg.key]));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };
  const setStep = (i, patch) => setDraft((d) => d.map((st, k) => (k === i ? { ...st, ...patch } : st)));

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">{cfg.title}</span>
          <p className="text-xs text-slate-500 mt-1">{cfg.intro}</p>
        </div>
        <Switch on={nurture.enabled} disabled={saving} label={`${cfg.title} on or off`} onClick={() => save({ enabled: !nurture.enabled })} />
      </div>

      <div className="space-y-2">
        {draft.map((st, i) => (
          <div key={i} className="rounded-xl border border-slate-200 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                Day
                <input
                  type="number"
                  min="0"
                  max={cfg.maxDay}
                  inputMode="numeric"
                  aria-label={`Day for text ${i + 1}`}
                  value={st.day}
                  onChange={(e) => setStep(i, { day: e.target.value })}
                  className="w-14 text-sm px-2 py-1.5 rounded-lg border border-slate-200 bg-white tabular-nums text-center focus:outline-none focus:border-slate-400"
                />
                <span className="font-normal text-slate-400">{cfg.after}</span>
              </label>
              {draft.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove text ${i + 1}`}
                  onClick={() => setDraft((d) => d.filter((_, k) => k !== i))}
                  className="h-8 w-8 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <textarea
              rows={3}
              maxLength={300}
              aria-label={`Text ${i + 1}`}
              value={st.text}
              onChange={(e) => setStep(i, { text: e.target.value })}
              className={inputCls}
            />
          </div>
        ))}
        {draft.length < cfg.max && (
          <button
            type="button"
            onClick={() => setDraft((d) => [...d, { day: String(Number(d[d.length - 1]?.day || 0) + 3), text: 'Hello {name}, {store} here. ' }])}
            className="h-9 px-3.5 rounded-full border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            + Add a text
          </button>
        )}
      </div>
      <p className="text-[11px] text-slate-500">
        {'{name}'} becomes their first name, {'{store}'} your store name and {'{phone}'} your number.{cfg.vars} Each text ends with a stop link and costs about {formatGhs(Number(smsPriceGhs || 0.05) * 2)}.
      </p>
      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}
      {changed && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => save({ steps: draft.map((st) => ({ day: Number(st.day), text: st.text })) })}
            className="h-10 px-5 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save texts'}
          </button>
          <button type="button" onClick={() => setDraft(toDraft(nurture))} className="h-10 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

function LeadRow({ lead, onOpen }) {
  const follow = lead.nextAt && !CLOSED.has(lead.stage) ? followUpLabel(lead.nextAt) : null;
  const detail = [lead.interest, lead.area].filter(Boolean).join(' · ') || lead.source;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-slate-50 cursor-pointer"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-semibold text-slate-900 truncate">{lead.name || prettyPhone(lead.phone)}</span>
          {lead.valueGhs > 0 && <span className="text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">{formatGhs(lead.valueGhs)}</span>}
        </div>
        <div className="text-[11px] text-slate-500 truncate">{detail}</div>
        <div className="mt-0.5 text-[11px] truncate">
          {follow ? (
            <span className={`font-semibold ${follow.cls}`}>
              {follow.text}
              {lead.nextNote ? `: ${lead.nextNote}` : ''}
            </span>
          ) : (
            <span className="text-slate-400">
              {CLOSED.has(lead.stage) ? `Updated ${timeAgo(lead.updatedAt)}` : `No follow-up set · ${timeAgo(lead.createdAt)}`}
            </span>
          )}
        </div>
      </div>
      <StagePill stage={lead.stage} />
      <ChevronRight className="h-4 w-4 text-slate-300 shrink-0" />
    </button>
  );
}

// ─── Text a group: one message to a stage of leads or a group of customers ───────────
const GROUP_TEMPLATES = {
  leads: [
    ['Still interested?', 'Hello {name}, {store} here. Are you still interested? Call us on {phone} and we will sort you out this week.'],
    ['This week only', 'Hello {name}, {store} here. This week only we are giving a special price. Call {phone} to book before Friday.'],
    ['Book a visit', 'Hello {name}, {store} here. We have free slots this week to come and check your place. Call {phone} to pick a day.'],
  ],
  customers: [
    ['Ask for referrals', 'Hello {name}, thank you for buying from {store}. Know someone who needs one? Send them this link: {link}'],
    ['New stock', 'Hello {name}, {store} here. New stock just arrived. Call {phone} or visit us before it runs out.'],
    ['Thank you', 'Hello {name}, {store} here. Thank you for being our customer. Call {phone} anytime you need help.'],
  ],
};

function GroupTextSheet({ customerId, group, onClose, onSent }) {
  const [info, setInfo] = useState(null);
  const [audience, setAudience] = useState(group === 'customers' ? 'customers_all' : 'leads_open');
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch(`/api/customers/${customerId}/group-text`)
      .then(setInfo)
      .catch((err) => setError(err.message));
  }, [customerId]);

  // Price it as they type: who gets it, how many SMS, what it costs, what the first person sees
  useEffect(() => {
    setConfirm(false);
    if (message.trim().length < 10) {
      setPreview(null);
      return undefined;
    }
    const t = setTimeout(() => {
      apiFetch(`/api/customers/${customerId}/group-text`, {
        method: 'POST',
        body: JSON.stringify({ audience, message, preview: true }),
      })
        .then((res) => {
          setPreview(res);
          setError('');
        })
        .catch((err) => setError(err.message));
    }, 350);
    return () => clearTimeout(t);
  }, [customerId, audience, message]);

  const send = async () => {
    setSending(true);
    setError('');
    try {
      const res = await apiFetch(`/api/customers/${customerId}/group-text`, {
        method: 'POST',
        body: JSON.stringify({ audience, message }),
      });
      setSent(res);
      onSent?.(res);
    } catch (err) {
      setError(err.message);
      setConfirm(false);
    } finally {
      setSending(false);
    }
  };

  const options = (info?.audiences || []).filter((a) => a.group === group);
  const tooShort = message.trim().length < 10;
  const lowBalance = preview && preview.costGhs > Number(preview.walletBalance || 0);

  return (
    <Sheet
      onClose={onClose}
      title={
        <div>
          <h3 className="text-base font-bold text-slate-950">{group === 'customers' ? 'Text your customers' : 'Text a group of leads'}</h3>
          <div className="text-[11px] text-slate-500 mt-0.5">One message, sent by SMS to everyone in the group</div>
        </div>
      }
    >
      {sent ? (
        <div className="text-center py-8 space-y-3">
          <CheckCircle2 className="h-12 w-12 mx-auto text-emerald-600" />
          <div className="text-base font-bold text-slate-950">
            Sent to {sent.people} {sent.people === 1 ? 'person' : 'people'}
          </div>
          <p className="text-xs text-slate-500">
            {formatGhs(sent.costGhs)} from your wallet. It shows in each lead&apos;s history.
          </p>
          <button type="button" onClick={onClose} className="h-10 px-6 rounded-full bg-slate-950 text-white text-xs font-semibold cursor-pointer">
            Done
          </button>
        </div>
      ) : (
        <>
          <Block title="Who gets it">
            {!info ? (
              <p className="text-xs text-slate-500">{error || 'Loading...'}</p>
            ) : (
              <div className="space-y-1" role="radiogroup" aria-label="Who gets it">
                {options.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={audience === a.id}
                    onClick={() => setAudience(a.id)}
                    className={`w-full min-h-10 px-3 rounded-xl border flex items-center justify-between gap-2 text-left text-xs cursor-pointer ${
                      audience === a.id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <span className="font-semibold">{a.label}</span>
                    <span className={`tabular-nums ${audience === a.id ? 'text-white/80' : 'text-slate-400'}`}>
                      {a.count} {a.count === 1 ? 'person' : 'people'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Block>

          <Block icon={MessageSquare} title="Message">
            <div className="flex flex-wrap gap-1.5">
              {GROUP_TEMPLATES[group].map(([label, text]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setMessage(text)}
                  className="h-8 px-3 rounded-full border border-slate-200 text-[11px] font-semibold text-slate-600 hover:border-slate-400 cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
            <textarea
              aria-label="Message"
              rows={4}
              maxLength={300}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your message, or pick one above"
              className={inputCls}
            />
            <p className="text-[11px] text-slate-500">
              {'{name}'} becomes each person&apos;s first name. {'{phone}'} is your number, {'{link}'} your form or store link. A stop link is added at the end.
            </p>
          </Block>

          {preview && !tooShort && (
            <Block title="Before you send">
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-800 whitespace-pre-wrap break-words">{preview.sample}</div>
              <dl className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-slate-200 p-2">
                  <dt className="text-[10px] text-slate-500">People</dt>
                  <dd className="text-sm font-black font-mono tabular-nums text-slate-950">{preview.people}</dd>
                </div>
                <div className="rounded-xl border border-slate-200 p-2">
                  <dt className="text-[10px] text-slate-500">SMS</dt>
                  <dd className="text-sm font-black font-mono tabular-nums text-slate-950">{preview.sms}</dd>
                </div>
                <div className="rounded-xl border border-slate-200 p-2">
                  <dt className="text-[10px] text-slate-500">Cost</dt>
                  <dd className="text-sm font-black font-mono tabular-nums text-slate-950">{formatGhs(preview.costGhs)}</dd>
                </div>
              </dl>
              {(preview.stopped > 0 || preview.recent > 0) && (
                <p className="text-[11px] text-slate-500">
                  Left out:{' '}
                  {[
                    preview.stopped > 0 && `${preview.stopped} who stopped texts`,
                    preview.recent > 0 && `${preview.recent} who already got a group text today`,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  .
                </p>
              )}
              <p className={`text-[11px] ${lowBalance ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>
                Wallet: {formatGhs(preview.walletBalance)}
                {lowBalance ? '. Top up before sending.' : ''}
              </p>
            </Block>
          )}

          {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

          <div className="space-y-2">
            {!confirm ? (
              <button
                type="button"
                disabled={tooShort || !preview || preview.people === 0 || lowBalance}
                onClick={() => setConfirm(true)}
                className="w-full h-11 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default"
              >
                {preview && !tooShort ? `Send to ${preview.people} ${preview.people === 1 ? 'person' : 'people'}` : 'Send'}
              </button>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3 space-y-2">
                <p className="text-xs font-semibold text-slate-800">
                  Send this to {preview.people} {preview.people === 1 ? 'person' : 'people'} for {formatGhs(preview.costGhs)}? Texts can&apos;t be taken back.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setConfirm(false)} className="h-10 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer">
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={send}
                    className="h-10 rounded-full bg-slate-950 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {sending ? 'Sending...' : 'Yes, send'}
                  </button>
                </div>
              </div>
            )}
            <p className="text-[11px] text-slate-400 text-center">Each person gets at most one group text a day. Texts go out between 7am and 9pm.</p>
          </div>

          {info?.history?.length > 0 && (
            <Block title="Sent before">
              <ul className="space-y-2">
                {info.history.slice(0, 5).map((h) => (
                  <li key={h.id} className="text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">{h.label}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">{timeAgo(h.sentAt)}</span>
                    </div>
                    <div className="text-slate-500 truncate">
                      {h.people} people · {formatGhs(h.costGhs)} · {h.message}
                    </div>
                  </li>
                ))}
              </ul>
            </Block>
          )}
        </>
      )}
    </Sheet>
  );
}

// ─── Customers: everyone who has bought (store orders and leads marked Won) ───────────
function downloadCsv(buyers, storeName) {
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [
    ['Name', 'Phone', 'Area', 'Orders', 'Total bought (GHS)', 'Last bought', 'First bought', 'Came from'],
    ...buyers.map((b) => [
      b.name,
      b.phone ? localPhone(b.phone) : '',
      b.area,
      b.orders,
      b.spentGhs.toFixed(2),
      b.lastItems,
      b.firstAt ? b.firstAt.slice(0, 10) : '',
      b.from,
    ]),
  ];
  const blob = new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(storeName || 'store').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-customers.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function CustomerRow({ buyer, onOpenLead }) {
  const iconBtn = 'h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-full border';
  const main = (
    <>
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-sm font-semibold text-slate-900 truncate">{buyer.name || prettyPhone(buyer.phone) || 'No name'}</span>
        {buyer.orders > 1 && (
          <span className="shrink-0 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            Came back
          </span>
        )}
      </div>
      <div className="text-[11px] text-slate-500 truncate">
        <span className="font-semibold text-slate-700 tabular-nums">{formatGhs(buyer.spentGhs)}</span>
        {' · '}
        {buyer.orders} order{buyer.orders === 1 ? '' : 's'}
        {buyer.lastItems ? ` · ${buyer.lastItems}` : ''}
      </div>
      <div className="text-[11px] text-slate-400 truncate">
        Last bought {timeAgo(buyer.lastAt)}
        {buyer.area ? ` · ${buyer.area}` : ''}
      </div>
    </>
  );
  return (
    <div className="px-4 py-3 flex items-center gap-2">
      {buyer.leadId ? (
        <button type="button" onClick={() => onOpenLead(buyer.leadId)} className="min-w-0 flex-1 text-left cursor-pointer" title="Open their lead: notes and history">
          {main}
        </button>
      ) : (
        <div className="min-w-0 flex-1">{main}</div>
      )}
      {buyer.phone && (
        <>
          <a href={`tel:${localPhone(buyer.phone)}`} aria-label={`Call ${buyer.name || 'customer'}`} className={`${iconBtn} border-slate-200 text-slate-700 hover:bg-slate-50`}>
            <Phone className="h-4 w-4" />
          </a>
          <a
            href={`https://wa.me/${buyer.phone}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`WhatsApp ${buyer.name || 'customer'}`}
            className={`${iconBtn} border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100`}
          >
            <MessageCircle className="h-4 w-4" />
          </a>
        </>
      )}
    </div>
  );
}

function CustomersPanel({ customerId, storeName, onOpenLead }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [sort, setSort] = useState('recent');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    apiFetch(`/api/customers/${customerId}/buyers`)
      .then((res) => !cancelled && setData(res))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  const shown = useMemo(() => {
    let list = data?.buyers || [];
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    if (q) {
      list = list.filter(
        (b) =>
          `${b.name} ${b.area} ${b.lastItems}`.toLowerCase().includes(q) ||
          (digits.length >= 3 && b.phone && (b.phone.includes(digits) || localPhone(b.phone).includes(digits)))
      );
    }
    if (sort === 'top') list = [...list].sort((a, b) => b.spentGhs - a.spentGhs);
    if (sort === 'repeat') list = list.filter((b) => b.orders > 1);
    return list;
  }, [data, sort, query]);

  if (!data) {
    return <div className="bg-white rounded-2xl border border-slate-200/90 p-5 text-xs text-slate-500">{error || 'Loading customers...'}</div>;
  }
  const s = data.summary;

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="col-span-2 sm:col-span-1">
          <StatCard label="Customers" value={s.count} icon={Users} note={`${s.newThisMonth} new in the last 30 days`} />
        </div>
        <MiniStat label="Came back" value={s.repeat} note={s.count ? `${Math.round((s.repeat / s.count) * 100)}% bought again` : 'Bought more than once'} />
        <MiniStat label="Total bought" value={formatGhs(s.spentGhs)} note={s.count ? `${formatGhs(s.spentGhs / s.count)} each on average` : 'From all customers'} />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-3 border-b border-slate-100 space-y-2.5">
          <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded-lg" role="tablist" aria-label="Sort customers">
            {[
              ['recent', 'Recent'],
              ['top', 'Top buyers'],
              ['repeat', 'Came back'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={sort === id}
                onClick={() => setSort(id)}
                className={`min-h-9 px-1 text-[11px] sm:text-xs font-bold rounded-md transition-all cursor-pointer ${
                  sort === id ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, phone, item"
                aria-label="Search customers"
                className={`${inputCls} pl-9`}
              />
            </div>
            <button
              type="button"
              disabled={!data.buyers.length}
              onClick={() => downloadCsv(data.buyers, storeName)}
              className="h-10 px-3.5 shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">Download</span>
            </button>
          </div>
        </div>

        {shown.length === 0 ? (
          <div className="p-8 text-center">
            <Users className="w-6 h-6 text-slate-300 mx-auto" />
            <div className="mt-2 text-sm font-semibold text-slate-800">
              {data.buyers.length === 0 ? 'No customers yet' : sort === 'repeat' ? 'Nobody has come back yet' : 'No one matches'}
            </div>
            <div className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
              {data.buyers.length === 0
                ? 'People show up here after their first order, or when you mark a lead as Won.'
                : sort === 'repeat'
                  ? 'Text your customers a thank-you or a new offer to bring them back.'
                  : 'Try another search.'}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {shown.map((b) => (
              <CustomerRow key={b.phone || b.name} buyer={b} onOpenLead={onOpenLead} />
            ))}
          </div>
        )}
      </div>
      <p className="text-[11px] text-slate-500 px-1">
        From your store orders and the leads you marked Won. Cancelled orders are left out.
      </p>
    </>
  );
}

/**
 * Leads page: every lead from the store (codes and call-back requests) and the ones added by hand,
 * moved through stages from New to Won, with follow-up dates, texts, notes and history.
 */
export default function LeadsView({ customer }) {
  const [view, setView] = useState('pipeline'); // 'pipeline' | 'capture' (offers) | 'form'
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState(null); // null until leads load, then 'due' or 'open'
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState('');
  const [adding, setAdding] = useState(false);
  const [texting, setTexting] = useState(''); // '' | 'leads' | 'customers'
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!customer?.id) return undefined;
    let cancelled = false;
    if (reloadKey === 0) {
      setInfo(null);
      setFilter(null);
    }
    apiFetch(`/api/customers/${customer.id}/leads`)
      .then((res) => !cancelled && setInfo(res))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [customer?.id, reloadKey]);

  const leads = useMemo(() => info?.leads || [], [info]);
  const counts = useMemo(() => {
    const c = { due: 0, open: 0, all: leads.length };
    for (const s of STAGES) c[s.id] = 0;
    for (const l of leads) {
      c[l.stage] = (c[l.stage] || 0) + 1;
      if (!CLOSED.has(l.stage)) c.open += 1;
      if (isDue(l)) c.due += 1;
    }
    return c;
  }, [leads]);

  const activeFilter = filter || (counts.due > 0 ? 'due' : 'open');

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    let list = leads.filter((l) => {
      if (activeFilter === 'due') return isDue(l);
      if (activeFilter === 'open') return !CLOSED.has(l.stage);
      if (activeFilter === 'all') return true;
      return l.stage === activeFilter;
    });
    if (q) {
      list = list.filter(
        (l) =>
          `${l.name} ${l.area} ${l.interest} ${l.source}`.toLowerCase().includes(q) ||
          (digits.length >= 3 && (l.phone.includes(digits) || localPhone(l.phone).includes(digits)))
      );
    }
    if (activeFilter === 'due' || activeFilter === 'open') {
      // Soonest follow-up first; leads with no date after, newest first
      list = [...list].sort((a, b) => {
        if (a.nextAt && b.nextAt) return new Date(a.nextAt) - new Date(b.nextAt);
        if (a.nextAt) return -1;
        if (b.nextAt) return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
    }
    return list;
  }, [leads, activeFilter, query]);

  const stats = useMemo(() => {
    const since30 = Date.now() - 30 * 86400000;
    const open = leads.filter((l) => !CLOSED.has(l.stage));
    const won30 = leads.filter((l) => l.stage === 'won' && new Date(l.wonAt || l.updatedAt).getTime() >= since30);
    return {
      pipelineValue: open.reduce((s, l) => s + Number(l.valueGhs || 0), 0),
      wonCount: won30.length,
      wonValue: won30.reduce((s, l) => s + Number(l.valueGhs || 0), 0),
    };
  }, [leads]);

  const upsert = (lead) =>
    setInfo((prev) => {
      const rest = prev.leads.filter((l) => l.id !== lead.id);
      const exists = rest.length !== prev.leads.length;
      return { ...prev, leads: exists ? prev.leads.map((l) => (l.id === lead.id ? lead : l)) : [lead, ...rest] };
    });

  const openLead = leads.find((l) => l.id === openId) || null;
  const storeName = customer?.funnel?.storeName || customer?.name || '';

  const filters = [
    { id: 'due', label: 'Today' },
    { id: 'open', label: 'Open' },
    { id: 'won', label: 'Won' },
    { id: 'lost', label: 'Lost' },
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-4 sm:flex w-full sm:w-auto items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
          {[
            ['pipeline', 'Leads'],
            ['capture', 'Offers'],
            ['form', 'Form'],
            ['customers', 'Customers'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold rounded-md transition-all cursor-pointer ${
                view === id ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
              }`}
            >
              {label}
              {id === 'pipeline' && counts.open > 0 && (
                <span className={`text-[10px] px-1.5 rounded-full font-bold ${view === id ? 'bg-white/20' : 'bg-slate-200 text-slate-700'}`}>{counts.open}</span>
              )}
              {id === 'form' && info?.form && (
                <span className={`text-[10px] px-1.5 rounded-full font-bold ${info.form.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                  {info.form.enabled ? 'On' : 'Off'}
                </span>
              )}
            </button>
          ))}
        </div>
        {view === 'pipeline' && (
          <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setTexting('leads')}
              disabled={!info}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full border border-slate-200 text-slate-800 hover:bg-slate-50 text-xs font-semibold cursor-pointer disabled:opacity-50 justify-center"
            >
              <MessageSquare className="h-4 w-4" /> Text a group
            </button>
            <button
              type="button"
              onClick={() => setAdding(true)}
              disabled={!info}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 justify-center"
            >
              <Plus className="h-4 w-4" /> Add lead
            </button>
          </div>
        )}
        {view === 'customers' && (
          <button
            type="button"
            onClick={() => setTexting('customers')}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer w-full sm:w-auto justify-center"
          >
            <MessageSquare className="h-4 w-4" /> Text customers
          </button>
        )}
      </div>

      {view === 'capture' && (
        <div className="max-w-3xl space-y-4">
          {info && (
            <DefaultValueCard
              customerId={customer.id}
              value={Number(info.settings?.defaultValueGhs || 0)}
              onSaved={(settings) => setInfo((prev) => ({ ...prev, settings }))}
            />
          )}
          <LeadCaptureCard
            customer={customer}
            compact
            onSettingsChanged={(settings) => setInfo((prev) => (prev ? { ...prev, settings } : prev))}
          />
          {info?.nurture && (
            <NurtureCard
              customerId={customer.id}
              nurture={info.nurture}
              smsPriceGhs={info.smsPriceGhs}
              onSaved={(nurture) => setInfo((prev) => ({ ...prev, nurture }))}
            />
          )}
          {info?.afterSale && (
            <NurtureCard
              kind="afterSale"
              customerId={customer.id}
              nurture={info.afterSale}
              smsPriceGhs={info.smsPriceGhs}
              onSaved={(afterSale) => setInfo((prev) => ({ ...prev, afterSale }))}
            />
          )}
        </div>
      )}

      {view === 'form' && (
        <div className="max-w-3xl">
          {info?.form ? (
            <FormBuilder
              customerId={customer.id}
              slug={customer?.funnel?.slug || ''}
              form={info.form}
              onSaved={(form) => setInfo((prev) => ({ ...prev, form }))}
            />
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 text-xs text-slate-500">{error || 'Loading...'}</div>
          )}
        </div>
      )}

      {view === 'customers' && (
        <CustomersPanel customerId={customer.id} storeName={storeName} onOpenLead={(id) => info && setOpenId(id)} />
      )}

      {view === 'pipeline' && !info && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 text-xs text-slate-500">{error || 'Loading leads...'}</div>
      )}

      {view === 'pipeline' && info && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <StatCard
                label="To call today"
                value={counts.due}
                icon={CalendarClock}
                iconCls={counts.due > 0 ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-700'}
                note={counts.due > 0 ? 'Follow-ups due today or late' : 'Nothing due. Nice work.'}
              />
            </div>
            <MiniStat
              label="Deals in progress"
              value={formatGhs(stats.pipelineValue)}
              note={`${counts.open} open lead${counts.open === 1 ? '' : 's'}`}
            />
            <MiniStat
              label="Won this month"
              value={formatGhs(stats.wonValue)}
              note={`${stats.wonCount} deal${stats.wonCount === 1 ? '' : 's'}`}
            />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-3 border-b border-slate-100 space-y-2.5">
              <div className="grid grid-cols-4 gap-1 p-0.5 bg-slate-100 rounded-lg" role="tablist" aria-label="Filter leads">
                {filters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={activeFilter === f.id}
                    onClick={() => setFilter(f.id)}
                    className={`inline-flex items-center justify-center gap-1 min-h-9 px-1 text-[11px] sm:text-xs font-bold rounded-md transition-all cursor-pointer ${
                      activeFilter === f.id ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                    }`}
                  >
                    <span className="truncate">{f.label}</span>
                    <span
                      className={`text-[10px] px-1.5 rounded-full font-bold tabular-nums ${
                        activeFilter === f.id ? 'bg-white/20' : f.id === 'due' && counts.due > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {counts[f.id] ?? 0}
                    </span>
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, phone, area"
                  aria-label="Search leads"
                  className={`${inputCls} pl-9`}
                />
              </div>
            </div>

            {shown.length === 0 ? (
              <div className="p-8 text-center">
                <Users className="w-6 h-6 text-slate-300 mx-auto" />
                <div className="mt-2 text-sm font-semibold text-slate-800">
                  {leads.length === 0 ? 'No leads yet' : activeFilter === 'due' ? 'Nothing to follow up today' : 'No leads here'}
                </div>
                <div className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                  {leads.length === 0
                    ? 'Add the people who call or message you, or share a form link so people can ask for a call back.'
                    : 'Pick another filter above.'}
                </div>
                {leads.length === 0 && (
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button type="button" onClick={() => setAdding(true)} className="h-9 px-4 rounded-full bg-slate-950 text-white text-xs font-semibold cursor-pointer">
                      Add a lead
                    </button>
                    <button type="button" onClick={() => setView('form')} className="h-9 px-4 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
                      Set up a form
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {shown.map((l) => (
                  <LeadRow key={l.id} lead={l} onOpen={() => setOpenId(l.id)} />
                ))}
              </div>
            )}
          </div>
          <p className="text-[11px] text-slate-500 px-1">
            Each morning you get one text when follow-ups are due or new call-back requests are waiting ({formatGhs(info.smsPriceGhs || 0.05)} from your wallet).
          </p>
        </>
      )}

      {texting && (
        <GroupTextSheet
          customerId={customer.id}
          group={texting}
          onClose={() => setTexting('')}
          onSent={() => setReloadKey((k) => k + 1)}
        />
      )}

      {adding && info && (
        <AddLeadSheet
          customerId={customer.id}
          defaultValueGhs={Number(info.settings?.defaultValueGhs || 0)}
          onClose={() => setAdding(false)}
          onAdded={(lead) => {
            upsert(lead);
            setAdding(false);
            setFilter('open');
            setOpenId(lead.id);
          }}
        />
      )}

      {openLead && (
        <LeadSheet
          key={openLead.id}
          customerId={customer.id}
          storeName={storeName}
          lead={openLead}
          smsPriceGhs={info?.smsPriceGhs}
          nurtureEnabled={Boolean(info?.nurture?.enabled)}
          onChange={upsert}
          onDeleted={(id) => {
            setInfo((prev) => ({ ...prev, leads: prev.leads.filter((l) => l.id !== id) }));
            setOpenId('');
          }}
          onClose={() => setOpenId('')}
        />
      )}
    </div>
  );
}
