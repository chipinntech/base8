import { createHash } from 'node:crypto';

const GRAPH_VERSION = 'v22.0';
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

// Cached live USD -> GHS exchange rate with safety buffer for card FX & platform margin
let cachedFx = { rate: 12.0, fetchedAt: 0 };
const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

/**
 * Fetches the live USD -> GHS market rate online and applies a safety buffer
 * (default +10% via FX_BUFFER_PERCENT) so merchants always see/pay GHS
 * while Meta receives the buffered USD budget.
 */
export async function getBufferedGhsPerUsd() {
  const now = Date.now();
  if (!cachedFx.fetchedAt || now - cachedFx.fetchedAt > FX_CACHE_TTL_MS) {
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD', {
        signal: AbortSignal.timeout(4000),
      });
      const json = await res.json();
      const liveGhs = Number(json?.rates?.GHS || 0);
      if (res.ok && liveGhs > 1) {
        cachedFx = { rate: liveGhs, fetchedAt: now };
      }
    } catch (err) {
      console.warn('[FX Rate Notice] Using cached/fallback USD->GHS rate:', err.message);
    }
  }

  const bufferPct = Number(process.env.FX_BUFFER_PERCENT ?? 15);
  const effectiveGhsPerUsd = Number((cachedFx.rate * (1 + bufferPct / 100)).toFixed(4));
  return {
    liveRate: cachedFx.rate,
    bufferPct,
    effectiveGhsPerUsd,
  };
}

/**
 * Meta's smallest daily budget for ad sets billed on impressions is about US$1 a day.
 * Returns that minimum in GHS (with the same FX buffer merchants pay), rounded up to 50 pesewas.
 */
export async function getBudgetRules() {
  const fx = await getBufferedGhsPerUsd();
  const minDailyUsd = Number(process.env.META_MIN_DAILY_USD || 1);
  const minDailyGhs = Math.ceil(minDailyUsd * fx.effectiveGhsPerUsd * 1.02 * 2) / 2; // 2% safety, round up to 0.5
  return { minDailyUsd, minDailyGhs, effectiveGhsPerUsd: fx.effectiveGhsPerUsd };
}

/**
 * How many days a total budget can run while meeting Meta's daily minimum.
 * Small budgets run for fewer days instead of needing more money.
 */
export function fitCampaignDuration(totalGhs, requestedDays, minDailyGhs) {
  const total = Number(totalGhs || 0);
  const wanted = Math.max(1, Math.round(Number(requestedDays || 7)));
  const maxDays = Math.floor(total / minDailyGhs);
  if (maxDays < 1) return { ok: false, days: 0, shortened: false };
  const days = Math.min(wanted, maxDays);
  return { ok: true, days, shortened: days < wanted };
}

/**
 * Normalizes an Ad Account ID to Meta's required `act_<id>` format.
 */
function normalizeAdAccountId(adAccountId) {
  const trimmed = String(adAccountId || '').trim();
  if (!trimmed) return '';
  return trimmed.startsWith('act_') ? trimmed : `act_${trimmed}`;
}

/**
 * Extracts a count for specific Meta action_types (e.g. lead, messaging_conversation_started_7d).
 */
function extractActionCount(actions = [], targetTypes = []) {
  if (!Array.isArray(actions)) return 0;
  return actions
    .filter((a) => targetTypes.includes(a.action_type))
    .reduce((sum, a) => sum + Number(a.value || 0), 0);
}

/**
 * Known Ghana campuses / cities mapped to Meta `custom_locations` pins.
 * Coordinates are WGS84 (checked against Wikipedia / LatLong.net, Dec 2026).
 * Meta accepts a custom_locations radius of 1–80 km.
 *
 * - Every matching place is targeted (e.g. "UCC / Cape Coast" -> campus pin + town pin).
 * - Matching is whole-word, and a matched phrase is removed before the next check,
 *   so "East Legon" never also triggers the separate "Legon" campus pin.
 * - `city` places (Accra, Kumasi) are skipped when a more specific place inside them
 *   (`within`) was also named, so "Legon, Accra" stays on Legon instead of all of Accra.
 */
const GHANA_LOCATION_TARGETS = [
  { keys: ['east legon'], name: 'East Legon', within: 'accra', lat: 5.6360, lng: -0.1590, radiusKm: 2.5 },
  { keys: ['university of ghana', 'legon'], name: 'UG Legon campus', within: 'accra', lat: 5.6508, lng: -0.1869, radiusKm: 3 },
  { keys: ['upsa'], name: 'UPSA campus', within: 'accra', lat: 5.6599, lng: -0.1666, radiusKm: 1.5 },
  { keys: ['ashesi', 'berekuso'], name: 'Ashesi / Berekuso', within: 'accra', lat: 5.7597, lng: -0.2197, radiusKm: 2 },
  { keys: ['tema'], name: 'Tema', within: 'accra', lat: 5.6698, lng: -0.0166, radiusKm: 8 },
  { keys: ['knust'], name: 'KNUST campus', within: 'kumasi', lat: 6.6760, lng: -1.5690, radiusKm: 3 },
  { keys: ['ucc', 'university of cape coast'], name: 'UCC campus', lat: 5.1110, lng: -1.2880, radiusKm: 3 },
  { keys: ['cape coast'], name: 'Cape Coast town', lat: 5.1053, lng: -1.2466, radiusKm: 5 },
  { keys: ['tamale'], name: 'Tamale', lat: 9.4034, lng: -0.8424, radiusKm: 12 },
  { keys: ['sekondi takoradi', 'sekondi-takoradi', 'takoradi', 'sekondi'], name: 'Sekondi-Takoradi', lat: 4.9200, lng: -1.7400, radiusKm: 12 },
  { keys: ['uhas', 'ho'], name: 'Ho', lat: 6.6119, lng: 0.4703, radiusKm: 8 },
  { keys: ['kumasi'], name: 'Kumasi city', city: 'kumasi', lat: 6.6885, lng: -1.6244, radiusKm: 15 },
  { keys: ['accra'], name: 'Greater Accra', city: 'accra', lat: 5.6037, lng: -0.1870, radiusKm: 25 },
];

/**
 * Translates the merchant's human-readable location + gender into Meta targeting fields.
 * Unrecognised locations fall back to all of Ghana and say so in `notice`.
 */
