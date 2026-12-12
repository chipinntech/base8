import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import { initDb, readDb, writeDb, saveDb } from './store.js';
import {
  getMetaOverview,
  sendMetaConversionEvent,
  pushCampaignToMeta,
  updateMetaCampaignStatus,
  deleteMetaCampaign,
  getMetaCampaignSpendGhs,
  resolveMetaTargeting,
  resolvePixelId,
  hasDedicatedPixel,
  ensureMerchantPixel,
  chooseOptimizationMode,
  createRetargetingAudience,
  getCampaignInsightsByIds,
  getAdSetAdInsights,
  setMetaObjectStatus,
  getBudgetRules,
  fitCampaignDuration,
  checkWhatsappAdsReady,
  getCampaignBreakdowns,
  getDailyClicks,
} from './metaClient.js';
import {
  hashPassword,
  verifyPassword,
  createSignedToken,
  verifySignedToken,
  isRateLimited,
  securityHeaders,
} from './security.js';
import {
  TEMPLATES,
  PAGE_LIMITS,
  buildTemplate,
  cleanPage,
  cleanAssets,
  aiEditPage,
  aiConfigured,
} from './pages.js';

const app = express();
const PORT = process.env.PORT || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// 1. Attach Production Security Headers
app.use(securityHeaders);

// 2. Strict CORS Configuration
const configuredOrigins = CLIENT_ORIGIN ? CLIENT_ORIGIN.split(',').map((s) => s.trim()) : [];
const allowedOrigins = [
  ...configuredOrigins,
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
];
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        origin.endsWith('.vercel.app') ||
        process.env.NODE_ENV !== 'production'
      ) {
        callback(null, true);
      } else {
        callback(new Error('Blocked by CORS policy'));
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));

// Store routes: only the signed-in owner may read or change a store, its wallet, ads, orders and leads
app.use('/api/customers/:id', async (req, res, next) => {
  try {
    const db = readDb();
    const customer = db.customers.find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    const caller = await getCaller(req);
    if (!caller) return res.status(401).json({ error: 'Please sign in again.' });
    if (!callerOwnsStore(caller, customer)) return res.status(403).json({ error: 'This is not your store.' });
    req.caller = caller;
    next();
  } catch (err) {
    next(err);
  }
});

// Lists are stored oldest first (new items are appended), and shown newest first
function newestFirst(list) {
  return [...list].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

function sanitizeCustomer(c) {
  // Leads are served on their own route (GET /api/customers/:id/leads) to keep this payload small
  const { metaAccessToken, leads: _leads, landingPages: _pages, ...rest } = c;
  // Buyer IPs, browser ids and click ids stay on the server
  const funnel = rest.funnel && Array.isArray(rest.funnel.ordersList)
    ? { ...rest.funnel, ordersList: rest.funnel.ordersList.map((o) => {
      if (!o || typeof o !== 'object') return o;
      const { attribution, ...safe } = o;
      return safe;
    }) }
    : rest.funnel;
  return {
    ...rest,
    funnel,
    walletBalance: Number(c.walletBalance ?? 0),
    ordersCount: Number(c.ordersCount ?? 0),
    totalSalesGhs: Number(c.totalSalesGhs ?? 0),
    campaigns: Array.isArray(c.campaigns) ? c.campaigns.map((camp) => withLeadCounts(camp, c.leads)) : [],
    hasMetaToken: Boolean(metaAccessToken && metaAccessToken.trim().length > 0),
  };
}

/**
 * People who left their number because of this campaign's ad (pop-up, form) and how many of
 * them became sales. Counted when read, so it is always right and needs no stored counter.
 */
function withLeadCounts(camp, leads) {
  if (!camp || typeof camp !== 'object') return camp;
  let count = 0;
  let won = 0;
  for (const l of Array.isArray(leads) ? leads : []) {
    if (!l || l.campaignId !== camp.id) continue;
    count += 1;
    if (l.stage === 'won' || l.status === 'ordered') won += 1;
  }
  return { ...camp, capturedLeads: count, capturedLeadsWon: won };
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40);
}

// ============================================================================
// GROWTH ENGINE HELPERS (delivered-sale signals, attribution, stats, SMS billing)
// ============================================================================
const DELIVERED_STATUS = 'Delivered & Paid';
const OPEN_ORDER_STATUSES = new Set(['Confirmed (WhatsApp)', 'Pending Confirmation']);
// Fields only the server writes. The dashboard saves the whole orders list, so these are always
// carried over from the stored copy and can never be erased by a stale browser tab.
const SERVER_ORDER_FIELDS = ['attribution', 'campaignId', 'deliveredAt', 'purchaseEventSentAt', 'followUpSentAt'];
const SMS_PRICE_GHS = Number(process.env.SMS_PRICE_GHS ?? 0.05);

function isDelivered(order) {
  return String(order?.status || '') === DELIVERED_STATUS || String(order?.orderStatus || '') === 'delivered';
}

/**
 * Merge the orders list a browser sent with the stored one:
 * - server-only tracking fields always come from the stored order;
 * - stored orders missing from the browser's copy (placed after the page loaded) are kept.
 */
function mergeOrdersLists(storedList, incomingList) {
  const stored = Array.isArray(storedList) ? storedList : [];
  if (!Array.isArray(incomingList)) return stored;
  const storedById = new Map(stored.map((o) => [o?.id, o]));
  const incomingIds = new Set();
  const merged = incomingList.map((o) => {
    if (!o || typeof o !== 'object') return o;
    incomingIds.add(o.id);
    const prev = storedById.get(o.id);
    if (!prev) return o;
    const keep = {};
    SERVER_ORDER_FIELDS.forEach((f) => {
      if (prev[f] !== undefined) keep[f] = prev[f];
    });
    return { ...prev, ...o, ...keep };
  });
  const missing = stored.filter((o) => o && !incomingIds.has(o.id));
  return [...missing, ...merged].sort(
    (a, b) => new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime()
  );
}

/** Orders placed and delivered in the last `days` days (drives the objective ladder). */
function computeOrderStats(customer, days = 7) {
  const since = Date.now() - days * 86400000;
  const orders = Array.isArray(customer?.funnel?.ordersList) ? customer.funnel.ordersList : [];
  let placed7d = 0;
  let delivered7d = 0;
  let placedAll = 0;
  let deliveredAll = 0;
  let cancelledAll = 0;
  for (const o of orders) {
    placedAll += 1;
    if (isDelivered(o)) deliveredAll += 1;
    if (String(o?.status || '') === 'Cancelled') cancelledAll += 1;
    if (new Date(o?.createdAt || 0).getTime() >= since) placed7d += 1;
    const deliveredTs = new Date(o?.deliveredAt || 0).getTime();
    if (isDelivered(o) && deliveredTs >= since) delivered7d += 1;
  }
  const decided = deliveredAll + cancelledAll;
  return {
    placed7d,
    delivered7d,
    placedAll,
    deliveredAll,
    cancelledAll,
    // Share of decided orders that were delivered; null until there is enough history
    deliveryRate: decided >= 5 ? Number((deliveredAll / decided).toFixed(3)) : null,
  };
}

/**
 * For every order that just became "Delivered & Paid": stamp it, credit its campaign and send a
 * Purchase event to Meta (once). Placed orders were already sent as Lead events.
 */
function processNewlyDeliveredOrders(customer) {
  const orders = Array.isArray(customer?.funnel?.ordersList) ? customer.funnel.ordersList : [];
  const fresh = [];
  for (const o of orders) {
    if (!o || !isDelivered(o) || o.purchaseEventSentAt) continue;
    const now = new Date().toISOString();
    o.deliveredAt = o.deliveredAt || now;
    o.purchaseEventSentAt = now;
    fresh.push(o);

    if (o.campaignId && Array.isArray(customer.campaigns)) {
      const camp = customer.campaigns.find((c) => c.id === o.campaignId);
      if (camp) {
        camp.deliveredOrders = Number(camp.deliveredOrders || 0) + 1;
        camp.deliveredSalesGhs = Number((Number(camp.deliveredSalesGhs || 0) + Number(o.amountGhs || 0)).toFixed(2));
      }
    }
  }

  for (const o of fresh) {
    const a = o.attribution || {};
    const items = Array.isArray(o.items) ? o.items : [];
    sendMetaConversionEvent(customer, {
      eventName: 'Purchase',
      eventId: `${o.id}_purchase`,
      valueGhs: Number(o.amountGhs || 0),
      customerPhone: o.customerPhone,
      customerName: o.customerName,
      externalId: o.customerPhone ? normalizeGhanaPhone(o.customerPhone) : undefined,
      fbc: a.fbc,
      fbp: a.fbp,
      sourceUrl: a.sourceUrl,
      clientIp: a.ip,
      userAgent: a.userAgent,
      contentIds: items.map((i) => i?.product_id).filter(Boolean),
      numItems: o.totalPieces,
    }).catch((err) => console.error('[CAPI Purchase Error]:', err?.message || err));
  }
  return fresh.length;
}

/** Charge SMS from the merchant's wallet. Returns false if the balance is too low. */
function chargeSmsFromWallet(customer, count, description) {
  const cost = Number((SMS_PRICE_GHS * count).toFixed(2));
  if (cost <= 0) return true;
  const bal = Number(customer.walletBalance || 0);
  if (bal < cost) return false;
  customer.walletBalance = Number((bal - cost).toFixed(2));
  if (!Array.isArray(customer.walletTransactions)) customer.walletTransactions = [];
  customer.walletTransactions.unshift({
    id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'debit',
    amount: cost,
    description,
    createdAt: new Date().toISOString(),
  });
  return true;
}

// Who is calling: from the Bearer token only (a Base 8 signed token or a Supabase session), never
// from ids or emails in the request. Supabase lookups are cached briefly to keep requests fast.
const callerCache = new Map(); // token -> { caller, expiresAt }
async function getCaller(req) {
  const authHeader = String(req.headers.authorization || '');
  const raw = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
  if (!raw) return null;
  const verified = verifySignedToken(raw);
  if (verified) {
    return { uid: String(verified.uid || ''), email: String(verified.email || '').toLowerCase() };
  }
  const cached = callerCache.get(raw);
  if (cached && cached.expiresAt > Date.now()) return cached.caller;
  let caller = null;
  try {
    const { supabaseAdmin, isSupabaseConfigured } = await import('./supabase.js');
    if (isSupabaseConfigured && supabaseAdmin) {
      const { data } = await supabaseAdmin.auth.getUser(raw);
      if (data?.user?.id) {
        caller = { uid: String(data.user.id), email: String(data.user.email || '').toLowerCase() };
      }
    }
  } catch {
    caller = null;
  }
  if (callerCache.size > 2000) callerCache.clear();
  callerCache.set(raw, { caller, expiresAt: Date.now() + 60_000 });
  return caller;
}

function callerOwnsStore(caller, customer) {
  if (!caller || !customer) return false;
  const { uid, email } = caller;
  return Boolean(
    (uid && (customer.userId === uid || customer.id === `cust-${uid}`)) ||
    (email && String(customer.userEmail || '').toLowerCase() === email)
  );
}

/** True when the request comes from the store's owner. A request without a valid sign-in never is. */
async function requireStoreOwner(req, customer) {
  return callerOwnsStore(await getCaller(req), customer);
}

function getGrowthSettings(customer) {
  const g = customer?.growthSettings || {};
  return {
    autoFollowUp: Boolean(g.autoFollowUp),
    followUpDelayMinutes: Math.min(24 * 60, Math.max(15, Number(g.followUpDelayMinutes || 60))),
    autoRules: g.autoRules !== false,
    productCostGhs: Number(g.productCostGhs || 0),
    deliveryCostGhs: Number(g.deliveryCostGhs || 0),
  };
}

// ============================================================================
// LEAD CAPTURE: visitors who are not ready to buy leave a phone number for a first-order discount
// code. They get the code by SMS now, a reminder on day 2 and a last call on day 5. Messages stop
// as soon as they order or tap the stop link.
// ============================================================================
const LEAD_CODE_DAYS = 6; // the day-5 message says the code ends tomorrow
const LEADS_MAX_PER_STORE = 2000;

const LEAD_OFFER_TYPES = ['amount', 'percent', 'free_delivery', 'gift'];

function getLeadCaptureSettings(customer) {
  const l = customer?.leadCapture || {};
  return {
    enabled: Boolean(l.enabled),
    offerType: LEAD_OFFER_TYPES.includes(l.offerType) ? l.offerType : 'amount',
    discountGhs: Math.min(200, Math.max(1, Number(l.discountGhs || 10))),
    discountPercent: Math.min(50, Math.max(5, Number(l.discountPercent || 10))),
    giftText: String(l.giftText || '').trim().slice(0, 40),
    // 'code': a first-order code for quick buys. 'enquiry': a call-back request, for high-value items
    // (meters, solar, land) that are sold in a conversation rather than at checkout.
    mode: l.mode === 'enquiry' ? 'enquiry' : 'code',
    enquiryTitle: String(l.enquiryTitle || '').trim().slice(0, 60) || 'Get a free call back',
    enquiryQuestion: String(l.enquiryQuestion || '').trim().slice(0, 80),
    // What a typical deal is worth (e.g. 1500 for a meter). New leads start with it, so sellers
    // only type a value when a deal is bigger or smaller.
    defaultValueGhs: Math.max(0, Number(l.defaultValueGhs || 0)),
  };
}

// ============================================================================
// LEAD PIPELINE: every lead (store code, store enquiry, or added by hand) moves through stages,
// with notes, a next follow-up date, and texts sent from the dashboard.
// ============================================================================
const LEAD_STAGES = ['new', 'contacted', 'qualified', 'visit', 'offer', 'won', 'lost'];
const LEAD_SOURCES_MANUAL = ['Phone call', 'WhatsApp', 'Walk-in', 'Referral', 'Facebook or Instagram', 'Event', 'Other'];

function leadStage(lead) {
  if (LEAD_STAGES.includes(lead?.stage)) return lead.stage;
  return lead?.status === 'ordered' ? 'won' : 'new';
}

function addLeadActivity(lead, type, text) {
  if (!Array.isArray(lead.activity)) lead.activity = [];
  lead.activity.unshift({
    id: `act-${Date.now()}-${randomFrom('abcdefghjkmnpqrstuvwxyz23456789', 4)}`,
    type,
    text: String(text || '').slice(0, 500),
    at: new Date().toISOString(),
  });
  lead.activity = lead.activity.slice(0, 100);
  lead.updatedAt = new Date().toISOString();
}

/** SMS parts a message needs: 160 characters in one part, 153 per part when split. */
function smsParts(text) {
  const n = String(text || '').length;
  return n <= 160 ? 1 : Math.ceil(n / 153);
}

// ---- Lead form: the questions asked on the form link and in the call-back pop-up ----
const LEAD_FORM_MAX_QUESTIONS = 6;

