// Landing pages: templates, a strict cleaner for every saved page, and the AI editor.
// A page is plain data (theme + sections). The browser draws it, so the AI can only change
// what the schema allows: it never writes HTML, scripts or links of its own.
import crypto from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';

export const SECTION_TYPES = ['hero', 'text', 'list', 'comparison', 'testimonials', 'faq', 'image', 'product', 'cta'];
const LAYOUTS = ['center', 'left', 'split', 'overlay', 'cards', 'steps'];
const BACKGROUNDS = ['default', 'tint', 'dark', 'primary'];
const FONTS = ['modern', 'classic', 'bold'];
const RADII = ['sharp', 'soft', 'round'];

export const PAGE_LIMITS = {
  pagesPerStore: 10,
  sectionsPerPage: 14,
  itemsPerSection: 8,
  assetsPerPage: 8,
  assetChars: 400_000, // a compressed photo as a data URL, about 300 KB
  aiEditsPerDay: 30,
};

const newId = (p) => `${p}-${crypto.randomBytes(5).toString('hex')}`;
const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const text = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);
const pick = (v, list, fallback) => (list.includes(v) ? v : fallback);
const hex = (v, fallback) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : fallback);

export function slugifyPage(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

// Images may only point at the store's own products or photos uploaded to this page
function cleanImageRef(ref, productIds, assetIds) {
  const r = String(ref || '');
  if (r.startsWith('product:') && productIds.has(r.slice(8))) return r;
  if (r.startsWith('asset:') && assetIds.has(r.slice(6))) return r;
  return '';
}

export function cleanAssets(list) {
  return (Array.isArray(list) ? list : [])
    .filter((a) => a && /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(String(a.url || '')))
    .filter((a) => String(a.url).length <= PAGE_LIMITS.assetChars)
    .slice(0, PAGE_LIMITS.assetsPerPage)
    .map((a) => ({ id: str(a.id, 30) || newId('img'), url: String(a.url), label: str(a.label, 80) || 'Photo' }));
}

export function cleanSection(s, productIds, assetIds) {
  const type = pick(s?.type, SECTION_TYPES, 'text');
  const img = (r) => cleanImageRef(r, productIds, assetIds);
  const out = {
    id: str(s?.id, 30) || newId('sec'),
    type,
    layout: pick(s?.layout, LAYOUTS, type === 'hero' ? 'center' : 'left'),
    background: pick(s?.background, BACKGROUNDS, 'default'),
    eyebrow: str(s?.eyebrow, 60),
    heading: str(s?.heading, 120),
    body: text(s?.body, 700),
    buttonText: str(s?.buttonText, 40),
    image: img(s?.image),
  };
  if (['list', 'testimonials', 'faq'].includes(type)) {
    out.items = (Array.isArray(s?.items) ? s.items : []).slice(0, PAGE_LIMITS.itemsPerSection).map((it) => ({
      title: str(it?.title, 100),
      body: text(it?.body, 400),
      image: img(it?.image),
    }));
  }
  if (type === 'comparison') {
    out.leftLabel = str(s?.leftLabel, 40) || 'Ours';
    out.rightLabel = str(s?.rightLabel, 40) || 'Others';
    out.rows = (Array.isArray(s?.rows) ? s.rows : []).slice(0, 10).map((r) => ({
      label: str(r?.label, 60),
      left: str(r?.left, 80),
      right: str(r?.right, 80),
    }));
  }
  if (type === 'product') {
    const id = String(s?.productId || '');
    out.productId = productIds.has(id) ? id : [...productIds][0] || '';
    if (!out.buttonText) out.buttonText = 'Order now';
  }
  return out;
}

export function cleanPage(input, products, previous = {}) {
  const productIds = new Set((products || []).map((p) => String(p.id)));
  const assets = cleanAssets(input?.assets ?? previous.assets);
  const assetIds = new Set(assets.map((a) => a.id));
  const t = input?.theme || {};
  const sections = (Array.isArray(input?.sections) ? input.sections : [])
    .slice(0, PAGE_LIMITS.sectionsPerPage)
    .map((s) => cleanSection(s, productIds, assetIds));
  const title = str(input?.title, 80) || previous.title || 'New page';
  return {
    id: previous.id || newId('pg'),
    slug: previous.slug || slugifyPage(title) || newId('p'),
    template: str(input?.template ?? previous.template, 30) || 'custom',
    title,
    theme: {
      primary: hex(t.primary, '#1f4fd8'),
      background: hex(t.background, '#ffffff'),
      text: hex(t.text, '#0f172a'),
      accent: hex(t.accent, '#f59e0b'),
      font: pick(t.font, FONTS, 'modern'),
      radius: pick(t.radius, RADII, 'soft'),
    },
    sections,
    assets,
    createdAt: previous.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    views: Number(previous.views || 0),
    orders: Number(previous.orders || 0),
  };
}

// ---------------------------------------------------------------------------
// Templates. Every one ends in a product block, so each page can take an order.
// The wording is a starting draft for the seller (or the AI) to change; it makes
// no claims about reviews, sales numbers or old prices.
// ---------------------------------------------------------------------------
export const TEMPLATES = [
  { id: 'style', name: 'Style guide', hint: 'Teach first: how to wear it. Best for "Learn more" ads to new people.' },
  { id: 'compare', name: 'Comparison', hint: 'Show why yours is worth it next to the usual option.' },
  { id: 'occasion', name: 'Occasion / gift', hint: 'One event, one outfit: Christmas, weddings, Fridays.' },
  { id: 'story', name: 'Our story', hint: 'Who makes it and how. Builds trust with new buyers.' },
  { id: 'product', name: 'Product page', hint: 'Straight to the item. For people who already know you.' },
];

export function buildTemplate(templateId, store, product) {
  const name = product?.name || 'our best seller';
  const img = product ? `product:${product.id}` : '';
  const brand = store?.funnel?.storeName || store?.name || 'our store';
  const productBlock = (heading) => ({ type: 'product', heading, productId: product?.id, buttonText: 'Order now', background: 'tint' });
  const base = { template: templateId, theme: { primary: store?.funnel?.primaryColor || '#1f4fd8', background: '#ffffff', text: '#0f172a', accent: '#f59e0b', font: 'modern', radius: 'soft' } };

  if (templateId === 'compare') {
    return { ...base, title: `Why ${name}`, sections: [
      { type: 'hero', layout: 'split', eyebrow: brand, heading: `Not all shirts are made the same`, body: `Here is how ${name} compares with what you usually find, so you can decide for yourself.`, image: img, buttonText: 'See the difference' },
      { type: 'comparison', heading: 'Side by side', leftLabel: brand, rightLabel: 'Typical market option', rows: [
        { label: 'Fabric', left: 'Write your fabric here', right: 'Often thin' },
        { label: 'Colour after washing', left: 'Describe yours', right: 'Can fade fast' },
        { label: 'Fit', left: 'Describe your sizes', right: 'One size fits few' },
        { label: 'Delivery', left: 'Pay on delivery', right: 'Go and buy in person' },
      ] },
      { type: 'faq', heading: 'Questions people ask', items: [
        { title: 'How do I pick my size?', body: 'Tell us your usual size and we will confirm the fit before sending.' },
        { title: 'How do I pay?', body: 'Pay on delivery or with MoMo.' },
      ] },
      productBlock(`Get ${name}`),
    ] };
  }
  if (templateId === 'occasion') {
    return { ...base, title: `${name} for the season`, sections: [
      { type: 'hero', layout: 'overlay', eyebrow: 'For the season', heading: 'Your outfit for the big day, sorted', body: `Church, family visits, parties: ${name} is ready for all of it.`, image: img, buttonText: 'Choose your size' },
      { type: 'list', layout: 'cards', heading: 'Wear it to', items: [
        { title: 'Church', body: 'With black trousers and clean shoes.' },
        { title: 'Family gatherings', body: 'With chinos for a relaxed look.' },
        { title: 'Evening plans', body: 'With dark jeans and loafers.' },
      ] },
      { type: 'cta', background: 'primary', heading: 'Order early so it arrives in time', body: 'Tell us your size and area. We confirm on WhatsApp before we send it.', buttonText: 'Order now' },
      productBlock(`Get ${name}`),
    ] };
  }
  if (templateId === 'story') {
    return { ...base, title: `The story behind ${brand}`, sections: [
      { type: 'hero', layout: 'left', eyebrow: 'Our story', heading: `Made with care by ${brand}`, body: 'Tell people who you are, where you work and why you started.', image: img },
      { type: 'text', heading: 'How we make it', body: 'Describe where the fabric comes from, who sews it and what you check before an order leaves.' },
      { type: 'list', layout: 'steps', heading: 'From fabric to your door', items: [
        { title: 'We choose the fabric', body: 'Say how you pick it.' },
        { title: 'We cut and sew', body: 'Say who does it and how long it takes.' },
        { title: 'We deliver', body: 'Pay on delivery or with MoMo.' },
      ] },
      productBlock(`Get ${name}`),
    ] };
  }
  if (templateId === 'product') {
    return { ...base, title: name, sections: [
      { type: 'hero', layout: 'split', eyebrow: brand, heading: name, body: product?.description || 'Describe the item in one or two lines.', image: img, buttonText: 'Order now' },
      { type: 'list', layout: 'left', heading: 'Why people choose it', items: [
        { title: 'Pay on delivery', body: 'Or pay with MoMo.' },
        { title: 'Your size', body: 'We confirm the fit before sending.' },
      ] },
      productBlock('Order yours'),
    ] };
  }
  // style guide (default)
  return { ...base, template: 'style', title: `How to wear ${name}`, sections: [
    { type: 'hero', layout: 'overlay', eyebrow: 'Style guide', heading: 'How to wear an African print shirt', body: 'Three easy looks for church, work and weekends, and what to pair with each.', image: img, buttonText: 'See the looks' },
    { type: 'list', layout: 'steps', heading: '3 looks that always work', items: [
      { title: 'Church', body: 'Plain black or navy trousers. Let the shirt be the only print.' },
      { title: 'Friday at work', body: 'Dark jeans or chinos, shirt tucked in, simple belt.' },
      { title: 'Weekend', body: 'Sleeves rolled, light chinos, clean sneakers.' },
    ] },
    { type: 'text', heading: 'One rule to remember', body: 'Pick one bold piece. When the shirt is loud, keep everything else plain.' },
    productBlock(`Get the shirt: ${name}`),
  ] };
}

// ---------------------------------------------------------------------------
// AI editor
// ---------------------------------------------------------------------------
const MODEL = 'claude-opus-5-5';

const SECTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    type: { type: 'string', enum: SECTION_TYPES },
    layout: { type: 'string', enum: LAYOUTS },
    background: { type: 'string', enum: BACKGROUNDS },
    eyebrow: { type: 'string' },
    heading: { type: 'string' },
    body: { type: 'string' },
    buttonText: { type: 'string' },
    image: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: { title: { type: 'string' }, body: { type: 'string' }, image: { type: 'string' } },
        required: ['title', 'body'],
      },
    },
    leftLabel: { type: 'string' },
    rightLabel: { type: 'string' },
    rows: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: { label: { type: 'string' }, left: { type: 'string' }, right: { type: 'string' } },
        required: ['label', 'left', 'right'],
      },
    },
    productId: { type: 'string' },
  },
  required: ['id', 'type', 'layout', 'background', 'heading'],
};

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    reply: { type: 'string' },
    page: {
      type: 'object',
      additionalProperties: false,
      properties: {
        title: { type: 'string' },
        theme: {
          type: 'object',
          additionalProperties: false,
          properties: {
            primary: { type: 'string' },
            background: { type: 'string' },
            text: { type: 'string' },
            accent: { type: 'string' },
            font: { type: 'string', enum: FONTS },
            radius: { type: 'string', enum: RADII },
          },
          required: ['primary', 'background', 'text', 'accent', 'font', 'radius'],
        },
        sections: { type: 'array', items: SECTION_SCHEMA },
      },
      required: ['title', 'theme', 'sections'],
    },
  },
  required: ['reply', 'page'],
};

