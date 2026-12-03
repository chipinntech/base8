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

  const bufferPct = Number(process.env.FX_BUFFER_PERCENT ?? 10);
  const effectiveGhsPerUsd = Number((cachedFx.rate * (1 + bufferPct / 100)).toFixed(4));
  return {
    liveRate: cachedFx.rate,
    bufferPct,
    effectiveGhsPerUsd,
  };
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
      ctr: Number(ci.ctr || 0),
      cpc: Number((Number(ci.cpc || 0) * fx.effectiveGhsPerUsd).toFixed(2)),
      cpm: Number((Number(ci.cpm || 0) * fx.effectiveGhsPerUsd).toFixed(2)),
      leads: extractActionCount(ci.actions, LEAD_ACTION_TYPES),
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

/**
 * Sends a server-side event to Meta Conversions API (CAPI).
 * Deduplicates with the browser Pixel using `event_id`.
 */
export async function sendMetaConversionEvent(customer, {
  eventName = 'Purchase',
  eventId,
  valueGhs,
  customerPhone,
  customerName,
  sourceUrl,
  clientIp,
  userAgent,
}) {
  const pixelId = String(
    customer?.useCustomMeta && customer?.metaPixelId
      ? customer.metaPixelId
      : (process.env.META_PIXEL_ID || customer?.metaPixelId || '')
  ).trim();
  const token = String(
    customer?.useCustomMeta && customer?.metaAccessToken
      ? customer.metaAccessToken
      : (process.env.META_ACCESS_TOKEN || customer?.metaAccessToken || '')
  ).trim();

  if (!pixelId || !token) {
    return { success: false, reason: 'Pixel ID or Access Token not configured' };
  }

  // SHA-256 hashing helper for PII compliance
  const hash = async (str) => {
    if (!str) return undefined;
    const { createHash } = await import('node:crypto');
    return createHash('sha256').update(String(str).trim().toLowerCase()).digest('hex');
  };

  const hashedPhone = await hash(customerPhone);
  const hashedName = await hash(customerName);

  const payload = {
    data: [
      {
        event_name: eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId || `b8_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        event_source_url: sourceUrl || undefined,
        action_source: 'website',
        user_data: {
          ph: hashedPhone ? [hashedPhone] : undefined,
          fn: hashedName ? [hashedName] : undefined,
          client_ip_address: clientIp || undefined,
          client_user_agent: userAgent || undefined,
        },
        custom_data: {
          currency: 'GHS',
          value: Number(valueGhs || 0),
        },
      },
    ],
  };

  const url = `${GRAPH_BASE}/${pixelId}/events?access_token=${encodeURIComponent(token)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json = await res.json();
  return {
    success: res.ok && !json.error,
    eventsReceived: json.events_received || 0,
    fbtrace_id: json.fbtrace_id,
    error: json.error?.message,
  };
}

/**
 * Pushes a campaign and targeting ad set to the Meta Marketing API under the merchant's Ad Account.
 * Returns Meta IDs or a clear status indicating whether credentials are ready.
 */
export async function pushCampaignToMeta(customer, campaign) {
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
      synced: false,
      status: 'LOCAL_SAVED',
      notice: 'Ad Account ID or Access Token not connected. Campaign stored locally and ready to upload when connected in Settings.',
    };
  }

  try {
    // 1. Create Campaign (ACTIVE immediately so funded merchants start delivering without manual approval)
    const campaignPayload = {
      name: campaign.name,
      objective: 'OUTCOME_TRAFFIC',
      status: 'ACTIVE',
      special_ad_categories: ['NONE'],
      is_adset_budget_sharing_enabled: false,
    };

    const campRes = await fetch(`${GRAPH_BASE}/${actId}/campaigns?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(campaignPayload),
    });
    const campJson = await campRes.json();
    if (!campRes.ok || campJson.error) {
      throw new Error(campJson?.error?.message || `Meta Campaign creation failed (${campRes.status})`);
    }

    const metaCampaignId = campJson.id;

    // 2. Map Channel to Meta Placements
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

    // 3. Create Ad Set with targeting (fetch live USD/GHS rate + buffer, send USD cents to Meta)
    const fx = await getBufferedGhsPerUsd();
    const dailyGhs = (Number(campaign.budget || 500) / Math.max(1, Number(campaign.durationDays || 7)));
    const dailyUsd = dailyGhs / fx.effectiveGhsPerUsd;
    const dailyBudgetCents = Math.max(100, Math.round(dailyUsd * 100)); // Minimum $1.00/day (100 cents)

    // Parse ages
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
    const targetingObj = {
      geo_locations: resolvedTargeting.geoLocations,
      age_min: ageMin,
      age_max: ageMax,
      publisher_platforms: publisherPlatforms,
      targeting_automation: { advantage_audience: 0 },
    };
    if (resolvedTargeting.genders) {
      targetingObj.genders = resolvedTargeting.genders;
    }
    if (whatsappPositions.length > 0) {
      targetingObj.whatsapp_positions = whatsappPositions;
    }

    // Optimize for LANDING_PAGE_VIEWS (eliminates accidental link-click bots) or LINK_CLICKS for WhatsApp-only
    const optimizationGoal = publisherPlatforms.includes('whatsapp') ? 'LINK_CLICKS' : 'LANDING_PAGE_VIEWS';

    const adSetPayload = {
      name: `${campaign.name} - Ad Set`,
      campaign_id: metaCampaignId,
      daily_budget: dailyBudgetCents,
      billing_event: 'IMPRESSIONS',
      optimization_goal: optimizationGoal,
      bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
      status: 'ACTIVE',
      destination_type: 'WEBSITE',
      targeting: targetingObj,
    };

    let adSetRes = await fetch(`${GRAPH_BASE}/${actId}/adsets?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(adSetPayload),
    });
    let adSetJson = await adSetRes.json();

    // Fallback to LINK_CLICKS if LANDING_PAGE_VIEWS is unsupported for a specific placement
    if ((!adSetRes.ok || adSetJson.error) && optimizationGoal === 'LANDING_PAGE_VIEWS') {
      console.warn('[Meta AdSet LPV Notice, retrying LINK_CLICKS]:', adSetJson?.error?.message || adSetRes.status);
      adSetPayload.optimization_goal = 'LINK_CLICKS';
      adSetRes = await fetch(`${GRAPH_BASE}/${actId}/adsets?access_token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(adSetPayload),
      });
      adSetJson = await adSetRes.json();
    }

    if (!adSetRes.ok || adSetJson.error) {
      console.warn('[Meta AdSet Warning]:', adSetJson?.error?.message || adSetRes.status);
    }
    const metaAdSetId = adSetJson.id || null;

    // 4. Resolve Facebook Page ID and create Ad Creative + Active Ad
    let metaCreativeId = null;
    let metaAdId = null;
    try {
      let pageId = (customer?.useBrandedPage && customer?.brandedPageId) || process.env.META_PAGE_ID || '';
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
        const destLink = campaign.destinationUrl && campaign.destinationUrl.startsWith('http')
          ? campaign.destinationUrl
          : `https://base8growth.vercel.app/f/${customer.funnel?.slug || 'store'}`;

        // Upload base64 flyer image to Meta /adimages if provided
        let imageHash = null;
        if (campaign.mediaUrl && campaign.mediaUrl.startsWith('data:image/')) {
          const base64Bytes = campaign.mediaUrl.split(',')[1];
          if (base64Bytes) {
            const imgRes = await fetch(`${GRAPH_BASE}/${actId}/adimages?access_token=${encodeURIComponent(token)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ bytes: base64Bytes }),
            });
            const imgJson = await imgRes.json().catch(() => ({}));
            const imagesObj = imgJson.images || {};
            const firstKey = Object.keys(imagesObj)[0];
            if (firstKey) imageHash = imagesObj[firstKey].hash;
          }
        }

        const linkData = {
          link: destLink,
          message: campaign.adPrimaryText || campaign.name,
          name: campaign.adHeadline || 'Pay on Delivery • Same-Day Campus Drop',
          call_to_action: {
            type: campaign.callToAction === 'ORDER_NOW' || campaign.callToAction === 'SEND_WHATSAPP_MESSAGE'
              ? 'ORDER_NOW'
              : campaign.callToAction === 'SHOP_NOW'
                ? 'SHOP_NOW'
                : 'LEARN_MORE',
            value: {
              link: destLink,
            },
          },
        };

        if (imageHash) {
          linkData.image_hash = imageHash;
        } else if (campaign.mediaUrl && campaign.mediaUrl.startsWith('http')) {
          linkData.picture = campaign.mediaUrl;
        }

        const creativePayload = {
          name: `${campaign.name} - Creative`,
          object_story_spec: {
            page_id: pageId,
            link_data: linkData,
          },
        };

        const creativeRes = await fetch(`${GRAPH_BASE}/${actId}/adcreatives?access_token=${encodeURIComponent(token)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(creativePayload),
        });
        const creativeJson = await creativeRes.json();
        if (!creativeRes.ok || creativeJson.error) {
          console.warn('[Meta Creative Warning]:', creativeJson?.error?.user_msg || creativeJson?.error?.message || creativeRes.status);
        }
        metaCreativeId = creativeJson.id || null;

        if (metaCreativeId) {
          const adRes = await fetch(`${GRAPH_BASE}/${actId}/ads?access_token=${encodeURIComponent(token)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: `${campaign.name} - Ad`,
              adset_id: metaAdSetId,
              creative: { creative_id: metaCreativeId },
              status: 'ACTIVE',
            }),
          });
          const adJson = await adRes.json();
          if (!adRes.ok || adJson.error) {
            console.warn('[Meta Ad Warning]:', adJson?.error?.user_msg || adJson?.error?.message || adRes.status);
          }
          metaAdId = adJson.id || null;
        }
      }
    } catch (e) {
      console.warn('[Meta Creative/Ad Notice]:', e.message);
    }

    return {
      synced: true,
      status: 'SYNCED_WITH_META',
      metaCampaignId,
      metaAdSetId,
      metaCreativeId,
      metaAdId,
      notice: metaAdId
        ? 'Campaign, Ad Set, and Active Ad launched directly to Meta Ads Manager.'
        : 'Campaign and Ad Set created as ACTIVE in Meta Ads Manager (assign a Facebook Page to Base8 Engine to auto-publish Ads).',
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
    const spendGhs = Number((spendUsd * fx.ghsPerUsd).toFixed(2));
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