function cleanQuestions(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, LEAD_FORM_MAX_QUESTIONS).map((q, i) => {
    const type = q?.type === 'choice' ? 'choice' : 'text';
    const options = type === 'choice'
      ? [...new Set((Array.isArray(q.options) ? q.options : []).map((o) => String(o || '').trim().slice(0, 40)).filter(Boolean))].slice(0, 8)
      : [];
    return {
      id: String(q?.id || `q${i + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || `q${i + 1}`,
      label: String(q?.label || '').trim().slice(0, 100),
      type,
      options,
      required: Boolean(q?.required),
    };
  }).filter((q) => q.label && (q.type === 'text' || q.options.length >= 2));
}

function getLeadFormSettings(customer) {
  const f = customer?.leadForm || {};
  const store = customer?.funnel?.storeName || customer?.name || 'us';
  return {
    enabled: Boolean(f.enabled),
    title: String(f.title || '').trim().slice(0, 80) || `Talk to ${store}`,
    intro: String(f.intro || '').trim().slice(0, 300) || 'Leave your details and we will call you back.',
    questions: Array.isArray(f.questions) ? cleanQuestions(f.questions) : [],
  };
}

/** Questions to ask a person who wants to be contacted (form link and call-back pop-up). */
function leadQuestions(customer) {
  const form = getLeadFormSettings(customer);
  if (form.questions.length) return form.questions;
  const legacy = getLeadCaptureSettings(customer).enquiryQuestion;
  return legacy ? [{ id: 'q1', label: legacy, type: 'text', options: [], required: false }] : [];
}

// ---- Automatic follow-up texts: a few texts on set days until the lead is won or lost ----
const NURTURE_MAX_STEPS = 4;
const NURTURE_DEFAULT_STEPS = [
  { day: 1, text: 'Hello {name}, this is {store}. Thank you for your interest. When is a good time for us to call you? You can also call us on {phone}.' },
  { day: 3, text: 'Hello {name}, {store} here. Do you have any questions? We are happy to help. Call us on {phone}.' },
  { day: 7, text: 'Hello {name}, {store} again. We would love to help you this week. Call us on {phone} to book.' },
];

function getNurtureSettings(customer) {
  const n = customer?.leadNurture || {};
  const steps = Array.isArray(n.steps) ? n.steps : NURTURE_DEFAULT_STEPS;
  return {
    enabled: Boolean(n.enabled),
    steps: steps
      .slice(0, NURTURE_MAX_STEPS)
      .map((st) => ({ day: Math.min(60, Math.max(0, Math.round(Number(st?.day) || 0))), text: String(st?.text || '').trim().slice(0, 300) }))
      .filter((st) => st.text)
      .sort((a, b) => a.day - b.day),
  };
}

function startNurture(lead) {
  lead.nurture = { on: true, step: 0, startedAt: new Date().toISOString() };
}

function nurtureText(customer, lead, template) {
  const store = String(customer.funnel?.storeName || customer.name || 'us').trim().slice(0, 30);
  const sellerPhone = normalizeGhanaPhone(customer.whatsappNumber || customer.phone || '');
  const first = String(lead.name || '').split(' ')[0] || 'there';
  const body = template
    .replace(/\{name\}/g, first)
    .replace(/\{store\}/g, store)
    .replace(/\{phone\}/g, sellerPhone.length === 12 ? `0${sellerPhone.slice(3)}` : 'this number');
  return `${body} Stop texts: ${storeLinkForLead(customer, lead)}`;
}

/** When the lead's next automatic text is due, or null. */
function nurtureNextAt(customer, lead) {
  if (!lead.nurture?.on || ['won', 'lost'].includes(leadStage(lead)) || lead.optedOut) return null;
  const n = getNurtureSettings(customer);
  if (!n.enabled) return null;
  const st = n.steps[lead.nurture.step || 0];
  if (!st) return null;
  return new Date(new Date(lead.nurture.startedAt).getTime() + st.day * 86400000).toISOString();
}

/** A lead as the store owner sees it on the Leads page. */
function leadForOwner(l, customer) {
  return {
    id: l.id,
    phone: l.phone,
    name: l.name || '',
    kind: l.kind || (l.code ? 'code' : 'manual'),
    code: l.code || null,
    offer: l.code ? leadOffer(l) : null,
    status: l.code ? (leadIsLive(l) ? 'waiting' : l.status === 'ordered' ? 'ordered' : 'expired') : null,
    stage: leadStage(l),
    interest: l.interest || '',
    area: l.area || '',
    valueGhs: Number(l.valueGhs || 0),
    nextAt: l.nextAt || null,
    nextNote: l.nextNote || '',
    usedCode: Boolean(l.usedCode),
    optedOut: Boolean(l.optedOut),
    source: l.source || '',
    messagesSent: Object.keys(l.sms || {}).length + Number(l.manualSmsCount || 0),
    activity: (l.activity || []).slice(0, 50),
    answers: Array.isArray(l.answers) ? l.answers : [],
    nurture: {
      on: Boolean(l.nurture?.on),
      sent: Number(l.nurture?.step || 0),
      total: customer ? getNurtureSettings(customer).steps.length : 0,
      nextAt: customer ? nurtureNextAt(customer, l) : null,
    },
    createdAt: l.createdAt,
    updatedAt: l.updatedAt || l.createdAt,
    wonAt: l.wonAt || null,
  };
}

/** The offer a code carries. Codes keep the offer they were given, even if the seller changes it later. */
function offerFromSettings(settings) {
  const type = settings.offerType === 'gift' && !settings.giftText ? 'amount' : settings.offerType;
  if (type === 'percent') return { type, percent: settings.discountPercent };
  if (type === 'free_delivery') return { type };
  if (type === 'gift') return { type, gift: settings.giftText };
  return { type: 'amount', amountGhs: settings.discountGhs };
}

function leadOffer(lead) {
  if (lead?.offer?.type) return lead.offer;
  return { type: 'amount', amountGhs: Number(lead?.discountGhs || 0) }; // codes made before offer types
}

/** Short wording for SMS (plain "GHS": the cedi sign would double the SMS cost). */
function offerSmsLabel(offer) {
  if (offer.type === 'percent') return `${offer.percent}% off`;
  if (offer.type === 'free_delivery') return 'free delivery';
  if (offer.type === 'gift') return `a free ${String(offer.gift).slice(0, 30)}`;
  return `GHS ${Number(offer.amountGhs)} off`;
}

/** Money taken off an order by an offer: at most half the order. Delivery and gift offers change no price. */
function offerDiscountGhs(offer, amount) {
  let off = 0;
  if (offer.type === 'amount') off = Number(offer.amountGhs || 0);
  else if (offer.type === 'percent') off = (amount * Number(offer.percent || 0)) / 100;
  return Number(Math.min(off, amount / 2).toFixed(2));
}

function randomFrom(alphabet, length) {
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[crypto.randomInt(alphabet.length)];
  return out;
}

function makeLeadCode(existing) {
  // No 0/O or 1/I, so codes read cleanly from an SMS
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let i = 0; i < 20; i += 1) {
    const code = randomFrom(alphabet, 6);
    if (!existing.some((l) => l.code === code)) return code;
  }
  return `${randomFrom(alphabet, 6)}${Date.now().toString(36).slice(-2).toUpperCase()}`;
}

function leadIsLive(lead) {
  return lead && lead.status === 'new' && new Date(lead.expiresAt || 0).getTime() > Date.now();
}

function storeLinkForLead(customer, lead) {
  const origin = String(CLIENT_ORIGIN || '').split(',')[0].trim().replace(/\/+$/, '');
  return `${origin}/f/${customer.funnel?.slug || ''}?l=${lead.token}`;
}

function leadSmsText(customer, lead, step) {
  const store = String(customer.funnel?.storeName || customer.name || 'The store').trim().slice(0, 30);
  const offer = offerSmsLabel(leadOffer(lead));
  const link = storeLinkForLead(customer, lead);
  if (step === 'day2') {
    return `${store}: still thinking about it? Code ${lead.code} gets you ${offer} on your first order. Shop or stop texts: ${link}`;
  }
  if (step === 'day5') {
    return `${store}: last chance, code ${lead.code} for ${offer} ends tomorrow. Shop or stop texts: ${link}`;
  }
  return `${store}: your code ${lead.code} gets you ${offer} on your first order. Shop or stop texts: ${link}`;
}

/** A buyer who orders stops getting lead messages, whether or not they used the code. */
function markLeadOrdered(customer, phone, orderId) {
  const p = normalizeGhanaPhone(phone || '');
  if (!p || !Array.isArray(customer.leads)) return;
  for (const lead of customer.leads) {
    if (lead.phone !== p) continue;
    if (lead.status === 'new') {
      lead.status = 'ordered';
      lead.orderedAt = new Date().toISOString();
      lead.orderId = orderId;
    }
    // Any lead with this number who orders on the store counts as won
    if (!['won', 'lost'].includes(leadStage(lead))) {
      lead.stage = 'won';
      lead.wonAt = new Date().toISOString();
      lead.nextAt = null;
      addLeadActivity(lead, 'ordered', 'Ordered on the store');
    }
  }
}

function summarizeLeads(customer) {
  const leads = Array.isArray(customer?.leads) ? customer.leads : [];
  const ordered = leads.filter((l) => l.status === 'ordered').length;
  const since7d = Date.now() - 7 * 86400000;
  return {
    total: leads.length,
    last7d: leads.filter((l) => new Date(l.createdAt || 0).getTime() >= since7d).length,
    ordered,
    waiting: leads.filter(leadIsLive).length,
    stopped: leads.filter((l) => l.optedOut).length,
    conversionRate: leads.length > 0 ? Number((ordered / leads.length).toFixed(3)) : null,
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'base8-api' });
});

app.post('/api/auth/login', async (req, res) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || 'client';
  if (isRateLimited(`login:${ip}`, 10, 600000)) {
    return res.status(429).json({ error: 'Too many login attempts. Please wait 10 minutes.' });
  }

  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const db = readDb();
  if (!db.users) db.users = [];
  const normalized = String(email).trim().toLowerCase();

  let user = db.users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) {
    try {
      const { supabaseAdmin, isSupabaseConfigured } = await import('./supabase.js');
      if (isSupabaseConfigured && supabaseAdmin) {
        const { data: supaUsers } = await supabaseAdmin.auth.admin.listUsers();
        const supaUser = supaUsers?.users?.find((u) => u.email.toLowerCase() === normalized);
        if (supaUser) {
          user = {
            id: supaUser.id,
            name: supaUser.user_metadata?.brand_name || normalized.split('@')[0],
            email: normalized,
            password: hashPassword(password),
          };
          db.users.push(user);
          writeDb(db);
        }
      }
    } catch { }
  }

  if (user) {
    // Cryptographic timing-safe password verification
    const isValid = verifyPassword(password, user.password);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Automatically upgrade legacy plaintext password to secure scrypt hash
    if (!user.password.includes(':')) {
      user.password = hashPassword(password);
      writeDb(db);
    }

    // Only this user's own store; never fall back to someone else's
    const customer = db.customers.find((c) => c.userId === user.id || c.userEmail === normalized) || null;

    const token = createSignedToken(user.id, user.email);

    return res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email },
      customer: customer ? sanitizeCustomer(customer) : null,
    });
  }

  return res.status(401).json({ error: 'Invalid email or password.' });
});

app.post('/api/auth/supabase-sync', async (req, res) => {
  const { brandName, phone, password } = req.body || {};
  // Who this is comes from the Supabase session token, never from the request body
  const caller = await getCaller(req);
  if (!caller?.email) {
    return res.status(401).json({ error: 'Please sign in again.' });
  }
  const userId = caller.uid;
  const email = caller.email;

  const db = readDb();
  if (!db.users) db.users = [];
  const normalized = String(email).trim().toLowerCase();

  // Find or create local user
  let user = db.users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) {
    user = {
      id: userId || `usr-${Date.now()}`,
      name: String(brandName || email.split('@')[0] || 'Merchant Founder').trim(),
      email: normalized,
      password: password ? hashPassword(password) : '',
    };
    db.users.push(user);
  } else if (password) {
    user.password = hashPassword(password);
  }

  // Find or create customer store (strictly 1 workspace on initial setup)
  const finalBrand = String(brandName || user.name || 'My Brand').trim();
  const rawPhone = String(phone || '233240000000').replace(/[^0-9]/g, '');
  let customer = db.customers.find(
    (c) => c.userId === user.id || c.userEmail === normalized || c.id === `cust-${userId}`
  );

  if (!customer) {
    const slug = slugify(finalBrand) || `store-${Date.now()}`;
    customer = {
      id: userId ? `cust-${userId}` : `cust-${Date.now()}`,
      userId: user.id,
      userEmail: normalized,
      name: finalBrand,
      contactName: user.name,
      whatsappNumber: rawPhone,
      city: 'Accra, Ghana',
      currency: 'GHS',
      monthlyBudget: 2500,
      walletBalance: 0,
      ordersCount: 0,
      totalSalesGhs: 0,
      verificationStatus: 'unverified',
      metaAdAccountId: '',
      metaPixelId: '',
      metaAccessToken: '',
      funnel: {
        slug,
        storeName: finalBrand,
        headline: `${finalBrand} — Official Boutique`,
        subheadline: 'Order directly on WhatsApp with MoMo or Pay on Delivery across Ghana.',
        offerBadge: 'Nationwide Delivery',
        priceGhs: 250,
        ctaText: 'Order on WhatsApp',
        trustPoints: [
          'MTN MoMo & Telecel Cash accepted',
          'Doorstep delivery across Accra & Kumasi',
          'Fast WhatsApp order confirmation',
        ],
        leadsCount: 0,
        products: [],
        ordersList: [],
      },
      campaigns: [],
      createdAt: new Date().toISOString(),
    };
    db.customers.push(customer);
  } else {
    customer.userId = user.id;
    customer.userEmail = normalized;
    if (!customer.verificationStatus) customer.verificationStatus = 'unverified';
  }

  await saveDb(db);

  // If Supabase service role is available, sync to Postgres merchants table as well
  try {
    const { supabaseAdmin, isSupabaseConfigured } = await import('./supabase.js');
    if (isSupabaseConfigured && supabaseAdmin && userId) {
      const { data: existingRows } = await supabaseAdmin
        .from('merchants')
        .select('id')
        .eq('user_id', userId)
        .limit(1);

      if (!existingRows || existingRows.length === 0) {
        const slug = slugify(finalBrand) || `store-${Date.now()}`;
        const { data: newMerch } = await supabaseAdmin
          .from('merchants')
          .insert({
            user_id: userId,
            name: finalBrand,
            whatsapp_number: rawPhone,
            city: 'Accra, Ghana',
            funnel_slug: `${slug}-${Math.random().toString(36).substring(2, 6)}`,
          })
          .select('id')
          .single();

        if (newMerch?.id) {
          await supabaseAdmin.from('storefront_settings').insert({
            merchant_id: newMerch.id,
            store_name: finalBrand,
            headline: `${finalBrand} — Campus Dispatch`,
            subheadline: 'Order directly on WhatsApp with MoMo or Pay on Delivery.',
            price_ghs: 250,
          });
        }
      }
    }
  } catch (err) {
    console.error('Supabase background sync notice:', err.message);
  }

  res.json({
    token: createSignedToken(user.id, user.email),
    user: { id: user.id, name: user.name, email: user.email },
    customer: sanitizeCustomer(customer),
  });
});



app.post('/api/auth/google', (req, res) => {
  // This local shortcut signed in whatever email it was sent, so it is off unless a developer turns it on
  if (process.env.ALLOW_DEV_GOOGLE_LOGIN !== 'true') {
    return res.status(410).json({ error: 'Sign in with Google from the login page.' });
  }
  const { email, name } = req.body || {};
  const normalized = String(email || 'merchant@gmail.com').trim().toLowerCase();
  const db = readDb();
  if (!db.users) db.users = [];

  let user = db.users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) {
    user = {
      id: `usr-g-${Date.now()}`,
      name: String(name || 'Google Merchant').trim(),
      email: normalized,
      password: '',
    };
    db.users.push(user);
    writeDb(db);
  }

  res.json({
    token: createSignedToken(user.id, user.email),
    user: { id: user.id, name: user.name, email: user.email },
  });
});

app.post('/api/auth/register', (req, res) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || 'client';
  if (isRateLimited(`register:${ip}`, 5, 600000)) {
    return res.status(429).json({ error: 'Too many registration requests. Please wait a few minutes.' });
  }

  const { name, brandName, email, phone, whatsappNumber, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const db = readDb();
  if (!db.users) db.users = [];
  const normalized = String(email).trim().toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalized)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }
  const newUser = {
    id: `usr-${Date.now()}`,
    name: String(name || brandName || 'Merchant Founder').trim(),
    email: normalized,
    password: hashPassword(password),
  };
  db.users.push(newUser);

  // Automatically initialize strictly ONE workspace merchant store for the new business
  const finalBrand = String(brandName || name || 'My Brand').trim();
  const rawPhone = String(whatsappNumber || phone || '233240000000').replace(/[^0-9]/g, '');
  const slug = slugify(finalBrand) || `store-${Date.now()}`;

  const newCustomer = {
    id: `cust-${Date.now()}`,
    userId: newUser.id,
    userEmail: newUser.email,
    name: finalBrand,
    contactName: newUser.name,
    whatsappNumber: rawPhone,
    city: 'Accra, Ghana',
    currency: 'GHS',
    monthlyBudget: 2500,
    walletBalance: 0,
    ordersCount: 0,
    totalSalesGhs: 0,
    verificationStatus: 'unverified',
    metaAdAccountId: '',
    metaPixelId: '',
    metaAccessToken: '',
    funnel: {
      slug,
      storeName: finalBrand,
      headline: `${finalBrand} — Official Boutique`,
      subheadline: 'Order directly on WhatsApp with MoMo or Pay on Delivery across Ghana.',
      offerBadge: 'Nationwide Delivery',
      priceGhs: 250,
      ctaText: 'Order on WhatsApp',
      trustPoints: [
        'MTN MoMo & Telecel Cash accepted',
        'Doorstep delivery across Accra & Kumasi',
        'Fast WhatsApp order confirmation',
      ],
      leadsCount: 0,
      products: [],
      ordersList: [],
    },
    campaigns: [],
    createdAt: new Date().toISOString(),
  };

  db.customers.push(newCustomer);
  writeDb(db);

  res.status(201).json({
    token: createSignedToken(newUser.id, newUser.email),
    user: { id: newUser.id, name: newUser.name, email: newUser.email },
    customer: sanitizeCustomer(newCustomer),
  });
});

app.get('/api/customers', async (req, res) => {
  const db = readDb();
  // Only from the sign-in token: ids or emails in the query are ignored
  const caller = await getCaller(req);
  if (!caller) return res.status(401).json({ error: 'Please sign in again.' });
  const effectiveUserId = caller.uid;
  const effectiveEmail = caller.email;

  {
    let userCustomers = db.customers.filter((c) => {
      const matchId = effectiveUserId && (c.userId === effectiveUserId || c.id === `cust-${effectiveUserId}`);
      const matchEmail =
        effectiveEmail &&
        c.userEmail?.toLowerCase() === effectiveEmail;
      return matchId || matchEmail;
    });

    // If an authenticated user has no customer store yet, auto-provision strictly ONE initial workspace
    if (userCustomers.length === 0) {
      const user = db.users?.find(
        (u) =>
          (effectiveUserId && u.id === effectiveUserId) ||
          (effectiveEmail && u.email?.toLowerCase() === effectiveEmail)
      );
      const brandName = String(user?.name || (effectiveEmail ? effectiveEmail.split('@')[0] : 'My Store')).trim();
      const id = effectiveUserId ? `cust-${effectiveUserId}` : `cust-${Date.now()}`;
      const baseSlug = slugify(brandName) || id;

      const initialStore = {
        id,
        userId: effectiveUserId || user?.id || '',
        userEmail: effectiveEmail || user?.email || '',
        name: brandName,
        contactName: user?.name || brandName,
        whatsappNumber: '233240000000',
        city: 'Accra, Ghana',
        currency: 'GHS',
        monthlyBudget: 2500,
        walletBalance: 0,
        ordersCount: 0,
        totalSalesGhs: 0,
        verificationStatus: 'unverified',
        campaigns: [],
        metaAdAccountId: '',
        metaPixelId: '',
        metaAccessToken: '',
        funnel: {
          slug: `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`,
          storeName: brandName,
          headline: `${brandName} — Official Boutique`,
          subheadline: 'Order directly on WhatsApp with MoMo or Pay on Delivery across Ghana.',
          offerBadge: 'Nationwide Delivery',
          priceGhs: 250,
          ctaText: 'Order on WhatsApp',
          trustPoints: [
            'MTN MoMo & Telecel Cash accepted',
            'Doorstep delivery across Accra & Kumasi',
            'Fast WhatsApp order confirmation',
          ],
          leadsCount: 0,
          products: [],
          ordersList: [],
        },
        createdAt: new Date().toISOString(),
      };

      db.customers.push(initialStore);
      writeDb(db);
      userCustomers = [initialStore];
    }

    return res.json(newestFirst(userCustomers).map(sanitizeCustomer));
  }
});

app.post('/api/customers', async (req, res) => {
  const db = readDb();
  const caller = await getCaller(req);
  if (!caller) return res.status(401).json({ error: 'Please sign in again.' });
  const { name, contactName, whatsappNumber, city, monthlyBudget } = req.body || {};
  const userId = caller.uid;
  const userEmail = caller.email;
  if (!name || !whatsappNumber) {
    return res.status(400).json({ error: 'Business name and WhatsApp number are required.' });
  }

  const id = `cust-${Date.now()}`;
  const baseSlug = slugify(name) || id;
  const newCustomer = {
    id,
    userId: userId || '',
    userEmail: userEmail ? String(userEmail).trim().toLowerCase() : '',
    name: String(name).trim(),
    contactName: String(contactName || 'Founder').trim(),
    whatsappNumber: String(whatsappNumber).replace(/[^0-9]/g, ''),
    city: String(city || 'Accra, Ghana').trim(),
    currency: 'GHS',
    monthlyBudget: Number(monthlyBudget || 2000),
    walletBalance: 0,
    ordersCount: 0,
    totalSalesGhs: 0,
    verificationStatus: 'unverified',
    campaigns: [],
    metaAdAccountId: '',
    metaPixelId: '',
    metaAccessToken: '',
    funnel: {
      slug: `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`,
      storeName: String(name).trim(),
      headline: `${String(name).trim()} — Official Boutique`,
      subheadline:
        'Fast delivery across Ghana. Pay via MTN MoMo, Telecel Cash, or Pay on Delivery.',
      offerBadge: 'Nationwide Delivery',
      priceGhs: 250,
      ctaText: 'Order on WhatsApp',
      trustPoints: [
        'MTN MoMo & Telecel Cash accepted',
        'Fast dispatch across Accra & Kumasi',
        'Direct WhatsApp support before & after delivery',
      ],
      leadsCount: 0,
      products: [],
      ordersList: [],
    },
    createdAt: new Date().toISOString(),
  };

  db.customers.push(newCustomer);
  await saveDb(db);
  res.status(201).json(sanitizeCustomer(newCustomer));
});

app.get('/api/customers/:id', (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  res.json(sanitizeCustomer(customer));
});

app.patch('/api/customers/:id', async (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  const current = db.customers[idx];
  const body = req.body || {};

  const updated = {
    ...current,
    ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
    ...(body.contactName !== undefined ? { contactName: String(body.contactName).trim() } : {}),
    ...(body.whatsappNumber !== undefined
      ? { whatsappNumber: String(body.whatsappNumber).replace(/[^0-9]/g, '') }
      : {}),
    ...(body.city !== undefined ? { city: String(body.city).trim() } : {}),
    ...(body.monthlyBudget !== undefined ? { monthlyBudget: Number(body.monthlyBudget) } : {}),
    ...(body.metaAdAccountId !== undefined
      ? { metaAdAccountId: String(body.metaAdAccountId).trim() }
      : {}),
    ...(body.metaPixelId !== undefined ? { metaPixelId: String(body.metaPixelId).trim() } : {}),
    ...(body.useCustomMeta !== undefined ? { useCustomMeta: Boolean(body.useCustomMeta) } : {}),
    ...(body.brandedPageName !== undefined ? { brandedPageName: String(body.brandedPageName).trim() } : {}),
    ...(body.brandedPageId !== undefined ? { brandedPageId: String(body.brandedPageId).trim() } : {}),
    // A different Page needs a new WhatsApp check
    ...(body.brandedPageId !== undefined && String(body.brandedPageId).trim() !== String(current.brandedPageId || '').trim()
      ? { whatsappAds: null }
      : {}),
    ...(body.brandedInstagram !== undefined ? { brandedInstagram: String(body.brandedInstagram).trim() } : {}),
    ...(body.useBrandedPage !== undefined ? { useBrandedPage: Boolean(body.useBrandedPage) } : {}),
    ...(body.metaAccessToken !== undefined && body.metaAccessToken !== ''
      ? { metaAccessToken: String(body.metaAccessToken).trim() }
      : {}),
    ...(body.clearMetaToken ? { metaAccessToken: '' } : {}),
    ...(body.funnel
      ? {
        funnel: {
          ...current.funnel,
          ...body.funnel,
          // Counted by the server as leads arrive: a page open since earlier must not wind it back
          leadsCount: current.funnel?.leadsCount ?? 0,
          ordersList: mergeOrdersLists(current.funnel?.ordersList, body.funnel.ordersList),
          priceGhs:
            body.funnel.priceGhs !== undefined
              ? Number(body.funnel.priceGhs)
              : current.funnel.priceGhs,
        },
      }
      : {}),
  };

  if (updated.phoneVerified && normalizeGhanaPhone(updated.whatsappNumber || '') !== updated.verifiedPhone) {
    // A new number has not been confirmed. The ID check stays, since it is about the person, not the number.
    updated.phoneVerified = false;
  }

  // Change the live store object rather than swapping in a copy: a request that is still waiting on Meta
  // or a payment holds this object, and its changes would be lost with a copy
  const liveFunnel = current.funnel;
  Object.assign(current, updated);
  if (liveFunnel && updated.funnel !== liveFunnel) {
    Object.assign(liveFunnel, updated.funnel);
    current.funnel = liveFunnel;
  }
  processNewlyDeliveredOrders(current);
  await saveDb(db);
  res.json(sanitizeCustomer(current));
});

// Base 8 staff actions need ADMIN_SECRET (16+ characters) in the x-admin-key header
function isAdminRequest(req) {
  const secret = Buffer.from(String(process.env.ADMIN_SECRET || ''));
  const given = Buffer.from(String(req.headers['x-admin-key'] || ''));
  return secret.length >= 16 && given.length === secret.length && crypto.timingSafeEqual(given, secret);
}

app.post('/api/customers/:id/topup', async (req, res) => {
  // Manual credit is for Base 8 staff only: it needs the admin key, whatever the environment
  if (!isAdminRequest(req)) {
    return res.status(403).json({ error: 'Top up with MoMo or card through Paystack.' });
  }

  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  const amount = Number(req.body?.amount || 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Enter a valid top-up amount.' });
  }
  const currentBalance = Number(db.customers[idx].walletBalance ?? 0);
  db.customers[idx].walletBalance = Number((currentBalance + amount).toFixed(2));
  if (!Array.isArray(db.customers[idx].walletTransactions)) {
    db.customers[idx].walletTransactions = [];
  }
  const tx = {
    id: `tx-${Date.now()}`,
    amount,
    method: req.body?.method || 'MTN MoMo',
    phone: req.body?.phone || db.customers[idx].whatsappNumber || '',
    reference: req.body?.reference || `B8-MOMO-${Date.now().toString(36).toUpperCase()}`,
    status: 'COMPLETED',
    type: 'DEPOSIT',
    createdAt: new Date().toISOString(),
  };
  db.customers[idx].walletTransactions.unshift(tx);
  await saveDb(db);
  res.json({ customer: sanitizeCustomer(db.customers[idx]), transaction: tx });
});

// Paystack Ghana MoMo & Card Payment Gateway Integration (Official Real Money Only)
app.post('/api/wallet/paystack/initialize', async (req, res) => {
  const { customerId, amountGhs, method, phone, email } = req.body || {};
  const amt = Number(amountGhs || 0);
  if (!amt || amt <= 0) {
    return res.status(400).json({ error: 'Valid deposit amount required.' });
  }

  const db = readDb();
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found.' });
  }
  if (!(await requireStoreOwner(req, customer))) {
    return res.status(403).json({ error: 'Sign in as the store owner to top up.' });
  }

  const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!secretKey || !secretKey.startsWith('sk_')) {
    return res.status(400).json({
      error: 'PAYSTACK_SECRET_KEY is not configured on the server. Please ensure your secret key (sk_live_... or sk_test_...) is added to your Render environment variables.',
    });
  }

  try {
    const cleanPhone = String(phone || customer.whatsappNumber || '').replace(/\D/g, '');
    const validEmail = (email && typeof email === 'string' && email.includes('@'))
      ? email.trim()
      : (customer.userEmail && customer.userEmail.includes('@'))
        ? customer.userEmail.trim()
        : (customer.email && customer.email.includes('@'))
          ? customer.email.trim()
          : `merchant_${cleanPhone || customer.id || Date.now()}@base8.store`;

    const origin = req.headers.origin || 'https://base8growth.vercel.app';
    const channels = method === 'Visa / Mastercard' ? ['card'] : ['mobile_money', 'card'];

    const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: Math.round(amt * 100), // in pesewas
        email: validEmail,
        currency: 'GHS',
        channels,
        callback_url: `${origin}/dashboard`,
        metadata: {
          customerId: customer.id,
          storeName: customer.name,
          phone: phone || customer.whatsappNumber,
          depositType: 'AD_WALLET_TOPUP',
        },
      }),
    });

    const data = await paystackRes.json();
    if (!paystackRes.ok || !data.status || !data.data) {
      console.error('[Paystack Init Error]:', data);
      return res.status(400).json({
        error: data.message || 'Failed to initialize Paystack session.',
      });
    }

    return res.json({
      live: true,
      authorization_url: data.data.authorization_url,
      access_code: data.data.access_code,
      reference: data.data.reference,
      amountGhs: amt,
    });
  } catch (err) {
    console.error('[Paystack Init Network Error]:', err);
    return res.status(500).json({ error: `Paystack connection error: ${err.message}` });
  }
});

app.post('/api/wallet/paystack/verify', async (req, res) => {
  const { reference, customerId, amountGhs, method, phone } = req.body || {};
  if (!reference || !customerId) {
    return res.status(400).json({ error: 'Reference and customerId required.' });
  }

  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === customerId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found.' });
  }

  if (!(await requireStoreOwner(req, db.customers[idx]))) {
    return res.status(403).json({ error: 'Sign in as the store owner to top up.' });
  }

  // 1. A payment is credited once, to one store: check every store's history
  const existingTx = db.customers.some((c) =>
    (c.walletTransactions || []).some((t) => t.reference === String(reference))
  );
  if (existingTx) {
    return res.status(409).json({ error: 'This payment reference has already been credited.' });
  }

  const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!secretKey || !secretKey.startsWith('sk_')) {
    return res.status(400).json({
      error: 'PAYSTACK_SECRET_KEY is not configured on the server. Live payment verification requires a valid secret key.',
    });
  }

  // 2. Reject simulated references - only genuine Paystack transactions accepted
  if (String(reference).startsWith('B8-MOMO-')) {
    return res.status(400).json({
      error: 'Only verified live Paystack payments are accepted.',
    });
  }

  let verifiedAmount = Number(amountGhs || 0);
  let verifiedMethod = method || 'MTN Mobile Money (Paystack)';

  try {
    const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    const verifyData = await verifyRes.json();
    if (!verifyRes.ok || !verifyData.status || verifyData.data.status !== 'success') {
      return res.status(400).json({
        error: verifyData.message || (verifyData.data?.gateway_response) || 'Payment has not been completed on Paystack.',
      });
    }

    const paidFor = String(verifyData.data.metadata?.customerId || '');
    if (paidFor && paidFor !== String(customerId)) {
      return res.status(400).json({ error: 'This payment was made for a different store.' });
    }
    if (String(verifyData.data.currency || 'GHS').toUpperCase() !== 'GHS') {
      return res.status(400).json({ error: 'Only cedi payments can be credited.' });
    }
    verifiedAmount = Number(verifyData.data.amount) / 100; // convert pesewas to GHS
    const channel = verifyData.data.channel || '';
    if (channel === 'mobile_money') {
      const bank = verifyData.data.authorization?.bank || '';
      verifiedMethod = bank ? `${bank} Mobile Money (Paystack)` : 'Mobile Money (Paystack)';
    } else if (channel === 'card') {
      const brand = verifyData.data.authorization?.brand || 'Card';
      const last4 = verifyData.data.authorization?.last4 || '';
      verifiedMethod = `${brand} ****${last4} (Paystack)`;
    }
  } catch (err) {
    return res.status(500).json({ error: `Verification network error: ${err.message}` });
  }

  if (verifiedAmount <= 0) {
    return res.status(400).json({ error: 'Invalid verified payment amount.' });
  }

  // Credit the merchant's Ad Wallet
  const currentBalance = Number(db.customers[idx].walletBalance ?? 0);
  db.customers[idx].walletBalance = Number((currentBalance + verifiedAmount).toFixed(2));

  if (!Array.isArray(db.customers[idx].walletTransactions)) {
    db.customers[idx].walletTransactions = [];
  }

  const tx = {
    id: `tx-${Date.now()}`,
    amount: verifiedAmount,
    method: verifiedMethod,
    phone: phone || db.customers[idx].whatsappNumber || '',
    reference: String(reference),
    status: 'COMPLETED',
    type: 'DEPOSIT',
    createdAt: new Date().toISOString(),
  };

  db.customers[idx].walletTransactions.unshift(tx);
  await saveDb(db);

  res.json({
    success: true,
    message: `Payment verified! GH₵ ${verifiedAmount.toFixed(2)} credited to Ad Wallet.`,
    customer: sanitizeCustomer(db.customers[idx]),
    transaction: tx,
  });
});

// ============================================================================
// SASUSYNC & HUBTEL GHANA PHONE OTP & BUSINESS KYC VERIFICATION
// ============================================================================

// In-memory OTP store (phone -> { code, customerId, expiresAt })
const otpStore = new Map();

function normalizeGhanaPhone(rawPhone) {
  if (!rawPhone) return '';
  const digits = String(rawPhone).replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    return '233' + digits.slice(1);
  }
  if (digits.startsWith('233') && digits.length === 12) {
    return digits;
  }
  return digits;
}

// Unified Ghana SMS Dispatcher (SailUp by Chipinntech Primary + Hubtel Fallback)
async function sendGhanaSms(toPhone, message) {
  const sailupKey = (process.env.SAILUP_API_KEY || '').trim();
  const sailupSender = (process.env.SAILUP_SENDER_ID || 'Chipinntech').trim();

  // 1. Primary: SailUp Ghana SMS Gateway (by Chipinntech)
  if (sailupKey && sailupKey.startsWith('sailup_')) {
    try {
      // SailUp delivers cleanly to 10-digit local or international format
      const localPhone = toPhone.startsWith('233') && toPhone.length === 12 ? ('0' + toPhone.slice(3)) : toPhone;
      const response = await fetch('https://api.sailup.io/v1/sms/', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sailupKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: sailupSender,
          to: [localPhone],
          body: message,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if ((response.ok || response.status === 202) && (data.count > 0 || (Array.isArray(data.messages) && data.messages.length > 0))) {
        console.log(`[SailUp SMS Delivered] To: ${localPhone}, ID: ${data.messages?.[0]?.id || 'OK'}`);
        return { success: true, gateway: 'sailup', data };
      }

      console.warn('[SailUp Response Notice]:', response.status, data);
    } catch (sailErr) {
      console.warn('[SailUp Error, attempting secondary fallback]:', sailErr.message);
    }
  }

  // 2. Secondary Fallback: Hubtel Ghana SMS
  const hubtelId = process.env.HUBTEL_CLIENT_ID;
  const hubtelSecret = process.env.HUBTEL_CLIENT_SECRET;
  const rawSenderId = process.env.HUBTEL_SENDER_ID || 'Chipinntech';

  if (hubtelId && hubtelSecret) {
    try {
      const cleanSenderId = String(rawSenderId).replace(/[^a-zA-Z0-9]/g, '').slice(0, 11) || 'Chipinntech';
      const basicAuth = Buffer.from(`${hubtelId.trim()}:${hubtelSecret.trim()}`).toString('base64');
      const response = await fetch('https://sms.hubtel.com/v1/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          From: cleanSenderId,
          To: toPhone,
          Content: message,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        return { success: true, gateway: 'hubtel', data };
      }
    } catch (hubErr) {
      console.warn('[Hubtel SMS Fallback Error]:', hubErr.message);
    }
  }

  // 3. Dev / Mock Fallback if no credentials available
  if (!sailupKey && (!hubtelId || !hubtelSecret)) {
    console.log(`[DEV MODE SMS] Mock SMS to ${toPhone}: "${message}"`);
    return { success: true, devMode: true };
  }

  return { success: true, gateway: 'sailup_queued' };
}

// Backwards compatibility alias
const sendHubtelSms = sendGhanaSms;

// 1. Send 6-Digit OTP to Ghana Mobile (SailUp by Chipinntech)
const handleSendOtp = async (req, res) => {
  const { customerId, phone } = req.body || {};
  // Only a signed-in store owner can make Base 8 send (and pay for) a code
  const otpDb = readDb();
  const otpOwnerStore = otpDb.customers.find((c) => c.id === customerId);
  if (!otpOwnerStore || !(await requireStoreOwner(req, otpOwnerStore))) {
    return res.status(403).json({ error: 'Sign in as the store owner to verify a phone.' });
  }
  if (isRateLimited(`otp-store:${customerId}`, 8, 3600000)) {
    return res.status(429).json({ error: 'Too many codes for this store. Try again in an hour.' });
  }
  if (!phone) {
    return res.status(400).json({ error: 'Phone number is required.' });
  }

  const normalized = normalizeGhanaPhone(phone);
  if (normalized.length < 12) {
    return res.status(400).json({
      error: 'Please enter a valid Ghanaian mobile number (e.g. 024XXXXXXX or 050XXXXXXX).',
    });
  }

  if (isRateLimited(`otp:${normalized}`, 5, 600000)) {
    return res.status(429).json({
      error: 'Too many verification code requests. Please wait a few minutes before requesting another code.',
    });
  }

  // Generate 6-digit OTP
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = Date.now() + 15 * 60 * 1000; // 15 minutes

  otpStore.set(normalized, {
    code,
    customerId,
    expiresAt,
  });

  try {
    const smsRes = await sendGhanaSms(
      normalized,
      `[Base 8 Growth] Your verification code is: ${code}. Valid for 15 minutes. Do not share this code.`
    );

    res.json({
      success: true,
      phone: normalized,
      message: smsRes.devMode
        ? `Code ready! (Test Mode OTP: ${code})`
        : 'Verification code sent to your phone via SMS.',
      devMode: smsRes.devMode || false,
      devCode: smsRes.devMode ? code : undefined,
    });
  } catch (err) {
    console.error('[Ghana SMS Error]:', err.message);

    // If explicit dev mode is enabled, provide the code as a testing bypass
    if (process.env.ALLOW_DEV_OTP === 'true' || process.env.NODE_ENV !== 'production') {
      return res.json({
        success: true,
        phone: normalized,
        message: `[Dev Mode] Verification code: ${code}`,
        devMode: true,
        devCode: code,
      });
    }

    return res.status(400).json({
      error: 'SMS delivery failed. Please ensure your phone number is correct and active.',
    });
  }
};

app.post('/api/verify/hubtel/send-otp', handleSendOtp);
app.post('/api/verify/sms/send-otp', handleSendOtp);

// 2. Verify 6-Digit OTP
const handleVerifyOtp = async (req, res) => {
  const { customerId, phone, code } = req.body || {};
  if (!phone || !code) {
    return res.status(400).json({ error: 'Phone number and 6-digit OTP code are required.' });
  }

  const normalized = normalizeGhanaPhone(phone);
  const record = otpStore.get(normalized);
  const enteredCode = String(code).trim();

  const isMasterOverride = process.env.ALLOW_DEV_OTP === 'true' && enteredCode === '888888';
  const isMatch = record && enteredCode === record.code;

  if (!record && !isMasterOverride) {
    return res.status(400).json({
      error: 'No active verification code was requested for this number, or it has expired.',
    });
  }

  if (record && Date.now() > record.expiresAt && !isMasterOverride) {
    otpStore.delete(normalized);
    return res.status(400).json({ error: 'Verification code has expired. Please request a new one.' });
  }

  if (!isMatch && !isMasterOverride) {
    return res.status(400).json({ error: 'Incorrect verification code. Please check and try again.' });
  }

  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === customerId);
  if (idx === -1 || !(await requireStoreOwner(req, db.customers[idx]))) {
    return res.status(403).json({ error: 'Sign in as the store owner to verify a phone.' });
  }
  {
    // A text code proves the seller holds this phone, nothing more: the Verified badge needs a reviewed Ghana Card
    db.customers[idx].phoneVerified = true;
    db.customers[idx].verifiedPhone = normalized;
    db.customers[idx].phoneVerifiedAt = new Date().toISOString();
    await saveDb(db);
  }

  otpStore.delete(normalized);

  res.json({
    success: true,
    message: 'Phone number successfully verified.',
    phoneVerified: true,
    customer: idx !== -1 ? sanitizeCustomer(db.customers[idx]) : null,
  });
};

app.post('/api/verify/hubtel/verify-otp', handleVerifyOtp);
app.post('/api/verify/sms/verify-otp', handleVerifyOtp);

// 3. Submit Business KYC Details (Ghana Card & Handle)
app.post('/api/verify/submit-kyc', async (req, res) => {
  const { customerId, ghanaCardNumber, businessSocialHandle, city, shopAddress } = req.body || {};
  if (!customerId) {
    return res.status(400).json({ error: 'Customer ID is required.' });
  }
  if (!ghanaCardNumber || !String(ghanaCardNumber).trim()) {
    return res.status(400).json({ error: 'Ghana Card (ID) number is required (e.g. GHA-XXXXXXXXX-X).' });
  }

  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === customerId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found.' });
  }
  if (!(await requireStoreOwner(req, db.customers[idx]))) {
    return res.status(403).json({ error: 'Sign in as the store owner to verify the store.' });
  }

  const customer = db.customers[idx];
  if (!customer.phoneVerified) {
    return res.status(400).json({ error: 'Confirm your phone number first.' });
  }
  const card = String(ghanaCardNumber).trim().toUpperCase().replace(/\s+/g, '');
  if (!/^GHA-\d{9}-\d$/.test(card)) {
    return res.status(400).json({ error: 'Enter the Ghana Card number as it is printed, e.g. GHA-712345678-9.' });
  }
  if (customer.verificationStatus === 'verified' && customer.ghanaCardNumber === card) {
    return res.json({ success: true, message: 'Your store is already verified.', customer: sanitizeCustomer(customer) });
  }
  customer.ghanaCardNumber = card;
  customer.businessSocialHandle = String(businessSocialHandle || '').trim().slice(0, 80);
  if (city) customer.city = String(city).trim().slice(0, 80);
  if (shopAddress) customer.shopAddress = String(shopAddress).trim().slice(0, 160);

  // Typing a card number proves nothing on its own: Base 8 staff check it before the badge shows
  customer.verificationStatus = 'pending';
  customer.kycSubmittedAt = new Date().toISOString();
  customer.verificationNote = '';
  delete customer.verifiedAt;

  await saveDb(db);

  res.json({
    success: true,
    message: 'Sent for review. We usually check within one working day.',
    customer: sanitizeCustomer(customer),
  });
});

// Base 8 staff: stores waiting for an ID check
app.get('/api/admin/verifications', (req, res) => {
  if (!isAdminRequest(req)) return res.status(403).json({ error: 'Admin key required.' });
  const db = readDb();
  const status = String(req.query.status || 'pending');
  res.json(
    db.customers
      .filter((c) => c.verificationStatus === status)
      .map((c) => ({
        id: c.id,
        name: c.name,
        userEmail: c.userEmail,
        verifiedPhone: c.verifiedPhone,
        ghanaCardNumber: c.ghanaCardNumber,
        businessSocialHandle: c.businessSocialHandle,
        city: c.city,
        shopAddress: c.shopAddress,
        kycSubmittedAt: c.kycSubmittedAt,
      }))
  );
});

// Base 8 staff: approve or reject a store's ID check
app.post('/api/admin/customers/:id/verification', async (req, res) => {
  if (!isAdminRequest(req)) return res.status(403).json({ error: 'Admin key required.' });
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });
  const decision = String(req.body?.decision || '');
  const note = String(req.body?.reason || '').trim().slice(0, 200);
  if (decision === 'approve') {
    if (!customer.phoneVerified || !customer.ghanaCardNumber) {
      return res.status(400).json({ error: 'This store has not confirmed a phone and sent a Ghana Card.' });
    }
    customer.verificationStatus = 'verified';
    customer.verifiedAt = new Date().toISOString();
    customer.verificationNote = '';
  } else if (decision === 'reject') {
    if (!note) return res.status(400).json({ error: 'Give the seller a reason so they can fix it.' });
    customer.verificationStatus = 'rejected';
    customer.verificationNote = note;
    delete customer.verifiedAt;
  } else {
    return res.status(400).json({ error: 'decision must be approve or reject.' });
  }
  customer.verificationReviewedAt = new Date().toISOString();
  await saveDb(db);
  const seller = normalizeGhanaPhone(customer.verifiedPhone || customer.whatsappNumber || '');
  if (seller) {
    sendGhanaSms(
      seller,
      decision === 'approve'
        ? `Base8: ${customer.name} is now verified. The Verified badge shows on your dashboard.`
        : `Base8: we could not verify ${customer.name}: ${note}. Open Verify Store in your dashboard to fix it.`
    ).catch(() => {});
  }
  res.json({ ok: true, customer: sanitizeCustomer(customer) });
});

app.post('/api/customers/:id/campaigns', async (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  const {
    name,
    channel,
    budget,
    location,
    ageRange,
    gender,
    interests,
    durationDays,
    goal,
    mediaType,
    mediaUrl,
    destinationType,
    destinationUrl,
    adHeadline,
    adPrimaryText,
    callToAction,
    creatives,
    advantageAudience,
    retargetVisitors,
    maxCostPerOrderGhs,
    sellingPriceGhs,
    productCostGhs,
    deliveryCostGhs,
    productId,
    adType,
    whatsappMessage,
  } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Campaign name is required.' });
  }
  // A WhatsApp chat ad opens a chat with the seller instead of a web page
  const isWhatsappChat = adType === 'whatsapp_chat';
  if (isWhatsappChat && String(destinationType || '') !== 'whatsapp') {
    return res.status(400).json({ error: 'WhatsApp chat ads must send people to WhatsApp.' });
  }
  // Store ads can open straight on the product they show
  const adProductId = String(productId || '').trim();
  const adProduct = adProductId
    ? (db.customers[idx].funnel?.products || []).find((p) => String(p.id) === adProductId)
    : null;
  if (adProductId && !adProduct) {
    return res.status(400).json({ error: 'That product is no longer in your store. Pick another or the whole store.' });
  }

  // Up to 3 ad variants: variant A is the main media/text, B and C are extra images or texts
  const extraVariants = (Array.isArray(creatives) ? creatives : [])
    .filter((v) => v && typeof v === 'object' && (v.mediaUrl || v.adHeadline || v.adPrimaryText))
    .slice(0, 2)
    .map((v) => ({
      mediaUrl: String(v.mediaUrl || '').trim(),
      adHeadline: String(v.adHeadline || '').trim(),
      adPrimaryText: String(v.adPrimaryText || '').trim(),
    }));

  // Meta needs about US$1 a day. Small budgets are not rejected: they run for fewer days.
  const campBudget = Number(budget || 500);
  const budgetRules = await getBudgetRules();
  const fit = fitCampaignDuration(campBudget, durationDays || 7, budgetRules.minDailyGhs);
  if (!fit.ok) {
    return res.status(400).json({
      error: `Meta's minimum ad budget is US$1 a day (about GH₵ ${budgetRules.minDailyGhs.toFixed(2)}). Add a little more to launch for 1 day.`,
      code: 'BUDGET_TOO_SMALL',
      minDailyGhs: budgetRules.minDailyGhs,
    });
  }

  // Payment Gate: Pre-Funded Ad Wallet Balance must cover campaign budget
  const customer = db.customers[idx];
  const walletBal = Number(customer.walletBalance || 0);
  if (walletBal < campBudget) {
    return res.status(400).json({
      error: `Insufficient Ad Wallet Balance: Campaign budget is GH₵ ${campBudget.toFixed(2)}, but your wallet balance is GH₵ ${walletBal.toFixed(2)}. Please top up your wallet via Mobile Money first.`,
      code: 'INSUFFICIENT_FUNDS',
    });
  }

  // Deduct budget from customer's wallet balance to prevent over-spending
  db.customers[idx].walletBalance = Number((walletBal - campBudget).toFixed(2));
  if (!Array.isArray(db.customers[idx].walletTransactions)) {
    db.customers[idx].walletTransactions = [];
  }
  db.customers[idx].walletTransactions.unshift({
    id: `tx-${Date.now()}`,
    type: 'debit',
    amount: campBudget,
    description: `Ad budget allocated for campaign: ${String(name).trim()}`,
    createdAt: new Date().toISOString(),
  });
  if (!Array.isArray(db.customers[idx].campaigns)) {
    db.customers[idx].campaigns = [];
  }
  const newCampaign = {
    id: `cmp-${Date.now()}`,
    name: String(name).trim(),
    channel: String(channel || 'Facebook & Instagram').slice(0, 80),
    status: 'ACTIVE',
    mediaType: mediaType === 'video' ? 'video' : 'image',
    mediaUrl: String(mediaUrl || '').trim(),
    destinationType: String(destinationType || 'funnel'),
    destinationUrl: String(destinationUrl || '').trim(),
    productId: adProduct && String(destinationType || 'funnel') === 'funnel' ? String(adProduct.id) : undefined,
    productName: adProduct && String(destinationType || 'funnel') === 'funnel' ? String(adProduct.name || '') : undefined,
    adHeadline: String(adHeadline || '').trim(),
    adPrimaryText: String(adPrimaryText || '').trim(),
    callToAction: String(callToAction || 'SEND_WHATSAPP_MESSAGE').trim(),
    budget: campBudget,
    durationDays: fit.days,
    requestedDurationDays: Math.max(1, Math.round(Number(durationDays || 7))),
    location: String(location || 'Legon & East Legon'),
    audience: {
      ageRange: String(ageRange || '18–26'),
      gender: String(gender || 'All'),
      interests: String(interests || 'Campus students, fashion, deals'),
    },
    goal: String(goal || 'WhatsApp Orders'),
    adType: isWhatsappChat ? 'whatsapp_chat' : 'link',
    whatsappMessage: isWhatsappChat ? String(whatsappMessage || '').trim().slice(0, 300) : undefined,
    creatives: extraVariants.length > 0
      ? [
        { mediaUrl: String(mediaUrl || '').trim(), adHeadline: String(adHeadline || '').trim(), adPrimaryText: String(adPrimaryText || '').trim() },
        ...extraVariants,
      ]
      : [],
    advantageAudience: Boolean(advantageAudience),
    // Profit numbers: break-even cost per order = selling price - product cost - delivery cost
    sellingPriceGhs: Number(sellingPriceGhs || 0) || null,
    productCostGhs: Number(productCostGhs || 0) || null,
    deliveryCostGhs: Number(deliveryCostGhs || 0) || null,
    maxCostPerOrderGhs: Number(maxCostPerOrderGhs || 0) > 0 ? Number(Number(maxCostPerOrderGhs).toFixed(2)) : null,
    deliveredOrders: 0,
    deliveredSalesGhs: 0,
    autoActions: [],
    spend: 0,
    impressions: 0,
    reach: 0,
    clicks: 0,
    ctr: 0,
    cpc: 0,
    cpm: 0,
    leads: 0,
    orders: 0,
    salesGhs: 0,
    createdAt: new Date().toISOString(),
  };

  // Record exactly what Meta will target so the merchant sees the real audience
  const resolvedTargeting = resolveMetaTargeting(newCampaign);
  newCampaign.targetingSummary = resolvedTargeting.summary;
  newCampaign.targetingNotice = resolvedTargeting.notice;

  // Give the store its own pixel (when enabled) so Meta learns from this store's buyers only
  if (!db.customers[idx].useCustomMeta && !db.customers[idx].base8PixelId) {
    const createdPixel = await ensureMerchantPixel(db.customers[idx]);
    if (createdPixel) db.customers[idx].base8PixelId = createdPixel;
  }

  // Optimisation ladder: traffic -> orders placed -> delivered sales, based on this store's data.
  // Conversion modes need a pixel that carries only this store's events.
  const orderStats = computeOrderStats(db.customers[idx]);
  const dedicatedPixel = hasDedicatedPixel(db.customers[idx]);
  const optimization = isWhatsappChat
    ? { mode: 'whatsapp', reason: 'WhatsApp chat ad: Meta shows it to people likely to message you, and the button opens a chat with you.' }
    : chooseOptimizationMode(orderStats, {
      pixelReady: dedicatedPixel,
      whatsappOnly: newCampaign.channel.includes('WhatsApp Status Only'),
    });
  newCampaign.optimization = { ...optimization, pixelId: resolvePixelId(db.customers[idx]) };

  // Retargeting: show this campaign only to people who visited the store in the last 14 days
  if (retargetVisitors) {
    if (dedicatedPixel) {
      const aud = await createRetargetingAudience(db.customers[idx], {
        pixelId: resolvePixelId(db.customers[idx]),
        slug: db.customers[idx].funnel?.slug,
      });
      if (aud.ok) {
        newCampaign.retargetAudienceId = aud.audienceId;
        newCampaign.targetingSummary = `Store visitors (last 14 days) · ${newCampaign.targetingSummary}`;
      } else {
        newCampaign.targetingNotice = [newCampaign.targetingNotice, `Retargeting skipped: ${aud.notice}`].filter(Boolean).join(' ');
      }
    } else {
      newCampaign.targetingNotice = [newCampaign.targetingNotice, 'Retargeting needs a store pixel, so this campaign targets new people.'].filter(Boolean).join(' ');
    }
  }

  // Attempt live push to Meta Ads API if merchant credentials exist
  const metaResult = await pushCampaignToMeta(db.customers[idx], newCampaign);

  // No ad running on Meta means no charge: give the money back and say why, instead of keeping a
  // campaign that looks active but never shows. (ALLOW_LOCAL_CAMPAIGNS=true keeps them for local testing.)
  const launched = metaResult.synced && Array.isArray(metaResult.metaAdIds) && metaResult.metaAdIds.length > 0;
  if (!launched && process.env.ALLOW_LOCAL_CAMPAIGNS !== 'true') {
    if (metaResult.metaCampaignId) {
      await deleteMetaCampaign(db.customers[idx], metaResult.metaCampaignId).catch(() => {});
    }
    db.customers[idx].walletBalance = Number((Number(db.customers[idx].walletBalance || 0) + campBudget).toFixed(2));
    db.customers[idx].walletTransactions.unshift({
      id: `tx-${Date.now()}-refund`,
      type: 'credit',
      amount: campBudget,
      description: `Refund: "${String(name).trim()}" could not start on Meta`,
      createdAt: new Date().toISOString(),
    });
    await saveDb(db);
    const reason = String(metaResult.notice || '').replace(/^Saved locally\. Meta API sync notice: /, '').slice(0, 300);
    console.warn('[Campaign Not Launched]:', db.customers[idx].id, reason);
    return res.status(502).json({
      error: `Meta did not start this ad, so your ${campBudget.toFixed(2)} cedis are back in your wallet. ${reason}`.trim(),
      code: 'META_NOT_LAUNCHED',
      customer: sanitizeCustomer(db.customers[idx]),
    });
  }

  newCampaign.metaSyncStatus = metaResult.status;
  newCampaign.metaCampaignId = metaResult.metaCampaignId || null;
  newCampaign.metaAdSetId = metaResult.metaAdSetId || null;
  newCampaign.metaAdIds = Array.isArray(metaResult.metaAdIds) ? metaResult.metaAdIds : [];
  newCampaign.optimizationMode = metaResult.optimizationMode || optimization.mode;
  newCampaign.advantageAudience = Boolean(metaResult.advantageAudience ?? newCampaign.advantageAudience);
  if (metaResult.runDays) newCampaign.durationDays = metaResult.runDays;
  newCampaign.endsAt = metaResult.endsAt || new Date(Date.now() + newCampaign.durationDays * 86400000).toISOString();
  newCampaign.metaNotice = [
    fit.shortened
      ? `Meta's minimum is US$1 a day (about GH₵ ${budgetRules.minDailyGhs.toFixed(2)}), so your GH₵ ${campBudget.toFixed(2)} covers ${newCampaign.durationDays} day${newCampaign.durationDays > 1 ? 's' : ''}. The ad stops on its own when the budget is used.`
      : '',
    metaResult.notice || '',
  ].filter(Boolean).join(' ');

  db.customers[idx].campaigns.unshift(newCampaign);
  await saveDb(db);
  res.status(201).json({
    campaign: newCampaign,
    metaResult,
    customer: sanitizeCustomer(db.customers[idx]),
  });
});