export function resolveMetaTargeting(campaign = {}) {
  const rawLocation = String(campaign.location || '').trim();
  let remaining = rawLocation.toLowerCase();
  // Whole-word match so "ho" does not match "hostel" (keys are plain letters/spaces/hyphens)
  const wordRegex = (key) => new RegExp(`\\b${key}\\b`, 'g');

  let geoLocations = { countries: ['GH'] };
  let locationLabel = 'All of Ghana';
  let notice = '';

  const isAllGhana = !rawLocation || /all ghana|nationwide|whole ghana/.test(remaining) || remaining === 'ghana';
  if (!isAllGhana) {
    const matched = [];
    for (const target of GHANA_LOCATION_TARGETS) {
      const hit = target.keys.find((k) => wordRegex(k).test(remaining));
      if (hit) {
        matched.push(target);
        target.keys.forEach((k) => { remaining = remaining.replace(wordRegex(k), ' '); });
      }
    }
    const specificCities = new Set(matched.filter((t) => t.within).map((t) => t.within));
    const pins = matched.filter((t) => !(t.city && specificCities.has(t.city)));

    if (pins.length > 0) {
      geoLocations = {
        custom_locations: pins.map((p) => ({
          latitude: p.lat,
          longitude: p.lng,
          radius: p.radiusKm,
          distance_unit: 'kilometer',
        })),
      };
      locationLabel = pins.map((p) => `${p.name} (${p.radiusKm} km)`).join(' + ');
    } else {
      notice = `Location "${rawLocation}" is not recognised yet, so this ad targets all of Ghana.`;
    }
  }

  const genderRaw = String(campaign.audience?.gender || 'All').toLowerCase();
  let genders;
  let genderLabel = 'All genders';
  if (genderRaw.startsWith('wom') || genderRaw.startsWith('fem')) {
    genders = [2];
    genderLabel = 'Women';
  } else if (genderRaw.startsWith('men') || genderRaw.startsWith('male')) {
    genders = [1];
    genderLabel = 'Men';
  }

  return {
    geoLocations,
    genders,
    summary: `${locationLabel} · ${genderLabel}`,
    notice,
  };
}

const LEAD_ACTION_TYPES = [
  'lead',
  'onsite_conversion.messaging_conversation_started_7d',
  'onsite_conversion.lead_grouped',
  'purchase',
];
const LINK_CLICK_ACTION_TYPES = ['link_click'];
const LANDING_PAGE_VIEW_ACTION_TYPES = ['landing_page_view', 'omni_landing_page_view'];

/**
 * Fetches live Meta Marketing API insights & campaigns for a customer's Ad Account.
 * Falls back cleanly to a clear demo payload when credentials are not yet connected.
 */
export async function getMetaOverview(customer) {
  const actId = normalizeAdAccountId(
    customer?.useCustomMeta && customer?.metaAdAccountId
      ? customer.metaAdAccountId
      : (process.env.META_AD_ACCOUNT_ID || customer?.metaAdAccountId)
  );
  const token = String(
    customer?.useCustomMeta && customer?.metaAccessToken
      ? customer.metaAccessToken
      : (process.env.META_ACCESS_TOKEN || customer?.metaAccessToken || '')
  ).trim();

  if (!actId || !token) {
    return {
      mode: 'live',
      message: 'Connect Meta Ad Account ID and Access Token to pull live Andromeda/Advantage+ metrics.',
      summary: {
        spend: 0,
        impressions: 0,
        clicks: 0,
        ctr: 0,
        cpc: 0,
        leads: 0,
        costPerLead: 0,
      },
      campaigns: [],
    };
  }

  const insightsFields = 'spend,impressions,reach,clicks,ctr,cpc,cpm,actions';
  const insightsUrl = `${GRAPH_BASE}/${actId}/insights?fields=${insightsFields}&date_preset=maximum&access_token=${encodeURIComponent(token)}`;
  const campaignsUrl = `${GRAPH_BASE}/${actId}/campaigns?fields=id,name,status,objective,insights.date_preset(maximum){spend,impressions,reach,clicks,ctr,cpc,cpm,actions}&limit=25&access_token=${encodeURIComponent(token)}`;

  const [insightsRes, campaignsRes] = await Promise.all([
    fetch(insightsUrl),
    fetch(campaignsUrl),
  ]);

  const insightsJson = await insightsRes.json();
  const campaignsJson = await campaignsRes.json();

  if (!insightsRes.ok || insightsJson.error) {
    const errMsg = insightsJson?.error?.message || `Meta API error (${insightsRes.status})`;
    throw new Error(errMsg);
  }
  if (!campaignsRes.ok || campaignsJson.error) {
    const errMsg = campaignsJson?.error?.message || `Meta Campaigns API error (${campaignsRes.status})`;
    throw new Error(errMsg);
  }

  const fx = await getBufferedGhsPerUsd();
  const row = insightsJson.data?.[0] || {};
  const spend = Number((Number(row.spend || 0) * fx.effectiveGhsPerUsd).toFixed(2));
  const impressions = Number(row.impressions || 0);
  const clicks = Number(row.clicks || 0);
  const ctr = Number(row.ctr || 0);
  const cpc = Number((Number(row.cpc || 0) * fx.effectiveGhsPerUsd).toFixed(2));
  const leads = extractActionCount(row.actions, LEAD_ACTION_TYPES);

  const campaigns = (campaignsJson.data || []).map((c) => {
    const ci = c.insights?.data?.[0] || {};
    return {
      id: c.id,
      name: c.name,
      status: c.status,
      objective: c.objective,
      spend: Number((Number(ci.spend || 0) * fx.effectiveGhsPerUsd).toFixed(2)),
      impressions: Number(ci.impressions || 0),
      reach: Number(ci.reach || 0),
      clicks: Number(ci.clicks || 0),
      linkClicks: extractActionCount(ci.actions, LINK_CLICK_ACTION_TYPES),
      landingPageViews: extractActionCount(ci.actions, LANDING_PAGE_VIEW_ACTION_TYPES),
      ctr: Number(ci.ctr || 0),
      cpc: Number((Number(ci.cpc || 0) * fx.effectiveGhsPerUsd).toFixed(2)),
      cpm: Number((Number(ci.cpm || 0) * fx.effectiveGhsPerUsd).toFixed(2)),
      leads: extractActionCount(ci.actions, LEAD_ACTION_TYPES),
      messages: extractActionCount(ci.actions, MESSAGE_ACTION_TYPES),
    };
  });

  return {
    mode: 'live',
    message: `Connected to ${actId} (Meta Graph ${GRAPH_VERSION})`,
    summary: {
      spend,
      impressions,
      clicks,
      ctr,
      cpc,
      leads,
      costPerLead: leads > 0 ? Number((spend / leads).toFixed(2)) : 0,
    },
    campaigns,
  };
}

