// Wording and maths for a store's lead capture offer. The server applies the same rules
// (backend/index.js: offerSmsLabel, offerDiscountGhs); this copy is only for display.
//
// An offer is one of:
//   { type: 'amount', amountGhs }   ₵ off
//   { type: 'percent', percent }    % off
//   { type: 'free_delivery' }
//   { type: 'gift', gift }          a free item, e.g. "pair of socks"

function cedis(n) {
  const v = Number(n || 0);
  return Number.isInteger(v) ? `₵${v}` : `₵${v.toFixed(2)}`;
}

/** Short form: "₵10 off", "10% off", "free delivery", "a free pair of socks". */
export function offerShort(offer) {
  if (!offer) return '';
  if (offer.type === 'percent') return `${offer.percent}% off`;
  if (offer.type === 'free_delivery') return 'free delivery';
  if (offer.type === 'gift') return `a free ${offer.gift}`;
  return `${cedis(offer.amountGhs)} off`;
}

/** Headline for the store bar and popup. */
export function offerHeadline(offer) {
  if (!offer) return '';
  if (offer.type === 'free_delivery') return 'Get free delivery on your first order';
  if (offer.type === 'gift') return `Get a free ${offer.gift} with your first order`;
  return `Get ${offerShort(offer)} your first order`;
}

/** Money off an order of `subtotal`: at most half. Delivery and gift offers take nothing off. */
export function offerDiscount(offer, subtotal) {
  if (!offer) return 0;
  let off = 0;
  if (offer.type === 'amount') off = Number(offer.amountGhs || 0);
  else if (offer.type === 'percent') off = (Number(subtotal || 0) * Number(offer.percent || 0)) / 100;
  return Math.round(Math.min(off, Number(subtotal || 0) / 2) * 100) / 100;
}

/** What to tell the buyer once the code is applied. */
export function offerAppliedNote(offer, discount) {
  if (!offer) return '';
  if (offer.type === 'free_delivery') return 'Free delivery on this order';
  if (offer.type === 'gift') return `A free ${offer.gift} comes with this order`;
  return discount > 0 ? `${cedis(discount)} off applied` : '';
}

export const OFFER_TYPES = [
  { id: 'amount', label: '₵ off' },
  { id: 'percent', label: '% off' },
  { id: 'free_delivery', label: 'Free delivery' },
  { id: 'gift', label: 'Free gift' },
];