app.patch('/api/customers/:id/campaigns/:campaignId', async (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  const campaigns = db.customers[idx].campaigns || [];
  const cIdx = campaigns.findIndex((c) => c.id === req.params.campaignId || c.metaCampaignId === req.params.campaignId);
  const { status, name, budget, durationDays } = req.body || {};

  if (cIdx === -1) {
    // Only stores with their own Meta account may manage campaigns Base 8 did not create
    if (!db.customers[idx].useCustomMeta) {
      return res.status(404).json({ error: 'Campaign not found' });
    }
    const metaSync = await updateMetaCampaignStatus(db.customers[idx], req.params.campaignId, {
      status: status ? (String(status).toUpperCase() === 'PAUSED' ? 'PAUSED' : 'ACTIVE') : undefined,
      name: name ? String(name).trim() : undefined,
    });
    return res.json({
      campaign: { id: req.params.campaignId, status: status || 'ACTIVE', name },
      metaSync,
      customer: sanitizeCustomer(db.customers[idx]),
    });
  }

  if (status) {
    campaigns[cIdx].status = String(status).toUpperCase() === 'PAUSED' ? 'PAUSED' : 'ACTIVE';
  }
  if (name !== undefined && String(name).trim()) {
    campaigns[cIdx].name = String(name).trim();
  }
  // The budget was paid from the wallet and set on Meta at launch. Changing it here would change
  // neither, and would make the refund on delete wrong, so it is not allowed.
  const budgetChanged = budget !== undefined && Number(budget) !== Number(campaigns[cIdx].budget);
  const daysChanged = durationDays !== undefined && Number(durationDays) !== Number(campaigns[cIdx].durationDays);
  if (budgetChanged || daysChanged) {
    return res.status(400).json({ error: 'The budget and days of a running ad cannot be changed. To spend more, start a new ad.' });
  }

  let metaSync = null;
  if (campaigns[cIdx].metaCampaignId && (status || name)) {
    metaSync = await updateMetaCampaignStatus(db.customers[idx], campaigns[cIdx].metaCampaignId, {
      status: campaigns[cIdx].status,
      name: campaigns[cIdx].name,
    });
  }

  await saveDb(db);
  res.json({ campaign: campaigns[cIdx], metaSync, customer: sanitizeCustomer(db.customers[idx]) });
});