const SYSTEM_PROMPT = `You edit landing pages for small online sellers in Ghana. The seller describes a change in their own words; you return the whole updated page and a short reply.

How a page works
- A page is a theme plus an ordered list of sections. The app draws it on a phone screen, so keep it short and easy to scan.
- Section types: hero (big opening), text, list (layout "cards", "steps" or "left"), comparison (a two-column table in rows), testimonials, faq, image, product (shows the product with price and an order form), cta (a banner with a button).
- Layouts: hero uses "center", "left", "split" (text beside image) or "overlay" (text on top of the image). Backgrounds: "default", "tint" (light wash of the main colour), "dark", "primary" (main colour).
- Theme colours are 6-digit hex codes. Keep text readable: dark text on light backgrounds, light on dark.
- Images: only use the references listed under "Images you can use" (product:... or asset:...). Use "" for no image. Never invent a reference or a URL.
- productId must be one of the listed product ids. Prices always come from the store's product list, so never write a price into the text unless the seller gives it to you.

Rules
- Do what the seller asked and keep everything else as it was, including each section's id. New sections get a new short id.
- Keep at least one product section so the page can still take orders, unless the seller insists.
- Write in plain, warm English a Ghanaian shopper would use. Short sentences. No hype words.
- Never make up facts: no invented reviews, customer names, ratings, sales numbers, "was" prices or delivery promises. If the seller wants testimonials or facts you don't have, add the section with clear placeholders like "Add a real customer's words here" and say so in your reply.
- reply: one or two sentences saying what you changed, in plain words. If you could not do part of the request, say which part and why.`;