function getActIdForCustomer(customer) {
  return normalizeAdAccountId(
    customer?.useCustomMeta && customer?.metaAdAccountId
      ? customer.metaAdAccountId
      : (process.env.META_AD_ACCOUNT_ID || customer?.metaAdAccountId)
  );
}

/**
 * The pixel (dataset) that receives this merchant's events and that conversion ad sets optimise for.
 * Order: the merchant's own pixel (custom Meta) -> the pixel Base 8 created for this merchant -> the shared pixel.
 */
export function resolvePixelId(customer) {
  return String(
    customer?.useCustomMeta && customer?.metaPixelId
      ? customer.metaPixelId
      : (customer?.base8PixelId || process.env.META_PIXEL_ID || customer?.metaPixelId || '')
  ).trim();
}

/** True when the pixel only carries this merchant's events (so Meta learns from their buyers alone). */
export function hasDedicatedPixel(customer) {
  return Boolean(
    (customer?.useCustomMeta && customer?.metaPixelId) || customer?.base8PixelId
  );
}

/**
 * Creates a dedicated pixel for a merchant on the Base 8 ad account so one store's buyers are never
 * mixed with another store's. Opt-in with META_PER_MERCHANT_PIXELS=true. Returns the pixel id or ''.
 */
export async function ensureMerchantPixel(customer) {
  if (customer?.useCustomMeta) return String(customer.metaPixelId || '').trim();
  if (customer?.base8PixelId) return customer.base8PixelId;
  if (String(process.env.META_PER_MERCHANT_PIXELS || '').toLowerCase() !== 'true') return '';

  const actId = getActIdForCustomer(customer);
  const token = getMetaTokenForCustomer(customer);
  if (!actId || !token) return '';
  try {
    const res = await fetch(`${GRAPH_BASE}/${actId}/adspixels?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: `Base8 - ${String(customer.name || customer.id).slice(0, 60)}` }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.error || !json.id) {
      console.warn('[Meta Pixel Create Notice]:', json?.error?.message || res.status);
      return '';
    }
    return String(json.id);
  } catch (err) {
    console.warn('[Meta Pixel Create Notice]:', err.message);
    return '';
  }
}

/** Meta wants phone numbers as digits with country code: 024xxxxxxx -> 23324xxxxxxx */
function normalizePhoneForMeta(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 && digits.startsWith('0')) digits = `233${digits.slice(1)}`;
  if (digits.length === 9) digits = `233${digits}`;
  return digits;
}

function sha256(str) {
  if (!str) return undefined;
  return createHash('sha256').update(String(str).trim().toLowerCase()).digest('hex');
}

/**
 * Sends a server-side event to Meta Conversions API (CAPI).
 * Deduplicates with the browser Pixel using `event_id`.
 * Pass the click id (`fbc`) and browser id (`fbp`) whenever we have them: they are the strongest
 * match keys, and better matching means Meta can find more buyers for less money.
 */
export async function sendMetaConversionEvent(customer, {
  eventName = 'Purchase',
  eventId,
  eventTime,
  valueGhs,
  customerPhone,
  customerName,
  externalId,
  fbc,
  fbp,
  sourceUrl,
  clientIp,
  userAgent,
  contentIds,
  numItems,
}) {
  const pixelId = resolvePixelId(customer);
  const token = getMetaTokenForCustomer(customer);

  if (!pixelId || !token) {
    return { success: false, reason: 'Pixel ID or Access Token not configured' };
  }

  const nameParts = String(customerName || '').trim().split(/\s+/).filter(Boolean);
  const phone = normalizePhoneForMeta(customerPhone);

  const userData = {
    ph: phone ? [sha256(phone)] : undefined,
    fn: nameParts[0] ? [sha256(nameParts[0])] : undefined,
    ln: nameParts.length > 1 ? [sha256(nameParts[nameParts.length - 1])] : undefined,
    country: [sha256('gh')],
    external_id: externalId ? [sha256(externalId)] : undefined,
    fbc: fbc || undefined,
    fbp: fbp || undefined,
    client_ip_address: clientIp ? String(clientIp).split(',')[0].trim() : undefined,
    client_user_agent: userAgent || undefined,
  };

  const payload = {
    data: [
      {
        event_name: eventName,
        event_time: Math.floor((eventTime ? new Date(eventTime).getTime() : Date.now()) / 1000),
        event_id: eventId || `b8_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        event_source_url: sourceUrl || undefined,
        action_source: 'website',
        user_data: userData,
        custom_data: {
          currency: 'GHS',
          value: Number(valueGhs || 0),
          content_ids: Array.isArray(contentIds) && contentIds.length > 0 ? contentIds.map(String) : undefined,
          content_type: Array.isArray(contentIds) && contentIds.length > 0 ? 'product' : undefined,
          num_items: numItems ? Number(numItems) : undefined,
        },
      },
    ],
  };
  if (process.env.META_TEST_EVENT_CODE) {
    payload.test_event_code = process.env.META_TEST_EVENT_CODE;
  }

  const url = `${GRAPH_BASE}/${pixelId}/events?access_token=${encodeURIComponent(token)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json = await res.json().catch(() => ({}));
  return {
    success: res.ok && !json.error,
    eventsReceived: json.events_received || 0,
    fbtrace_id: json.fbtrace_id,
    error: json.error?.message,
  };
}

/**
 * Optimisation ladder. Meta learns from the events we send, so we only ask it to optimise for an
 * event once the merchant produces enough of them:
 *  - traffic: new stores with little data -> landing page views
 *  - leads:   enough orders placed (Lead events) -> people likely to place an order
 *  - sales:   enough delivered orders (Purchase events) -> people likely to actually pay
 * Thresholds are per 7 days and can be tuned with env vars.
 */
export function chooseOptimizationMode(stats = {}, { pixelReady = true, whatsappOnly = false } = {}) {
  const minSales = Number(process.env.SALES_MODE_MIN_PURCHASES_7D ?? 25);
  const minLeads = Number(process.env.LEADS_MODE_MIN_LEADS_7D ?? 15);
  const delivered = Number(stats.delivered7d || 0);
  const placed = Number(stats.placed7d || 0);

  if (!pixelReady || whatsappOnly) {
    return {
      mode: 'traffic',
      reason: whatsappOnly
        ? 'WhatsApp Status placements only support traffic optimisation.'
        : 'No pixel connected yet, so Meta optimises for landing page views.',
    };
  }
  if (delivered >= minSales) {
    return { mode: 'sales', reason: `${delivered} delivered orders in the last 7 days: Meta now optimises for people who actually pay.` };
  }
  if (placed >= minLeads) {
    return { mode: 'leads', reason: `${placed} orders placed in the last 7 days: Meta now optimises for people likely to order. Sales mode unlocks at ${minSales} delivered orders a week.` };
  }
  return {
    mode: 'traffic',
    reason: `Learning phase: ${placed}/${minLeads} orders this week. Meta optimises for landing page views until there are enough orders to learn from.`,
  };
}

const MODE_SETTINGS = {
  traffic: { objective: 'OUTCOME_TRAFFIC', optimizationGoal: 'LANDING_PAGE_VIEWS' },
  leads: { objective: 'OUTCOME_LEADS', optimizationGoal: 'OFFSITE_CONVERSIONS', customEventType: 'LEAD' },
  sales: { objective: 'OUTCOME_SALES', optimizationGoal: 'OFFSITE_CONVERSIONS', customEventType: 'PURCHASE' },
  // Click-to-WhatsApp: the ad opens a WhatsApp chat with the seller and Meta finds people who message
  whatsapp: { objective: 'OUTCOME_ENGAGEMENT', optimizationGoal: 'CONVERSATIONS', destinationType: 'WHATSAPP' },
};

const MESSAGE_ACTION_TYPES = ['onsite_conversion.messaging_conversation_started_7d'];

/** The Page id from what the seller typed: an id, a username or a facebook.com link. */
export function normalizePageRef(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d+$/.test(s)) return s;
  try {
    const u = new URL(s.startsWith('http') ? s : `https://${s}`);
    if (/facebook\.com$|fb\.com$/i.test(u.hostname.replace(/^www\.|^m\.|^web\./i, ''))) {
      const id = u.searchParams.get('id');
      if (id && /^\d+$/.test(id)) return id;
      const parts = u.pathname.split('/').filter(Boolean);
      const last = parts[parts.length - 1] || '';
      const m = last.match(/-(\d{8,})$/); // facebook.com/My-Shop-1029384756
      return m ? m[1] : last;
    }
  } catch {
    // not a link: treat it as a username
  }
  return s.replace(/^@/, '');
}

