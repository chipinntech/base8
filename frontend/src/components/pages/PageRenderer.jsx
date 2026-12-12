import { useState } from 'react';
import { CheckCircle2, Loader2, MessageCircle } from 'lucide-react';
import { apiFetch } from '../../api';
import { getAttribution } from '../../utils/attribution';

// Draws a landing page from its data (theme + sections). Used by the builder's phone preview
// and by the live page at /p/<store>/<page>. Nothing here runs seller- or AI-written code.

const FONTS = {
  modern: "-apple-system, BlinkMacSystemFont, 'Plus Jakarta Sans', system-ui, sans-serif",
  classic: "Georgia, 'Times New Roman', serif",
  bold: "'Arial Black', 'Helvetica Neue', Arial, sans-serif",
};
const RADII = { sharp: '4px', soft: '14px', round: '26px' };

function mix(hex, amount) {
  // Blend a colour toward white (amount 0..1) for soft tinted backgrounds
  const n = parseInt(String(hex || '#1f4fd8').slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const to = (c) => Math.round(c + (255 - c) * amount);
  return `rgb(${to(r)}, ${to(g)}, ${to(b)})`;
}

function isDark(hex) {
  const n = parseInt(String(hex || '#ffffff').slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

function sectionColors(theme, background) {
  if (background === 'dark') return { bg: '#0f172a', fg: '#f8fafc', muted: '#cbd5e1' };
  if (background === 'primary') {
    const fg = isDark(theme.primary) ? '#ffffff' : '#0f172a';
    return { bg: theme.primary, fg, muted: fg === '#ffffff' ? 'rgba(255,255,255,0.8)' : '#334155' };
  }
  if (background === 'tint') return { bg: mix(theme.primary, 0.9), fg: theme.text, muted: mix(theme.text, 0.3) };
  return { bg: theme.background, fg: theme.text, muted: mix(theme.text, 0.35) };
}

export function resolveImage(ref, products, assets) {
  const r = String(ref || '');
  if (r.startsWith('product:')) return products.find((p) => String(p.id) === r.slice(8))?.image || '';
  if (r.startsWith('asset:')) return (assets || []).find((a) => a.id === r.slice(6))?.url || '';
  return '';
}

function Heading({ children, theme, size = 22, color }) {
  if (!children) return null;
  return (
    <h2
      style={{
        fontSize: size,
        lineHeight: 1.2,
        fontWeight: theme.font === 'bold' ? 900 : 700,
        letterSpacing: theme.font === 'bold' ? '-0.01em' : '-0.015em',
        textTransform: theme.font === 'bold' && size >= 24 ? 'uppercase' : 'none',
        color,
        margin: 0,
      }}
    >
      {children}
    </h2>
  );
}

function Button({ children, theme, onClick, inverted }) {
  if (!children) return null;
  const bg = inverted ? '#ffffff' : theme.primary;
  const fg = inverted ? theme.primary : isDark(theme.primary) ? '#ffffff' : '#0f172a';
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ background: bg, color: fg, borderRadius: 999, padding: '12px 22px', fontWeight: 700, fontSize: 14, border: 0, cursor: 'pointer' }}
    >
      {children}
    </button>
  );
}

function Img({ src, alt, theme, ratio = '4 / 5' }) {
  if (!src) return null;
  return <img src={src} alt={alt || ''} style={{ width: '100%', aspectRatio: ratio, objectFit: 'cover', borderRadius: RADII[theme.radius], display: 'block' }} />;
}

