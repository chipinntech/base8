// Captures which ad brought a visitor so orders can be credited to the right campaign and Meta can
// match the buyer to the person who saw the ad (better matching = cheaper results).
//  - b8c:    Base 8 campaign id, added to every Base 8 ad link
//  - fbclid: Meta click id, added by Meta to ad clicks; turned into the `fbc` value
//  - _fbp:   Meta browser id cookie set by the pixel
// Kept for 7 days per store, the same window Meta uses for click attribution.

const TTL_MS = 7 * 24 * 60 * 60 * 1000;

function readCookie(name) {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
}

function storageKey(slug) {
  return `b8_attr_${slug}`;
}

export function captureAttribution(slug) {
  if (typeof window === 'undefined' || !slug) return;
  try {
    const params = new URLSearchParams(window.location.search);
    const fbclid = params.get('fbclid');
    const b8c = params.get('b8c');
    if (!fbclid && !b8c) return;

    const prev = JSON.parse(localStorage.getItem(storageKey(slug)) || '{}');
    const next = {
      ...prev,
      savedAt: Date.now(),
      landingUrl: window.location.href.split('#')[0],
    };
    if (b8c) next.b8c = b8c;
    if (fbclid) {
      // Meta's documented fbc format: fb.<subdomain index>.<creation time ms>.<fbclid>
      next.fbc = `fb.1.${Date.now()}.${fbclid}`;
    }
    localStorage.setItem(storageKey(slug), JSON.stringify(next));
  } catch {
    // storage unavailable: attribution is best effort
  }
}

export function getAttribution(slug) {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(storageKey(slug)) || '{}');
    if (!saved.savedAt || Date.now() - saved.savedAt > TTL_MS) saved = {};
  } catch {
    saved = {};
  }
  return {
    b8c: saved.b8c || '',
    fbc: readCookie('_fbc') || saved.fbc || '',
    fbp: readCookie('_fbp') || '',
    landingUrl: saved.landingUrl || (typeof window !== 'undefined' ? window.location.href.split('#')[0] : ''),
  };
}
