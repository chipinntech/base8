// Budget estimates from the store's own past ads, never from made-up averages.
// Each goal is measured by the result it is bought for.
const RESULT = {
  messages: { one: 'chat', many: 'chats', count: (c) => Number(c.messages || 0), use: (c) => c.adType === 'whatsapp_chat' },
  orders: { one: 'order', many: 'orders', count: (c) => Number(c.orders || 0), use: () => true },
  leads: { one: 'lead', many: 'leads', count: (c) => Number(c.capturedLeads || 0), use: () => true },
  website: { one: 'link click', many: 'link clicks', count: (c) => Number(c.linkClicks || 0), use: () => true },
  instagram: { one: 'link click', many: 'link clicks', count: (c) => Number(c.linkClicks || 0), use: () => true },
};

const MIN_SPEND_GHS = 20; // below this, the numbers are mostly luck
const MIN_RESULTS = 3;

function spendOf(c) {
  return Number(c.spendGhs ?? c.spend ?? 0);
}

/**
 * What this budget is likely to buy, judged from the store's past ads with the same goal.
 * Returns { unit, units, enough, costPer, low, high, adsUsed } (enough=false when there is too little history).
 */
export function estimateFromHistory(campaigns, objective, budgetGhs) {
  const r = RESULT[objective] || RESULT.website;
  const past = (Array.isArray(campaigns) ? campaigns : []).filter((c) => c && r.use(c) && spendOf(c) > 0);
  const spend = past.reduce((s, c) => s + spendOf(c), 0);
  const results = past.reduce((s, c) => s + r.count(c), 0);
  const base = { unit: r.one, units: r.many, adsUsed: past.length, spentGhs: spend };
  if (spend < MIN_SPEND_GHS || results < MIN_RESULTS) return { ...base, enough: false };
  const costPer = spend / results;
  const expected = Number(budgetGhs || 0) / costPer;
  // Results swing a lot from ad to ad, so show a range rather than one number
  return {
    ...base,
    enough: true,
    costPer,
    low: Math.max(0, Math.floor(expected * 0.6)),
    high: Math.ceil(expected * 1.3),
  };
}