function OrderForm({ product, theme, store, pageId, preview }) {
  const [size, setSize] = useState('');
  const [qty, setQty] = useState(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [area, setArea] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(null);
  const [error, setError] = useState('');
  const sizes = Array.isArray(product?.sizes) ? product.sizes.filter(Boolean) : [];

  const submit = async (e) => {
    e.preventDefault();
    if (preview) return;
    if (sizes.length && !size) return setError('Pick a size.');
    if (!name.trim() || phone.replace(/\D/g, '').length < 9 || !area.trim()) return setError('Add your name, phone number and area.');
    setSending(true);
    setError('');
    try {
      const res = await apiFetch(`/api/funnels/${store.slug}/order`, {
        method: 'POST',
        body: JSON.stringify({
          customerName: name.trim(),
          customerPhone: phone.trim(),
          location: area.trim(),
          specsNote: size ? `Size: ${size}` : '',
          items: [{ product_id: product.id, product_name: product.name, quantity: qty, size }],
          pageId,
          attribution: getAttribution(store.slug),
        }),
      });
      setDone(res?.order?.orderCode || 'received');
    } catch (err) {
      setError(err.message || 'Could not send your order. Try again.');
    } finally {
      setSending(false);
    }
  };

  const field = { width: '100%', padding: '11px 12px', borderRadius: 12, border: '1px solid #cbd5e1', fontSize: 14, background: '#fff', color: '#0f172a' };
  if (done) {
    return (
      <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 14, padding: 16, color: '#065f46', fontSize: 14 }}>
        <CheckCircle2 size={18} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} />
        Order received{done !== 'received' ? ` (${done})` : ''}. {store.name} will call or WhatsApp you to confirm delivery.
      </div>
    );
  }
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 10 }}>
      {sizes.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {sizes.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSize(s)}
              style={{ minWidth: 44, height: 40, padding: '0 12px', borderRadius: 999, fontWeight: 600, fontSize: 13, cursor: 'pointer', border: `1px solid ${size === s ? theme.text : '#cbd5e1'}`, background: size === s ? theme.text : '#fff', color: size === s ? theme.background : '#0f172a' }}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
        <span>Quantity</span>
        <select value={qty} onChange={(e) => setQty(Number(e.target.value))} style={{ ...field, width: 80 }}>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
      <input style={field} placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
      <input style={field} placeholder="Phone number" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <input style={field} placeholder="Delivery area, e.g. East Legon" value={area} onChange={(e) => setArea(e.target.value)} />
      {error && <div style={{ color: '#be123c', fontSize: 13 }}>{error}</div>}
      <button
        type="submit"
        disabled={sending || preview}
        style={{ background: theme.primary, color: isDark(theme.primary) ? '#fff' : '#0f172a', borderRadius: 999, padding: '13px 22px', fontWeight: 700, fontSize: 15, border: 0, cursor: preview ? 'default' : 'pointer', opacity: sending ? 0.6 : 1 }}
      >
        {sending ? <Loader2 size={16} className="animate-spin" style={{ display: 'inline' }} /> : null} Order · pay on delivery
      </button>
      {preview && <div style={{ fontSize: 12, color: '#64748b', textAlign: 'center' }}>Orders work on the live page.</div>}
    </form>
  );
}

