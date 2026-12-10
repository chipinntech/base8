import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, Loader2, MessageCircle } from 'lucide-react';
import { apiFetch } from '../api';

/**
 * One-time setup for WhatsApp chat ads: the seller's Facebook Page, shared with Base 8, with their
 * WhatsApp Business number linked to it. "Check my Page" asks Meta and says exactly what is missing.
 */
export default function WhatsAppAdsSetup({ customer, onCustomerUpdated, compact = false }) {
  const saved = customer?.whatsappAds || null;
  const [pageLink, setPageLink] = useState(customer?.brandedPageId || '');
  const [partnerId, setPartnerId] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(saved);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(!saved?.ready);

  useEffect(() => {
    apiFetch('/api/meta/partner-info')
      .then((d) => setPartnerId(String(d?.businessManagerId || '')))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setResult(customer?.whatsappAds || null);
  }, [customer?.whatsappAds]);

  const check = async () => {
    setChecking(true);
    setError('');
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/meta/whatsapp-check`, {
        method: 'POST',
        body: JSON.stringify({ pageLink }),
      });
      setResult(res.whatsappAds);
      if (res.customer) onCustomerUpdated?.(res.customer);
      if (res.whatsappAds?.ready) setOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(partnerId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // the ID is on screen to copy by hand
    }
  };

  const steps = result?.steps || {};
  const mark = (state) =>
    state === true ? (
      <span className="h-6 w-6 shrink-0 rounded-full bg-emerald-600 text-white flex items-center justify-center" aria-label="Done">
        <Check className="h-3.5 w-3.5" />
      </span>
    ) : (
      <span className={`h-6 w-6 shrink-0 rounded-full border-2 ${state === false && result ? 'border-amber-400' : 'border-slate-300'}`} aria-label="Not done yet" />
    );

  const number = result?.whatsappNumber ? `+${result.whatsappNumber}` : '';

  if (result?.ready && !open) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-950">WhatsApp chat ads are ready</div>
            <div className="text-xs text-slate-600 mt-0.5 truncate">
              {result.pageName}
              {number ? ` · chats go to ${number}` : ''}
            </div>
            {result.unconfirmed && <p className="text-[11px] text-slate-500 mt-1">{result.reason}</p>}
          </div>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="h-9 px-3 shrink-0 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer">
          Change
        </button>
      </div>
    );
  }

  return (
    <div className={`rounded-2xl border border-slate-200 bg-white ${compact ? 'p-4' : 'p-5'} space-y-4`}>
      <div className="flex items-start gap-3">
        <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
          <MessageCircle className="h-4.5 w-4.5" />
        </div>
        <div>
          <h4 className="text-sm font-bold text-slate-950">Set up WhatsApp chat ads</h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Once, about 5 minutes. Your ad then opens a WhatsApp chat with you, and Meta shows it to people who are likely to message.
          </p>
        </div>
      </div>

      <ol className="space-y-3">
        <li className="flex gap-3">
          {mark(steps.page)}
          <div className="flex-1 min-w-0 space-y-2">
            <div className="text-xs font-bold text-slate-900">Your Facebook Page</div>
            <input
              aria-label="Facebook Page link"
              value={pageLink}
              onChange={(e) => setPageLink(e.target.value)}
              placeholder="facebook.com/yourshop"
              className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono focus:outline-none focus:border-slate-400"
            />
            <p className="text-[11px] text-slate-500">The Page your customers know. No Page yet? Create one free on Facebook first.</p>
          </div>
        </li>

        <li className="flex gap-3">
          {mark(steps.access)}
          <div className="flex-1 min-w-0 space-y-2">
            <div className="text-xs font-bold text-slate-900">Let Base 8 run ads with your Page</div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              In Meta Business Settings, open <strong>Partners</strong> → <strong>Add</strong> → <strong>Give a partner access to your assets</strong>, paste
              Base 8&apos;s ID, then under <strong>Pages</strong> pick your Page and turn on <strong>Create ads</strong>. You never share your password.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="text-xs font-mono font-bold bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1.5 select-all">{partnerId || '…'}</code>
              <button
                type="button"
                onClick={copyId}
                disabled={!partnerId}
                className="h-8 px-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy ID'}
              </button>
              <a
                href="https://business.facebook.com/settings/partners"
                target="_blank"
                rel="noreferrer"
                className="h-8 px-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                Open Business Settings <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </li>

        <li className="flex gap-3">
          {mark(steps.whatsapp)}
          <div className="flex-1 min-w-0 space-y-1">
            <div className="text-xs font-bold text-slate-900">Link your WhatsApp number to the Page</div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              On Facebook, open your Page → <strong>Settings</strong> → <strong>Linked accounts</strong> → <strong>WhatsApp</strong>, enter your WhatsApp
              Business number and the code you receive. Or in the WhatsApp Business app: <strong>Settings</strong> → <strong>Business tools</strong> →{' '}
              <strong>Facebook &amp; Instagram</strong>.
            </p>
            <p className="text-[11px] text-slate-500">Chats from your ads go to this number.</p>
          </div>
        </li>
      </ol>

      {result && !result.ready && result.reason && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-slate-800">{result.reason}</div>
      )}
      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={check}
          disabled={checking || !pageLink.trim()}
          className="h-10 px-5 inline-flex items-center gap-2 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
        >
          {checking && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {checking ? 'Checking with Meta...' : 'Check my Page'}
        </button>
        {result?.ready && (
          <button type="button" onClick={() => setOpen(false)} className="h-10 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
            Done
          </button>
        )}
      </div>
    </div>
  );
}
