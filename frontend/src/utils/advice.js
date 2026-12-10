// Plain advice from a campaign's real numbers. Every tip names the number it comes from;
// with too little data it says so instead of guessing.
const PLATFORM_NAMES = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  messenger: 'Messenger',
  audience_network: 'Other apps',
  whatsapp: 'WhatsApp',
  threads: 'Threads',
};

export function platformName(key) {
  return PLATFORM_NAMES[key] || key;
}

const ghs = (n) => `₵${Number(n || 0).toFixed(2)}`;

/**
 * @param camp      the campaign (status, adType, destinationType, maxCostPerOrderGhs, spendGhs...)
 * @param m         { spend, impressions, clicks, linkClicks, ctr, orders, messages }
 * @param breakdown { platforms: [], ages: [] } from Meta, may be empty
 * @returns up to 3 tips: { tone: 'good' | 'warn' | 'info', text }
 */
export function campaignAdvice(camp, m, breakdown = { platforms: [], ages: [] }) {
  const tips = [];
  const isChat = camp?.adType === 'whatsapp_chat';
  const results = isChat ? m.messages : m.linkClicks || m.clicks;
  const maxCost = Number(camp?.maxCostPerOrderGhs || 0);

  if (m.spend <= 0 || m.impressions <= 0) {
    tips.push({
      tone: 'info',
      text:
        camp?.status === 'ACTIVE'
          ? 'Not spending yet. Meta reviews new ads first, which usually takes a few hours.'
          : 'This ad is not running, so there is nothing to judge yet.',
    });
    return tips;
  }

  // Profit first: the number that decides whether the ad pays
  if (m.orders > 0 && maxCost > 0) {
    const perOrder = m.spend / m.orders;
    tips.push(
      perOrder > maxCost
        ? { tone: 'warn', text: `Each order costs ${ghs(perOrder)}, more than the ${ghs(maxCost)} you can afford. Try a new picture or offer before adding money.` }
        : { tone: 'good', text: `Each order costs ${ghs(perOrder)}, under your ${ghs(maxCost)} limit. If you add budget, add about 20% at a time so Meta keeps learning.` }
    );
  }

  if (isChat && m.spend >= 40 && m.messages === 0) {
    tips.push({
      tone: 'warn',
      text: `${ghs(m.spend)} spent and no chats yet. Check that your WhatsApp number is still linked to your Facebook Page, and that the picture makes the offer clear.`,
    });
  }

  if (m.impressions >= 1500 && m.ctr > 0 && m.ctr < 0.6) {
    tips.push({
      tone: 'warn',
      text: `Only ${m.ctr.toFixed(2)}% of people who see the ad tap it. A clearer picture with the price on it, or a stronger first line, usually helps most.`,
    });
  }

  if (!isChat && camp?.destinationType === 'funnel' && m.linkClicks >= 40 && m.orders === 0) {
    tips.push({
      tone: 'warn',
      text: `${m.linkClicks} people opened your store but nobody ordered. Check the price, delivery fee and photos. If buyers usually ask questions first, try a WhatsApp chat ad.`,
    });
  }

  // Where results come from: only when there are enough to trust
  const resultKey = isChat ? 'messages' : 'linkClicks';
  const totalResults = (breakdown.platforms || []).reduce((s, p) => s + Number(p[resultKey] || 0), 0);
  if (totalResults >= 10) {
    const spendAll = breakdown.platforms.reduce((s, p) => s + p.spend, 0) || 1;
    const waste = breakdown.platforms.find((p) => p.spend / spendAll >= 0.3 && Number(p[resultKey] || 0) === 0);
    if (waste) {
      tips.push({
        tone: 'warn',
        text: `${platformName(waste.key)} took ${ghs(waste.spend)} with no ${isChat ? 'chats' : 'clicks'}. For your next ad, pick the other platform only.`,
      });
    }
  }
  const ageResults = (breakdown.ages || []).reduce((s, a) => s + Number(a[resultKey] || 0), 0);
  if (ageResults >= 10) {
    const top = [...breakdown.ages].sort((a, b) => Number(b[resultKey] || 0) - Number(a[resultKey] || 0))[0];
    const share = Number(top[resultKey] || 0) / ageResults;
    if (share >= 0.5) {
      tips.push({
        tone: 'info',
        text: `${Math.round(share * 100)}% of your ${isChat ? 'chats' : 'clicks'} come from people aged ${top.key}. Aim your next ad at that age.`,
      });
    }
  }

  if (tips.length === 0) {
    tips.push({
      tone: 'info',
      text: results > 0
        ? 'Nothing needs changing yet. Give the ad a few more days before judging it.'
        : 'Too early to judge. Most ads need a few days and about ₵50 of spend before the numbers mean much.',
    });
  }
  return tips.slice(0, 3);
}