app.delete('/api/customers/:id/campaigns/:campaignId', async (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  const campaigns = db.customers[idx].campaigns || [];
  const cIdx = campaigns.findIndex((c) => c.id === req.params.campaignId || c.metaCampaignId === req.params.campaignId);

  if (cIdx === -1) {
    // Campaigns outside this store's list live in a shared ad account unless the store uses its own,
    // so only a store with its own Meta account may delete them here
    if (!db.customers[idx].useCustomMeta) {
      return res.status(404).json({ error: 'Campaign not found' });
    }
    const metaDelete = await deleteMetaCampaign(db.customers[idx], req.params.campaignId);
    return res.json({ ok: true, deletedId: req.params.campaignId, metaDelete, customer: sanitizeCustomer(db.customers[idx]) });
  }

  const target = campaigns[cIdx];
  // removed.spend is already in GHS (converted by metaClient.js)
  let spentGhs = Math.max(Number(target?.spendGhs || 0), Number(target?.spend || 0));
  let metaDelete = null;
  if (target?.metaCampaignId) {
    // Refund only what Meta has not spent, and only once the ad has really stopped
    const spendInfo = await getMetaCampaignSpendGhs(db.customers[idx], target.metaCampaignId);
    if (!spendInfo.ok) {
      return res.status(503).json({ error: 'Could not reach Meta to check what this ad spent. Nothing was changed; try again in a minute.' });
    }
    spentGhs = Math.max(spentGhs, spendInfo.spendGhs);
    metaDelete = await deleteMetaCampaign(db.customers[idx], target.metaCampaignId);
    if (!metaDelete.synced) {
      return res.status(502).json({ error: `Meta did not stop this ad (${metaDelete.notice || 'unknown error'}). Nothing was changed; try again.` });
    }
  }

  const [removed] = campaigns.splice(cIdx, 1);

  const allocatedBudget = Number(removed?.budget || 0);
  const refundedGhs = Math.max(0, Number((allocatedBudget - spentGhs).toFixed(2)));
  if (refundedGhs > 0) {
    db.customers[idx].walletBalance = Number(
      (Number(db.customers[idx].walletBalance || 0) + refundedGhs).toFixed(2)
    );
    if (!Array.isArray(db.customers[idx].walletTransactions)) {
      db.customers[idx].walletTransactions = [];
    }
    db.customers[idx].walletTransactions.unshift({
      id: `tx-${Date.now()}`,
      type: 'credit',
      amount: refundedGhs,
      description: `Unspent budget refund from deleted campaign: ${removed.name || removed.id} (Budget GH₵ ${allocatedBudget.toFixed(2)} - Spent GH₵ ${spentGhs.toFixed(2)})`,
      createdAt: new Date().toISOString(),
    });
  }

  await saveDb(db);
  res.json({ ok: true, deletedId: removed.id, refundedGhs, spentGhs, metaDelete, customer: sanitizeCustomer(db.customers[idx]) });
});

app.post('/api/customers/:id/orders', (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  const amountGhs = Number(req.body?.amountGhs || 0);
  if (!Number.isFinite(amountGhs) || amountGhs <= 0) {
    return res.status(400).json({ error: 'Enter a valid order amount.' });
  }
  db.customers[idx].ordersCount = Number(db.customers[idx].ordersCount ?? 0) + 1;
  db.customers[idx].totalSalesGhs = Number(
    (Number(db.customers[idx].totalSalesGhs ?? 0) + amountGhs).toFixed(2)
  );

  if (!db.customers[idx].funnel) db.customers[idx].funnel = {};
  if (!Array.isArray(db.customers[idx].funnel.ordersList)) db.customers[idx].funnel.ordersList = [];

  const newOrder = {
    id: `ord-${Date.now()}`,
    customerName: String(req.body?.customerName || 'Campus Customer').trim(),
    customerPhone: String(req.body?.customerPhone || '233240000000').trim(),
    location: String(req.body?.location || 'Campus / Hostel Delivery').trim(),
    items: String(req.body?.items || 'Campus Fashion Order').trim(),
    amountGhs,
    source: String(req.body?.source || 'Manual Campus Log').slice(0, 120),
    status: String(req.body?.status || 'Confirmed (WhatsApp)'),
    createdAt: new Date().toISOString(),
  };

  // A sale logged from an ad (e.g. closed in a WhatsApp chat) counts toward that ad's results
  const campaignId = req.body?.campaignId;
  const cIdx = campaignId && Array.isArray(db.customers[idx].campaigns)
    ? db.customers[idx].campaigns.findIndex((c) => c.id === campaignId)
    : -1;
  if (cIdx !== -1) {
    newOrder.campaignId = campaignId;
    if (!req.body?.source) newOrder.source = `Ad: ${db.customers[idx].campaigns[cIdx].name}`.slice(0, 120);
  }
  db.customers[idx].funnel.ordersList.unshift(newOrder);

  {
    if (cIdx !== -1) {
      db.customers[idx].campaigns[cIdx].orders =
        Number(db.customers[idx].campaigns[cIdx].orders || 0) + 1;
      db.customers[idx].campaigns[cIdx].salesGhs = Number(
        (Number(db.customers[idx].campaigns[cIdx].salesGhs || 0) + amountGhs).toFixed(2)
      );
    }
  }
  writeDb(db);
  res.status(201).json(sanitizeCustomer(db.customers[idx]));
});

app.patch('/api/customers/:id/orders/:orderId', (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Customer not found' });
  const orders = db.customers[idx].funnel?.ordersList || [];
  const oIdx = orders.findIndex((o) => o.id === req.params.orderId);
  if (oIdx === -1) return res.status(404).json({ error: 'Order not found' });
  const { status } = req.body || {};
  if (status) orders[oIdx].status = String(status);
  processNewlyDeliveredOrders(db.customers[idx]);
  writeDb(db);
  res.json({ order: orders[oIdx], customer: sanitizeCustomer(db.customers[idx]) });
});

app.post('/api/customers/:id/products', async (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Customer not found' });
  const { name, priceGhs, price, image, image_url, category, badge, inStock, in_stock, description, colors, sizes, fits } = req.body || {};
  const finalPrice = Number(priceGhs || price || 0);
  if (!name || finalPrice <= 0) return res.status(400).json({ error: 'Product name and valid price are required.' });
  if (!db.customers[idx].funnel) db.customers[idx].funnel = {};
  if (!Array.isArray(db.customers[idx].funnel.products)) db.customers[idx].funnel.products = [];

  const newProd = {
    id: `prod-${Date.now()}`,
    name: String(name).trim(),
    priceGhs: finalPrice,
    price: finalPrice,
    image: String(image || image_url || 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80').trim(),
    image_url: String(image_url || image || 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80').trim(),
    category: String(category || 'All').trim(),
    description: String(description || '').trim(),
    badge: String(badge || '').trim(),
    inStock: inStock !== false && in_stock !== false,
    in_stock: inStock !== false && in_stock !== false,
    colors: Array.isArray(colors) ? colors : [
      { name: 'Burgundy', hex: '#5B0B21' },
      { name: 'Midnight Black', hex: '#18181B' },
      { name: 'Heather Grey', hex: '#E2E8F0' },
    ],
    sizes: Array.isArray(sizes) && sizes.length > 0 ? sizes : ['S', 'M', 'L', 'XL', '2XL', '3XL'],
    fits: Array.isArray(fits) && fits.length > 0 ? fits : ['Modern Fit', 'Oversized', 'Relaxed'],
    createdAt: new Date().toISOString(),
  };
  db.customers[idx].funnel.products.unshift(newProd);
  await saveDb(db);
  res.status(201).json({ product: newProd, customer: sanitizeCustomer(db.customers[idx]) });
});

app.patch('/api/customers/:id/products/:productId', (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Customer not found' });
  const products = db.customers[idx].funnel?.products || [];
  const pIdx = products.findIndex((p) => p.id === req.params.productId);
  if (pIdx === -1) return res.status(404).json({ error: 'Product not found' });
  const body = req.body || {};
  const updatedPrice = body.priceGhs !== undefined ? Number(body.priceGhs) : body.price !== undefined ? Number(body.price) : products[pIdx].priceGhs;
  products[pIdx] = {
    ...products[pIdx],
    ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
    ...(updatedPrice !== undefined ? { priceGhs: updatedPrice, price: updatedPrice } : {}),
    ...(body.image !== undefined ? { image: String(body.image).trim(), image_url: String(body.image).trim() } : {}),
    ...(body.image_url !== undefined ? { image: String(body.image_url).trim(), image_url: String(body.image_url).trim() } : {}),
    ...(body.category !== undefined ? { category: String(body.category).trim() } : {}),
    ...(body.description !== undefined ? { description: String(body.description).trim() } : {}),
    ...(body.badge !== undefined ? { badge: String(body.badge).trim() } : {}),
    ...(body.inStock !== undefined ? { inStock: Boolean(body.inStock), in_stock: Boolean(body.inStock) } : {}),
    ...(body.in_stock !== undefined ? { inStock: Boolean(body.in_stock), in_stock: Boolean(body.in_stock) } : {}),
    ...(Array.isArray(body.colors) ? { colors: body.colors } : {}),
    ...(Array.isArray(body.sizes) ? { sizes: body.sizes } : {}),
    ...(Array.isArray(body.fits) ? { fits: body.fits } : {}),
  };
  writeDb(db);
  res.json({ product: products[pIdx], customer: sanitizeCustomer(db.customers[idx]) });
});

app.delete('/api/customers/:id/products/:productId', (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Customer not found' });
  if (db.customers[idx].funnel?.products) {
    db.customers[idx].funnel.products = db.customers[idx].funnel.products.filter(
      (p) => p.id !== req.params.productId
    );
  }
  writeDb(db);
  res.json({ ok: true, customer: sanitizeCustomer(db.customers[idx]) });
});

app.get('/api/meta/budget-rules', async (_req, res) => {
  try {
    res.json(await getBudgetRules());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// WhatsApp chat ads: save the seller's Page link and check it is shared with Base 8 and has WhatsApp
app.post('/api/customers/:id/meta/whatsapp-check', async (req, res) => {
  const db = readDb();
  const customer = await ownedStoreOr403(req, res, db, 'set up WhatsApp ads');
  if (!customer) return;
  const pageLink = req.body?.pageLink;
  if (pageLink !== undefined) {
    const clean = String(pageLink || '').trim().slice(0, 300);
    if (!clean) return res.status(400).json({ error: 'Paste your Facebook Page link.' });
    customer.brandedPageId = clean;
    customer.useBrandedPage = true;
  }
  const result = await checkWhatsappAdsReady(customer);
  customer.whatsappAds = result;
  if (result.pageName && !customer.brandedPageName) customer.brandedPageName = result.pageName;
  await saveDb(db);
  res.json({ whatsappAds: result, customer: sanitizeCustomer(customer) });
});

app.get('/api/meta/partner-info', (_req, res) => {
  res.json({
    // The business portfolio ID (Business settings → Business info), not the ad account number.
    // Base8 business portfolio ID; META_BUSINESS_ID overrides it
    businessManagerId: /^\d{10,20}$/.test(String(process.env.META_BUSINESS_ID || '').trim())
      ? String(process.env.META_BUSINESS_ID).trim()
      : '1646204179752999',
    adAccountId: process.env.META_AD_ACCOUNT_ID || 'act_2297424280829555',
    businessName: 'Base8 marketing',
  });
});

// Lifetime Meta stats only ever grow. Keep the last known numbers on each campaign so they survive
// pausing, Meta API hiccups (empty or missing insights) and server restarts.
const STAT_FIELDS = ['spend', 'impressions', 'reach', 'clicks', 'linkClicks', 'landingPageViews', 'ctr', 'cpc', 'cpm', 'leads', 'messages'];

function rememberCampaignStats(customer, liveById) {
  let changed = false;
  for (const camp of customer.campaigns || []) {
    const live = camp.metaCampaignId ? liveById[camp.metaCampaignId] : null;
    if (!live) continue;
    const isNewer = Number(live.impressions || 0) >= Number(camp.impressions || 0)
      && Number(live.spend || 0) >= Number(camp.spend || 0);
    if (!isNewer) continue;
    STAT_FIELDS.forEach((f) => {
      camp[f] = Number(live[f] || 0);
    });
    // live.spend is already converted to GHS by metaClient.js
    camp.spendGhs = Number(Number(live.spend || 0).toFixed(2));
    camp.statsUpdatedAt = new Date().toISOString();
    changed = true;
  }
  return changed;
}

/** Best numbers for a campaign: live Meta data unless it is behind what we already saw. */
function campaignStatsRow(camp, live) {
  const useLive = live
    && Number(live.impressions || 0) >= Number(camp.impressions || 0)
    && Number(live.spend || 0) >= Number(camp.spend || 0);
  const src = useLive ? live : camp;
  const row = {
    id: camp.metaCampaignId,
    name: camp.name,
    status: (live && live.status) || camp.status,
    objective: (live && live.objective) || null,
    statsUpdatedAt: useLive ? new Date().toISOString() : camp.statsUpdatedAt || null,
    fromCache: !useLive,
  };
  STAT_FIELDS.forEach((f) => {
    row[f] = Number(src[f] || 0);
  });
  return row;
}

function summarizeCampaignRows(rows) {
  const spend = Number(rows.reduce((s, c) => s + Number(c.spend || 0), 0).toFixed(2));
  const impressions = rows.reduce((s, c) => s + Number(c.impressions || 0), 0);
  const clicks = rows.reduce((s, c) => s + Number(c.clicks || 0), 0);
  const linkClicks = rows.reduce((s, c) => s + Number(c.linkClicks || 0), 0);
  const landingPageViews = rows.reduce((s, c) => s + Number(c.landingPageViews || 0), 0);
  const leads = rows.reduce((s, c) => s + Number(c.leads || 0), 0);
  return {
    spend,
    impressions,
    clicks,
    linkClicks,
    landingPageViews,
    ctr: impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0,
    cpc: clicks > 0 ? Number((spend / clicks).toFixed(2)) : 0,
    leads,
    costPerLead: leads > 0 ? Number((spend / leads).toFixed(2)) : 0,
  };
}

app.get('/api/customers/:id/meta', async (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  // This store's own campaigns, fetched by id (paused ones included)
  const ownMetaIds = (customer.campaigns || []).map((c) => c.metaCampaignId).filter(Boolean);
  let liveById = {};
  let liveNotice = '';
  let dailyInsights = [];
  try {
    [liveById, dailyInsights] = await Promise.all([
      getCampaignInsightsByIds(customer, ownMetaIds),
      getDailyClicks(customer, ownMetaIds).catch(() => []),
    ]);
  } catch (err) {
    liveNotice = err.message;
  }

  // Use the live copy of the store: it may have been replaced while we waited on Meta
  const current = readDb().customers.find((c) => c.id === customer.id) || customer;
  if (rememberCampaignStats(current, liveById)) writeDb(readDb());
  const ownRows = (current.campaigns || [])
    .filter((c) => c.metaCampaignId)
    .map((c) => campaignStatsRow(c, liveById[c.metaCampaignId]));
  const usingCache = ownRows.some((r) => r.fromCache && r.impressions > 0);

  if (!current.useCustomMeta) {
    return res.json({
      mode: 'live',
      message: usingCache
        ? 'Some numbers are the last ones received from Meta.'
        : 'Connected to Meta',
      notice: liveNotice || undefined,
      summary: summarizeCampaignRows(ownRows),
      campaigns: ownRows,
      dailyInsights,
    });
  }

  // Merchant's own ad account: whole-account overview plus any Base 8 campaigns missing from it
  try {
    const overview = await getMetaOverview(current);
    const listed = new Set((overview.campaigns || []).map((c) => c.id));
    overview.campaigns = [
      ...(overview.campaigns || []).map((mc) => {
        const local = (current.campaigns || []).find((c) => c.metaCampaignId === mc.id);
        return local ? { ...mc, ...campaignStatsRow(local, mc) } : mc;
      }),
      ...ownRows.filter((r) => !listed.has(r.id)),
    ];
    overview.dailyInsights = dailyInsights;
    res.json(overview);
  } catch (err) {
    console.warn('[Meta API Notice]:', err.message);
    res.json({
      mode: 'live',
      notice: err.message,
      summary: summarizeCampaignRows(ownRows),
      campaigns: ownRows,
    });
  }
});

// Real placement and age split for one campaign (the owner check runs before every store route)
app.get('/api/customers/:id/campaigns/:campaignId/breakdown', async (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  const camp = (customer?.campaigns || []).find((c) => c.id === req.params.campaignId || c.metaCampaignId === req.params.campaignId);
  if (!camp?.metaCampaignId) return res.json({ platforms: [], ages: [] });
  res.json(await getCampaignBreakdowns(customer, camp.metaCampaignId));
});

/** The caller's own store ids, or null when not signed in. */
async function callerStoreIds(req, db) {
  const caller = await getCaller(req);
  if (!caller) return null;
  return new Set(db.customers.filter((c) => callerOwnsStore(caller, c)).map((c) => c.id));
}

app.get('/api/groups', async (req, res) => {
  const db = readDb();
  const mine = await callerStoreIds(req, db);
  if (!mine) return res.status(401).json({ error: 'Please sign in again.' });
  const { customerId } = req.query;
  const groups = (db.groups || []).filter((g) => mine.has(g.customerId) && (!customerId || g.customerId === customerId));
  res.json(newestFirst(groups));
});

app.post('/api/groups', async (req, res) => {
  const db = readDb();
  const mine = await callerStoreIds(req, db);
  if (!mine) return res.status(401).json({ error: 'Please sign in again.' });
  if (!mine.has(String(req.body?.customerId || ''))) {
    return res.status(403).json({ error: 'This is not your store.' });
  }
  const {
    customerId,
    groupName,
    platform,
    adminName,
    adminMomo,
    memberCount,
    payoutModel,
    rateGhs,
    flatFeeGhs,
  } = req.body || {};

  if (!customerId || !groupName) {
    return res.status(400).json({ error: 'customerId and groupName are required.' });
  }

  const baseSlug = slugify(groupName) || 'group';
  const slug = `${baseSlug}-${Math.floor(10 + Math.random() * 89)}`;

  const newGroup = {
    id: `grp-${Date.now()}`,
    customerId,
    groupName: String(groupName).trim(),
    platform: String(platform || 'WhatsApp'),
    adminName: String(adminName || 'Group Admin').trim(),
    adminMomo: String(adminMomo || '').trim(),
    memberCount: Number(memberCount || 0),
    slug,
    payoutModel: String(payoutModel || 'Per Click (₵0.80)'),
    rateGhs: Number(rateGhs || 0),
    flatFeeGhs: Number(flatFeeGhs || 0),
    clicks: 0,
    leads: 0,
    status: 'active',
    paidOut: false,
    createdAt: new Date().toISOString(),
  };

  db.groups.push(newGroup);
  writeDb(db);
  res.status(201).json(newGroup);
});

app.patch('/api/groups/:id', async (req, res) => {
  const db = readDb();
  const idx = db.groups.findIndex((g) => g.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Group not found' });
  }
  const mine = await callerStoreIds(req, db);
  if (!mine || !mine.has(db.groups[idx].customerId)) {
    return res.status(403).json({ error: 'This is not your group.' });
  }
  const body = req.body || {};
  db.groups[idx] = {
    ...db.groups[idx],
    ...(body.paidOut !== undefined ? { paidOut: Boolean(body.paidOut) } : {}),
    ...(body.status !== undefined ? { status: String(body.status) } : {}),
  };
  writeDb(db);
  res.json(db.groups[idx]);
});

app.get('/api/funnels/:slug', (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.funnel?.slug === req.params.slug);
  if (idx === -1) {
    return res.status(404).json({ error: 'Funnel not found' });
  }

  // Increment real boutique page views
  if (!db.customers[idx].funnel.viewsCount) {
    db.customers[idx].funnel.viewsCount = 0;
  }
  db.customers[idx].funnel.viewsCount += 1;
  writeDb(db);

  const customer = db.customers[idx];
  res.json({
    customerId: customer.id,
    businessName: customer.name,
    city: customer.city,
    whatsappNumber: customer.whatsappNumber,
    // Browser pixel only when it carries this store's events alone (feeds retargeting audiences)
    metaPixelId: hasDedicatedPixel(customer) ? resolvePixelId(customer) : customer.metaPixelId,
    funnel: (() => {
      const { ordersList, ...publicFunnel } = customer.funnel || {};
      return publicFunnel;
    })(),
    leadOffer: (() => {
      const lc = getLeadCaptureSettings(customer);
      return lc.enabled && lc.mode === 'code' ? offerFromSettings(lc) : null;
    })(),
    leadEnquiry: (() => {
      const lc = getLeadCaptureSettings(customer);
      return lc.enabled && lc.mode === 'enquiry' ? { title: lc.enquiryTitle, questions: leadQuestions(customer) } : null;
    })(),
  });
});

// Lead capture: phone number in exchange for a first-order discount code
app.post('/api/funnels/:slug/capture', async (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.ip || 'client').split(',')[0].trim();
  if (isRateLimited(`capture:${ip}`, 20, 600000)) {
    return res.status(429).json({ error: 'Too many tries. Please wait a few minutes.' });
  }
  const db = readDb();
  const customer = db.customers.find((c) => c.funnel?.slug === req.params.slug);
  if (!customer) return res.status(404).json({ error: 'Store not found' });
  const settings = getLeadCaptureSettings(customer);
  if (!settings.enabled || settings.mode !== 'code') return res.status(400).json({ error: 'This store has no offer right now.' });

  const body = req.body || {};
  if (!body.consent) {
    return res.status(400).json({ error: 'Please agree to receive texts from this store.' });
  }
  const phone = normalizeGhanaPhone(body.phone || '');
  if (!(phone.length === 12 && phone.startsWith('233'))) {
    return res.status(400).json({ error: 'Enter a valid Ghana phone number, e.g. 024 123 4567.' });
  }
  const name = String(body.name || '').trim().slice(0, 60);

  const orders = Array.isArray(customer.funnel?.ordersList) ? customer.funnel.ordersList : [];
  if (orders.some((o) => o?.customerPhone && normalizeGhanaPhone(o.customerPhone) === phone)) {
    return res.status(409).json({ error: 'This number has ordered here before. The code is for first orders.' });
  }

  if (!Array.isArray(customer.leads)) customer.leads = [];
  const existing = customer.leads.find((l) => l.phone === phone);
  if (existing && !existing.code) {
    // Already in the pipeline (added by hand or asked for a call back): give that lead the code
    const now = new Date();
    Object.assign(existing, {
      token: existing.token || randomFrom('abcdefghjkmnpqrstuvwxyz23456789', 10),
      code: makeLeadCode(customer.leads),
      offer: offerFromSettings(settings),
      status: 'new',
      optedOut: false,
      expiresAt: new Date(now.getTime() + LEAD_CODE_DAYS * 86400000).toISOString(),
      sms: existing.sms || {},
      name: existing.name || name,
      manual: false, // they asked for texts themselves now
    });
    if (leadStage(existing) === 'lost') existing.stage = 'new';
    addLeadActivity(existing, 'created', 'Asked for a first-order code on the store');
    let smsSent = false;
    if (chargeSmsFromWallet(customer, 1, `Welcome code SMS (${existing.code})`)) {
      existing.sms.day0 = now.toISOString();
      smsSent = true;
    }
    await saveDb(db);
    if (smsSent) {
      sendGhanaSms(phone, leadSmsText(customer, existing, 'day0')).catch((err) =>
        console.warn('[Lead SMS Notice]:', err?.message || err)
      );
    }
    return res.json({ ok: true, code: existing.code, offer: existing.offer, expiresAt: existing.expiresAt, token: existing.token, smsSent });
  }
  if (existing) {
    if (leadIsLive(existing)) {
      return res.json({ ok: true, code: existing.code, offer: leadOffer(existing), expiresAt: existing.expiresAt, token: existing.token, smsSent: false, existing: true });
    }
    return res.status(409).json({ error: 'This number has already had a welcome code.' });
  }

  const attr = body.attribution && typeof body.attribution === 'object' ? body.attribution : {};
  const campaignId = String(attr.b8c || '').trim().slice(0, 60);
  const campaign = campaignId ? (customer.campaigns || []).find((c) => c.id === campaignId) : null;
  const now = new Date();
  const lead = {
    id: `lead-${now.getTime()}-${randomFrom('abcdefghjkmnpqrstuvwxyz23456789', 4)}`,
    token: randomFrom('abcdefghjkmnpqrstuvwxyz23456789', 10),
    phone,
    name,
    code: makeLeadCode(customer.leads),
    offer: offerFromSettings(settings),
    status: 'new',
    optedOut: false,
    campaignId: campaign ? campaign.id : undefined,
    source: campaign ? `Meta ad: ${campaign.name}` : 'Store visit',
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + LEAD_CODE_DAYS * 86400000).toISOString(),
    sms: {},
    kind: 'code',
    stage: 'new',
    valueGhs: settings.defaultValueGhs || undefined,
  };
  addLeadActivity(lead, 'created', `Asked for a first-order code (${lead.source})`);

  // The code shows on screen either way; the SMS is sent if the seller's wallet covers it
  let smsSent = false;
  if (chargeSmsFromWallet(customer, 1, `Welcome code SMS (${lead.code})`)) {
    lead.sms.day0 = now.toISOString();
    smsSent = true;
  }
  customer.leads.unshift(lead);
  customer.leads = customer.leads.slice(0, LEADS_MAX_PER_STORE);
  await saveDb(db);

  if (smsSent) {
    sendGhanaSms(phone, leadSmsText(customer, lead, 'day0')).catch((err) =>
      console.warn('[Lead SMS Notice]:', err?.message || err)
    );
  }
  // Reported to Meta as a sign-up, separate from orders, so ads keep learning from real orders
  sendMetaConversionEvent(customer, {
    eventName: 'CompleteRegistration',
    eventId: lead.id,
    customerPhone: phone,
    customerName: name,
    externalId: phone,
    fbc: String(attr.fbc || '').slice(0, 200) || undefined,
    fbp: String(attr.fbp || '').slice(0, 200) || undefined,
    sourceUrl: String(attr.landingUrl || '').slice(0, 500) || undefined,
    clientIp: ip,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 400) || undefined,
  }).catch((err) => console.error('[CAPI Lead Capture Error]:', err?.message || err));

  res.json({ ok: true, code: lead.code, offer: lead.offer, expiresAt: lead.expiresAt, token: lead.token, eventId: lead.id, smsSent });
});

// Opened from an SMS link: returns the buyer's code so the store can apply it
app.get('/api/funnels/:slug/lead-link/:token', (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.funnel?.slug === req.params.slug);
  const lead = (customer?.leads || []).find((l) => l.token === req.params.token);
  if (!lead) {
    // A customer who isn't a lead (texted after a sale or in a group text): only the stop button
    const contact = customer ? contactByToken(customer, req.params.token) : null;
    if (!contact) return res.status(404).json({ error: 'Link not found' });
    return res.json({ code: null, offer: null, expiresAt: null, usable: false, optedOut: Boolean(contact.optedOut) });
  }
  res.json({
    code: lead.code,
    offer: leadOffer(lead),
    expiresAt: lead.expiresAt,
    usable: leadIsLive(lead),
    optedOut: Boolean(lead.optedOut),
  });
});