/**
 * Can this seller run WhatsApp ads? Needs their own Facebook Page, shared with Base 8, with a
 * WhatsApp number linked to it. Returns what is missing in plain words.
 */
export async function checkWhatsappAdsReady(customer) {
  const token = getMetaTokenForCustomer(customer);
  const actId = getActIdForCustomer(customer);
  const pageRef = normalizePageRef(customer?.brandedPageId);
  const base = { checkedAt: new Date().toISOString(), pageId: '', pageName: '', whatsappNumber: '', steps: { page: false, access: false, whatsapp: false } };
  if (!token || !actId) {
    return { ...base, ready: false, reason: 'Meta is not connected on Base 8 yet. Contact support.' };
  }
  if (!pageRef) {
    return { ...base, ready: false, reason: 'Add your Facebook Page link first.' };
  }
  try {
    const getPage = async (fields) => {
      const r = await fetch(`${GRAPH_BASE}/${encodeURIComponent(pageRef)}?fields=${fields}&access_token=${encodeURIComponent(token)}`, {
        signal: AbortSignal.timeout(8000),
      });
      const j = await r.json().catch(() => ({}));
      return r.ok && !j.error && j.id ? j : { error: j?.error || { message: `HTTP ${r.status}` } };
    };
    let page = await getPage('id,name,whatsapp_number,has_whatsapp_number,has_whatsapp_business_number');
    // Some tokens may not read the WhatsApp fields: still identify the Page, and say we could not confirm WhatsApp
    let whatsappUnknown = false;
    if (page.error) {
      const plain = await getPage('id,name');
      if (!plain.error) {
        page = plain;
        whatsappUnknown = true;
      }
    }
    if (page.error || !page.id) {
      return {
        ...base,
        ready: false,
        reason: 'Base 8 cannot see this Page yet. Check the link, then add Base 8 as a partner on the Page (steps 1 and 2).',
        metaError: page?.error?.message || '',
      };
    }
    const out = { ...base, pageId: String(page.id), pageName: String(page.name || ''), steps: { page: true, access: false, whatsapp: false } };

    // Shared with Base 8 for ads? The Page shows up in the ad account's promotable Pages.
    const pr = await fetch(`${GRAPH_BASE}/${actId}/promote_pages?fields=id&limit=200&access_token=${encodeURIComponent(token)}`, {
      signal: AbortSignal.timeout(8000),
    });
    const prJson = await pr.json().catch(() => ({}));
    out.steps.access = Array.isArray(prJson?.data) && prJson.data.some((p) => String(p.id) === out.pageId);

    const number = String(page.whatsapp_number || '').replace(/[^\d]/g, '');
    out.whatsappNumber = number;
    out.steps.whatsapp = whatsappUnknown
      ? null
      : Boolean(number) || Boolean(page.has_whatsapp_number) || Boolean(page.has_whatsapp_business_number);

    if (out.steps.access && whatsappUnknown) {
      out.ready = true;
      out.unconfirmed = true;
      out.reason = 'Meta did not tell us whether a WhatsApp number is linked. If it is not, the ad runs as a WhatsApp link ad instead, so your money is never wasted.';
    } else if (!out.steps.access) {
      out.ready = false;
      out.reason = `Base 8 can see "${out.pageName}" but cannot run ads with it yet. Give Base 8 "Create ads" access to the Page (step 2).`;
    } else if (!out.steps.whatsapp) {
      out.ready = false;
      out.reason = `"${out.pageName}" has no WhatsApp number linked. Link your WhatsApp Business number to the Page (step 3).`;
    } else {
      out.ready = true;
      out.reason = '';
    }
    return out;
  } catch (err) {
    return { ...base, ready: false, reason: 'Could not reach Meta. Try again in a minute.', metaError: err.message };
  }
}

/** The button on link ads. "WhatsApp" on a link ad becomes "Contact us": Meta only allows the
 *  real "Send WhatsApp message" button on chat ads. */
function linkCtaType(campaign) {
  const cta = String(campaign.callToAction || '');
  if (['ORDER_NOW', 'SHOP_NOW', 'LEARN_MORE', 'CONTACT_US', 'SIGN_UP', 'GET_QUOTE'].includes(cta)) return cta;
  if (cta === 'SEND_WHATSAPP_MESSAGE') return campaign.destinationType === 'whatsapp' ? 'CONTACT_US' : 'ORDER_NOW';
  return 'LEARN_MORE';
}

/** The message typed for the buyer when the chat opens (Meta's page_welcome_message). */
function whatsappWelcomeMessage(text) {
  const content = String(text || '').trim().slice(0, 300);
  if (!content) return null;
  return {
    type: 'VISUAL_EDITOR',
    version: 2,
    landing_screen_type: 'welcome_message',
    media_type: 'text',
    text_format: {
      customer_action_type: 'autofill_message',
      message: { autofill_message: { content }, text: 'Hi! How can we help you?' },
    },
  };
}