let client = null;
function getClient() {
  if (!client) client = new Anthropic();
  return client;
}

export function aiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

/**
 * Ask Claude for the edited page. Returns { reply, page } (page not yet cleaned),
 * or throws an Error with a seller-friendly message.
 */
export async function aiEditPage({ page, products, instruction, history }) {
  const images = [
    ...products.filter((p) => p.image).map((p) => ({ ref: `product:${p.id}`, label: `Product photo: ${p.name}` })),
    ...(page.assets || []).map((a) => ({ ref: `asset:${a.id}`, label: a.label })),
  ];
  const context = {
    products: products.map((p) => ({ id: String(p.id), name: p.name, priceGhs: Number(p.price ?? p.priceGhs ?? 0), description: p.description || '' })),
    imagesYouCanUse: images,
    currentPage: { title: page.title, theme: page.theme, sections: page.sections },
  };
  const messages = [];
  for (const turn of (history || []).slice(-6)) {
    const role = turn?.role === 'assistant' ? 'assistant' : 'user';
    const content = str(turn?.text, 600);
    if (!content) continue;
    if (messages.length === 0 && role === 'assistant') continue;
    if (messages.length && messages[messages.length - 1].role === role) {
      messages[messages.length - 1].content += `\n${content}`;
    } else {
      messages.push({ role, content });
    }
  }
  const request = `Store data and the page as it is now:\n${JSON.stringify(context)}\n\nThe seller's request: ${str(instruction, 1000)}`;
  if (messages.length && messages[messages.length - 1].role === 'user') {
    messages[messages.length - 1].content += `\n\n${request}`;
  } else {
    messages.push({ role: 'user', content: request });
  }

  let response;
  try {
    response = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: OUTPUT_SCHEMA } },
      system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      messages,
    });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) throw new Error('The AI is busy right now. Try again in a minute.');
    if (err instanceof Anthropic.AuthenticationError) throw new Error('The AI is not set up on the server yet.');
    if (err instanceof Anthropic.APIError) throw new Error(`The AI could not answer (${err.status}). Try again.`);
    throw new Error('Could not reach the AI. Try again.');
  }

  if (response.stop_reason === 'refusal') {
    throw new Error('The AI would not make that change. Try asking in a different way.');
  }
  if (response.stop_reason === 'max_tokens') {
    throw new Error('That change was too big for one go. Try a smaller change.');
  }
  const textBlock = response.content.find((b) => b.type === 'text');
  let parsed;
  try {
    parsed = JSON.parse(textBlock?.text || '');
  } catch {
    throw new Error('The AI answer was not readable. Try again.');
  }
  if (!parsed?.page || !Array.isArray(parsed.page.sections)) {
    throw new Error('The AI answer was not readable. Try again.');
  }
  return { reply: str(parsed.reply, 400) || 'Done.', page: parsed.page };
}
