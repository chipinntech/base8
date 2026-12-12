import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Copy,
  Check,
  ExternalLink,
  ImagePlus,
  Loader2,
  Plus,
  Smartphone,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { apiFetch } from '../../api';
import { compressImage } from '../../utils/imageCompressor';
import PageRenderer from './PageRenderer';

// AI page builder: pick a template, then tell the AI what to change in plain words.
// The phone on the left always shows the page as buyers will see it.

const SUGGESTIONS = [
  'Make it look premium: black background, gold buttons',
  'Make the main heading shorter and punchier',
  'Add a section on what to wear it with for church',
  'Add questions about sizes and delivery',
  'Put the order form higher up the page',
];

function TemplatePicker({ templates, products, onCreate, creating }) {
  const [productId, setProductId] = useState(products[0]?.id || '');
  useEffect(() => {
    if (!productId && products[0]) setProductId(products[0].id);
  }, [products, productId]);
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-[16px] font-bold text-slate-900">Make a page for your ad</h3>
        <p className="text-[12px] text-slate-500 mt-0.5">Pick a starting point. Then tell the AI what to change.</p>
      </div>
      {products.length > 0 ? (
        <label className="block">
          <span className="block text-[11px] font-medium text-slate-600 mb-1">Product to sell on this page</span>
          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-[14px] focus:outline-none focus:border-blue-500"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · ₵{Number(p.price || 0).toFixed(0)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="rounded-2xl border border-dashed border-slate-300 p-4 text-[12px] text-slate-600">
          Add a product in <strong>Products</strong> first, so your page can take orders.
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {templates.map((t) => (
          <button
            key={t.id}
            type="button"
            disabled={creating}
            onClick={() => onCreate(t.id, productId)}
            className="text-left rounded-2xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 p-4 transition-colors cursor-pointer disabled:opacity-50"
          >
            <div className="text-[14px] font-semibold text-slate-900">{t.name}</div>
            <div className="text-[12px] text-slate-500 mt-1 leading-snug">{t.hint}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

function ChatBubble({ m }) {
  if (m.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-blue-600 text-white px-3.5 py-2 text-[13px] leading-snug">{m.text}</div>
      </div>
    );
  }
  return (
    <div className="flex gap-2">
      <div className="w-7 h-7 shrink-0 rounded-full bg-slate-900 text-white flex items-center justify-center">
        <Sparkles className="w-3.5 h-3.5" />
      </div>
      <div className={`max-w-[85%] rounded-2xl rounded-bl-md px-3.5 py-2 text-[13px] leading-snug ${m.error ? 'bg-rose-50 text-rose-800 border border-rose-200' : 'bg-slate-100 text-slate-800'}`}>
        {m.text}
      </div>
    </div>
  );
}

export default function PageBuilder({ customer }) {
  const [pages, setPages] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [aiReady, setAiReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [creating, setCreating] = useState(false);
  const [chats, setChats] = useState({}); // pageId -> [{role, text, error}]
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState('');
  const chatEndRef = useRef(null);
  const fileRef = useRef(null);

  const products = useMemo(
    () => (customer?.funnel?.products || []).filter((p) => p && p.id).map((p) => ({ ...p, id: String(p.id), price: Number(p.price ?? p.priceGhs ?? 0) })),
    [customer?.funnel?.products]
  );
  const store = { name: customer?.funnel?.storeName || customer?.name, slug: customer?.funnel?.slug, whatsappNumber: customer?.whatsappNumber };
  const page = pages.find((p) => p.id === selectedId) || null;
  const messages = chats[selectedId] || [];

  useEffect(() => {
    if (!customer?.id) return;
    setLoading(true);
    apiFetch(`/api/customers/${customer.id}/pages`)
      .then((d) => {
        setPages(d.pages || []);
        setTemplates(d.templates || []);
        setAiReady(d.ai !== false);
        setSelectedId((cur) => cur || d.pages?.[0]?.id || '');
      })
      .catch((err) => setNotice(err.message))
      .finally(() => setLoading(false));
  }, [customer?.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, thinking]);

  const replacePage = (p) => setPages((list) => list.map((x) => (x.id === p.id ? p : x)));
  const addMessage = (pageId, m) => setChats((c) => ({ ...c, [pageId]: [...(c[pageId] || []), m] }));

  const createPage = async (template, productId) => {
    setCreating(true);
    setNotice('');
    try {
      const { page: p } = await apiFetch(`/api/customers/${customer.id}/pages`, {
        method: 'POST',
        body: JSON.stringify({ template, productId }),
      });
      setPages((list) => [...list, p]);
      setSelectedId(p.id);
      setShowNew(false);
      addMessage(p.id, { role: 'assistant', text: `Your "${p.title}" page is ready. Tell me what to change: colours, words, layout, or add a photo.` });
    } catch (err) {
      setNotice(err.message);
    } finally {
      setCreating(false);
    }
  };

  const send = async (text) => {
    const message = String(text ?? input).trim();
    if (!message || !page || thinking) return;
    const history = messages.filter((m) => !m.error).map((m) => ({ role: m.role, text: m.text }));
    addMessage(page.id, { role: 'user', text: message });
    setInput('');
    setThinking(true);
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/pages/${page.id}/ai`, {
        method: 'POST',
        body: JSON.stringify({ message, history }),
      });
      replacePage(res.page);
      addMessage(page.id, { role: 'assistant', text: res.reply });
    } catch (err) {
      addMessage(page.id, { role: 'assistant', text: err.message, error: true });
    } finally {
      setThinking(false);
    }
  };

  const undo = async () => {
    if (!page?.canUndo) return;
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/pages/${page.id}/undo`, { method: 'POST' });
      replacePage(res.page);
      addMessage(page.id, { role: 'assistant', text: 'Undone. The page is back to how it was before the last change.' });
    } catch (err) {
      setNotice(err.message);
    }
  };

  const remove = async () => {
    if (!page || !window.confirm(`Delete the page "${page.title}"? Its link will stop working.`)) return;
    try {
      await apiFetch(`/api/customers/${customer.id}/pages/${page.id}`, { method: 'DELETE' });
      const rest = pages.filter((p) => p.id !== page.id);
      setPages(rest);
      setSelectedId(rest[0]?.id || '');
    } catch (err) {
      setNotice(err.message);
    }
  };

  const uploadPhoto = async (file) => {
    if (!file || !page) return;
    setUploading(true);
    try {
      const result = await compressImage(file, { maxWidth: 1000, maxHeight: 1250, quality: 0.78 });
      const label = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').slice(0, 60) || 'Photo';
      const res = await apiFetch(`/api/customers/${customer.id}/pages/${page.id}/assets`, {
        method: 'POST',
        body: JSON.stringify({ url: result.dataUrl, label }),
      });
      replacePage(res.page);
      addMessage(page.id, { role: 'assistant', text: `Photo "${res.asset.label}" added. Tell me where to put it, e.g. "use my new photo at the top".` });
    } catch (err) {
      addMessage(page.id, { role: 'assistant', text: err.message, error: true });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const liveUrl = page && store.slug ? `${window.location.origin}/p/${store.slug}/${page.slug}` : '';
  const copyLink = () => {
    if (!liveUrl) return;
    navigator.clipboard.writeText(liveUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 text-[13px] gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading your pages…
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Phone preview */}
      <div className="lg:col-span-5 flex flex-col items-center order-2 lg:order-1">
        <div className="w-full max-w-[370px]">
          <div className="flex items-center justify-between mb-2 px-1 text-[11px] text-slate-500 font-medium">
            <span className="flex items-center gap-1.5 text-slate-900 font-semibold">
              <Smartphone className="w-3.5 h-3.5" /> How buyers see it
            </span>
            {page && <span>{page.views || 0} {page.views === 1 ? 'visit' : 'visits'} · {page.orders || 0} {page.orders === 1 ? 'order' : 'orders'}</span>}
          </div>
          <div className="relative mx-auto rounded-[42px] border-[9px] border-slate-950 bg-slate-950 shadow-2xl overflow-hidden">
            <div className="h-[640px] overflow-y-auto bg-white rounded-[32px] relative">
              {page ? (
                <PageRenderer page={page} products={products} store={store} preview />
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center px-8 text-slate-500">
                  <Sparkles className="w-6 h-6 mb-2 text-slate-400" />
                  <div className="text-[14px] font-semibold text-slate-800">No page yet</div>
                  <div className="text-[12px] mt-1">Pick a template on the right to start.</div>
                </div>
              )}
              {thinking && (
                <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] flex items-center justify-center">
                  <span className="inline-flex items-center gap-2 rounded-full bg-slate-900 text-white text-[12px] font-semibold px-3.5 py-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Updating your page…
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Pages + AI chat */}
      <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col order-1 lg:order-2 lg:h-[690px]">
        {/* Page bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5 bg-slate-50/70">
          {pages.length > 0 && !showNew && (
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="h-9 min-w-0 flex-1 sm:flex-none sm:w-56 rounded-full border border-slate-200 bg-white px-3 text-[13px] font-semibold focus:outline-none focus:border-blue-500"
              aria-label="Choose a page"
            >
              {pages.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setShowNew((v) => !v)}
            className="h-9 px-3.5 rounded-full border border-slate-200 bg-white hover:bg-slate-100 text-[13px] font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {showNew && pages.length ? 'Back to page' : <><Plus className="w-3.5 h-3.5" /> New page</>}
          </button>
          {page && !showNew && (
            <div className="flex items-center gap-1 ml-auto">
              <button type="button" onClick={undo} disabled={!page.canUndo || thinking} title="Undo last change" className="w-9 h-9 rounded-full hover:bg-slate-200/70 text-slate-600 flex items-center justify-center cursor-pointer disabled:opacity-30">
                <Undo2 className="w-4 h-4" />
              </button>
              <a href={liveUrl} target="_blank" rel="noreferrer" title="Open the live page" className="w-9 h-9 rounded-full hover:bg-slate-200/70 text-slate-600 flex items-center justify-center">
                <ExternalLink className="w-4 h-4" />
              </a>
              <button type="button" onClick={remove} title="Delete page" className="w-9 h-9 rounded-full hover:bg-rose-50 text-slate-500 hover:text-rose-600 flex items-center justify-center cursor-pointer">
                <Trash2 className="w-4 h-4" />
              </button>
              <button type="button" onClick={copyLink} className="h-9 px-3.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          )}
        </div>

        {notice && <div className="mx-4 mt-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[12px] px-3 py-2">{notice}</div>}

        {showNew || pages.length === 0 ? (
          <div className="p-5 overflow-y-auto">
            <TemplatePicker templates={templates} products={products} onCreate={createPage} creating={creating} />
          </div>
        ) : (
          <>
            {/* Chat */}
            <div className="flex-1 min-h-[260px] overflow-y-auto px-4 py-4 space-y-3">
              {messages.length === 0 && (
                <div className="space-y-3">
                  <div className="text-[14px] font-semibold text-slate-900">What should change?</div>
                  <p className="text-[12px] text-slate-500">Describe it like you would to a designer. For example:</p>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={!aiReady || thinking}
                        onClick={() => send(s)}
                        className="rounded-full border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 px-3 py-1.5 text-[12px] text-slate-700 cursor-pointer disabled:opacity-40"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {messages.map((m, i) => (
                <ChatBubble key={i} m={m} />
              ))}
              {thinking && (
                <div className="flex items-center gap-2 text-[12px] text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Working on it… this can take up to half a minute.
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Chat bar */}
            <div className="border-t border-slate-100 p-3">
              {!aiReady && (
                <p className="text-[12px] text-slate-500 mb-2">The AI editor isn&apos;t switched on yet. Base 8 needs to add its AI key on the server.</p>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
                className="flex items-end gap-2 rounded-[22px] border border-slate-200 bg-white focus-within:border-blue-500 p-1.5"
              >
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => uploadPhoto(e.target.files?.[0])} />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading || thinking}
                  title="Add a photo"
                  className="w-9 h-9 shrink-0 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer disabled:opacity-40"
                >
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                </button>
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  rows={1}
                  maxLength={1000}
                  disabled={!aiReady}
                  placeholder="Tell the AI what to change…"
                  className="flex-1 resize-none bg-transparent px-1 py-2 text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none max-h-28"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || thinking || !aiReady}
                  aria-label="Send"
                  className="w-9 h-9 shrink-0 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer disabled:opacity-30"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