async function graphPost(path, token, body) {
  const res = await fetch(`${GRAPH_BASE}/${path}?access_token=${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok && !json.error, json, status: res.status };
}

function appendQueryParam(url, key, value) {
  try {
    const u = new URL(url);
    u.searchParams.set(key, value);
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * Creates a website custom audience of people who visited this merchant's store in the last 14 days.
 * Needs a pixel; Meta only delivers once the audience has enough matched people.
 */
export async function createRetargetingAudience(customer, { pixelId, slug, days = 14 }) {
  const actId = getActIdForCustomer(customer);
  const token = getMetaTokenForCustomer(customer);
  if (!actId || !token || !pixelId) return { ok: false, notice: 'A pixel is needed for retargeting.' };

  const urlFilter = slug
    ? { operator: 'and', filters: [{ field: 'url', operator: 'i_contains', value: `/f/${slug}` }] }
    : undefined;
  const rule = {
    inclusions: {
      operator: 'or',
      rules: [
        {
          event_sources: [{ id: pixelId, type: 'pixel' }],
          retention_seconds: Math.round(days * 86400),
          filter: urlFilter,
        },
      ],
    },
  };

  const { ok, json } = await graphPost(`${actId}/customaudiences`, token, {
    name: `Base8 visitors ${days}d - ${String(customer.name || customer.id).slice(0, 40)}`,
    rule,
    prefill: true,
  });
  if (!ok || !json.id) {
    return { ok: false, notice: json?.error?.message || 'Could not create the visitors audience.' };
  }
  return { ok: true, audienceId: String(json.id) };
}

/**
 * Pushes a campaign, ad set and ads to the Meta Marketing API under the merchant's Ad Account.
 *
 * - The objective follows `campaign.optimization.mode` (traffic / leads / sales); if Meta refuses a
 *   conversion ad set, the campaign is rebuilt as traffic so the merchant is never left with nothing.
 * - Every creative in `campaign.creatives` (up to 3) becomes its own ad in the same ad set, so Meta
 *   spends more on the best one and the auto-pause rules can switch off the weak ones.
 * - The destination link carries `b8c=<campaign id>` so orders can be credited to this campaign.
 */
export async function pushCampaignToMeta(customer, campaign) {
  const actId = getActIdForCustomer(customer);
  const token = getMetaTokenForCustomer(customer);

  if (!actId || !token) {
    return {
      synced: false,
      status: 'LOCAL_SAVED',
      notice: 'Ad Account ID or Access Token not connected. Campaign stored locally and ready to upload when connected in Settings.',
    };
  }

  try {
    // 1. Map Channel to Meta Placements
    let publisherPlatforms = ['facebook', 'instagram'];
    let whatsappPositions = [];

    if (campaign.channel?.includes('Instagram Only')) {
      publisherPlatforms = ['instagram'];
    } else if (campaign.channel?.includes('Facebook Only')) {
      publisherPlatforms = ['facebook'];
    } else if (campaign.channel?.includes('WhatsApp Status Only')) {
      publisherPlatforms = ['whatsapp'];
      whatsappPositions = ['status'];
    }

    // 2. Budget: a LIFETIME budget with an end date, so Meta can never spend more than the merchant
    //    paid and the ads stop on their own. Live USD/GHS rate + buffer; Meta receives USD cents.
    const fx = await getBufferedGhsPerUsd();
    const lifetimeBudgetCents = Math.floor((Number(campaign.budget || 500) / fx.effectiveGhsPerUsd) * 100);
    const minDailyCents = Math.round(Number(process.env.META_MIN_DAILY_USD || 1) * 100);
    const runDays = Math.max(1, Math.min(
      Math.round(Number(campaign.durationDays || 7)),
      Math.floor(lifetimeBudgetCents / minDailyCents)
    ));
    if (lifetimeBudgetCents < minDailyCents) {
      throw new Error('Budget is below the Meta minimum of about US$1 for one day.');
    }
    const startTime = new Date();
    const endTime = new Date(startTime.getTime() + runDays * 86400000);

    let ageMin = 18;
    let ageMax = 26;
    if (campaign.audience?.ageRange) {
      const match = String(campaign.audience.ageRange).match(/(\d+)[–-](\d+)/);
      if (match) {
        ageMin = parseInt(match[1], 10);
        ageMax = parseInt(match[2], 10);
      }
    }

    const resolvedTargeting = resolveMetaTargeting(campaign);
    // WhatsApp chat ads run from the seller's own Page (the one linked to their WhatsApp number)
    // Prefer the numeric id Meta gave back in "Check my Page": Meta wants ids, not usernames
    const sellerPageId = customer?.whatsappAds?.pageId || normalizePageRef(customer?.brandedPageId);
    const wantsWhatsappAd = campaign.adType === 'whatsapp_chat';
    const whatsappAdNotices = [];
    if (wantsWhatsappAd && !sellerPageId) {
      whatsappAdNotices.push('No Facebook Page with WhatsApp is connected, so this runs as a WhatsApp link ad.');
    }
    const canTryWhatsappAd = wantsWhatsappAd && Boolean(sellerPageId);
    // Links Meta cannot measure page views on (wa.me, Instagram) optimise for link clicks instead
    const linkOnlyDestination = ['whatsapp', 'instagram'].includes(String(campaign.destinationType || ''));

    const buildTargeting = (useAdvantage, mode) => {
      const t = {
        geo_locations: resolvedTargeting.geoLocations,
        age_min: ageMin,
        age_max: ageMax,
        // Chat ads show on Facebook and Instagram; WhatsApp Status chat ads need a separate WhatsApp identity
        publisher_platforms: mode === 'whatsapp' ? publisherPlatforms.filter((p) => p !== 'whatsapp').concat(publisherPlatforms.every((p) => p === 'whatsapp') ? ['facebook', 'instagram'] : []) : publisherPlatforms,
        targeting_automation: { advantage_audience: useAdvantage ? 1 : 0 },
      };
      if (useAdvantage) {
        // With Advantage+ audience, location stays a hard limit; Meta may go beyond the age/gender
        // settings when it finds likely buyers. Meta requires age_max 65 and age_min <= 25 here.
        t.age_min = Math.min(ageMin, 25);
        t.age_max = 65;
      }
      if (resolvedTargeting.genders) t.genders = resolvedTargeting.genders;
      if (whatsappPositions.length > 0 && mode !== 'whatsapp') t.whatsapp_positions = whatsappPositions;
      if (campaign.retargetAudienceId) t.custom_audiences = [{ id: campaign.retargetAudienceId }];
      return t;
    };

    const requestedMode = MODE_SETTINGS[campaign.optimization?.mode] ? campaign.optimization.mode : 'traffic';
    const pixelId = campaign.optimization?.pixelId || resolvePixelId(customer);
    const modesToTry = canTryWhatsappAd
      ? ['whatsapp', 'traffic']
      : requestedMode === 'traffic' || requestedMode === 'whatsapp'
        ? ['traffic']
        : [requestedMode, 'traffic'];

    let metaCampaignId = null;
    let metaAdSetId = null;
    let usedMode = null;
    let usedAdvantage = false;
    const notices = [...whatsappAdNotices];

    for (const mode of modesToTry) {
      const settings = MODE_SETTINGS[mode];
      const camp = await graphPost(`${actId}/campaigns`, token, {
        name: campaign.name,
        objective: settings.objective,
        status: 'ACTIVE',
        special_ad_categories: ['NONE'],
        is_adset_budget_sharing_enabled: false,
      });
      if (!camp.ok) {
        throw new Error(camp.json?.error?.message || `Meta Campaign creation failed (${camp.status})`);
      }

      const baseAdSet = {
        name: `${campaign.name} - Ad Set`,
        campaign_id: camp.json.id,
        lifetime_budget: lifetimeBudgetCents,
        start_time: startTime.toISOString(),
        end_time: endTime.toISOString(),
        billing_event: 'IMPRESSIONS',
        optimization_goal: settings.optimizationGoal,
        bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
        status: 'ACTIVE',
        destination_type: settings.destinationType || 'WEBSITE',
      };
      if (settings.customEventType) {
        baseAdSet.promoted_object = { pixel_id: pixelId, custom_event_type: settings.customEventType };
      }
      if (mode === 'whatsapp') {
        baseAdSet.promoted_object = { page_id: sellerPageId };
      }
      if (mode === 'traffic' && (publisherPlatforms.includes('whatsapp') || linkOnlyDestination)) {
        baseAdSet.optimization_goal = 'LINK_CLICKS';
      }

      // Try with Advantage+ audience if requested, then without; for traffic also fall back to LINK_CLICKS
      const attempts = [];
      if (campaign.advantageAudience) attempts.push({ advantage: true, goal: baseAdSet.optimization_goal });
      attempts.push({ advantage: false, goal: baseAdSet.optimization_goal });
      if (mode === 'traffic' && baseAdSet.optimization_goal === 'LANDING_PAGE_VIEWS') {
        attempts.push({ advantage: false, goal: 'LINK_CLICKS' });
      }

      let adSet = null;
      for (const attempt of attempts) {
        adSet = await graphPost(`${actId}/adsets`, token, {
          ...baseAdSet,
          optimization_goal: attempt.goal,
          targeting: buildTargeting(attempt.advantage, mode),
        });
        if (adSet.ok) {
          usedAdvantage = attempt.advantage;
          break;
        }
        console.warn(`[Meta AdSet Notice ${mode}/${attempt.goal}/adv=${attempt.advantage}]:`, adSet.json?.error?.message || adSet.status);
        if (attempt.advantage) notices.push('Advantage+ audience was not accepted for this ad set, so it runs with your exact audience.');
      }

      if (adSet?.ok) {
        metaCampaignId = camp.json.id;
        metaAdSetId = adSet.json.id;
        usedMode = mode;
        break;
      }

      // Conversion ad set refused: remove the empty campaign and fall back to the next mode
      await fetch(`${GRAPH_BASE}/${camp.json.id}?access_token=${encodeURIComponent(token)}`, { method: 'DELETE' }).catch(() => {});
      notices.push(
        mode === 'whatsapp'
          ? `Meta did not accept a WhatsApp chat ad for your Page (${adSet?.json?.error?.message || 'unknown error'}), so it runs as a WhatsApp link ad. Check the WhatsApp setup in Settings.`
          : `Meta did not accept ${mode} optimisation (${adSet?.json?.error?.message || 'unknown error'}), so this campaign runs as traffic.`
      );
    }

    if (!metaCampaignId) {
      throw new Error(notices[notices.length - 1] || 'Meta Ad Set creation failed');
    }

    // 3. Resolve Facebook Page ID and create one creative + active ad per variant
    const metaAdIds = [];
    const metaCreativeIds = [];
    try {
      let pageId = usedMode === 'whatsapp'
        ? sellerPageId
        : (customer?.useBrandedPage && sellerPageId) || process.env.META_PAGE_ID || '';
      if (!pageId) {
        const pagesRes = await fetch(`${GRAPH_BASE}/${actId}/promote_pages?fields=id,name&access_token=${encodeURIComponent(token)}`);
        const pagesJson = await pagesRes.json().catch(() => ({}));
        pageId = pagesJson?.data?.[0]?.id || '';
      }
      if (!pageId) {
        const myPagesRes = await fetch(`${GRAPH_BASE}/me/accounts?fields=id,name&access_token=${encodeURIComponent(token)}`);
        const myPagesJson = await myPagesRes.json().catch(() => ({}));
        pageId = myPagesJson?.data?.[0]?.id || '';
      }

      if (pageId && metaAdSetId) {
        const baseLink = campaign.destinationUrl && campaign.destinationUrl.startsWith('http')
          ? campaign.destinationUrl
          : `https://base8growth.vercel.app/f/${customer.funnel?.slug || 'store'}`;
        // Store ads open on the product they show (p=<product id>), not the store front
        const productLink = campaign.productId && !campaign.destinationUrl?.startsWith('http')
          ? appendQueryParam(baseLink, 'p', campaign.productId)
          : baseLink;
        const destLink = appendQueryParam(productLink, 'b8c', campaign.id);

        const variants = (Array.isArray(campaign.creatives) && campaign.creatives.length > 0
          ? campaign.creatives
          : [{ mediaUrl: campaign.mediaUrl, adHeadline: campaign.adHeadline, adPrimaryText: campaign.adPrimaryText }]
        ).slice(0, 3);

        for (let v = 0; v < variants.length; v += 1) {
          const variant = variants[v];
          const label = variants.length > 1 ? ` ${String.fromCharCode(65 + v)}` : '';
          const mediaUrl = variant.mediaUrl || campaign.mediaUrl || '';

          let imageHash = null;
          if (mediaUrl.startsWith('data:image/')) {
            const base64Bytes = mediaUrl.split(',')[1];
            if (base64Bytes) {
              const img = await graphPost(`${actId}/adimages`, token, { bytes: base64Bytes });
              const imagesObj = img.json.images || {};
              const firstKey = Object.keys(imagesObj)[0];
              if (firstKey) imageHash = imagesObj[firstKey].hash;
            }
          }

          const linkData = {
            link: destLink,
            message: variant.adPrimaryText || campaign.adPrimaryText || campaign.name,
            name: variant.adHeadline || campaign.adHeadline || 'Pay on Delivery • Same-Day Campus Drop',
            call_to_action: {
              type: linkCtaType(campaign),
              value: { link: destLink },
            },
          };
          if (imageHash) {
            linkData.image_hash = imageHash;
          } else if (mediaUrl.startsWith('http')) {
            linkData.picture = mediaUrl;
          }

          // Chat ads: the button opens WhatsApp with the buyer's first message already typed
          const tries = [];
          if (usedMode === 'whatsapp') {
            const chatData = {
              ...linkData,
              link: 'https://api.whatsapp.com/send',
              call_to_action: { type: 'WHATSAPP_MESSAGE', value: { app_destination: 'WHATSAPP' } },
            };
            const welcome = whatsappWelcomeMessage(campaign.whatsappMessage);
            if (welcome) {
              tries.push({ ...chatData, page_welcome_message: welcome });
              tries.push({ ...chatData, page_welcome_message: JSON.stringify(welcome) });
            }
            tries.push(chatData); // without the typed message if Meta refuses it
          } else {
            tries.push(linkData);
          }

          let creative = null;
          for (const data of tries) {
            creative = await graphPost(`${actId}/adcreatives`, token, {
              name: `${campaign.name} - Creative${label}`,
              object_story_spec: { page_id: pageId, link_data: data },
            });
            if (creative.ok) break;
            console.warn('[Meta Creative Attempt]:', creative.json?.error?.user_msg || creative.json?.error?.message || creative.status);
          }
          if (!creative?.ok) {
            console.warn('[Meta Creative Warning]:', creative.json?.error?.user_msg || creative.json?.error?.message || creative.status);
            continue;
          }
          metaCreativeIds.push(creative.json.id);

          const ad = await graphPost(`${actId}/ads`, token, {
            name: `${campaign.name} - Ad${label}`,
            adset_id: metaAdSetId,
            creative: { creative_id: creative.json.id },
            status: 'ACTIVE',
          });
          if (!ad.ok) {
            console.warn('[Meta Ad Warning]:', ad.json?.error?.user_msg || ad.json?.error?.message || ad.status);
            continue;
          }
          metaAdIds.push({ id: ad.json.id, variant: label.trim() || 'A' });
        }
      }
    } catch (e) {
      console.warn('[Meta Creative/Ad Notice]:', e.message);
    }

    const modeLabel = {
      traffic: linkOnlyDestination ? 'link clicks' : 'landing page views',
      leads: 'orders placed',
      sales: 'delivered sales',
      whatsapp: 'WhatsApp chats started',
    }[usedMode];
    return {
      synced: true,
      status: 'SYNCED_WITH_META',
      metaCampaignId,
      metaAdSetId,
      metaCreativeId: metaCreativeIds[0] || null,
      metaAdId: metaAdIds[0]?.id || null,
      metaAdIds,
      optimizationMode: usedMode,
      advantageAudience: usedAdvantage,
      runDays,
      endsAt: endTime.toISOString(),
      notice: [
        metaAdIds.length > 0
          ? `Campaign live on Meta with ${metaAdIds.length} ad${metaAdIds.length > 1 ? 's' : ''}, optimising for ${modeLabel}.`
          : 'Campaign and Ad Set created as ACTIVE in Meta Ads Manager (assign a Facebook Page to Base8 Engine to auto-publish Ads).',
        ...notices,
      ].join(' '),
    };
  } catch (err) {
    console.warn('[Meta API Push Warning]:', err.message);
    return {
      synced: false,
      status: 'LOCAL_SAVED',
      notice: `Saved locally. Meta API sync notice: ${err.message}`,
    };
  }
}

