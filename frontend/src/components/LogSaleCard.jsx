import { useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { apiFetch, formatGhs } from '../api';

/**
 * Record a sale that came from this ad but was closed outside the store, usually in a WhatsApp
 * chat. It counts toward the ad's orders and sales, so cost per sale and return on ad spend are real.
 */
export default function LogSaleCard({ customer, campaign, onCustomerUpdated }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [item, setItem] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);
  const isChat = campaign?.adType === 'whatsapp_chat';

  const save = async (e) => {
    e.preventDefault();
    const amountGhs = Number(amount);
    if (!(amountGhs > 0)) {
      setError('Enter what the buyer paid.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const updated = await apiFetch(`/api/customers/${customer.id}/orders`, {
        method: 'POST',
        body: JSON.stringify({
          amountGhs,
          campaignId: campaign.id,
          customerPhone: phone.trim() || undefined,
          customerName: phone.trim() ? 'WhatsApp buyer' : undefined,
          items: item.trim() || campaign.name,
          status: 'Delivered',
          location: 'Closed in chat',
        }),
      });
      onCustomerUpdated?.(updated);
      setSaved(amountGhs);
      setAmount('');
      setPhone('');
      setItem('');
      setOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Sold something from this ad?</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isChat
              ? 'Chat ads end in WhatsApp, where Base 8 cannot see the sale. Log it here to see your real cost per sale.'
              : 'Log sales closed by phone or chat, so this ad gets the credit.'}
          </p>
        </div>
        {!open && (
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setSaved(null);
            }}
            className="h-9 px-4 shrink-0 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            Log a sale
          </button>
        )}
      </div>

      {saved !== null && !open && (
        <p className="text-xs text-emerald-700 flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4" /> {formatGhs(saved)} sale added to this ad.
        </p>
      )}

      {open && (
        <form onSubmit={save} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-700 mb-1">Amount paid (₵)</span>
              <input
                type="number"
                inputMode="decimal"
                min="1"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full h-10 text-sm px-3 rounded-xl border border-slate-200 font-mono focus:outline-none focus:border-slate-500"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-700 mb-1">Buyer&apos;s phone (optional)</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="024 123 4567"
                className="w-full h-10 text-sm px-3 rounded-xl border border-slate-200 font-mono focus:outline-none focus:border-slate-500"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-700 mb-1">What they bought (optional)</span>
              <input
                type="text"
                value={item}
                onChange={(e) => setItem(e.target.value)}
                className="w-full h-10 text-sm px-3 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-500"
              />
            </label>
          </div>
          <p className="text-[11px] text-slate-500">With a phone number, the buyer also appears in Leads → Customers.</p>
          {error && <p className="text-xs text-red-700">{error}</p>}
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 inline-flex items-center gap-2 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save sale
            </button>
            <button type="button" onClick={() => setOpen(false)} className="h-10 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