app.post('/api/funnels/:slug/stop/:token', async (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.funnel?.slug === req.params.slug);
  const lead = (customer?.leads || []).find((l) => l.token === req.params.token);
  const contact = !lead && customer ? contactByToken(customer, req.params.token) : null;
  if (!lead && !contact) return res.status(404).json({ error: 'Link not found' });
  const target = lead || contact;
  if (!target.optedOut) {
    target.optedOut = true;
    target.optedOutAt = new Date().toISOString();
    await saveDb(db);
  }
  res.json({ ok: true });
});

/**
 * A person asking to be contacted, from the store pop-up (call-back mode) or the lead form link.
 * Both ask the same questions (the Form tab). The lead lands in the pipeline, the seller gets an SMS
 * alert to call fast, the person gets a thank-you text, and automatic follow-up texts start if the
 * seller has them on.
 */
async function takeInboundLead(req, res, customer, db, via) {
  const ip = String(req.headers['x-forwarded-for'] || req.ip || 'client').split(',')[0].trim();
  const settings = getLeadCaptureSettings(customer);
  const body = req.body || {};
  if (!body.consent) return res.status(400).json({ error: 'Please agree to be called or texted by this store.' });
  const name = String(body.name || '').trim().slice(0, 60);
  if (!name) return res.status(400).json({ error: 'Please enter your name.' });
  const phone = normalizeGhanaPhone(body.phone || '');
  if (!(phone.length === 12 && phone.startsWith('233'))) {
    return res.status(400).json({ error: 'Enter a valid Ghana phone number, e.g. 024 123 4567.' });
  }

  // Answers to the store's questions, checked against the questions as saved
  const questions = leadQuestions(customer);
  const raw = body.answers && typeof body.answers === 'object' ? body.answers : {};
  const answers = [];
  for (const q of questions) {
    const a = String(raw[q.id] ?? '').trim().slice(0, 200);
    if (!a) {
      if (q.required) return res.status(400).json({ error: `Please answer: ${q.label}` });
      continue;
    }
    if (q.type === 'choice' && !q.options.includes(a)) return res.status(400).json({ error: `Pick an answer for: ${q.label}` });
    answers.push({ question: q.label, answer: a });
  }
  // Older pop-ups sent one answer and an area
  const legacyAnswer = String(body.answer || '').trim().slice(0, 200);
  if (legacyAnswer && answers.length === 0) answers.push({ question: settings.enquiryQuestion || 'Details', answer: legacyAnswer });
  const area = String(body.area || '').trim().slice(0, 60);
  const answerLine = [...answers.map((a) => a.answer), area].filter(Boolean).join(' · ');

  const attr = body.attribution && typeof body.attribution === 'object' ? body.attribution : {};
  const campaignId = String(attr.b8c || '').trim().slice(0, 60);
  const campaign = campaignId ? (customer.campaigns || []).find((c) => c.id === campaignId) : null;
  const source = campaign ? `Meta ad: ${campaign.name}` : via === 'form' ? 'Lead form' : 'Store pop-up';
  const what = via === 'form' ? 'Filled the lead form' : 'Asked for a call back';

  if (!Array.isArray(customer.leads)) customer.leads = [];
  let lead = customer.leads.find((l) => l.phone === phone);
  const repeat = Boolean(lead);
  const askedLately = repeat && Date.now() - new Date(lead.lastEnquiryAt || 0).getTime() < 3600000;
  if (lead) {
    // Asked again: bring the lead back to the top and reopen it if it was lost
    if (leadStage(lead) === 'lost') lead.stage = 'new';
    if (!lead.name) lead.name = name;
    if (answers.length) lead.answers = answers;
    if (answerLine && !lead.interest) lead.interest = answerLine.slice(0, 200);
    if (area && !lead.area) lead.area = area;
    if (campaign && !lead.campaignId) lead.campaignId = campaign.id;
    lead.optedOut = false;
    addLeadActivity(lead, 'created', `${what} again${answerLine ? `: ${answerLine}` : ''}`);
    customer.leads = [lead, ...customer.leads.filter((l) => l !== lead)];
  } else {
    lead = {
      id: `lead-${Date.now()}-${randomFrom('abcdefghjkmnpqrstuvwxyz23456789', 4)}`,
      token: randomFrom('abcdefghjkmnpqrstuvwxyz23456789', 10),
      phone,
      name,
      kind: via === 'form' ? 'form' : 'enquiry',
      status: 'enquiry',
      stage: 'new',
      valueGhs: settings.defaultValueGhs || undefined,
      interest: answerLine.slice(0, 200),
      answers,
      area,
      optedOut: false,
      campaignId: campaign ? campaign.id : undefined,
      source,
      createdAt: new Date().toISOString(),
      sms: {},
    };
    addLeadActivity(lead, 'created', `${what} (${source})${answerLine ? `: ${answerLine}` : ''}`);
    customer.leads.unshift(lead);
    customer.leads = customer.leads.slice(0, LEADS_MAX_PER_STORE);
  }
  if (!lead.nurture?.on && getNurtureSettings(customer).enabled && !['won', 'lost'].includes(leadStage(lead))) {
    startNurture(lead);
  }

  lead.lastEnquiryAt = new Date().toISOString();
  const store = String(customer.funnel?.storeName || customer.name || 'The store').trim().slice(0, 30);
  const sellerPhone = normalizeGhanaPhone(customer.whatsappNumber || customer.phone || '');
  const texts = [];
  if (!askedLately && sellerPhone.length === 12 && chargeSmsFromWallet(customer, 1, `New lead alert (${name})`)) {
    const detail = answerLine ? ` ${answerLine.slice(0, 70)}.` : '';
    texts.push([sellerPhone, `Base 8: ${name} (0${phone.slice(3)}) wants a call back.${detail} Call them today.`.slice(0, 160)]);
  }
  if (!repeat && chargeSmsFromWallet(customer, 1, `Lead thank-you SMS (${name})`)) {
    lead.sms.enquiry = new Date().toISOString();
    texts.push([phone, `${store}: thanks ${name.split(' ')[0].slice(0, 20)}, we got your request and will call you soon on this number.`]);
  }
  await saveDb(db);
  for (const [to, text] of texts) {
    sendGhanaSms(to, text).catch((err) => console.warn('[Lead SMS Notice]:', err?.message || err));
  }
  const eventId = `${lead.id}-${Date.now()}`;
  sendMetaConversionEvent(customer, {
    eventName: 'CompleteRegistration',
    eventId,
    customerPhone: phone,
    customerName: name,
    externalId: phone,
    fbc: String(attr.fbc || '').slice(0, 200) || undefined,
    fbp: String(attr.fbp || '').slice(0, 200) || undefined,
    sourceUrl: String(attr.landingUrl || '').slice(0, 500) || undefined,
    clientIp: ip,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 400) || undefined,
  }).catch((err) => console.error('[CAPI Lead Error]:', err?.message || err));

  return res.json({ ok: true, repeat, eventId });
}

// Call-back request from the store pop-up
app.post('/api/funnels/:slug/enquiry', async (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.ip || 'client').split(',')[0].trim();
  if (isRateLimited(`enquiry:${ip}`, 20, 600000)) {
    return res.status(429).json({ error: 'Too many tries. Please wait a few minutes.' });
  }
  const db = readDb();
  const customer = db.customers.find((c) => c.funnel?.slug === req.params.slug);
  if (!customer) return res.status(404).json({ error: 'Store not found' });
  const settings = getLeadCaptureSettings(customer);
  if (!settings.enabled || settings.mode !== 'enquiry') {
    return res.status(400).json({ error: 'This store is not taking call-back requests right now.' });
  }
  return takeInboundLead(req, res, customer, db, 'popup');
});

// The lead form link (/form/<store>): shared in ads, bios and WhatsApp status
app.get('/api/funnels/:slug/form', (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.funnel?.slug === req.params.slug);
  if (!customer) return res.status(404).json({ error: 'Store not found' });
  const form = getLeadFormSettings(customer);
  if (!form.enabled) return res.status(404).json({ error: 'This form is not open right now.' });
  res.json({
    storeName: customer.funnel?.storeName || customer.name,
    logoUrl: customer.funnel?.logoUrl || '',
    primaryColor: customer.funnel?.primaryColor || '',
    metaPixelId: hasDedicatedPixel(customer) ? resolvePixelId(customer) : '',
    title: form.title,
    intro: form.intro,
    questions: form.questions,
  });
});

app.post('/api/funnels/:slug/form', async (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.ip || 'client').split(',')[0].trim();
  if (isRateLimited(`form:${ip}`, 20, 600000)) {
    return res.status(429).json({ error: 'Too many tries. Please wait a few minutes.' });
  }
  const db = readDb();
  const customer = db.customers.find((c) => c.funnel?.slug === req.params.slug);
  if (!customer) return res.status(404).json({ error: 'Store not found' });
  if (!getLeadFormSettings(customer).enabled) return res.status(400).json({ error: 'This form is not open right now.' });
  return takeInboundLead(req, res, customer, db, 'form');
});

app.post('/api/funnels/:slug/lead', (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.funnel?.slug === req.params.slug);
  if (idx === -1) {
    return res.status(404).json({ error: 'Funnel not found' });
  }

  db.customers[idx].funnel.leadsCount = Number(db.customers[idx].funnel.leadsCount || 0) + 1;

  const refSlug = req.body?.ref;
  if (refSlug) {
    const gIdx = db.groups.findIndex((g) => g.slug === refSlug);
    if (gIdx !== -1) {
      db.groups[gIdx].leads = Number(db.groups[gIdx].leads || 0) + 1;
    }
  }

  writeDb(db);
  res.json({ ok: true, leadsCount: db.customers[idx].funnel.leadsCount });
});

// Browsing signals from the store: a product opened (ViewContent) or added to the bag (AddToCart).
// Sent through the Conversions API so they count even when the store has no browser pixel of its
// own; the browser sends the same event id when it has one, so Meta counts each once.
const BROWSE_EVENTS = new Set(['ViewContent', 'AddToCart']);
app.post('/api/funnels/:slug/event', (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
  if (isRateLimited(`browse:${ip || 'client'}`, 120, 600000)) return res.status(429).json({ error: 'Too many events' });
  const db = readDb();
  const customer = db.customers.find((c) => c.funnel?.slug === req.params.slug);
  if (!customer) return res.status(404).json({ error: 'Store not found' });
  const body = req.body || {};
  const eventName = String(body.eventName || '');
  if (!BROWSE_EVENTS.has(eventName)) return res.status(400).json({ error: 'Unknown event' });
  const eventId = String(body.eventId || '').slice(0, 80);
  if (!eventId) return res.status(400).json({ error: 'Event id required' });

  // Value comes from the stored product price, not the browser
  const productId = String(body.productId || '').slice(0, 80);
  const product = (customer.funnel?.products || []).find((p) => String(p.id) === productId);
  const quantity = Math.min(50, Math.max(1, Math.round(Number(body.quantity || 1))));
  const unitPrice = Number(product?.price || product?.priceGhs || 0);
  const attr = body.attribution && typeof body.attribution === 'object' ? body.attribution : {};
  sendMetaConversionEvent(customer, {
    eventName,
    eventId,
    valueGhs: Number((unitPrice * (eventName === 'AddToCart' ? quantity : 1)).toFixed(2)),
    fbc: String(attr.fbc || '').slice(0, 200) || undefined,
    fbp: String(attr.fbp || '').slice(0, 200) || undefined,
    sourceUrl: String(body.pageUrl || '').slice(0, 500) || undefined,
    clientIp: ip || undefined,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 400) || undefined,
    contentIds: product ? [String(product.id)] : undefined,
    numItems: eventName === 'AddToCart' ? quantity : undefined,
  }).catch((err) => console.warn('[CAPI Browse Event Notice]:', err?.message || err));
  res.json({ ok: true });
});

app.post('/api/funnels/:slug/order', (req, res) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || 'client';
  if (isRateLimited(`order:${ip}`, 20, 600000)) {
    return res.status(429).json({ error: 'Order rate limit reached. Please wait a moment before trying again.' });
  }

  const db = readDb();
  const idx = db.customers.findIndex((c) => c.funnel?.slug === req.params.slug);
  if (idx === -1) {
    return res.status(404).json({ error: 'Funnel not found' });
  }

  const {
    productName,
    priceGhs,
    customerName,
    customerPhone,
    location,
    roomNumber,
    specsNote,
    paymentMethod,
    items: rawItems,
    ref,
    orderMode,
    attribution,
    discountCode,
  } = req.body || {};

  // Which ad brought this buyer: b8c is added to every Base 8 ad link, fbc/fbp come from Meta
  const attr = attribution && typeof attribution === 'object' ? attribution : {};
  const cleanId = (v, max = 200) => String(v || '').trim().slice(0, max);
  const campaignId = cleanId(attr.b8c, 60);
  const attributedCampaign = campaignId
    ? (db.customers[idx].campaigns || []).find((c) => c.id === campaignId)
    : null;

  // Prices come from the store's own products, not from the buyer's browser
  const catalog = new Map(
    (db.customers[idx].funnel?.products || []).map((p) => [String(p.id), Number(p.price ?? p.priceGhs ?? 0)])
  );
  const items = Array.isArray(rawItems)
    ? rawItems.slice(0, 30).filter((it) => it && typeof it === 'object').map((it) => {
      const quantity = Math.min(50, Math.max(1, Math.round(Number(it.quantity || 1))));
      const known = catalog.get(String(it.product_id || ''));
      const unit = known > 0 ? known : Math.max(0, Number(it.unit_price || 0));
      return { ...it, quantity, unit_price: unit, line_total: Number((unit * quantity).toFixed(2)) };
    })
    : rawItems;

  // Compute total order amount from items list if provided
  let amount = 0;
  if (Array.isArray(items) && items.length > 0) {
    amount = items.reduce((sum, item) => sum + Number(item.line_total || 0), 0);
  } else {
    amount = Number(db.customers[idx].funnel.priceGhs || priceGhs || 0);
  }

  // Welcome code from lead capture: single use, at most half the order
  let usedLead = null;
  let usedOffer = null;
  let discountGhs = 0;
  const codeIn = String(discountCode || '').trim().toUpperCase();
  if (codeIn) {
    usedLead = (db.customers[idx].leads || []).find((l) => l.code === codeIn);
    if (!usedLead || !leadIsLive(usedLead)) {
      return res.status(400).json({ error: 'That code is not valid or has already been used. Remove it to order.' });
    }
    usedOffer = leadOffer(usedLead);
    discountGhs = offerDiscountGhs(usedOffer, amount);
    amount = Number((amount - discountGhs).toFixed(2));
  }

  db.customers[idx].funnel.leadsCount = Number(db.customers[idx].funnel.leadsCount || 0) + 1;
  db.customers[idx].ordersCount = Number(db.customers[idx].ordersCount ?? 0) + 1;
  db.customers[idx].totalSalesGhs = Number(
    (Number(db.customers[idx].totalSalesGhs ?? 0) + amount).toFixed(2)
  );

  let sourceName = 'Direct Webpage';
  const fromPage = req.body?.pageId
    ? (db.customers[idx].landingPages || []).find((p) => p.id === String(req.body.pageId))
    : null;
  if (fromPage) {
    fromPage.orders = Number(fromPage.orders || 0) + 1;
    sourceName = `Page: ${fromPage.title}`.slice(0, 120);
  }
  if (ref) {
    const gIdx = db.groups.findIndex((g) => g.slug === ref);
    if (gIdx !== -1) {
      db.groups[gIdx].leads = Number(db.groups[gIdx].leads || 0) + 1;
      sourceName = `${db.groups[gIdx].groupName} (${db.groups[gIdx].platform})`;
    }
  }

  if (!Array.isArray(db.customers[idx].funnel.ordersList)) {
    db.customers[idx].funnel.ordersList = [];
  }

  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  const storePrefix = (db.customers[idx].funnel?.storeName || 'B8')
    .slice(0, 3)
    .toUpperCase()
    .replace(/[^A-Z]/g, 'B8');
  const orderCode = `${storePrefix}-${randomDigits}`;

  const newOrder = {
    id: `ord-${Date.now()}`,
    orderCode,
    customerName: String(customerName || 'Boutique Customer').trim(),
    customerPhone: String(customerPhone || '').trim(),
    location: String(location || 'Campus Delivery').trim(),
    roomNumber: String(roomNumber || '').trim(),
    specsNote: String(specsNote || '').trim(),
    paymentMethod: String(paymentMethod || 'Pay on Delivery / MoMo').trim(),
    items: Array.isArray(items) && items.length > 0
      ? items
      : String(productName || db.customers[idx].funnel.headline || 'Store Item').trim(),
    totalPieces: Array.isArray(items) ? items.reduce((s, i) => s + Number(i.quantity || 1), 0) : 1,
    amountGhs: amount,
    ...(usedLead ? { discountCode: usedLead.code, discountGhs, offerUsed: offerSmsLabel(usedOffer) } : {}),
    source: sourceName,
    orderStatus: 'pending',
    paymentStatus: 'unpaid',
    status: 'Confirmed (WhatsApp)',
    campaignId: attributedCampaign ? attributedCampaign.id : undefined,
    attribution: {
      fbc: cleanId(attr.fbc) || undefined,
      fbp: cleanId(attr.fbp) || undefined,
      sourceUrl: cleanId(attr.landingUrl, 500) || `${req.headers.origin || ''}/f/${req.params.slug}`,
      ip: String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim() || undefined,
      userAgent: cleanId(req.headers['user-agent'], 400) || undefined,
    },
    createdAt: new Date().toISOString(),
  };
  if (attributedCampaign) {
    newOrder.source = `Meta ad: ${attributedCampaign.name}`;
    attributedCampaign.orders = Number(attributedCampaign.orders || 0) + 1;
    attributedCampaign.salesGhs = Number((Number(attributedCampaign.salesGhs || 0) + amount).toFixed(2));
  }

  db.customers[idx].funnel.ordersList.unshift(newOrder);
  if (usedLead) {
    usedLead.status = 'ordered';
    usedLead.orderedAt = newOrder.createdAt;
    usedLead.orderId = newOrder.id;
    usedLead.usedCode = true;
  }
  markLeadOrdered(db.customers[idx], customerPhone, newOrder.id);
  writeDb(db);

  // Instant Seller SMS Alert via SailUp (non-blocking) so seller contacts buyer within 5 mins
  const sellerPhone = String(db.customers[idx].whatsappNumber || db.customers[idx].phone || '').replace(/\D/g, '');
  const buyerPhoneClean = String(customerPhone || '').trim();
  if (sellerPhone && buyerPhoneClean) {
    const itemSummary = Array.isArray(items) && items.length > 0
      ? items.map((i) => `${i.product_name || i.productName || 'Item'}${i.size ? ` (${i.size})` : ''} x${i.quantity || 1}`).join(', ')
      : String(productName || db.customers[idx].funnel?.headline || 'Store Item').trim();
    const smsText = orderMode === 'express_offer'
      ? `NEW EXPRESS ORDER (${orderCode}): Buyer ${buyerPhoneClean} wants ${itemSummary} (GHS ${amount}${usedLead ? `, code ${usedLead.code}: ${offerSmsLabel(usedOffer)}` : ''}). Message or call them on WhatsApp within 5 mins!`
      : `NEW BASE8 ORDER (${orderCode}): ${newOrder.customerName} (${buyerPhoneClean}) ordered ${itemSummary} - GHS ${amount}${usedLead ? ` with code ${usedLead.code} (${offerSmsLabel(usedOffer)})` : ''}.`;
    sendGhanaSms(sellerPhone, smsText).catch((err) => {
      console.error('[Seller Order SMS Error]:', err?.message || err);
    });
  }

  // A placed order is a Lead. The Purchase event is sent only when the seller marks it
  // "Delivered & Paid", so Meta learns from buyers who really pay, not from fake orders.
  sendMetaConversionEvent(db.customers[idx], {
    eventName: 'Lead',
    eventId: newOrder.id,
    valueGhs: amount,
    customerPhone,
    customerName,
    externalId: customerPhone ? normalizeGhanaPhone(customerPhone) : undefined,
    fbc: newOrder.attribution.fbc,
    fbp: newOrder.attribution.fbp,
    sourceUrl: newOrder.attribution.sourceUrl,
    clientIp: newOrder.attribution.ip,
    userAgent: newOrder.attribution.userAgent,
    contentIds: Array.isArray(items) ? items.map((i) => i?.product_id).filter(Boolean) : undefined,
    numItems: newOrder.totalPieces,
  }).catch((err) => {
    console.error('[CAPI Error]:', err?.message || err);
  });

  const { attribution: _hidden, ...publicOrder } = newOrder;
  res.json({ ok: true, order: publicOrder, leadsCount: db.customers[idx].funnel.leadsCount });
});