/**
 * Pause or resume any Meta object (campaign, ad set or ad).
 */
export async function setMetaObjectStatus(customer, objectId, status) {
  const token = getMetaTokenForCustomer(customer);
  if (!token || !objectId) return { synced: false };
  const { ok, json } = await graphPost(objectId, token, { status: status === 'PAUSED' ? 'PAUSED' : 'ACTIVE' });
  return { synced: ok, notice: ok ? '' : json?.error?.message };
}

/**
 * Lifetime insights (spend in buffered GHS) for specific campaign ids, fetched by id so results are
 * correct however many other campaigns share the ad account.
 */
export async function getCampaignInsightsByIds(customer, campaignIds = []) {
  const token = getMetaTokenForCustomer(customer);
  const ids = [...new Set(campaignIds.filter(Boolean))];
  if (!token || ids.length === 0) return {};
  const fx = await getBufferedGhsPerUsd();
  const out = {};
  const fields = 'id,name,status,effective_status,objective,insights.date_preset(maximum){spend,impressions,reach,clicks,ctr,cpc,cpm,actions}';
  await Promise.all(
    ids.map(async (id) => {
      try {
        const res = await fetch(
          `${GRAPH_BASE}/${encodeURIComponent(id)}?fields=${fields}&access_token=${encodeURIComponent(token)}`
        );
        const c = await res.json().catch(() => ({}));
        if (!res.ok || c.error || !c.id) return;
        const ci = c?.insights?.data?.[0] || {};
        out[id] = {
          id,
          name: c.name,
          status: c.effective_status || c.status,
          objective: c.objective,
          spend: Number((Number(ci.spend || 0) * fx.effectiveGhsPerUsd).toFixed(2)),
          impressions: Number(ci.impressions || 0),
          reach: Number(ci.reach || 0),
          clicks: Number(ci.clicks || 0),
          linkClicks: extractActionCount(ci.actions, LINK_CLICK_ACTION_TYPES),
          landingPageViews: extractActionCount(ci.actions, LANDING_PAGE_VIEW_ACTION_TYPES),
          ctr: Number(ci.ctr || 0),
          cpc: Number((Number(ci.cpc || 0) * fx.effectiveGhsPerUsd).toFixed(2)),
          cpm: Number((Number(ci.cpm || 0) * fx.effectiveGhsPerUsd).toFixed(2)),
          leads: extractActionCount(ci.actions, LEAD_ACTION_TYPES),
          messages: extractActionCount(ci.actions, MESSAGE_ACTION_TYPES),
        };
      } catch (err) {
        console.warn('[Meta Insights By Id Notice]:', id, err.message);
      }
    })
  );
  return out;
}

