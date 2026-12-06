import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, PhoneCall } from 'lucide-react';
import { apiFetch } from '../api';
import { captureAttribution, getAttribution } from '../utils/attribution';
import { injectMetaPixel } from './PublicFunnel';
import LeadQuestions, { missingRequired } from './LeadQuestions';

/**
 * The lead form link (/form/<store>): name, phone and the store's own questions. Sellers share it
 * in ads, their bio and WhatsApp status. Each answer lands in their Leads tab.
 */
// ?embed=1: the form sits inside another website (an iframe). No page background, and it tells the
// page around it how tall it is, so there's no scrollbar inside the frame.
const EMBED = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('embed') === '1';

export default function PublicLeadForm({ slug }) {
  const rootRef = useRef(null);
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [answers, setAnswers] = useState({});
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    captureAttribution(slug);
    apiFetch(`/api/funnels/${encodeURIComponent(slug)}/form`)
      .then((res) => {
        setForm(res);
        document.title = `${res.title} · ${res.storeName}`;
        if (res.metaPixelId) injectMetaPixel(res.metaPixelId);
      })
      .catch((err) => setLoadError(err.message || 'This form is not open right now.'));
  }, [slug]);

  // Embedded: send our height to the page around us whenever it changes
  useEffect(() => {
    if (!EMBED || window.parent === window || !rootRef.current) return undefined;
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    const send = () =>
      window.parent.postMessage({ base8Form: slug, height: Math.ceil(rootRef.current.getBoundingClientRect().height) }, '*');
    const ro = new ResizeObserver(send);
    ro.observe(rootRef.current);
    send();
    return () => ro.disconnect();
  }, [slug, form, loadError]);

  const accent = form?.primaryColor || '#0F172A';

  const submit = async (e) => {
    e.preventDefault();
    const missing = missingRequired(form.questions, answers);
    if (missing) {
      setError(`Please answer: ${missing.label}`);
      return;
    }
    if (!consent) {
      setError('Tick the box so they can call or text you.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch(`/api/funnels/${encodeURIComponent(slug)}/form`, {
        method: 'POST',
        body: JSON.stringify({ name, phone, answers, consent: true, attribution: getAttribution(slug) }),
      });
      if (window.fbq && res.eventId) window.fbq('track', 'CompleteRegistration', {}, { eventID: res.eventId });
      setDone(true);
      if (!EMBED) window.scrollTo(0, 0);
    } catch (err) {
      setError(err.message || 'Could not send. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <div ref={rootRef} className={EMBED ? "p-6" : "min-h-screen bg-slate-50 flex items-center justify-center p-6"}>
        <div className="text-center">
          <div className="text-sm font-bold text-slate-900">Form not available</div>
          <div className="mt-1 text-xs text-slate-500">{loadError}</div>
        </div>
      </div>
    );
  }
  if (!form) {
    return <div ref={rootRef} className={EMBED ? "h-40" : "min-h-screen bg-slate-50"} />;
  }

  return (
    <div ref={rootRef} className={EMBED ? "p-1" : "min-h-screen bg-slate-50 px-4 py-6 sm:py-12"}>
      <div className="mx-auto w-full max-w-md">
        <div className={`flex items-center gap-2.5 mb-4 ${EMBED ? "hidden" : ""}`}>
          {form.logoUrl ? (
            <img src={form.logoUrl} alt="" className="h-9 w-9 rounded-xl object-cover" />
          ) : (
            <div className="h-9 w-9 rounded-xl flex items-center justify-center text-white text-sm font-black" style={{ background: accent }}>
              {String(form.storeName || 'S').slice(0, 1).toUpperCase()}
            </div>
          )}
          <span className="text-sm font-bold text-slate-900">{form.storeName}</span>
        </div>

        <div className={`bg-white rounded-3xl border border-slate-200 overflow-hidden ${EMBED ? "" : "shadow-sm"}`}>
          {done ? (
            <div className="p-6 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-600" />
              <h1 className="text-lg font-extrabold text-slate-900">Thank you, {name.split(' ')[0]}</h1>
              <p className="text-sm text-slate-600">{form.storeName} will call you soon on the number you gave.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="p-5 sm:p-6 space-y-4">
              <div>
                <h1 className="text-lg font-extrabold text-slate-900 leading-snug">{form.title}</h1>
                <p className="mt-1 text-sm text-slate-600">{form.intro}</p>
              </div>
              <div>
                <label htmlFor="lf-name" className="block text-[11px] font-semibold text-slate-700 mb-1">Your name</label>
                <input
                  id="lf-name"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kwame Mensah"
                  className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-500"
                />
              </div>
              <div>
                <label htmlFor="lf-phone" className="block text-[11px] font-semibold text-slate-700 mb-1">Phone number</label>
                <input
                  id="lf-phone"
                  required
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 0241234567"
                  className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-mono focus:outline-none focus:border-slate-500"
                />
              </div>
              <LeadQuestions
                questions={form.questions}
                answers={answers}
                accent={accent}
                onChange={(id, v) => setAnswers((a) => ({ ...a, [id]: v }))}
              />
              <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ accentColor: accent }}
                />
                <span>{form.storeName} can call or text me about this.</span>
              </label>
              {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-full text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                style={{ background: accent }}
              >
                <PhoneCall className="h-4 w-4" />
                {submitting ? 'Sending...' : 'Call me back'}
              </button>
            </form>
          )}
        </div>
        <p className={`text-center text-[11px] text-slate-400 ${EMBED ? "mt-2 mb-1" : "mt-4"}`}>Powered by Base 8</p>
      </div>
    </div>
  );
}