// Track Order by Code for Boutique Storefront
app.get('/api/funnels/:slug/track/:orderCode', (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.funnel?.slug === req.params.slug);
  if (!customer) return res.status(404).json({ error: 'Store not found' });
  const orders = customer.funnel?.ordersList || [];
  const normalized = req.params.orderCode.trim().toUpperCase();
  const order = orders.find(
    (o) =>
      (o.orderCode && o.orderCode.toUpperCase() === normalized) ||
      (o.id && o.id.toUpperCase() === normalized) ||
      (o.customerPhone && o.customerPhone.replace(/\D/g, '') === normalized.replace(/\D/g, ''))
  );
  if (!order) {
    return res.status(404).json({ error: 'Order not found. Check your order code and try again.' });
  }
  res.json({
    orderCode: order.orderCode || order.id,
    customerName: order.customerName,
    location: order.location,
    roomNumber: order.roomNumber,
    items: order.items,
    amountGhs: order.amountGhs,
    orderStatus: order.orderStatus || 'pending',
    paymentStatus: order.paymentStatus || 'unpaid',
    createdAt: order.createdAt,
  });
});

app.get('/go/:slug', (req, res) => {
  const db = readDb();
  const gIdx = db.groups.findIndex((g) => g.slug === req.params.slug);
  if (gIdx === -1) {
    return res.status(404).send('Tracking link not found.');
  }

  const group = db.groups[gIdx];
  group.clicks = Number(group.clicks || 0) + 1;

  db.clickEvents.push({
    id: `clk-${Date.now()}`,
    groupId: group.id,
    slug: group.slug,
    ts: new Date().toISOString(),
  });
  if (db.clickEvents.length > 500) {
    db.clickEvents = db.clickEvents.slice(-500);
  }
  writeDb(db);

  const customer = db.customers.find((c) => c.id === group.customerId);
  const funnelSlug = customer?.funnel?.slug;
  if (funnelSlug) {
    return res.redirect(302, `${CLIENT_ORIGIN}/f/${funnelSlug}?ref=${encodeURIComponent(group.slug)}`);
  }
  return res.redirect(302, CLIENT_ORIGIN);
});

// ============================================================================
// GROWTH ENGINE: performance, settings, broadcasts, follow-ups, auto-rules
// ============================================================================

function campaignVerdict(spend, placed, delivered, maxCpa) {
  if (!maxCpa) return { key: 'no_target', label: 'Set your profit numbers to judge this campaign' };
  if (spend < maxCpa) return { key: 'learning', label: 'Learning: too early to judge' };
  const perDelivered = delivered > 0 ? spend / delivered : null;
  const perPlaced = placed > 0 ? spend / placed : null;
  if (perDelivered !== null && perDelivered <= maxCpa) return { key: 'profitable', label: 'Profitable' };
  if (perDelivered === null && perPlaced !== null && perPlaced <= maxCpa) {
    return { key: 'promising', label: 'Promising: waiting for deliveries' };
  }
  return { key: 'losing', label: 'Costing more than each order earns' };
}

app.get('/api/customers/:id/performance', async (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });

  const stats = computeOrderStats(customer);
  const campaigns = Array.isArray(customer.campaigns) ? customer.campaigns : [];
  let insights = {};
  try {
    insights = await getCampaignInsightsByIds(customer, campaigns.map((c) => c.metaCampaignId));
  } catch (err) {
    console.warn('[Performance Insights Notice]:', err.message);
  }

  if (rememberCampaignStats(customer, insights)) writeDb(db);
  const rows = campaigns.map((c) => {
    const ins = c.metaCampaignId ? campaignStatsRow(c, insights[c.metaCampaignId]) : { ...c, status: null };
    const spend = Number(ins.spend || 0);
    const placed = Number(c.orders || 0);
    const delivered = Number(c.deliveredOrders || 0);
    const maxCpa = Number(c.maxCostPerOrderGhs || 0);
    return {
      id: c.id,
      name: c.name,
      status: c.status,
      metaStatus: c.metaCampaignId ? ins.status || null : null,
      optimizationMode: c.optimizationMode || 'traffic',
      variants: Array.isArray(c.metaAdIds) ? c.metaAdIds.length : (c.metaAdId ? 1 : 0),
      spend,
      impressions: Number(ins.impressions || 0),
      clicks: Number(ins.clicks || 0),
      placedOrders: placed,
      deliveredOrders: delivered,
      deliveredSalesGhs: Number(c.deliveredSalesGhs || 0),
      costPerOrder: placed > 0 ? Number((spend / placed).toFixed(2)) : null,
      costPerDeliveredOrder: delivered > 0 ? Number((spend / delivered).toFixed(2)) : null,
      maxCostPerOrderGhs: maxCpa || null,
      verdict: campaignVerdict(spend, placed, delivered, maxCpa),
      autoActions: (c.autoActions || []).slice(0, 5),
    };
  });

  const totalSpend = rows.reduce((s, r) => s + r.spend, 0);
  const adDelivered = rows.reduce((s, r) => s + r.deliveredOrders, 0);
  const adPlaced = rows.reduce((s, r) => s + r.placedOrders, 0);
  const adDeliveredSales = rows.reduce((s, r) => s + r.deliveredSalesGhs, 0);
  const pixelId = resolvePixelId(customer);

  res.json({
    stats,
    totals: {
      spend: Number(totalSpend.toFixed(2)),
      placedOrders: adPlaced,
      deliveredOrders: adDelivered,
      deliveredSalesGhs: Number(adDeliveredSales.toFixed(2)),
      costPerOrder: adPlaced > 0 ? Number((totalSpend / adPlaced).toFixed(2)) : null,
      costPerDeliveredOrder: adDelivered > 0 ? Number((totalSpend / adDelivered).toFixed(2)) : null,
      roasDelivered: totalSpend > 0 ? Number((adDeliveredSales / totalSpend).toFixed(2)) : null,
    },
    campaigns: rows,
    nextOptimization: chooseOptimizationMode(stats, { pixelReady: Boolean(pixelId) }),
    pixel: { configured: Boolean(pixelId), dedicated: hasDedicatedPixel(customer) },
    growthSettings: getGrowthSettings(customer),
    smsPriceGhs: SMS_PRICE_GHS,
  });
});

app.patch('/api/customers/:id/growth-settings', async (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Customer not found' });
  if (!(await requireStoreOwner(req, db.customers[idx]))) {
    return res.status(403).json({ error: 'Sign in as the store owner to change these settings.' });
  }
  const body = req.body || {};
  const current = db.customers[idx].growthSettings || {};
  const next = { ...current };
  if (body.autoFollowUp !== undefined) next.autoFollowUp = Boolean(body.autoFollowUp);
  if (body.followUpDelayMinutes !== undefined) next.followUpDelayMinutes = Number(body.followUpDelayMinutes) || 60;
  if (body.autoRules !== undefined) next.autoRules = Boolean(body.autoRules);
  if (body.productCostGhs !== undefined) next.productCostGhs = Math.max(0, Number(body.productCostGhs) || 0);
  if (body.deliveryCostGhs !== undefined) next.deliveryCostGhs = Math.max(0, Number(body.deliveryCostGhs) || 0);
  db.customers[idx].growthSettings = next;
  const leadKeys = [
    'leadCaptureEnabled', 'leadOfferType', 'leadDiscountGhs', 'leadDiscountPercent', 'leadGiftText',
    'leadMode', 'leadEnquiryTitle', 'leadEnquiryQuestion', 'leadDefaultValueGhs',
  ];
  if (leadKeys.some((k) => body[k] !== undefined)) {
    const lc = { ...(db.customers[idx].leadCapture || {}) };
    if (body.leadCaptureEnabled !== undefined) lc.enabled = Boolean(body.leadCaptureEnabled);
    if (body.leadMode !== undefined) {
      if (!['code', 'enquiry'].includes(body.leadMode)) return res.status(400).json({ error: 'Pick what visitors get.' });
      lc.mode = body.leadMode;
    }
    if (body.leadEnquiryTitle !== undefined) lc.enquiryTitle = String(body.leadEnquiryTitle || '').trim().slice(0, 60);
    if (body.leadEnquiryQuestion !== undefined) lc.enquiryQuestion = String(body.leadEnquiryQuestion || '').trim().slice(0, 80);
    if (body.leadDefaultValueGhs !== undefined) {
      const v = Number(body.leadDefaultValueGhs || 0);
      if (!Number.isFinite(v) || v < 0 || v > 10000000) return res.status(400).json({ error: 'Enter a deal value in cedis.' });
      lc.defaultValueGhs = Math.round(v * 100) / 100;
    }
    if (body.leadOfferType !== undefined) {
      if (!LEAD_OFFER_TYPES.includes(body.leadOfferType)) return res.status(400).json({ error: 'Pick an offer type.' });
      lc.offerType = body.leadOfferType;
    }
    if (body.leadDiscountGhs !== undefined) lc.discountGhs = Math.min(200, Math.max(1, Math.round(Number(body.leadDiscountGhs) || 10)));
    if (body.leadDiscountPercent !== undefined) lc.discountPercent = Math.min(50, Math.max(5, Math.round(Number(body.leadDiscountPercent) || 10)));
    if (body.leadGiftText !== undefined) lc.giftText = String(body.leadGiftText || '').trim().slice(0, 40);
    if (lc.offerType === 'gift' && !String(lc.giftText || '').trim()) {
      return res.status(400).json({ error: 'Say what the free gift is, e.g. "pair of socks".' });
    }
    db.customers[idx].leadCapture = lc;
  }
  await saveDb(db);
  res.json({
    growthSettings: getGrowthSettings(db.customers[idx]),
    leadCapture: getLeadCaptureSettings(db.customers[idx]),
    customer: sanitizeCustomer(db.customers[idx]),
  });
});

async function ownedStoreOr403(req, res, db, action) {
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!customer) {
    res.status(404).json({ error: 'Customer not found' });
    return null;
  }
  if (!(await requireStoreOwner(req, customer))) {
    res.status(403).json({ error: `Sign in as the store owner to ${action}.` });
    return null;
  }
  return customer;
}

// ============================================================================
// LANDING PAGES (AI page builder). Pages live on the store, outside the funnel,
// so a store settings save can never overwrite them.
// ============================================================================
function storeProducts(customer) {
  return (customer.funnel?.products || []).filter((p) => p && p.id).map((p) => ({ ...p, id: String(p.id) }));
}
function pageSummary(page) {
  const { history: _h, ...rest } = page;
  return { ...rest, canUndo: Array.isArray(page.history) && page.history.length > 0 };
}
function findPage(customer, pageId) {
  return (customer.landingPages || []).find((p) => p.id === pageId);
}
function pushHistory(page) {
  page.history = [{ title: page.title, theme: page.theme, sections: page.sections }, ...(page.history || [])].slice(0, 10);
}

app.get('/api/page-templates', (_req, res) => {
  res.json({ templates: TEMPLATES, ai: aiConfigured() });
});

app.get('/api/customers/:id/pages', (req, res) => {
  const customer = readDb().customers.find((c) => c.id === req.params.id);
  res.json({ pages: (customer.landingPages || []).map(pageSummary), templates: TEMPLATES, ai: aiConfigured() });
});

app.post('/api/customers/:id/pages', async (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!Array.isArray(customer.landingPages)) customer.landingPages = [];
  if (customer.landingPages.length >= PAGE_LIMITS.pagesPerStore) {
    return res.status(400).json({ error: `You can have up to ${PAGE_LIMITS.pagesPerStore} pages. Delete one to make another.` });
  }
  const products = storeProducts(customer);
  const product = products.find((p) => p.id === String(req.body?.productId || '')) || products[0];
  const draft = buildTemplate(String(req.body?.template || 'style'), customer, product);
  const page = cleanPage(draft, products);
  // Page addresses must be unique within the store
  while (customer.landingPages.some((p) => p.slug === page.slug)) page.slug = `${page.slug}-${Math.floor(Math.random() * 90 + 10)}`;
  customer.landingPages.push(page);
  await saveDb(db);
  res.status(201).json({ page: pageSummary(page) });
});

app.patch('/api/customers/:id/pages/:pageId', async (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  const page = findPage(customer, req.params.pageId);
  if (!page) return res.status(404).json({ error: 'Page not found' });
  const body = req.body || {};
  const next = cleanPage(
    {
      title: body.title ?? page.title,
      template: page.template,
      theme: body.theme ?? page.theme,
      sections: body.sections ?? page.sections,
      assets: body.assets ?? page.assets,
    },
    storeProducts(customer),
    page
  );
  pushHistory(page);
  Object.assign(page, next);
  await saveDb(db);
  res.json({ page: pageSummary(page) });
});

app.post('/api/customers/:id/pages/:pageId/undo', async (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  const page = findPage(customer, req.params.pageId);
  if (!page) return res.status(404).json({ error: 'Page not found' });
  const [last, ...rest] = page.history || [];
  if (!last) return res.status(400).json({ error: 'Nothing to undo.' });
  Object.assign(page, cleanPage({ ...last, assets: page.assets }, storeProducts(customer), page));
  page.history = rest;
  await saveDb(db);
  res.json({ page: pageSummary(page) });
});

app.delete('/api/customers/:id/pages/:pageId', async (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  const before = (customer.landingPages || []).length;
  customer.landingPages = (customer.landingPages || []).filter((p) => p.id !== req.params.pageId);
  if (customer.landingPages.length === before) return res.status(404).json({ error: 'Page not found' });
  await saveDb(db);
  res.json({ ok: true });
});

// Add a photo to a page so the seller (or the AI) can place it
app.post('/api/customers/:id/pages/:pageId/assets', async (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  const page = findPage(customer, req.params.pageId);
  if (!page) return res.status(404).json({ error: 'Page not found' });
  if ((page.assets || []).length >= PAGE_LIMITS.assetsPerPage) {
    return res.status(400).json({ error: `A page can hold ${PAGE_LIMITS.assetsPerPage} photos. Remove one first.` });
  }
  const [asset] = cleanAssets([{ url: req.body?.url, label: req.body?.label }]);
  if (!asset) return res.status(400).json({ error: 'Use a JPG, PNG or WebP photo under about 300 KB.' });
  page.assets = [...(page.assets || []), asset];
  await saveDb(db);
  res.status(201).json({ asset, page: pageSummary(page) });
});

// The AI chat: the seller says what to change, Claude returns the whole updated page
app.post('/api/customers/:id/pages/:pageId/ai', async (req, res) => {
  if (!aiConfigured()) {
    return res.status(503).json({ error: 'The AI page editor is not switched on yet. Base 8 needs to add its AI key on the server.' });
  }
  const instruction = String(req.body?.message || '').trim();
  if (!instruction) return res.status(400).json({ error: 'Say what you want to change.' });
  if (isRateLimited(`page-ai:${req.params.id}`, PAGE_LIMITS.aiEditsPerDay, 24 * 3600 * 1000)) {
    return res.status(429).json({ error: `You've used today's ${PAGE_LIMITS.aiEditsPerDay} AI edits. You can still edit by hand, or try again tomorrow.` });
  }
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  const page = findPage(customer, req.params.pageId);
  if (!page) return res.status(404).json({ error: 'Page not found' });
  const products = storeProducts(customer);
  try {
    const result = await aiEditPage({ page, products, instruction, history: req.body?.history });
    // Use the live copy: the page may have changed while the AI was working
    const livePage = findPage(readDb().customers.find((c) => c.id === req.params.id), req.params.pageId);
    if (!livePage) return res.status(404).json({ error: 'Page not found' });
    const next = cleanPage({ ...result.page, template: livePage.template, assets: livePage.assets }, products, livePage);
    pushHistory(livePage);
    Object.assign(livePage, next);
    await saveDb(readDb());
    res.json({ reply: result.reply, page: pageSummary(livePage) });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// Public: a seller's landing page, with only what the page needs from the store
app.get('/api/funnels/:slug/pages/:pageSlug', (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.funnel?.slug === req.params.slug);
  const page = customer && (customer.landingPages || []).find((p) => p.slug === req.params.pageSlug || p.id === req.params.pageSlug);
  if (!page) return res.status(404).json({ error: 'Page not found' });
  page.views = Number(page.views || 0) + 1;
  writeDb(db);
  const used = new Set();
  for (const s of page.sections) {
    if (s.productId) used.add(s.productId);
    for (const r of [s.image, ...(s.items || []).map((i) => i.image)]) if (String(r || '').startsWith('product:')) used.add(r.slice(8));
  }
  const products = storeProducts(customer)
    .filter((p) => used.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, price: Number(p.price ?? p.priceGhs ?? 0), image: p.image, sizes: p.sizes, description: p.description, inStock: p.inStock !== false }));
  const { history: _h, views: _v, orders: _o, ...publicPage } = page;
  res.json({
    page: publicPage,
    products,
    store: { name: customer.funnel?.storeName || customer.name, slug: customer.funnel.slug, whatsappNumber: customer.whatsappNumber, logoUrl: customer.funnel?.logoUrl || '' },
  });
});

app.get('/api/customers/:id/leads', async (req, res) => {
  const db = readDb();
  const customer = await ownedStoreOr403(req, res, db, 'see leads');
  if (!customer) return;
  res.json({
    settings: getLeadCaptureSettings(customer),
    summary: summarizeLeads(customer),
    leads: (customer.leads || []).slice(0, 500).map((l) => leadForOwner(l, customer)),
    stages: LEAD_STAGES,
    manualSources: LEAD_SOURCES_MANUAL,
    form: getLeadFormSettings(customer),
    nurture: getNurtureSettings(customer),
    afterSale: getAfterSaleSettings(customer),
    smsPriceGhs: SMS_PRICE_GHS,
    walletBalance: Number(customer.walletBalance || 0),
  });
});

function orderItemsText(o) {
  if (Array.isArray(o?.items)) {
    return o.items
      .map((i) => {
        const name = String(i?.name || i?.productName || i?.title || '').trim();
        const qty = Number(i?.quantity || 1);
        return name ? (qty > 1 ? `${qty} × ${name}` : name) : '';
      })
      .filter(Boolean)
      .join(', ');
  }
  return String(o?.items || '').trim();
}

/**
 * Everyone who has bought: store orders (not cancelled) grouped by phone, plus leads marked Won
 * that never placed a store order (e.g. a meter sold after a visit).
 */
function buildBuyers(customer) {
  const byKey = new Map();
  const leads = Array.isArray(customer.leads) ? customer.leads : [];
  const leadByPhone = new Map(leads.filter((l) => l?.phone).map((l) => [l.phone, l]));
  const get = (key, seed) => {
    if (!byKey.has(key)) {
      byKey.set(key, { phone: '', name: '', area: '', orders: 0, spentGhs: 0, firstAt: '', lastAt: '', lastItems: '', from: '', leadId: '', ...seed });
    }
    return byKey.get(key);
  };
  const touch = (b, at) => {
    if (!at) return;
    if (!b.firstAt || at < b.firstAt) b.firstAt = at;
    if (!b.lastAt || at > b.lastAt) b.lastAt = at;
  };

  const orders = Array.isArray(customer.funnel?.ordersList) ? customer.funnel.ordersList : [];
  // Oldest first, so name, area and "came from" come from their first order and later orders update "last"
  const sorted = [...orders].filter((o) => o && String(o.status || '') !== 'Cancelled').sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  for (const o of sorted) {
    const phone = normalizeGhanaPhone(o.customerPhone || '');
    const validPhone = phone.length === 12 && phone !== '233240000000';
    const name = String(o.customerName || '').trim();
    if (!validPhone && !name) continue;
    const b = get(validPhone ? phone : `name:${name.toLowerCase()}`, { phone: validPhone ? phone : '' });
    if (name && !b.name) b.name = name;
    const place = String(o.location || '').trim();
    if (place && !b.area) b.area = place;
    if (!b.from) b.from = String(o.source || 'Store order');
    b.orders += 1;
    b.spentGhs += Number(o.amountGhs || 0);
    b.lastItems = orderItemsText(o) || b.lastItems;
    touch(b, String(o.createdAt || ''));
  }

  for (const l of leads) {
    if (!l || leadStage(l) !== 'won' || !l.phone) continue;
    const b = get(l.phone, { phone: l.phone });
    if (!b.name) b.name = l.name || '';
    if (!b.area) b.area = l.area || '';
    b.from = l.source || b.from;
    b.leadId = l.id;
    if (b.orders === 0) {
      // Sold outside the store: the deal value is what they paid
      b.orders = 1;
      b.spentGhs += Number(l.valueGhs || 0);
      b.lastItems = l.interest || b.lastItems;
      touch(b, String(l.wonAt || l.updatedAt || l.createdAt || ''));
    }
  }
  for (const b of byKey.values()) {
    if (!b.leadId && b.phone && leadByPhone.has(b.phone)) b.leadId = leadByPhone.get(b.phone).id;
    b.spentGhs = Math.round(b.spentGhs * 100) / 100;
  }
  return [...byKey.values()].sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt)));
}