/**
 * Lifetime per-ad insights for an ad set (used to switch off weak creatives).
 */
export async function getAdSetAdInsights(customer, adSetId) {
  const token = getMetaTokenForCustomer(customer);
  if (!token || !adSetId) return [];
  try {
    const res = await fetch(
      `${GRAPH_BASE}/${adSetId}/ads?fields=id,name,effective_status,insights.date_preset(maximum){spend,impressions,clicks,ctr}&limit=10&access_token=${encodeURIComponent(token)}`
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.error) return [];
    return (json.data || []).map((a) => {
      const ai = a.insights?.data?.[0] || {};
      return {
        id: a.id,
        name: a.name,
        status: a.effective_status,
        spendUsd: Number(ai.spend || 0),
        impressions: Number(ai.impressions || 0),
        clicks: Number(ai.clicks || 0),
        ctr: Number(ai.ctr || 0),
      };
    });
  } catch {
    return [];
  }
}

function getMetaTokenForCustomer(customer) {
  return String(
    customer?.useCustomMeta && customer?.metaAccessToken
      ? customer.metaAccessToken
      : (process.env.META_ACCESS_TOKEN || customer?.metaAccessToken || '')
  ).trim();
}

export async function updateMetaCampaignStatus(customer, metaCampaignId, updates = {}) {
  const token = getMetaTokenForCustomer(customer);
  if (!token || !metaCampaignId) {
    return { synced: false, notice: 'Missing Meta token or campaign ID.' };
  }
  try {
    const payload = {};
    if (updates.status) payload.status = updates.status === 'PAUSED' ? 'PAUSED' : 'ACTIVE';
    if (updates.name) payload.name = String(updates.name).trim();
    if (Object.keys(payload).length === 0) return { synced: true };

    const res = await fetch(`${GRAPH_BASE}/${metaCampaignId}?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.error) {
      throw new Error(json?.error?.message || `Meta update failed (${res.status})`);
    }
    return { synced: true };
  } catch (err) {
    console.warn('[Meta Campaign Update Warning]:', err.message);
    return { synced: false, notice: err.message };
  }
}

/**
 * Fetch lifetime spend (in USD and buffered GHS) for a Meta campaign before deleting it.
 */
export async function getMetaCampaignSpendGhs(customer, metaCampaignId) {
  const token = getMetaTokenForCustomer(customer);
  if (!token || !metaCampaignId) {
    return { ok: false, spendUsd: 0, spendGhs: 0 };
  }
  try {
    const [insRes, fx] = await Promise.all([
      fetch(`${GRAPH_BASE}/${metaCampaignId}/insights?date_preset=maximum&fields=spend&access_token=${encodeURIComponent(token)}`),
      getBufferedGhsPerUsd(),
    ]);
    const json = await insRes.json().catch(() => ({}));
    if (!insRes.ok || json.error) {
      return { ok: false, spendUsd: 0, spendGhs: 0 };
    }
    const spendUsd = Number(json?.data?.[0]?.spend || 0);
    const spendGhs = Number((spendUsd * fx.effectiveGhsPerUsd).toFixed(2));
    return { ok: true, spendUsd, spendGhs };
  } catch {
    return { ok: false, spendUsd: 0, spendGhs: 0 };
  }
}

export async function deleteMetaCampaign(customer, metaCampaignId) {
  const token = getMetaTokenForCustomer(customer);
  if (!token || !metaCampaignId) {
    return { synced: false, notice: 'Missing Meta token or campaign ID.' };
  }
  try {
    const res = await fetch(`${GRAPH_BASE}/${metaCampaignId}?access_token=${encodeURIComponent(token)}`, {
      method: 'DELETE',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.error) {
      throw new Error(json?.error?.message || `Meta delete failed (${res.status})`);
    }
    return { synced: true };
  } catch (err) {
    console.warn('[Meta Campaign Delete Warning]:', err.message);
    return { synced: false, notice: err.message };
  }
}

/**
 * Where a campaign's money really went: by platform (Facebook, Instagram...) and by age group.
 * Straight from Meta's insights breakdowns, lifetime. Empty lists when Meta has no data yet.
 */
export async function getCampaignBreakdowns(customer, metaCampaignId) {
  const token = getMetaTokenForCustomer(customer);
  if (!token || !metaCampaignId) return { platforms: [], ages: [] };
  const fx = await getBufferedGhsPerUsd();
  const pull = async (breakdown) => {
    try {
      const res = await fetch(
        `${GRAPH_BASE}/${encodeURIComponent(metaCampaignId)}/insights?breakdowns=${breakdown}&date_preset=maximum&fields=spend,impressions,clicks,actions&limit=50&access_token=${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error || !Array.isArray(json.data)) return [];
      return json.data
        .map((row) => ({
          key: String(row[breakdown] || 'unknown'),
          spend: Number((Number(row.spend || 0) * fx.effectiveGhsPerUsd).toFixed(2)),
          impressions: Number(row.impressions || 0),
          clicks: Number(row.clicks || 0),
          linkClicks: extractActionCount(row.actions, LINK_CLICK_ACTION_TYPES),
          messages: extractActionCount(row.actions, MESSAGE_ACTION_TYPES),
        }))
        .filter((r) => r.impressions > 0 || r.spend > 0)
        .sort((a, b) => b.spend - a.spend);
    } catch {
      return [];
    }
  };
  const [platforms, ages] = await Promise.all([pull('publisher_platform'), pull('age')]);
  return { platforms, ages };
}

/** Clicks per day over the last 7 days for these campaigns, for the Home chart. */
export async function getDailyClicks(customer, campaignIds = []) {
  const token = getMetaTokenForCustomer(customer);
  const ids = [...new Set(campaignIds.filter(Boolean))].slice(0, 25);
  if (!token || ids.length === 0) return [];
  const byDate = new Map();
  await Promise.all(
    ids.map(async (id) => {
      try {
        const res = await fetch(
          `${GRAPH_BASE}/${encodeURIComponent(id)}/insights?time_increment=1&date_preset=last_7d&fields=clicks,actions&access_token=${encodeURIComponent(token)}`,
          { signal: AbortSignal.timeout(8000) }
        );
        const json = await res.json().catch(() => ({}));
        for (const row of Array.isArray(json?.data) ? json.data : []) {
          const date = String(row.date_start || '');
          if (!date) continue;
          const prev = byDate.get(date) || { date, clicks: 0, linkClicks: 0 };
          prev.clicks += Number(row.clicks || 0);
          prev.linkClicks += extractActionCount(row.actions, LINK_CLICK_ACTION_TYPES);
          byDate.set(date, prev);
        }
      } catch {
        // a missing day just shows as zero
      }
    })
  );
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