function Section({ s, theme, products, assets, store, pageId, preview, scrollToOrder }) {
  const c = sectionColors(theme, s.background);
  const img = resolveImage(s.image, products, assets);
  const pad = { padding: '28px 20px', background: c.bg, color: c.fg };
  const body = s.body ? <p style={{ fontSize: 15, lineHeight: 1.55, color: c.muted, margin: 0, whiteSpace: 'pre-line' }}>{s.body}</p> : null;
  const eyebrow = s.eyebrow ? <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.04em', color: s.background === 'default' || s.background === 'tint' ? theme.primary : c.muted }}>{s.eyebrow}</div> : null;

  if (s.type === 'hero') {
    if (s.layout === 'overlay' && img) {
      return (
        <section style={{ position: 'relative', color: '#fff' }}>
          <img src={img} alt="" style={{ width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', display: 'block' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.78), rgba(0,0,0,0.1) 60%)', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 10, padding: 22 }}>
            {s.eyebrow && <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85 }}>{s.eyebrow}</div>}
            <Heading theme={theme} size={28} color="#fff">{s.heading}</Heading>
            {s.body && <p style={{ fontSize: 15, lineHeight: 1.5, margin: 0, opacity: 0.9 }}>{s.body}</p>}
            {s.buttonText && <div><Button theme={theme} onClick={scrollToOrder}>{s.buttonText}</Button></div>}
          </div>
        </section>
      );
    }
    const center = s.layout === 'center';
    return (
      <section style={{ ...pad, display: 'grid', gap: 14, textAlign: center ? 'center' : 'left' }}>
        {s.layout === 'split' || !center ? null : <Img src={img} theme={theme} ratio="1 / 1" />}
        {eyebrow}
        <Heading theme={theme} size={28} color={c.fg}>{s.heading}</Heading>
        {body}
        {s.buttonText && <div><Button theme={theme} onClick={scrollToOrder}>{s.buttonText}</Button></div>}
        {(s.layout === 'split' || !center) && <Img src={img} theme={theme} />}
      </section>
    );
  }

  if (s.type === 'list') {
    const items = s.items || [];
    return (
      <section style={{ ...pad, display: 'grid', gap: 14 }}>
        {eyebrow}
        <Heading theme={theme} color={c.fg}>{s.heading}</Heading>
        {body}
        <div style={{ display: 'grid', gap: 10 }}>
          {items.map((it, i) => {
            const itImg = resolveImage(it.image, products, assets);
            if (s.layout === 'cards') {
              return (
                <div key={i} style={{ background: s.background === 'default' ? mix(theme.primary, 0.93) : 'rgba(255,255,255,0.12)', borderRadius: RADII[theme.radius], padding: 14, display: 'grid', gap: 8 }}>
                  {itImg && <Img src={itImg} theme={theme} ratio="16 / 10" />}
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{it.title}</div>
                  {it.body && <div style={{ fontSize: 14, lineHeight: 1.5, color: c.muted }}>{it.body}</div>}
                </div>
              );
            }
            return (
              <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <div style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 999, background: theme.primary, color: isDark(theme.primary) ? '#fff' : '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700 }}>
                  {s.layout === 'steps' ? i + 1 : '✓'}
                </div>
                <div style={{ display: 'grid', gap: 4 }}>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{it.title}</div>
                  {it.body && <div style={{ fontSize: 14, lineHeight: 1.5, color: c.muted }}>{it.body}</div>}
                  {itImg && <Img src={itImg} theme={theme} ratio="16 / 10" />}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  if (s.type === 'comparison') {
    const cell = { padding: '10px 8px', fontSize: 13, borderBottom: `1px solid ${mix(c.fg, 0.85)}`, verticalAlign: 'top' };
    return (
      <section style={{ ...pad, display: 'grid', gap: 14 }}>
        {eyebrow}
        <Heading theme={theme} color={c.fg}>{s.heading}</Heading>
        {body}
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ ...cell, textAlign: 'left' }} />
              <th style={{ ...cell, textAlign: 'left', color: theme.primary, fontWeight: 800 }}>{s.leftLabel}</th>
              <th style={{ ...cell, textAlign: 'left', color: c.muted, fontWeight: 600 }}>{s.rightLabel}</th>
            </tr>
          </thead>
          <tbody>
            {(s.rows || []).map((r, i) => (
              <tr key={i}>
                <td style={{ ...cell, fontWeight: 600 }}>{r.label}</td>
                <td style={{ ...cell, fontWeight: 600 }}>{r.left}</td>
                <td style={{ ...cell, color: c.muted }}>{r.right}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  }

  if (s.type === 'testimonials' || s.type === 'faq') {
    return (
      <section style={{ ...pad, display: 'grid', gap: 12 }}>
        {eyebrow}
        <Heading theme={theme} color={c.fg}>{s.heading}</Heading>
        {body}
        {(s.items || []).map((it, i) =>
          s.type === 'faq' ? (
            <details key={i} style={{ borderBottom: `1px solid ${mix(c.fg, 0.85)}`, padding: '10px 0' }}>
              <summary style={{ fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>{it.title}</summary>
              <div style={{ fontSize: 14, lineHeight: 1.5, color: c.muted, marginTop: 6 }}>{it.body}</div>
            </details>
          ) : (
            <figure key={i} style={{ margin: 0, background: s.background === 'default' ? mix(theme.primary, 0.94) : 'rgba(255,255,255,0.12)', borderRadius: RADII[theme.radius], padding: 14 }}>
              <blockquote style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>“{it.body}”</blockquote>
              {it.title && <figcaption style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: c.muted }}>{it.title}</figcaption>}
            </figure>
          )
        )}
      </section>
    );
  }

  if (s.type === 'image') {
    return (
      <section style={{ ...pad, display: 'grid', gap: 10 }}>
        <Img src={img} theme={theme} ratio="4 / 5" />
        {s.heading && <div style={{ fontSize: 13, color: c.muted, textAlign: 'center' }}>{s.heading}</div>}
      </section>
    );
  }

  if (s.type === 'cta') {
    return (
      <section style={{ ...pad, display: 'grid', gap: 12, textAlign: 'center' }}>
        <Heading theme={theme} color={c.fg}>{s.heading}</Heading>
        {body}
        {s.buttonText && <div><Button theme={theme} inverted={s.background === 'primary'} onClick={scrollToOrder}>{s.buttonText}</Button></div>}
      </section>
    );
  }

  if (s.type === 'product') {
    const product = products.find((p) => String(p.id) === String(s.productId));
    if (!product) {
      return preview ? <section style={{ ...pad, fontSize: 13, color: c.muted }}>Add a product in Products so this page can take orders.</section> : null;
    }
    return (
      <section id={`order-${s.id}`} data-order-section="1" style={{ ...pad, display: 'grid', gap: 14 }}>
        <Heading theme={theme} color={c.fg}>{s.heading || product.name}</Heading>
        <Img src={resolveImage(s.image, products, assets) || product.image} theme={theme} ratio="1 / 1" />
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 16 }}>{product.name}</div>
          <div style={{ fontWeight: 800, fontSize: 20 }}><span style={{ fontSize: 14, opacity: 0.6 }}>₵</span>{Number(product.price || 0).toFixed(0)}</div>
        </div>
        {s.body && <p style={{ fontSize: 14, lineHeight: 1.5, color: c.muted, margin: 0 }}>{s.body}</p>}
        {product.inStock === false ? (
          <div style={{ fontSize: 14, fontWeight: 600, color: '#be123c' }}>Sold out for now.</div>
        ) : (
          <OrderForm product={product} theme={theme} store={store} pageId={pageId} preview={preview} />
        )}
      </section>
    );
  }

  // text
  return (
    <section style={{ ...pad, display: 'grid', gap: 12, textAlign: s.layout === 'center' ? 'center' : 'left' }}>
      {eyebrow}
      <Heading theme={theme} color={c.fg}>{s.heading}</Heading>
      {body}
      <Img src={img} theme={theme} ratio="16 / 10" />
    </section>
  );
}

export default function PageRenderer({ page, products = [], store, preview = false, highlightId = '' }) {
  const theme = page?.theme || {};
  const scrollToOrder = () => {
    const root = document.getElementById(`page-${page.id}`);
    root?.querySelector('[data-order-section]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const wa = String(store?.whatsappNumber || '').replace(/\D/g, '');
  return (
    <div id={`page-${page.id}`} style={{ fontFamily: FONTS[theme.font] || FONTS.modern, background: theme.background, color: theme.text, minHeight: '100%' }}>
      {page.sections.map((s) => (
        <div key={s.id} style={highlightId === s.id ? { outline: `2px solid ${theme.accent}`, outlineOffset: -2 } : undefined}>
          <Section s={s} theme={theme} products={products} assets={page.assets} store={store} pageId={page.id} preview={preview} scrollToOrder={scrollToOrder} />
        </div>
      ))}
      {wa && (
        <div style={{ padding: '18px 20px 28px', textAlign: 'center', fontSize: 13, color: mix(theme.text, 0.35) }}>
          Questions?{' '}
          <a href={preview ? undefined : `https://wa.me/${wa}`} target="_blank" rel="noreferrer" style={{ color: theme.primary, fontWeight: 700 }}>
            <MessageCircle size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> Chat on WhatsApp
          </a>
        </div>
      )}
    </div>
  );
}