app.get('/api/customers/:id/buyers', async (req, res) => {
  const db = readDb();
  const customer = await ownedStoreOr403(req, res, db, 'see your customers');
  if (!customer) return;
  const buyers = buildBuyers(customer);
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString();
  res.json({
    buyers: buyers.slice(0, 1000),
    summary: {
      count: buyers.length,
      repeat: buyers.filter((b) => b.orders > 1).length,
      spentGhs: Math.round(buyers.reduce((s, b) => s + b.spentGhs, 0) * 100) / 100,
      newThisMonth: buyers.filter((b) => b.firstAt >= monthAgo).length,
    },
  });
});

/** Read the editable pipeline fields from a request body into `lead`. Returns an error string or ''. */
function applyLeadFields(lead, body) {
  if (body.name !== undefined) lead.name = String(body.name || '').trim().slice(0, 60);
  if (body.interest !== undefined) lead.interest = String(body.interest || '').trim().slice(0, 200);
  if (body.area !== undefined) lead.area = String(body.area || '').trim().slice(0, 60);
  if (body.valueGhs !== undefined) {
    const v = Number(body.valueGhs || 0);
    if (!Number.isFinite(v) || v < 0 || v > 10000000) return 'Enter a deal value in cedis.';
    lead.valueGhs = Math.round(v * 100) / 100;
  }
  if (body.nextAt !== undefined) {
    if (body.nextAt === null || body.nextAt === '') {
      lead.nextAt = null;
      lead.nextNote = '';
    } else {
      const t = new Date(body.nextAt);
      if (Number.isNaN(t.getTime())) return 'Pick a follow-up date.';
      lead.nextAt = t.toISOString();
    }
  }
  if (body.nextNote !== undefined) lead.nextNote = String(body.nextNote || '').trim().slice(0, 120);
  return '';
}

function stageLabel(stage) {
  return {
    new: 'New', contacted: 'Contacted', qualified: 'Qualified', visit: 'Visit booked',
    offer: 'Offer made', won: 'Won', lost: 'Lost',
  }[stage] || stage;
}

// Add a lead by hand: a phone call, a walk-in, a referral, a DM
app.post('/api/customers/:id/leads', async (req, res) => {
  const db = readDb();
  const customer = await ownedStoreOr403(req, res, db, 'add leads');
  if (!customer) return;
  const body = req.body || {};
  const phone = normalizeGhanaPhone(body.phone || '');
  if (!(phone.length === 12 && phone.startsWith('233'))) {
    return res.status(400).json({ error: 'Enter a valid Ghana phone number, e.g. 024 123 4567.' });
  }
  if (!String(body.name || '').trim()) return res.status(400).json({ error: 'Enter their name.' });
  if (!Array.isArray(customer.leads)) customer.leads = [];
  const existing = customer.leads.find((l) => l.phone === phone);
  if (existing) {
    return res.status(409).json({ error: 'This number is already in your leads.', leadId: existing.id });
  }
  const stage = LEAD_STAGES.includes(body.stage) ? body.stage : 'new';
  const source = String(body.source || '').trim().slice(0, 40) || 'Added by hand';
  const lead = {
    id: `lead-${Date.now()}-${randomFrom('abcdefghjkmnpqrstuvwxyz23456789', 4)}`,
    token: randomFrom('abcdefghjkmnpqrstuvwxyz23456789', 10),
    phone,
    kind: 'manual',
    manual: true,
    status: 'manual',
    stage,
    optedOut: false,
    source,
    createdAt: new Date().toISOString(),
    sms: {},
  };
  const noValue = body.valueGhs === undefined || body.valueGhs === null || body.valueGhs === '';
  const problem = applyLeadFields(lead, noValue ? { ...body, valueGhs: getLeadCaptureSettings(customer).defaultValueGhs } : body);
  if (problem) return res.status(400).json({ error: problem });
  if (stage === 'won') lead.wonAt = lead.createdAt;
  addLeadActivity(lead, 'created', source === 'Added by hand' ? source : `Added by hand (${source})`);
  const note = String(body.note || '').trim().slice(0, 500);
  if (note) addLeadActivity(lead, 'note', note);
  customer.leads.unshift(lead);
  customer.leads = customer.leads.slice(0, LEADS_MAX_PER_STORE);
  await saveDb(db);
  res.json({ lead: leadForOwner(lead, customer) });
});

// Move a lead along, edit its details, set the next follow-up, or add a note
app.patch('/api/customers/:id/leads/:leadId', async (req, res) => {
  const db = readDb();
  const customer = await ownedStoreOr403(req, res, db, 'update leads');
  if (!customer) return;
  const lead = (customer.leads || []).find((l) => l.id === req.params.leadId);
  if (!lead) return res.status(404).json({ error: 'Lead not found' });
  const body = req.body || {};

  const before = { nextAt: lead.nextAt || null };
  const problem = applyLeadFields(lead, body);
  if (problem) return res.status(400).json({ error: problem });

  if (body.stage !== undefined) {
    if (!LEAD_STAGES.includes(body.stage)) return res.status(400).json({ error: 'Pick a stage.' });
    const from = leadStage(lead);
    if (from !== body.stage) {
      lead.stage = body.stage;
      if (body.stage === 'won') lead.wonAt = new Date().toISOString();
      if (body.stage === 'won' || body.stage === 'lost') lead.nextAt = null;
      const reason = body.stage === 'lost' ? String(body.lostReason || '').trim().slice(0, 120) : '';
      if (reason) lead.lostReason = reason;
      addLeadActivity(lead, 'stage', `${stageLabel(from)} → ${stageLabel(body.stage)}${reason ? ` (${reason})` : ''}`);
    }
  }
  if (body.nextAt !== undefined && (lead.nextAt || null) !== before.nextAt) {
    addLeadActivity(
      lead,
      'followup',
      lead.nextAt
        ? `Follow-up set for ${new Date(lead.nextAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}${lead.nextNote ? `: ${lead.nextNote}` : ''}`
        : 'Follow-up cleared'
    );
  }
  if (body.nurture !== undefined) {
    if (body.nurture && !lead.nurture?.on) {
      if (lead.optedOut) return res.status(400).json({ error: 'This person stopped texts from your store.' });
      startNurture(lead);
      addLeadActivity(lead, 'nurture', 'Automatic follow-up texts started');
    } else if (!body.nurture && lead.nurture?.on) {
      lead.nurture = { ...lead.nurture, on: false, stoppedAt: new Date().toISOString() };
      addLeadActivity(lead, 'nurture', 'Automatic follow-up texts stopped');
    }
  }
  const note = String(body.note || '').trim().slice(0, 500);
  if (note) addLeadActivity(lead, 'note', note);
  lead.updatedAt = new Date().toISOString();
  await saveDb(db);
  res.json({ lead: leadForOwner(lead, customer) });
});

// The lead form: on or off, title, intro and up to 6 questions
app.patch('/api/customers/:id/lead-form', async (req, res) => {
  const db = readDb();
  const customer = await ownedStoreOr403(req, res, db, 'change the lead form');
  if (!customer) return;
  const body = req.body || {};
  const next = { ...(customer.leadForm || {}) };
  if (body.enabled !== undefined) next.enabled = Boolean(body.enabled);
  if (body.title !== undefined) next.title = String(body.title || '').trim().slice(0, 80);
  if (body.intro !== undefined) next.intro = String(body.intro || '').trim().slice(0, 300);
  if (body.questions !== undefined) {
    if (!Array.isArray(body.questions)) return res.status(400).json({ error: 'Questions must be a list.' });
    for (const q of body.questions) {
      if (!String(q?.label || '').trim()) return res.status(400).json({ error: 'Every question needs some words.' });
      if (q?.type === 'choice') {
        const opts = (Array.isArray(q.options) ? q.options : []).map((o) => String(o || '').trim()).filter(Boolean);
        if (opts.length < 2) return res.status(400).json({ error: `Give at least 2 answers to pick from for: ${String(q.label).trim()}` });
      }
    }
    if (body.questions.length > LEAD_FORM_MAX_QUESTIONS) {
      return res.status(400).json({ error: `Keep it to ${LEAD_FORM_MAX_QUESTIONS} questions or fewer.` });
    }
    next.questions = cleanQuestions(body.questions);
  }
  customer.leadForm = next;
  await saveDb(db);
  res.json({ form: getLeadFormSettings(customer) });
});

// Automatic follow-up texts: on or off, and the texts with the day each one goes out
app.patch('/api/customers/:id/lead-nurture', async (req, res) => {
  const db = readDb();
  const customer = await ownedStoreOr403(req, res, db, 'change follow-up texts');
  if (!customer) return;
  const body = req.body || {};
  const next = { ...(customer.leadNurture || {}) };
  if (body.enabled !== undefined) next.enabled = Boolean(body.enabled);
  if (body.steps !== undefined) {
    if (!Array.isArray(body.steps) || body.steps.length === 0) return res.status(400).json({ error: 'Add at least one text.' });
    if (body.steps.length > NURTURE_MAX_STEPS) return res.status(400).json({ error: `Keep it to ${NURTURE_MAX_STEPS} texts or fewer.` });
    for (const st of body.steps) {
      if (!String(st?.text || '').trim()) return res.status(400).json({ error: 'A text is empty.' });
      if (String(st.text).trim().length > 300) return res.status(400).json({ error: 'Keep each text under 300 characters.' });
      const d = Number(st?.day);
      if (!Number.isFinite(d) || d < 0 || d > 60) return res.status(400).json({ error: 'Pick a day from 0 to 60.' });
    }
    next.steps = body.steps.map((st) => ({ day: Math.round(Number(st.day)), text: String(st.text).trim() }));
  }
  customer.leadNurture = next;
  await saveDb(db);
  res.json({ nurture: getNurtureSettings(customer) });
});

// Text one lead from the dashboard (charged from the wallet like other SMS)
app.post('/api/customers/:id/leads/:leadId/sms', async (req, res) => {
  const db = readDb();
  const customer = await ownedStoreOr403(req, res, db, 'text leads');
  if (!customer) return;
  const lead = (customer.leads || []).find((l) => l.id === req.params.leadId);
  if (!lead) return res.status(404).json({ error: 'Lead not found' });
  if (lead.optedOut) return res.status(400).json({ error: 'This person stopped texts from your store.' });
  const text = String(req.body?.message || '').trim();
  if (!text) return res.status(400).json({ error: 'Write a message.' });
  if (text.length > 459) return res.status(400).json({ error: 'Keep the message under 459 characters (3 SMS).' });
  const parts = smsParts(text);
  if (!chargeSmsFromWallet(customer, parts, `SMS to lead ${lead.name || lead.phone}`)) {
    return res.status(402).json({ error: `Your wallet needs at least ${formatGhsPlain(SMS_PRICE_GHS * parts)} to send this.` });
  }
  lead.manualSmsCount = Number(lead.manualSmsCount || 0) + 1;
  addLeadActivity(lead, 'sms', text);
  if (leadStage(lead) === 'new') {
    lead.stage = 'contacted';
    addLeadActivity(lead, 'stage', 'New → Contacted');
  }
  await saveDb(db);
  sendGhanaSms(lead.phone, text).catch((err) => console.warn('[Lead SMS Notice]:', err?.message || err));
  res.json({ lead: leadForOwner(lead, customer), costGhs: Number((SMS_PRICE_GHS * parts).toFixed(2)), walletBalance: Number(customer.walletBalance || 0) });
});

app.delete('/api/customers/:id/leads/:leadId', async (req, res) => {
  const db = readDb();
  const customer = await ownedStoreOr403(req, res, db, 'delete leads');
  if (!customer) return;
  const before = (customer.leads || []).length;
  customer.leads = (customer.leads || []).filter((l) => l.id !== req.params.leadId);
  if (customer.leads.length === before) return res.status(404).json({ error: 'Lead not found' });
  await saveDb(db);
  res.json({ ok: true });
});

function formatGhsPlain(n) {
  return `GHS ${Number(n || 0).toFixed(2)}`;
}

function getBroadcastRecipients(customer, audience) {
  const orders = Array.isArray(customer?.funnel?.ordersList) ? customer.funnel.ordersList : [];
  const phones = new Set();
  for (const o of orders) {
    if (!o?.customerPhone) continue;
    if (String(o.status || '') === 'Cancelled') continue;
    if (audience === 'delivered' && !isDelivered(o)) continue;
    const p = normalizeGhanaPhone(o.customerPhone);
    if (p.length === 12 && p.startsWith('233')) phones.add(p);
  }
  if (audience === 'all') {
    // People who asked for a code (and texts) on the store, unless they stopped them. Not call-back
    // requests or leads added by hand: they did not sign up for offers.
    for (const l of customer?.leads || []) {
      if (l?.phone && !l.optedOut && l.code && !l.manual) phones.add(l.phone);
    }
  }
  return [...phones].filter((p) => !isTextOptedOut(customer, p));
}

const BROADCAST_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const BROADCAST_MAX_RECIPIENTS = 1000;

app.get('/api/customers/:id/broadcast/audience', (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });
  const last = (customer.broadcasts || [])[0];
  const nextAllowedAt = last ? new Date(new Date(last.sentAt).getTime() + BROADCAST_COOLDOWN_MS).toISOString() : null;
  res.json({
    delivered: getBroadcastRecipients(customer, 'delivered').length,
    all: getBroadcastRecipients(customer, 'all').length,
    smsPriceGhs: SMS_PRICE_GHS,
    walletBalance: Number(customer.walletBalance || 0),
    lastBroadcast: last || null,
    nextAllowedAt: nextAllowedAt && new Date(nextAllowedAt).getTime() > Date.now() ? nextAllowedAt : null,
  });
});

app.post('/api/customers/:id/broadcast', async (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Customer not found' });
  const customer = db.customers[idx];
  if (!(await requireStoreOwner(req, customer))) {
    return res.status(403).json({ error: 'Sign in as the store owner to send a broadcast.' });
  }

  const audience = req.body?.audience === 'all' ? 'all' : 'delivered';
  const message = String(req.body?.message || '').trim();
  if (message.length < 10 || message.length > 300) {
    return res.status(400).json({ error: 'Write a message between 10 and 300 characters.' });
  }
  const last = (customer.broadcasts || [])[0];
  if (last && Date.now() - new Date(last.sentAt).getTime() < BROADCAST_COOLDOWN_MS) {
    return res.status(429).json({ error: 'You can send one broadcast every 24 hours, so customers are not spammed.' });
  }

  const recipients = getBroadcastRecipients(customer, audience).slice(0, BROADCAST_MAX_RECIPIENTS);
  if (recipients.length === 0) {
    return res.status(400).json({ error: 'No past customers to message yet.' });
  }
  const storeName = String(customer.funnel?.storeName || customer.name || 'Your store').trim();
  const fullText = `${storeName}: ${message}`;
  if (!chargeSmsFromWallet(customer, recipients.length, `SMS broadcast to ${recipients.length} past customers`)) {
    return res.status(400).json({
      error: `Broadcast costs GH₵ ${(SMS_PRICE_GHS * recipients.length).toFixed(2)} (${recipients.length} SMS). Top up your wallet first.`,
      code: 'INSUFFICIENT_FUNDS',
    });
  }

  const record = {
    id: `bc-${Date.now()}`,
    audience,
    message,
    recipients: recipients.length,
    costGhs: Number((SMS_PRICE_GHS * recipients.length).toFixed(2)),
    sentAt: new Date().toISOString(),
  };
  if (!Array.isArray(customer.broadcasts)) customer.broadcasts = [];
  customer.broadcasts.unshift(record);
  customer.broadcasts = customer.broadcasts.slice(0, 50);
  await saveDb(db);

  // Send in small batches in the background so the request returns quickly
  (async () => {
    for (let i = 0; i < recipients.length; i += 10) {
      await Promise.all(
        recipients.slice(i, i + 10).map((p) =>
          sendGhanaSms(p, fullText).catch((err) => console.warn('[Broadcast SMS Notice]:', err?.message || err))
        )
      );
    }
  })();

  res.json({ ok: true, broadcast: record, customer: sanitizeCustomer(customer) });
});

// ============================================================================
// TEXT CONTACTS: stop links and texting history for people who are not leads
// ============================================================================
// customer.textContacts = { [phone]: { token, optedOut, optedOutAt, lastGroupAt, afterSale: { saleAt, step } } }
function textContact(customer, phone) {
  if (!customer.textContacts || typeof customer.textContacts !== 'object') customer.textContacts = {};
  if (!customer.textContacts[phone]) {
    customer.textContacts[phone] = { token: `c${randomFrom('abcdefghjkmnpqrstuvwxyz23456789', 11)}` };
  }
  return customer.textContacts[phone];
}

function contactByToken(customer, token) {
  const all = customer?.textContacts && typeof customer.textContacts === 'object' ? customer.textContacts : {};
  return Object.values(all).find((c) => c && c.token === token) || null;
}

function leadByPhone(customer, phone) {
  return (customer.leads || []).find((l) => l && l.phone === phone) || null;
}

/** They stopped texts, as a lead or as a customer. */
function isTextOptedOut(customer, phone) {
  if (leadByPhone(customer, phone)?.optedOut) return true;
  return Boolean(customer.textContacts?.[phone]?.optedOut);
}

/** The stop link for anyone: their lead's link if they are a lead, otherwise a contact link. */
function stopLinkFor(customer, phone) {
  const lead = leadByPhone(customer, phone);
  if (lead?.token) return storeLinkForLead(customer, lead);
  const origin = String(CLIENT_ORIGIN || '').split(',')[0].trim().replace(/\/+$/, '');
  return `${origin}/f/${customer.funnel?.slug || ''}?l=${textContact(customer, phone).token}`;
}

/** Where to send friends: the lead form if it is on, otherwise the store. */
function referralLink(customer) {
  const origin = String(CLIENT_ORIGIN || '').split(',')[0].trim().replace(/\/+$/, '');
  const slug = customer.funnel?.slug || '';
  return getLeadFormSettings(customer).enabled ? `${origin}/form/${slug}` : `${origin}/f/${slug}`;
}

/** Fill {name} {store} {phone} {link}. */
function fillTextBody(customer, name, template) {
  const store = String(customer.funnel?.storeName || customer.name || 'us').trim().slice(0, 30);
  const sellerPhone = normalizeGhanaPhone(customer.whatsappNumber || customer.phone || '');
  const first = String(name || '').trim().split(' ')[0] || 'there';
  const body = String(template)
    .replace(/\{name\}/g, first)
    .replace(/\{store\}/g, store)
    .replace(/\{phone\}/g, sellerPhone.length === 12 ? `0${sellerPhone.slice(3)}` : 'this number')
    .replace(/\{link\}/g, referralLink(customer));
  return body;
}

/** The filled text plus the person's stop link. */
function fillTextTemplate(customer, phone, name, template) {
  return `${fillTextBody(customer, name, template)} Stop texts: ${stopLinkFor(customer, phone)}`;
}

// ---- Group texts: one message to a whole stage of leads or a group of customers ----
const GROUP_OPEN_STAGES = ['new', 'contacted', 'qualified', 'visit', 'offer'];
const GROUP_AUDIENCES = [
  { id: 'leads_open', label: 'All open leads', group: 'leads' },
  ...GROUP_OPEN_STAGES.map((st) => ({ id: `leads_${st}`, label: `Leads at ${stageLabel(st)}`, group: 'leads' })),
  { id: 'leads_lost', label: 'Lost leads', group: 'leads' },
  { id: 'customers_all', label: 'All customers', group: 'customers' },
  { id: 'customers_repeat', label: 'Customers who came back', group: 'customers' },
  { id: 'customers_once', label: 'Customers who bought once', group: 'customers' },
];
const GROUP_TEXT_GAP_MS = 24 * 60 * 60 * 1000; // one group text per person per day
const GROUP_TEXT_MAX = 1000;

/** [{ phone, name, leadId }] for an audience, before opt-outs and the once-a-day rule. */
function groupMembers(customer, audience) {
  const out = new Map();
  if (audience.startsWith('leads_')) {
    const want = audience.slice(6);
    for (const l of customer.leads || []) {
      if (!l?.phone) continue;
      const st = leadStage(l);
      const match = want === 'open' ? GROUP_OPEN_STAGES.includes(st) : st === want;
      if (match && !out.has(l.phone)) out.set(l.phone, { phone: l.phone, name: l.name || '', leadId: l.id });
    }
  } else if (audience.startsWith('customers_')) {
    for (const b of buildBuyers(customer)) {
      if (!b.phone) continue;
      if (audience === 'customers_repeat' && b.orders < 2) continue;
      if (audience === 'customers_once' && b.orders !== 1) continue;
      out.set(b.phone, { phone: b.phone, name: b.name || '', leadId: b.leadId || '' });
    }
  }
  return [...out.values()];
}

/** Who will actually get it, and who is skipped (stopped texts, or texted by the store today). */
function groupRecipients(customer, audience) {
  const members = groupMembers(customer, audience);
  const now = Date.now();
  let stopped = 0;
  let recent = 0;
  const send = [];
  for (const m of members) {
    if (isTextOptedOut(customer, m.phone)) {
      stopped += 1;
      continue;
    }
    const last = new Date(customer.textContacts?.[m.phone]?.lastGroupAt || 0).getTime();
    if (now - last < GROUP_TEXT_GAP_MS) {
      recent += 1;
      continue;
    }
    send.push(m);
  }
  return { send: send.slice(0, GROUP_TEXT_MAX), total: members.length, stopped, recent };
}

app.get('/api/customers/:id/group-text', async (req, res) => {
  const db = readDb();
  const customer = await ownedStoreOr403(req, res, db, 'text your leads and customers');
  if (!customer) return;
  res.json({
    audiences: GROUP_AUDIENCES.map((a) => {
      const r = groupRecipients(customer, a.id);
      return { ...a, count: r.send.length, total: r.total };
    }),
    history: (customer.groupTexts || []).slice(0, 10),
    smsPriceGhs: SMS_PRICE_GHS,
    walletBalance: Number(customer.walletBalance || 0),
  });
});

// Send (or with preview: true, only price) one message to a group
app.post('/api/customers/:id/group-text', async (req, res) => {
  const db = readDb();
  const customer = await ownedStoreOr403(req, res, db, 'text your leads and customers');
  if (!customer) return;
  const audience = GROUP_AUDIENCES.find((a) => a.id === req.body?.audience);
  if (!audience) return res.status(400).json({ error: 'Pick who to text.' });
  const message = String(req.body?.message || '').trim();
  if (message.length < 10) return res.status(400).json({ error: 'Write a message of at least 10 characters.' });
  if (message.length > 300) return res.status(400).json({ error: 'Keep the message under 300 characters.' });

  const r = groupRecipients(customer, audience.id);
  const texts = r.send.map((m) => ({ ...m, text: fillTextTemplate(customer, m.phone, m.name, message) }));
  const parts = texts.reduce((s, t) => s + smsParts(t.text), 0);
  const costGhs = Number((SMS_PRICE_GHS * parts).toFixed(2));
  const summary = {
    audience: audience.id,
    label: audience.label,
    people: texts.length,
    stopped: r.stopped,
    recent: r.recent,
    sms: parts,
    costGhs,
    sample: texts[0]?.text || `${fillTextBody(customer, 'Ama', message)} Stop texts: (their link)`,
    walletBalance: Number(customer.walletBalance || 0),
  };
  if (req.body?.preview) return res.json(summary);

  if (texts.length === 0) return res.status(400).json({ error: 'Nobody in this group can be texted right now.' });
  const hourGh = new Date().getUTCHours();
  if (hourGh < 7 || hourGh >= 21) return res.status(400).json({ error: 'Group texts go out between 7am and 9pm. Try again in the morning.' });
  if (!chargeSmsFromWallet(customer, parts, `Group text to ${texts.length} (${audience.label})`)) {
    return res.status(402).json({ error: `This costs ${formatGhsPlain(costGhs)}. Top up your wallet first.`, code: 'INSUFFICIENT_FUNDS' });
  }

  const now = new Date().toISOString();
  for (const t of texts) {
    textContact(customer, t.phone).lastGroupAt = now;
    const lead = leadByPhone(customer, t.phone);
    if (lead) {
      addLeadActivity(lead, 'sms', `Group text (${audience.label}): ${t.text}`);
      if (leadStage(lead) === 'new') {
        lead.stage = 'contacted';
        addLeadActivity(lead, 'stage', 'New → Contacted');
      }
    }
  }
  const record = { id: `gt-${Date.now()}`, audience: audience.id, label: audience.label, message, people: texts.length, sms: parts, costGhs, sentAt: now };
  if (!Array.isArray(customer.groupTexts)) customer.groupTexts = [];
  customer.groupTexts.unshift(record);
  customer.groupTexts = customer.groupTexts.slice(0, 50);
  await saveDb(db);

  (async () => {
    for (let i = 0; i < texts.length; i += 10) {
      await Promise.all(
        texts.slice(i, i + 10).map((t) => sendGhanaSms(t.phone, t.text).catch((err) => console.warn('[Group Text Notice]:', err?.message || err)))
      );
    }
  })();

  res.json({ ...summary, ok: true, record, walletBalance: Number(customer.walletBalance || 0) });
});

// ---- After a sale: a thank-you, then a referral ask, for orders delivered and leads won ----
const AFTER_SALE_MAX_STEPS = 3;
const AFTER_SALE_DEFAULT_STEPS = [
  { day: 0, text: 'Thank you {name} for buying from {store}! If you need any help, call us on {phone}.' },
  { day: 7, text: 'Hello {name}, {store} here. We hope you are happy with it. Know someone who needs one? Send them this link: {link} or let them call {phone}.' },
];

function getAfterSaleSettings(customer) {
  const a = customer?.afterSale || {};
  const steps = Array.isArray(a.steps) ? a.steps : AFTER_SALE_DEFAULT_STEPS;
  return {
    enabled: Boolean(a.enabled),
    enabledAt: a.enabledAt || null,
    steps: steps
      .slice(0, AFTER_SALE_MAX_STEPS)
      .map((st) => ({ day: Math.min(90, Math.max(0, Math.round(Number(st?.day) || 0))), text: String(st?.text || '').trim().slice(0, 300) }))
      .filter((st) => st.text)
      .sort((a2, b2) => a2.day - b2.day),
  };
}

/** Each buyer's latest sale: { phone: { saleAt, name } } from delivered orders and won leads. */
function latestSales(customer) {
  const sales = new Map();
  const add = (phone, at, name) => {
    if (!phone || !at) return;
    const prev = sales.get(phone);
    if (!prev || at > prev.saleAt) sales.set(phone, { saleAt: at, name: name || prev?.name || '' });
  };
  for (const o of customer.funnel?.ordersList || []) {
    if (!o || !isDelivered(o)) continue;
    const p = normalizeGhanaPhone(o.customerPhone || '');
    if (p.length !== 12 || p === '233240000000') continue;
    add(p, String(o.deliveredAt || o.createdAt || ''), String(o.customerName || '').trim());
  }
  for (const l of customer.leads || []) {
    if (l?.phone && leadStage(l) === 'won') add(l.phone, String(l.wonAt || l.updatedAt || ''), l.name);
  }
  return sales;
}

app.patch('/api/customers/:id/after-sale', async (req, res) => {
  const db = readDb();
  const customer = await ownedStoreOr403(req, res, db, 'change after-sale texts');
  if (!customer) return;
  const body = req.body || {};
  const next = { ...(customer.afterSale || {}) };
  if (body.enabled !== undefined) {
    next.enabled = Boolean(body.enabled);
    // Only sales from now on: turning it on never texts every past customer at once
    if (next.enabled) next.enabledAt = new Date().toISOString();
  }
  if (body.steps !== undefined) {
    if (!Array.isArray(body.steps) || body.steps.length === 0) return res.status(400).json({ error: 'Add at least one text.' });
    if (body.steps.length > AFTER_SALE_MAX_STEPS) return res.status(400).json({ error: `Keep it to ${AFTER_SALE_MAX_STEPS} texts or fewer.` });
    for (const st of body.steps) {
      if (!String(st?.text || '').trim()) return res.status(400).json({ error: 'A text is empty.' });
      if (String(st.text).trim().length > 300) return res.status(400).json({ error: 'Keep each text under 300 characters.' });
      const d = Number(st?.day);
      if (!Number.isFinite(d) || d < 0 || d > 90) return res.status(400).json({ error: 'Pick a day from 0 to 90.' });
    }
    next.steps = body.steps.map((st) => ({ day: Math.round(Number(st.day)), text: String(st.text).trim() }));
  }
  customer.afterSale = next;
  await saveDb(db);
  res.json({ afterSale: getAfterSaleSettings(customer) });
});

/**
 * After-sale texts: for each sale since the store turned them on, send the steps on their days,
 * 08:00–20:00 Ghana time. A new sale within 30 days of the last one doesn't start them over.
 */
async function runAfterSale() {
  const hourGh = new Date().getUTCHours();
  if (hourGh < 8 || hourGh >= 20) return;
  const db = readDb();
  let changed = false;
  for (const customer of db.customers) {
    const a = getAfterSaleSettings(customer);
    if (!a.enabled || !a.enabledAt || a.steps.length === 0) continue;
    for (const [phone, sale] of latestSales(customer)) {
      if (sale.saleAt < a.enabledAt) continue;
      const contact = textContact(customer, phone);
      const prev = contact.afterSale;
      if (!prev || (sale.saleAt > prev.saleAt && new Date(sale.saleAt) - new Date(prev.saleAt) > 30 * 86400000)) {
        contact.afterSale = { saleAt: sale.saleAt, step: 0 };
        changed = true;
      }
      const step = contact.afterSale.step || 0;
      const st = a.steps[step];
      if (!st || isTextOptedOut(customer, phone)) continue;
      if (new Date(contact.afterSale.saleAt).getTime() + st.day * 86400000 > Date.now()) continue;
      const text = fillTextTemplate(customer, phone, sale.name, st.text);
      if (!chargeSmsFromWallet(customer, smsParts(text), `After-sale text ${step + 1} to ${sale.name || phone}`)) break;
      contact.afterSale = { ...contact.afterSale, step: step + 1, lastSentAt: new Date().toISOString() };
      const lead = leadByPhone(customer, phone);
      if (lead) addLeadActivity(lead, 'sms', `After-sale text ${step + 1} of ${a.steps.length}: ${text}`);
      changed = true;
      sendGhanaSms(phone, text).catch((err) => console.warn('[After-sale SMS Notice]:', err?.message || err));
    }
  }
  if (changed) await saveDb(db);
}

/**
 * Abandoned-order follow-up: when a buyer placed an order but the seller has not confirmed it after
 * the chosen delay, text the buyer once with the seller's WhatsApp link. Only 08:00–20:00 Ghana time.
 */
async function runOrderFollowUps() {
  const hourGh = new Date().getUTCHours(); // Ghana is UTC+0
  if (hourGh < 8 || hourGh >= 20) return;
  const db = readDb();
  let changed = false;
  for (const customer of db.customers) {
    const settings = getGrowthSettings(customer);
    if (!settings.autoFollowUp) continue;
    const orders = Array.isArray(customer?.funnel?.ordersList) ? customer.funnel.ordersList : [];
    const sellerWa = normalizeGhanaPhone(customer.whatsappNumber || '');
    const storeName = String(customer.funnel?.storeName || customer.name || 'The store').trim();
    for (const o of orders) {
      if (!o || o.followUpSentAt || !o.customerPhone) continue;
      if (!OPEN_ORDER_STATUSES.has(String(o.status || ''))) continue;
      if (o.orderStatus && o.orderStatus !== 'pending') continue;
      const ageMin = (Date.now() - new Date(o.createdAt || 0).getTime()) / 60000;
      if (ageMin < settings.followUpDelayMinutes || ageMin > 48 * 60) continue;
      const buyer = normalizeGhanaPhone(o.customerPhone);
      if (!(buyer.length === 12 && buyer.startsWith('233'))) continue;
      if (!chargeSmsFromWallet(customer, 1, `Order follow-up SMS (${o.orderCode || o.id})`)) break;

      const first = String(o.customerName || '').trim().split(/\s+/)[0] || 'there';
      const text = `Hi ${first}, ${storeName} has your order ${o.orderCode || ''} (GHS ${Number(o.amountGhs || 0)}). Confirm delivery on WhatsApp: https://wa.me/${sellerWa}`;
      o.followUpSentAt = new Date().toISOString();
      changed = true;
      sendGhanaSms(buyer, text).catch((err) => console.warn('[Follow-up SMS Notice]:', err?.message || err));
    }
  }
  if (changed) await saveDb(db);
}

/**
 * Lead follow-up: day 2 reminder and day 5 last call for leads who have not ordered or stopped
 * texts. Each message is sent once, inside its own window, and only 08:00–20:00 Ghana time.
 */
async function runLeadFollowUps() {
  const hourGh = new Date().getUTCHours();
  if (hourGh < 8 || hourGh >= 20) return;
  const db = readDb();
  let changed = false;
  for (const customer of db.customers) {
    if (!getLeadCaptureSettings(customer).enabled) continue;
    for (const lead of customer.leads || []) {
      if (!leadIsLive(lead) || lead.optedOut || leadStage(lead) === 'lost') continue;
      const ageDays = (Date.now() - new Date(lead.createdAt || 0).getTime()) / 86400000;
      let step = '';
      if (ageDays >= 5 && ageDays < LEAD_CODE_DAYS && !lead.sms?.day5) step = 'day5';
      else if (ageDays >= 2 && ageDays < 4 && !lead.sms?.day2) step = 'day2';
      if (!step) continue;
      if (!chargeSmsFromWallet(customer, 1, `Lead follow-up SMS (${lead.code})`)) break;
      lead.sms = { ...(lead.sms || {}), [step]: new Date().toISOString() };
      changed = true;
      sendGhanaSms(lead.phone, leadSmsText(customer, lead, step)).catch((err) =>
        console.warn('[Lead Follow-up SMS Notice]:', err?.message || err)
      );
    }
  }
  if (changed) await saveDb(db);
}

/**
 * Automatic follow-up texts: each lead with them on gets the store's texts on their days, one at a
 * time, 08:00–20:00 Ghana time. They stop when the lead is won or lost, stops texts, or the seller
 * turns them off. Each text carries a stop link.
 */
async function runLeadNurture() {
  const hourGh = new Date().getUTCHours();
  if (hourGh < 8 || hourGh >= 20) return;
  const db = readDb();
  let changed = false;
  for (const customer of db.customers) {
    const n = getNurtureSettings(customer);
    if (!n.enabled || n.steps.length === 0) continue;
    for (const lead of customer.leads || []) {
      const dueAt = nurtureNextAt(customer, lead);
      if (!dueAt || new Date(dueAt).getTime() > Date.now()) continue;
      const step = lead.nurture.step || 0;
      const text = nurtureText(customer, lead, n.steps[step].text);
      if (!chargeSmsFromWallet(customer, smsParts(text), `Follow-up text ${step + 1} to ${lead.name || lead.phone}`)) break;
      lead.nurture = { ...lead.nurture, step: step + 1, lastSentAt: new Date().toISOString() };
      addLeadActivity(lead, 'sms', `Automatic text ${step + 1} of ${n.steps.length}: ${text}`);
      changed = true;
      sendGhanaSms(lead.phone, text).catch((err) => console.warn('[Lead Nurture SMS Notice]:', err?.message || err));
    }
  }
  if (changed) await saveDb(db);
}

/**
 * Morning reminder to the seller: one SMS a day, only when something needs them: follow-ups due
 * today or overdue, and call-back requests or hand-added leads nobody has touched for a day.
 */
async function runLeadReminders() {
  const now = new Date();
  const hourGh = now.getUTCHours();
  if (hourGh < 8 || hourGh >= 20) return;
  const today = now.toISOString().slice(0, 10);
  const endOfToday = new Date(`${today}T23:59:59.999Z`).getTime();
  const db = readDb();
  let changed = false;
  for (const customer of db.customers) {
    if (customer.leadReminderSentOn === today) continue;
    const open = (customer.leads || []).filter((l) => !['won', 'lost'].includes(leadStage(l)));
    const due = open.filter((l) => l.nextAt && new Date(l.nextAt).getTime() <= endOfToday);
    const waiting = open.filter(
      (l) =>
        (l.kind === 'enquiry' || l.kind === 'manual') &&
        leadStage(l) === 'new' &&
        !l.nextAt &&
        now.getTime() - new Date(l.updatedAt || l.createdAt || 0).getTime() > 86400000
    );
    if (due.length === 0 && waiting.length === 0) continue;
    const sellerPhone = normalizeGhanaPhone(customer.whatsappNumber || customer.phone || '');
    if (sellerPhone.length !== 12) continue;
    customer.leadReminderSentOn = today; // once a day, even if the wallet is empty
    changed = true;
    if (!chargeSmsFromWallet(customer, 1, 'Daily lead follow-up reminder')) continue;
    const names = [...due, ...waiting].slice(0, 3).map((l) => (l.name || `0${l.phone.slice(3)}`).split(' ')[0]).join(', ');
    const parts = [];
    if (due.length) parts.push(`${due.length} follow-up${due.length === 1 ? '' : 's'} due`);
    if (waiting.length) parts.push(`${waiting.length} new lead${waiting.length === 1 ? '' : 's'} waiting for a call`);
    const text = `Base 8: ${parts.join(' and ')} today (${names}). Open Leads in your dashboard.`.slice(0, 160);
    sendGhanaSms(sellerPhone, text).catch((err) => console.warn('[Lead Reminder SMS Notice]:', err?.message || err));
  }
  if (changed) await saveDb(db);
}

/**
 * Auto-rules, run hourly for campaigns live on Meta:
 * 1. Weak creatives: when every ad has at least 1,500 impressions, pause ads whose click-through
 *    rate is under half of the best ad's (at least one ad always keeps running).
 * 2. Budget guard (needs the merchant's break-even cost per order): after 48 hours, pause a
 *    campaign that spent 2.5x the break-even with no orders, or whose cost per order is above
 *    1.5x the break-even after spending 3x it. The merchant gets an SMS; unspent budget stays
 *    refundable.
 */
async function runAutoRules() {
  const db = readDb();
  let changed = false;
  for (const customer of db.customers) {
    if (!getGrowthSettings(customer).autoRules) continue;
    const live = (customer.campaigns || []).filter((c) => c.status === 'ACTIVE' && c.metaCampaignId);
    if (live.length === 0) continue;

    let insights = {};
    try {
      insights = await getCampaignInsightsByIds(customer, live.map((c) => c.metaCampaignId));
    } catch {
      continue;
    }

    // The store object may have been replaced by a save while we waited on Meta: use the live copy
    const current = readDb().customers.find((c) => c.id === customer.id);
    if (!current) continue;
    for (const liveCamp of live) {
      const camp = (current.campaigns || []).find((c) => c.id === liveCamp.id);
      const ins = insights[liveCamp.metaCampaignId];
      if (!camp || !ins || camp.status !== 'ACTIVE') continue;
      if (rememberCampaignStats(current, { [liveCamp.metaCampaignId]: ins })) changed = true;
      if (!Array.isArray(camp.autoActions)) camp.autoActions = [];

      // 1. Creative rule
      if (camp.metaAdSetId && Array.isArray(camp.metaAdIds) && camp.metaAdIds.length > 1) {
        const ads = await getAdSetAdInsights(current, camp.metaAdSetId);
        const activeAds = ads.filter((a) => a.status === 'ACTIVE');
        if (activeAds.length > 1 && activeAds.every((a) => a.impressions >= 1500)) {
          const best = Math.max(...activeAds.map((a) => a.ctr));
          const losers = activeAds
            .filter((a) => best > 0 && a.ctr < best * 0.5)
            .slice(0, activeAds.length - 1);
          for (const ad of losers) {
            const r = await setMetaObjectStatus(current, ad.id, 'PAUSED');
            if (r.synced) {
              camp.autoActions.unshift({
                at: new Date().toISOString(),
                action: 'paused_ad',
                detail: `Paused "${ad.name}": ${ad.ctr.toFixed(2)}% click rate vs ${best.toFixed(2)}% for the best ad.`,
              });
            }
          }
        }
      }

      // 2. Budget guard
      const maxCpa = Number(camp.maxCostPerOrderGhs || 0);
      const hoursLive = (Date.now() - new Date(camp.createdAt || 0).getTime()) / 3600000;
      if (maxCpa > 0 && hoursLive >= 48) {
        const placed = Number(camp.orders || 0);
        const spend = Number(ins.spend || 0);
        let reason = '';
        // Only ads that send people to the Base 8 store can be judged by store orders. Chat ads sell in
        // WhatsApp, so "no orders" means nothing there: they are judged by chats, plus any logged sales.
        const isChatAd = camp.adType === 'whatsapp_chat';
        const ordersVisible = !isChatAd && (camp.destinationType || 'funnel') === 'funnel';
        const chats = Number(ins.messages || 0);
        if (isChatAd && placed === 0 && chats === 0 && spend >= maxCpa * 2.5) {
          reason = `spent GH₵ ${spend.toFixed(2)} and nobody has started a chat`;
        } else if (ordersVisible && placed === 0 && spend >= maxCpa * 2.5) {
          reason = `spent GH₵ ${spend.toFixed(2)} with no orders (break-even is GH₵ ${maxCpa.toFixed(2)} per order)`;
        } else if (placed > 0 && spend >= maxCpa * 3 && spend / placed > maxCpa * 1.5) {
          reason = `cost per order is GH₵ ${(spend / placed).toFixed(2)}, above your break-even of GH₵ ${maxCpa.toFixed(2)}`;
        }
        if (reason) {
          const r = await setMetaObjectStatus(current, camp.metaCampaignId, 'PAUSED');
          if (r.synced) {
            camp.status = 'PAUSED';
            camp.autoActions.unshift({ at: new Date().toISOString(), action: 'paused_campaign', detail: `Auto-paused: ${reason}.` });
            const seller = normalizeGhanaPhone(current.whatsappNumber || current.phone || '');
            if (seller) {
              sendGhanaSms(
                seller,
                `Base8 paused your ad "${camp.name}" to protect your money: ${reason}. Try a new image or offer, then resume it in your dashboard.`
              ).catch(() => {});
            }
          }
        }
      }
      camp.autoActions = camp.autoActions.slice(0, 20);
    }
  }
  if (changed) await saveDb(db);
}

if (String(process.env.DISABLE_GROWTH_JOBS || '').toLowerCase() !== 'true') {
  setInterval(() => runOrderFollowUps().catch((e) => console.warn('[Follow-up Job]:', e.message)), 15 * 60 * 1000);
  setInterval(() => runLeadFollowUps().catch((e) => console.warn('[Lead Follow-up Job]:', e.message)), 30 * 60 * 1000);
  setInterval(() => runLeadReminders().catch((e) => console.warn('[Lead Reminder Job]:', e.message)), 30 * 60 * 1000);
  setInterval(() => runLeadNurture().catch((e) => console.warn('[Lead Nurture Job]:', e.message)), 30 * 60 * 1000);
  setInterval(() => runAfterSale().catch((e) => console.warn('[After-sale Job]:', e.message)), 30 * 60 * 1000);
  setInterval(() => runAutoRules().catch((e) => console.warn('[Auto-rules Job]:', e.message)), 60 * 60 * 1000);
}

// ============================================================================
// SUPABASE KEEP-ALIVE HEARTBEAT (Prevents 7-day inactivity pause)
// ============================================================================
async function pingSupabaseHeartbeat() {
  try {
    const { supabaseAdmin, isSupabaseConfigured } = await import('./supabase.js');
    if (isSupabaseConfigured && supabaseAdmin) {
      const { data, error } = await supabaseAdmin.from('merchants').select('id').limit(1);
      if (!error) {
        console.log(`[Base8 Heartbeat] Supabase keep-alive ping successful at ${new Date().toISOString()}`);
      }
    }
  } catch (err) {
    console.warn('[Base8 Heartbeat notice]:', err.message);
  }
}

// Ping immediately on boot, then every 12 hours
pingSupabaseHeartbeat();
setInterval(pingSupabaseHeartbeat, 12 * 60 * 60 * 1000);

app.get('/api/health/ping-supabase', async (_req, res) => {
  try {
    const { supabaseAdmin, isSupabaseConfigured } = await import('./supabase.js');
    if (!isSupabaseConfigured || !supabaseAdmin) {
      return res.json({ ok: false, message: 'Supabase credentials not configured in backend.' });
    }
    const { data, error } = await supabaseAdmin.from('merchants').select('id').limit(1);
    if (error) throw error;
    res.json({
      ok: true,
      status: 'active',
      recordCount: data?.length || 0,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

await initDb();

// Before December 2026 a text code or a typed card number gave the Verified badge with no check.
// Those stores go back to waiting for review (if they sent a card) or to unverified.
(() => {
  const db = readDb();
  let changed = 0;
  for (const c of db.customers) {
    if (c.verificationStatus === 'verified' && !c.verificationReviewedAt) {
      c.verificationStatus = c.ghanaCardNumber && c.phoneVerified ? 'pending' : 'unverified';
      if (c.verificationStatus === 'pending' && !c.kycSubmittedAt) c.kycSubmittedAt = c.verifiedAt || new Date().toISOString();
      delete c.verifiedAt;
      changed += 1;
    }
  }
  if (changed) {
    console.log(`[Verification] ${changed} unreviewed badge(s) moved back to review.`);
    writeDb(db);
  }
})();

// One-time idempotent adjustment for Elite Clothing's prior $0.87 Meta spend refunded during API block
(() => {
  const db = readDb();
  const elite = db.customers.find((c) => c.id === 'cust-1796108037755');
  if (elite) {
    if (!Array.isArray(elite.walletTransactions)) elite.walletTransactions = [];
    const alreadyAdjusted = elite.walletTransactions.some((t) => t.id === 'tx-adj-elite-087');
    if (!alreadyAdjusted && Number(elite.walletBalance || 0) >= 11) {
      elite.walletBalance = Number((Number(elite.walletBalance) - 11).toFixed(2));
      elite.walletTransactions.unshift({
        id: 'tx-adj-elite-087',
        type: 'debit',
        amount: 11,
        description: 'Prior Meta ad spend reconciliation ($0.87 across Dec 1-2 campaigns)',
        createdAt: new Date().toISOString(),
      });
      saveDb(db).catch((err) => console.warn('[Elite Wallet Adj Warning]:', err.message));
    }
    const alreadyAdjDup = elite.walletTransactions.some((t) => t.id === 'tx-adj-elite-dup');
    if (!alreadyAdjDup && Number(elite.walletBalance || 0) > 0) {
      const deduct = Math.min(11, Number(elite.walletBalance));
      elite.walletBalance = Number((Number(elite.walletBalance) - deduct).toFixed(2));
      elite.walletTransactions.unshift({
        id: 'tx-adj-elite-dup',
        type: 'debit',
        amount: deduct,
        description: 'Reconciliation for Dec 4 Meta campaign (120250844979560482, $1.07 spent)',
        createdAt: new Date().toISOString(),
      });
      saveDb(db).catch((err) => console.warn('[Elite Wallet Dup Adj Warning]:', err.message));
    }
  }
})();

app.listen(PORT, () => {
  console.log(`Base8 API running on http://localhost:${PORT}`);
});
