import { useEffect, useMemo, useRef, useState } from 'react';
import { captureAttribution, getAttribution } from '../utils/attribution';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Menu,
  MessageCircle,
  Minus,
  PackageSearch,
  Phone,
  PhoneCall,
  Plus,
  Ruler,
  Gift,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, formatGhs } from '../api';
import { offerAppliedNote, offerDiscount, offerHeadline, offerShort } from '../utils/leadOffer';
import LeadQuestions, { missingRequired } from './LeadQuestions';

export function injectMetaPixel(pixelId) {
  if (!pixelId || window.fbq) return;
  !(function (f, b, e, v, n, t, s) {
    if (f.fbq) return;
    n = f.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!f._fbq) f._fbq = n;
    n.push = n;
    n.loaded = !0;
    n.version = '2.0';
    n.queue = [];
    t = b.createElement(e);
    t.async = !0;
    t.src = v;
    s = b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t, s);
  })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  window.fbq('init', pixelId);
  window.fbq('track', 'PageView');
}

// Welcome code from lead capture, kept on this phone so checkout can apply it
function readSavedLead(slug) {
  try {
    const saved = JSON.parse(localStorage.getItem(`b8_lead_${slug}`) || 'null');
    if (saved?.code && new Date(saved.expiresAt || 0).getTime() > Date.now()) {
      // Codes saved before offer types carried only a cedi amount
      return saved.offer ? saved : { ...saved, offer: { type: 'amount', amountGhs: Number(saved.discountGhs || 0) } };
    }
  } catch {
    // storage unavailable
  }
  return null;
}

function writeSavedLead(slug, lead) {
  try {
    if (lead) localStorage.setItem(`b8_lead_${slug}`, JSON.stringify(lead));
    else localStorage.removeItem(`b8_lead_${slug}`);
  } catch {
    // storage unavailable
  }
}

const CAPTURE_DISMISS_DAYS = 3;

/**
 * Browsing signal for Meta: ViewContent when a product is opened, AddToCart when it goes in the bag.
 * Sent from the browser pixel (if the store has one) and through the server with the same event id,
 * so Meta counts it once. Best effort: never blocks shopping.
 */
function trackBrowse(slug, eventName, { productId, quantity = 1, unitPrice = 0 }) {
  if (!slug || !productId) return;
  const eventId = `${eventName}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    if (window.fbq) {
      window.fbq(
        'track',
        eventName,
        {
          content_ids: [String(productId)],
          content_type: 'product',
          value: Number(unitPrice || 0) * (eventName === 'AddToCart' ? quantity : 1),
          currency: 'GHS',
        },
        { eventID: eventId }
      );
    }
  } catch {
    // pixel unavailable
  }
  apiFetch(`/api/funnels/${encodeURIComponent(slug)}/event`, {
    method: 'POST',
    body: JSON.stringify({
      eventName,
      eventId,
      productId: String(productId),
      quantity,
      pageUrl: window.location.href.split('#')[0],
      attribution: getAttribution(slug),
    }),
  }).catch(() => {});
}

// The product an ad link points at (?p=<product id>)
function linkedProductId() {
  try {
    return new URLSearchParams(window.location.search).get('p') || '';
  } catch {
    return '';
  }
}

// Bar offering the code (or a call back), shown after a few seconds on either store layout
function LeadOfferBar({ offer, enquiry, onGetCode, onDismiss }) {
  const Icon = enquiry ? PhoneCall : Gift;
  return (
    <div className="fixed inset-x-3 bottom-3 z-30 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[360px]">
      <div className="flex items-center gap-3 rounded-2xl border border-[#E6DCE0] bg-white p-3 shadow-xl">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF0E6] text-[#EA6422]">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-extrabold leading-snug text-[#1D1417]">{enquiry ? enquiry.title : offerHeadline(offer)}</div>
          <div className="text-[11px] text-[#7A6B70]">{enquiry ? 'Leave your number and we call you' : 'We text you the code'}</div>
        </div>
        <button
          type="button"
          onClick={onGetCode}
          className="elite-gradient h-10 shrink-0 cursor-pointer rounded-xl px-3.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95"
        >
          {enquiry ? 'Call me' : 'Get code'}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="No thanks"
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

// Strip under the store header: the saved code, and a stop-texts button when opened from a text
function LeadCodeStrip({ savedLead, smsLink, onStopTexts, appliedWhere = 'at checkout', widthClass = 'max-w-6xl' }) {
  if (!savedLead && !smsLink) return null;
  return (
    <div className="border-b border-[#EAE1E4] bg-[#FFF7F0]">
      <div className={`mx-auto flex ${widthClass} flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 py-2 text-xs text-[#5B0B21] sm:px-6`}>
        {savedLead ? (
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Gift className="h-3.5 w-3.5 shrink-0" />
            <span>
              Code <span className="font-mono font-black">{savedLead.code}</span> for {offerShort(savedLead.offer)} is applied {appliedWhere}
            </span>
          </span>
        ) : (
          <span className="font-semibold">Welcome back</span>
        )}
        {smsLink &&
          (smsLink.optedOut ? (
            <span className="text-[11px] text-[#7A6B70]">Texts stopped</span>
          ) : (
            <button
              type="button"
              onClick={onStopTexts}
              className="min-h-9 cursor-pointer text-[11px] font-semibold text-[#7A6B70] underline hover:text-[#5B0B21]"
            >
              Stop texts from this store
            </button>
          ))}
      </div>
    </div>
  );
}

function captureDismissedRecently(slug) {
  try {
    const at = Number(localStorage.getItem(`b8_lead_dismiss_${slug}`) || 0);
    return Date.now() - at < CAPTURE_DISMISS_DAYS * 86400000;
  } catch {
    return false;
  }
}

const DEFAULT_DELIVERY_DESTINATIONS = [
  'Accra Metro — Doorstep Delivery (East Legon, Osu, Cantonments, Airport)',
  'Accra Suburbs — Spintex, Tema, Madina, Adenta, Dansoman, Kasoa',
  'Kumasi Metro — Doorstep Delivery (Ahodwo, Asokwa, KNUST, Bantama)',
  'University Campuses (Legon, KNUST, UCC, UPSA, ATU)',
  'Takoradi & Western Region Courier Drop',
  'Cape Coast & Central Region Courier Drop',
  'Sunyani / Tamale / Nationwide Regional Courier (VIP / FedEx / Pax)',
  'Other / Custom Doorstep Address',
];

const DEFAULT_COLORS = [
  { name: 'Burgundy', hex: '#5B0B21' },
  { name: 'Midnight Black', hex: '#18181B' },
  { name: 'Forest Green', hex: '#064E3B' },
  { name: 'Heather Grey', hex: '#E2E8F0' },
  { name: 'Navy Blue', hex: '#0F172A' },
  { name: 'White', hex: '#FFFFFF' },
];

const ALL_SIZES = ['S', 'M', 'L', 'XL', '2XL', '3XL'];
const ALL_FITS = ['Modern Fit', 'Oversized', 'Relaxed'];

function makeCartKey(item) {
  return [
    item.product_id,
    item.color?.toLowerCase() || '',
    item.size || '',
    item.fit || '',
    (item.custom_specs || '').trim().toLowerCase(),
  ].join('|');
}

export default function PublicFunnel({ slug, refCode }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // Cart & UI state
  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem(`b8_cart_${slug}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [category, setCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('featured'); // 'featured' | 'price_asc' | 'price_desc'

  const [activeProduct, setActiveProduct] = useState(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [trackOpen, setTrackOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // Lead capture
  const [savedLead, setSavedLead] = useState(() => readSavedLead(slug));
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureBarVisible, setCaptureBarVisible] = useState(false);
  const [smsLink, setSmsLink] = useState(null); // { token, optedOut } when opened from a texted link
  const leadOffer = data?.leadOffer || null;
  const leadEnquiry = data?.leadEnquiry || null;
  const [enquired, setEnquired] = useState(() => {
    try {
      return Boolean(localStorage.getItem(`b8_enquired_${slug}`));
    } catch {
      return false;
    }
  });

  useEffect(() => {
    // Opened from a texted link (?l=token): apply that buyer's code and offer a way to stop texts
    const token = new URLSearchParams(window.location.search).get('l');
    if (!token) return;
    apiFetch(`/api/funnels/${encodeURIComponent(slug)}/lead-link/${encodeURIComponent(token)}`)
      .then((res) => {
        setSmsLink({ token, optedOut: Boolean(res.optedOut) });
        if (res.usable) {
          const lead = { code: res.code, offer: res.offer, expiresAt: res.expiresAt };
          writeSavedLead(slug, lead);
          setSavedLead(lead);
        }
      })
      .catch(() => {});
  }, [slug]);

  useEffect(() => {
    // Offer the code after 15 seconds of browsing (a call back after 6), unless they already have
    // one, already asked, or said no lately
    const wantsCode = leadOffer && !savedLead;
    const wantsEnquiry = leadEnquiry && !enquired;
    if (!(wantsCode || wantsEnquiry) || captureDismissedRecently(slug)) return undefined;
    const timer = window.setTimeout(() => setCaptureBarVisible(true), wantsEnquiry ? 6000 : 15000);
    return () => window.clearTimeout(timer);
  }, [leadOffer, leadEnquiry, savedLead, enquired, slug]);

  const handleEnquirySent = () => {
    try {
      localStorage.setItem(`b8_enquired_${slug}`, String(Date.now()));
    } catch {
      // storage unavailable
    }
    setEnquired(true);
    setCaptureBarVisible(false);
  };

  const dismissCaptureBar = () => {
    setCaptureBarVisible(false);
    try {
      localStorage.setItem(`b8_lead_dismiss_${slug}`, String(Date.now()));
    } catch {
      // storage unavailable
    }
  };

  const handleLeadCaptured = (lead) => {
    writeSavedLead(slug, lead);
    setSavedLead(lead);
    setCaptureBarVisible(false);
  };

  const handleStopTexts = async () => {
    if (!smsLink?.token) return;
    try {
      await apiFetch(`/api/funnels/${encodeURIComponent(slug)}/stop/${encodeURIComponent(smsLink.token)}`, { method: 'POST' });
      setSmsLink({ ...smsLink, optedOut: true });
      showToast('Done. You will not get more texts from this store.');
    } catch {
      showToast('Could not stop texts right now. Please try again.');
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(`b8_cart_${slug}`, JSON.stringify(cart));
    } catch {
      // storage quota fallback
    }
  }, [cart, slug]);

  useEffect(() => {
    captureAttribution(slug);
  }, [slug]);

  useEffect(() => {
    setLoading(true);
    apiFetch(`/api/funnels/${encodeURIComponent(slug)}`)
      .then((res) => {
        setData(res);
        if (res.metaPixelId) {
          injectMetaPixel(res.metaPixelId);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [slug]);

  const showToast = (msg) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const addItemToCart = (item) => {
    const key = makeCartKey(item);
    setCart((prev) => {
      const existing = prev.find((c) => c.cartKey === key);
      if (existing) {
        return prev.map((c) =>
          c.cartKey === key
            ? {
                ...c,
                quantity: c.quantity + item.quantity,
                line_total: (c.quantity + item.quantity) * c.unit_price,
              }
            : c
        );
      }
      return [...prev, { ...item, cartKey: key }];
    });
  };

  const trackAdded = (list) =>
    list.forEach((i) =>
      trackBrowse(slug, 'AddToCart', { productId: i.product_id, quantity: i.quantity, unitPrice: i.unit_price })
    );

  const handleAddToCart = (itemOrItems) => {
    const list = Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems];
    list.forEach(addItemToCart);
    trackAdded(list);
    const count = list.reduce((sum, i) => sum + i.quantity, 0);
    showToast(`Added ${count} item${count > 1 ? 's' : ''} to bag`);
  };

  const handleOrderNow = (itemOrItems) => {
    const list = Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems];
    list.forEach(addItemToCart);
    trackAdded(list);
    setActiveProduct(null);
    setCheckoutOpen(true);
  };

  const handleUpdateQty = (cartKey, delta) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.cartKey !== cartKey) return c;
          const nextQty = c.quantity + delta;
          if (nextQty <= 0) return null;
          return { ...c, quantity: nextQty, line_total: nextQty * c.unit_price };
        })
        .filter(Boolean)
    );
  };

  const handleRemoveItem = (cartKey) => {
    setCart((prev) => prev.filter((c) => c.cartKey !== cartKey));
  };

  const totalCartPieces = cart.reduce((sum, i) => sum + i.quantity, 0);
  const totalCartAmount = cart.reduce((sum, i) => sum + i.line_total, 0);

  // Normalize products catalogue
  const products = useMemo(() => {
    if (!data?.funnel) return [];
    const funnel = data.funnel;
    if (Array.isArray(funnel.products) && funnel.products.length > 0) {
      return funnel.products.map((p) => ({
        id: p.id,
        name: p.name,
        price: Number(p.price || p.priceGhs || 250),
        image_url: p.image_url || p.image || 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80',
        category: p.category || 'Apparel',
        badge: p.badge || null,
        description: p.description || 'Premium quality wear with tailored fit and durable construction.',
        in_stock: p.inStock !== false && p.in_stock !== false,
        colors: Array.isArray(p.colors) && p.colors.length > 0 ? p.colors : DEFAULT_COLORS.slice(0, 4),
        sizes: Array.isArray(p.sizes) && p.sizes.length > 0 ? p.sizes : ALL_SIZES,
        fits: Array.isArray(p.fits) && p.fits.length > 0 ? p.fits : ALL_FITS,
      }));
    }

    // No dummy fallback product - only real merchant products
    return [];
  }, [data]);

  // Ad links carry ?p=<product id>: open that product straight away (standard layout)
  const deepLinkDone = useRef(false);
  useEffect(() => {
    if (deepLinkDone.current || products.length === 0 || data?.funnel?.template === 'express') return;
    deepLinkDone.current = true;
    const pid = linkedProductId();
    const found = pid ? products.find((p) => String(p.id) === pid) : null;
    if (found) setActiveProduct(found);
  }, [products, data]);

  // A product opened is a ViewContent signal
  useEffect(() => {
    if (activeProduct?.id) trackBrowse(slug, 'ViewContent', { productId: activeProduct.id, unitPrice: activeProduct.price });
  }, [activeProduct?.id, slug]);

  const categories = useMemo(() => {
    const set = new Set(['All']);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesCategory = category === 'All' || p.category.toLowerCase() === category.toLowerCase();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [products, category, searchQuery, sortBy]);

  if (error) {
    return (
      <div className="min-h-screen bg-[#F8F6F4] flex items-center justify-center p-6 text-center text-[#1D1417]">
        <div className="max-w-md w-full bg-white border border-[#EAE1E4] rounded-3xl p-8 shadow-sm">
          <p className="text-base font-bold text-[#1D1417]">Storefront not found</p>
          <p className="text-xs text-slate-500 mt-1">{error}</p>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 mt-5 text-xs font-semibold text-[#5B0B21] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Base 8
          </a>
        </div>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-[#F8F6F4] flex items-center justify-center p-6 text-[#1D1417]">
        <div className="flex items-center gap-2 text-[#5B0B21] text-xs font-medium">
          <div className="w-5 h-5 border-2 border-[#5B0B21] border-t-transparent rounded-full animate-spin" />
          <span>Opening Boutique Store...</span>
        </div>
      </div>
    );
  }

  const { funnel, whatsappNumber } = data;
  const storeName = funnel.storeName || data.name || 'ELITE BOUTIQUE';
  const tagline = funnel.tagline || 'FINE WEAR · MODERN FIT';
  const brandPrimary = funnel.primaryColor || '#5B0B21';
  const brandSecondary = funnel.secondaryColor || '#8B1E3F';

  const leadLayer = (
    <>
      {leadOffer && captureBarVisible && !savedLead && (funnel.template === 'express' || totalCartPieces === 0) && (
        <LeadOfferBar offer={leadOffer} onGetCode={() => setCaptureOpen(true)} onDismiss={dismissCaptureBar} />
      )}
      {leadEnquiry && captureBarVisible && !enquired && (funnel.template === 'express' || totalCartPieces === 0) && (
        <LeadOfferBar enquiry={leadEnquiry} onGetCode={() => setCaptureOpen(true)} onDismiss={dismissCaptureBar} />
      )}
      {captureOpen && leadEnquiry && (
        <EnquiryModal
          slug={slug}
          storeName={storeName}
          enquiry={leadEnquiry}
          onClose={() => setCaptureOpen(false)}
          onSent={handleEnquirySent}
        />
      )}
      {captureOpen && leadOffer && (
        <LeadCaptureModal
          slug={slug}
          storeName={storeName}
          offer={leadOffer}
          onClose={() => setCaptureOpen(false)}
          onCaptured={handleLeadCaptured}
        />
      )}
    </>
  );

  const clearUsedLead = (order) => {
    if (order?.discountCode) {
      writeSavedLead(slug, null);
      setSavedLead(null);
    }
  };

  if (funnel.template === 'express') {
    return (
      <>
      <ExpressOfferFunnel
        savedLead={savedLead}
        onOrderPlaced={clearUsedLead}
        leadStrip={
          <LeadCodeStrip
            savedLead={savedLead}
            smsLink={smsLink}
            onStopTexts={handleStopTexts}
            appliedWhere="to your order"
            widthClass="max-w-lg"
          />
        }
        funnel={funnel}
        storeName={storeName}
        tagline={tagline}
        brandPrimary={brandPrimary}
        brandSecondary={brandSecondary}
        whatsappNumber={whatsappNumber}
        products={products}
        slug={slug}
        refCode={refCode}
        onOpenTrack={() => setTrackOpen(true)}
        trackOpen={trackOpen}
        setTrackOpen={setTrackOpen}
      />
      {leadLayer}
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F6F4] text-[#1D1417] font-sans selection:bg-[#5B0B21] selection:text-white">
      {/* 1. Mobile-First Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#EAE1E4] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3.5 sm:h-16 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            {funnel.logoUrl ? (
              <img
                src={funnel.logoUrl}
                alt={storeName}
                className="w-8 h-8 rounded-xl object-cover border border-[#EAE1E4] shrink-0 shadow-xs bg-white"
              />
            ) : (
              <div
                className="w-8 h-8 rounded-xl text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs"
                style={{ backgroundColor: brandPrimary }}
              >
                {storeName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <span className="font-bold text-sm text-[#1D1417] tracking-tight truncate block leading-tight">
                {storeName}
              </span>
              <span className="text-[10px] text-[#7A6B70] tracking-wider uppercase truncate block">
                {tagline}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTrackOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#E4D9DD] bg-[#FAF8F6] px-3.5 py-1.5 text-xs font-semibold text-[#5B0B21] transition hover:border-[#5B0B21]/40 hover:bg-[#F5ECF0]"
            >
              <PackageSearch className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Track Order</span>
            </button>

            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              aria-label={`Open cart, ${totalCartPieces} items`}
              className="elite-gradient inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
            >
              <ShoppingCart className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Bag</span>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-[11px] font-extrabold text-[#5B0B21]">
                {totalCartPieces}
              </span>
            </button>
          </div>
        </div>
      </header>

      <LeadCodeStrip savedLead={savedLead} smsLink={smsLink} onStopTexts={handleStopTexts} />

      {/* 2. Signature Boutique Hero Banner */}
      <section className="mx-auto w-full max-w-6xl px-3.5 pt-3.5 sm:px-6 sm:pt-6">
        <div className="elite-hero-bg relative overflow-hidden rounded-2xl px-4 py-5 text-white shadow-md sm:rounded-3xl sm:px-8 sm:py-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold tracking-wider text-white/95 uppercase backdrop-blur-xs sm:px-3 sm:text-[11px]">
                <Sparkles className="h-3 w-3 text-[#FCA572]" />
                {funnel.offerBadge || 'Sizes S – 3XL · Swift Doorstep & Nationwide Delivery'}
              </div>
              <h1 className="mt-2 text-xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl">
                {funnel.headline || 'Fine Wear. Modern Fit.'}
              </h1>
              <p className="mt-1.5 text-xs text-white/85 sm:text-sm leading-relaxed">
                {funnel.subheadline || 'Handcrafted streetwear drops and boutique essentials. Same-day doorstep dispatch & swift nationwide courier.'}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-white/90 sm:mt-4">
                <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-1">
                  <MapPin className="h-3 w-3 text-[#FCA572]" />
                  {funnel.locationBanner || 'Accra · Kumasi · Nationwide Doorstep & Courier'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1">
                  <ShieldCheck className="h-3 w-3 text-[#4ADE80]" />
                  Pay on Delivery / MoMo Accepted
                </span>
              </div>
            </div>

            <div className="hidden grid-cols-3 gap-2.5 text-xs lg:grid lg:max-w-md">
              {[
                { n: '01', t: 'Select Item', d: 'Apparel, Shoes & Goods' },
                { n: '02', t: 'Pick Specs', d: 'Colour, Size & Qty' },
                { n: '03', t: 'Fast Drop', d: 'Doorstep & Courier Drop' },
              ].map((step) => (
                <div
                  key={step.n}
                  className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-xs"
                >
                  <div className="font-mono text-[11px] font-bold text-[#FCA572]">{step.n}</div>
                  <div className="mt-0.5 font-bold text-white">{step.t}</div>
                  <div className="mt-0.5 text-[11px] text-white/75">{step.d}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Main Boutique Catalogue Section */}
      <main
        className={`mx-auto w-full max-w-6xl flex-1 px-3.5 pt-4 sm:px-6 sm:pt-7 ${
          totalCartPieces > 0 ? 'pb-28 sm:pb-12' : 'pb-10 sm:pb-12'
        }`}
      >
        {/* Category Filter Pills & Search/Sort */}
        <div className="mb-5 space-y-2.5 sm:mb-7 sm:flex sm:items-center sm:justify-between sm:gap-4 sm:space-y-0">
          <div className="no-scrollbar -mx-3.5 flex items-center gap-2 overflow-x-auto px-3.5 py-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            {categories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`shrink-0 cursor-pointer rounded-full px-4 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-[#5B0B21] text-white shadow-xs'
                      : 'border border-[#E4D9DD] bg-white text-[#4A3B40] hover:border-[#5B0B21]/40 hover:text-[#5B0B21]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:items-center">
            <div className="relative min-w-0 sm:w-56">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8C7A80]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search wear..."
                className="w-full rounded-full border border-[#E4D9DD] bg-white py-2 pr-3 pl-9 text-xs font-medium text-[#1D1417] placeholder:text-[#96858B] focus:border-[#5B0B21] focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center gap-1 rounded-full border border-[#E4D9DD] bg-white px-2.5 py-1.5 sm:px-3">
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#5B0B21]" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="cursor-pointer bg-transparent text-xs font-semibold text-[#1D1417] focus:outline-none"
              >
                <option value="featured">Featured</option>
                <option value="price_asc">Price: Low</option>
                <option value="price_desc">Price: High</option>
              </select>
            </div>
          </div>
        </div>

        {/* Product Cards Grid */}
        {products.length === 0 ? (
          <div className="rounded-3xl border border-[#EAE1E4] bg-white p-8 text-center sm:p-14 shadow-2xs">
            <div className="w-14 h-14 bg-[#FAF5F7] text-[#5B0B21] rounded-2xl flex items-center justify-center mx-auto mb-4 border border-[#EAE1E4]">
              <ShoppingBag className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-black text-[#1D1417]">New Collection Dropping Soon</h3>
            <p className="mt-2 text-sm text-[#65595D] max-w-md mx-auto">
              We are currently preparing our latest boutique pieces. Reach out directly on WhatsApp to inquire about custom orders, sizing, or early drop access.
            </p>
            <a
              href={`https://wa.me/${(whatsappNumber || '233241234567').replace(/\D/g, '')}?text=${encodeURIComponent(
                `Hi ${funnel.storeName || 'Boutique'}, I want to inquire about your upcoming collection!`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="mt-6 inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#157A4B] hover:bg-[#126840] px-6 py-3 text-xs font-extrabold text-white shadow-md transition"
            >
              <MessageCircle className="w-4 h-4 text-white" />
              <span>Chat with us on WhatsApp</span>
            </a>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-3xl border border-[#EAE1E4] bg-white p-8 text-center sm:p-12">
            <p className="text-base font-bold text-[#1D1417]">No items match your search</p>
            <p className="mt-1 text-sm text-[#65595D]">
              Try clearing your search or switching back to &ldquo;All&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('All');
                setSearchQuery('');
              }}
              className="mt-4 cursor-pointer rounded-full bg-[#5B0B21] px-5 py-2.5 text-xs font-bold text-white shadow-xs"
            >
              Show All Items
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => (
              <article
                key={product.id}
                onClick={() => setActiveProduct(product)}
                className="group elite-frame-ring flex cursor-pointer flex-col overflow-hidden rounded-3xl border border-[#E6DCE0] bg-white p-3.5 transition duration-200 hover:-translate-y-0.5 hover:border-[#6D0E9E]/45"
              >
                {/* Garment Photo */}
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-[#EFE6E9] bg-[#F4F1EE] sm:aspect-square">
                  <img
                    src={product.image_url}
                    alt={product.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                  />

                  {product.badge && (
                    <span className="absolute top-3 left-3 rounded-full bg-[#5B0B21]/90 px-3 py-1 text-[11px] font-bold tracking-wide text-white shadow-xs backdrop-blur-xs">
                      {product.badge}
                    </span>
                  )}

                  {!product.in_stock && (
                    <span className="absolute top-3 right-3 rounded-full bg-[#1D1417]/90 px-3 py-1 text-[11px] font-bold text-white">
                      Sold Out
                    </span>
                  )}
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between px-1 pt-4 pb-1">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold tracking-wider text-[#A51D73] uppercase">
                        {product.category}
                      </span>
                      <span className="rounded-full bg-[#F7F1F3] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B0B21]">
                        {product.sizes.join(' · ')}
                      </span>
                    </div>

                    <div className="mt-2 flex items-start justify-between gap-3">
                      <h2 className="text-lg leading-snug font-extrabold tracking-tight text-[#1D1417] group-hover:text-[#5B0B21]">
                        {product.name}
                      </h2>
                      <div className="elite-gradient shrink-0 rounded-xl px-3.5 py-1.5 text-right shadow-xs">
                        <div className="text-[9px] font-bold tracking-wider text-white/85 uppercase">
                          Price
                        </div>
                        <div className="text-lg leading-none font-extrabold text-white font-mono">
                          {formatGhs(product.price)}
                        </div>
                      </div>
                    </div>

                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#5E5055]">
                      {product.description}
                    </p>

                    {/* Color Dots Row */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold text-[#7A6B70]">Colours:</span>
                      <div className="flex items-center gap-1.5">
                        {product.colors.map((color) => (
                          <span
                            key={color.name}
                            title={color.name}
                            className="h-4 w-4 rounded-full border border-black/15 shadow-2xs"
                            style={{ backgroundColor: color.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Dual Action Buttons */}
                  <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#F2EAEB] pt-3.5">
                    <button
                      type="button"
                      disabled={!product.in_stock}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveProduct(product);
                      }}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-[#5B0B21] bg-white px-3 py-2.5 text-xs font-extrabold text-[#5B0B21] transition hover:bg-[#FBF5F7] disabled:opacity-50"
                    >
                      <ShoppingCart className="h-4 w-4 shrink-0" />
                      Add to Bag
                    </button>

                    <button
                      type="button"
                      disabled={!product.in_stock}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveProduct(product);
                      }}
                      className="elite-gradient inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:opacity-95 disabled:opacity-50"
                    >
                      <Zap className="h-4 w-4 shrink-0" />
                      Order Now
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* 4. Mobile Sticky Bottom Cart Checkout Bar */}
      {totalCartPieces > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E6DCE0] bg-white/95 p-3 shadow-lg backdrop-blur-md sm:hidden">
          <button
            type="button"
            onClick={() => setCheckoutOpen(true)}
            className="elite-gradient flex w-full cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-sm font-extrabold text-white shadow-md"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" />
              Bag ({totalCartPieces}) · {formatGhs(totalCartAmount)}
            </span>
            <span className="inline-flex items-center gap-1 rounded-xl bg-white/20 px-2.5 py-1 text-xs font-bold">
              Checkout <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed right-3.5 left-3.5 z-40 flex items-center justify-between gap-3 rounded-2xl bg-[#1D1417] px-4 py-3 text-xs font-semibold text-white shadow-xl sm:right-5 sm:left-auto ${
            totalCartPieces > 0 ? 'bottom-20 sm:bottom-5' : 'bottom-5'
          }`}
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setCheckoutOpen(true)}
            className="shrink-0 cursor-pointer rounded-lg bg-[#EA6422] px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
          >
            View Bag
          </button>
        </div>
      )}

      {/* 5. Signature Boutique Footer */}
      <footer className="mt-auto border-t border-[#E6DCE0]">
        <div className="bg-[#5B0B21] text-white px-4 py-6 sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
            <div>
              <div className="text-base font-black tracking-wider text-white">
                {storeName}
              </div>
              <div className="text-xs text-white/75 mt-0.5">{tagline}</div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold">
              <a
                href={`https://wa.me/${(whatsappNumber || '233241234567').replace(/\D/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-white/95 hover:underline"
              >
                <MessageCircle className="h-4 w-4 text-[#4ADE80]" />
                WhatsApp: {whatsappNumber || '024 123 4567'}
              </a>
              <span className="text-white/80">Doorstep &amp; Regional Courier Dispatch</span>
            </div>
          </div>
        </div>
        <div className="bg-white px-4 py-3 text-center text-[11px] font-bold tracking-wider text-[#5B0B21]">
          <span className="inline-flex items-center justify-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            {funnel.locationBanner || 'LEGON CAMPUS • KNUST KUMASI • UCC • NATIONWIDE DELIVERY'}
          </span>
        </div>
      </footer>

      {/* 6. Product Detail & Customization Modal */}
      {activeProduct && (
        <ProductModal
          product={activeProduct}
          onClose={() => setActiveProduct(null)}
          onAddToBag={handleAddToCart}
          onOrderNow={handleOrderNow}
        />
      )}

      {/* 7. Checkout & WhatsApp Order Modal */}
      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        items={cart}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onOrderPlaced={(order) => {
          setCart([]);
          clearUsedLead(order);
        }}
        funnelSlug={slug}
        refCode={refCode}
        whatsappNumber={whatsappNumber}
        storeName={storeName}
        savedLead={savedLead}
      />

      {/* Lead capture offer: only while the bag is empty, so it never covers checkout */}
      {leadLayer}

      {/* 8. Track Order Modal */}
      <TrackOrderModal
        open={trackOpen}
        onClose={() => setTrackOpen(false)}
        slug={slug}
      />
    </div>
  );
}

// ─── PRODUCT CUSTOMIZATION MODAL (from oben ProductModal) ─────────────────────────
function ProductModal({ product, onClose, onAddToBag, onOrderNow }) {
  const [selectedColor, setSelectedColor] = useState(product.colors[0]?.name || 'Standard');
  const [selectedColorHex, setSelectedColorHex] = useState(product.colors[0]?.hex || '#5B0B21');
  const [selectedSize, setSelectedSize] = useState(product.sizes.includes('L') ? 'L' : product.sizes[0] || 'M');
  const [selectedFit, setSelectedFit] = useState(product.fits[0] || 'Modern Fit');
  const [quantity, setQuantity] = useState(1);
  const [customSpecs, setCustomSpecs] = useState('');

  const buildCurrentItem = () => ({
    product_id: product.id,
    product_name: product.name,
    image_url: product.image_url,
    color: selectedColor,
    color_hex: selectedColorHex,
    size: selectedSize,
    fit: selectedFit,
    custom_specs: customSpecs.trim(),
    quantity,
    unit_price: product.price,
    line_total: product.price * quantity,
  });

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg my-8 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-[#FAF8F6]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#A51D73]">
              {product.category}
            </span>
            <span className="text-xs text-slate-400">·</span>
            <h3 className="text-sm font-extrabold text-[#1D1417] truncate">{product.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          <div className="flex gap-4 items-center">
            <div className="w-24 h-24 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
              <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
            </div>
            <div>
              <div className="text-lg font-black text-[#1D1417] font-mono">
                {formatGhs(product.price)}
              </div>
              <p className="text-xs text-slate-500 mt-1 line-clamp-2">{product.description}</p>
            </div>
          </div>

          {/* Color Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              Available Colours: <span className="text-[#5B0B21]">{selectedColor}</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {product.colors.map((c) => {
                const active = selectedColor === c.name;
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => {
                      setSelectedColor(c.name);
                      setSelectedColorHex(c.hex);
                    }}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                      active
                        ? 'border-[#5B0B21] bg-[#FAF5F7] text-[#5B0B21] ring-1 ring-[#5B0B21]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Size Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              Select Size: <span className="text-[#5B0B21]">{selectedSize}</span>
            </label>
            <div className="grid grid-cols-6 gap-1.5">
              {product.sizes.map((s) => {
                const active = selectedSize === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSelectedSize(s)}
                    className={`py-2 text-xs font-bold rounded-xl border transition ${
                      active
                        ? 'bg-[#5B0B21] text-white border-[#5B0B21] shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fit Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">Fit Style</label>
            <div className="grid grid-cols-3 gap-2">
              {product.fits.map((f) => {
                const active = selectedFit === f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setSelectedFit(f)}
                    className={`py-2 text-xs font-semibold rounded-xl border transition ${
                      active
                        ? 'border-[#5B0B21] bg-[#FAF5F7] text-[#5B0B21] font-bold'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {f}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity Counter */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div>
              <div className="text-xs font-bold text-slate-800">Quantity</div>
              <div className="text-[11px] text-slate-500">Pick how many pieces</div>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-700 font-bold hover:bg-slate-100"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono font-bold text-sm text-slate-900 w-6 text-center">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-700 font-bold hover:bg-slate-100"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Custom specs note */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Custom Specs / Delivery Note (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Leave with security, or call on arrival"
              value={customSpecs}
              onChange={(e) => setCustomSpecs(e.target.value)}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#5B0B21]"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-100 bg-[#FAF8F6] grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              onAddToBag(buildCurrentItem());
              onClose();
            }}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border-2 border-[#5B0B21] bg-white text-xs font-extrabold text-[#5B0B21] hover:bg-[#FAF5F7] transition shadow-xs"
          >
            <ShoppingCart className="w-4 h-4" />
            Add to Bag
          </button>
          <button
            type="button"
            onClick={() => {
              onOrderNow(buildCurrentItem());
            }}
            className="elite-gradient inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-extrabold text-white shadow-xs hover:opacity-95 transition"
          >
            <Zap className="w-4 h-4" />
            Order Now ({formatGhs(product.price * quantity)})
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── CALL-BACK REQUEST: name and number, for high-value items sold in a conversation ─────
function EnquiryModal({ slug, storeName, enquiry, onClose, onSent }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [answers, setAnswers] = useState({});
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const missing = missingRequired(enquiry.questions, answers);
    if (missing) {
      setError(`Please answer: ${missing.label}`);
      return;
    }
    if (!consent) {
      setError('Tick the box so the store can call or text you.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch(`/api/funnels/${encodeURIComponent(slug)}/enquiry`, {
        method: 'POST',
        body: JSON.stringify({ name, phone, answers, consent: true, attribution: getAttribution(slug) }),
      });
      if (window.fbq && res.eventId) {
        window.fbq('track', 'CompleteRegistration', {}, { eventID: res.eventId });
      }
      setDone(true);
      onSent();
    } catch (err) {
      setError(err.message || 'Could not send your request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const field = 'w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#5B0B21]';
  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-sm my-8 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-[#FAF8F6]">
          <div className="flex items-center gap-2 min-w-0">
            <PhoneCall className="w-4 h-4 shrink-0 text-[#5B0B21]" />
            <h3 className="text-sm font-extrabold text-[#1D1417] truncate">{done ? 'Request sent' : enquiry.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {done ? (
          <div className="p-5 text-center space-y-4">
            <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-600" />
            <p className="text-sm text-slate-700">
              Thank you. {storeName} will call you soon on the number you gave.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="elite-gradient w-full py-3 rounded-2xl text-sm font-extrabold text-white shadow-xs hover:opacity-95 cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-3">
            <p className="text-xs text-slate-600">Leave your details and {storeName} will call you to talk it through.</p>
            <div>
              <label htmlFor="b8-enq-name" className="block text-[11px] font-semibold text-slate-700 mb-1">Your name</label>
              <input id="b8-enq-name" required autoComplete="name" placeholder="e.g. Kwame Mensah" value={name} onChange={(e) => setName(e.target.value)} className={field} />
            </div>
            <div>
              <label htmlFor="b8-enq-phone" className="block text-[11px] font-semibold text-slate-700 mb-1">Phone number</label>
              <input id="b8-enq-phone" type="tel" required inputMode="tel" autoComplete="tel" placeholder="e.g. 0241234567" value={phone} onChange={(e) => setPhone(e.target.value)} className={`${field} font-mono`} />
            </div>
            <LeadQuestions
              questions={enquiry.questions}
              answers={answers}
              onChange={(id, v) => setAnswers((a) => ({ ...a, [id]: v }))}
            />
            <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#5B0B21]" />
              <span>{storeName} can call or text me about my request.</span>
            </label>
            {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}
            <button
              type="submit"
              disabled={submitting}
              className="elite-gradient w-full py-3 rounded-2xl text-sm font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Sending...' : 'Call me back'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

// ─── LEAD CAPTURE MODAL: phone number for a first-order code ─────────────────────────
function LeadCaptureModal({ slug, storeName, offer, onClose, onCaptured }) {
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!consent) {
      setError('Tick the box so the store can text you the code.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch(`/api/funnels/${encodeURIComponent(slug)}/capture`, {
        method: 'POST',
        body: JSON.stringify({ phone, name, consent: true, attribution: getAttribution(slug) }),
      });
      if (window.fbq && res.eventId) {
        window.fbq('track', 'CompleteRegistration', {}, { eventID: res.eventId });
      }
      const lead = { code: res.code, offer: res.offer, expiresAt: res.expiresAt };
      setResult({ ...lead, smsSent: res.smsSent, existing: res.existing });
      onCaptured(lead);
    } catch (err) {
      setError(err.message || 'Could not get your code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const expiresLabel = result?.expiresAt
    ? new Date(result.expiresAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    : '';

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-sm my-8 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-[#FAF8F6]">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-[#5B0B21]" />
            <h3 className="text-sm font-extrabold text-[#1D1417]">
              {result ? 'Your code is ready' : offerHeadline(offer)}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {result ? (
          <div className="p-5 text-center space-y-4">
            <div className="rounded-2xl border border-dashed border-[#5B0B21]/40 bg-[#FFF7F0] p-4">
              <div className="text-[11px] font-semibold text-[#7A6B70]">Code for {offerShort(result.offer)}</div>
              <div className="mt-1 font-mono text-2xl font-black tracking-widest text-[#5B0B21]">{result.code}</div>
              {expiresLabel && <div className="mt-1 text-[11px] text-[#7A6B70]">Use it by {expiresLabel}</div>}
            </div>
            <p className="text-xs text-slate-600">
              {result.existing
                ? 'You already have this code. It is saved and applied at checkout.'
                : result.smsSent
                  ? 'We have also texted it to you. It is saved and applied at checkout.'
                  : 'It is saved and applied at checkout. Keep a note of it too.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="elite-gradient w-full py-3 rounded-2xl text-sm font-extrabold text-white shadow-xs hover:opacity-95 cursor-pointer"
            >
              Start shopping
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-3">
            <p className="text-xs text-slate-600">
              Leave your number and {storeName} will text you a code for {offerShort(offer)} on your first order.
            </p>
            <div>
              <label htmlFor="b8-lead-phone" className="block text-[11px] font-semibold text-slate-700 mb-1">
                Phone or WhatsApp number
              </label>
              <input
                id="b8-lead-phone"
                type="tel"
                required
                inputMode="tel"
                autoComplete="tel"
                placeholder="e.g. 0241234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-mono focus:outline-none focus:border-[#5B0B21]"
              />
            </div>
            <div>
              <label htmlFor="b8-lead-name" className="block text-[11px] font-semibold text-slate-700 mb-1">
                First name (optional)
              </label>
              <input
                id="b8-lead-name"
                type="text"
                autoComplete="given-name"
                placeholder="e.g. Ama"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#5B0B21]"
              />
            </div>
            <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#5B0B21]"
              />
              <span>Text me the code and offers from {storeName}. I can stop texts anytime with the link in each message.</span>
            </label>
            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="elite-gradient w-full py-3 rounded-2xl text-sm font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Getting your code...' : 'Text me my code'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

// ─── CHECKOUT & WHATSAPP MODAL (from oben CheckoutModal) ─────────────────────────
function CheckoutModal({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onOrderPlaced,
  funnelSlug,
  refCode,
  whatsappNumber,
  storeName,
  savedLead,
}) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [hostelPreset, setHostelPreset] = useState(DEFAULT_DELIVERY_DESTINATIONS[0]);
  const [customHostel, setCustomHostel] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [specsNote, setSpecsNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Pay on Delivery / MoMo');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [discountCode, setDiscountCode] = useState('');
  // The bag is emptied once the order is placed, so keep what was ordered for the WhatsApp message
  const [orderedItems, setOrderedItems] = useState([]);

  useEffect(() => {
    if (open && savedLead?.code) setDiscountCode((prev) => prev || savedLead.code);
  }, [open, savedLead]);

  if (!open) return null;

  const totalPieces = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotalAmount = items.reduce((sum, i) => sum + i.line_total, 0);
  const codeEntered = discountCode.trim().toUpperCase();
  // The server checks every code; a saved code's amount is known here, so show it now
  const savedCodeEntered = Boolean(codeEntered && savedLead?.code === codeEntered);
  const knownDiscount = savedCodeEntered ? offerDiscount(savedLead.offer, subtotalAmount) : 0;
  const appliedNote = savedCodeEntered ? offerAppliedNote(savedLead.offer, knownDiscount) : '';
  const totalAmount = confirmedOrder ? Number(confirmedOrder.amountGhs ?? subtotalAmount) : subtotalAmount - knownDiscount;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (items.length === 0) {
      setSubmitError('Your bag is empty. Add at least one item first.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);

    const finalHostel = hostelPreset === '__other__' ? customHostel.trim() : hostelPreset;

    try {
      const res = await apiFetch(`/api/funnels/${encodeURIComponent(funnelSlug)}/order`, {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          customerPhone,
          location: finalHostel,
          roomNumber,
          specsNote,
          paymentMethod,
          items,
          priceGhs: totalAmount,
          ref: refCode || '',
          attribution: getAttribution(funnelSlug),
          discountCode: codeEntered || undefined,
        }),
      });

      // Same event id as the server-side event, so Meta counts this order once
      if (window.fbq && res.order?.id) {
        window.fbq('track', 'Lead', { value: Number(res.order.amountGhs ?? totalAmount), currency: 'GHS' }, { eventID: res.order.id });
      }

      setOrderedItems(items);
      setConfirmedOrder(res.order);
      onOrderPlaced(res.order);
    } catch (err) {
      setSubmitError(err.message || 'Could not place order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const buildWhatsappUrl = () => {
    if (!confirmedOrder) return '#';
    const sentItems = orderedItems.length > 0 ? orderedItems : items;
    const sentPieces = sentItems.reduce((sum, i) => sum + i.quantity, 0);
    const lines = [
      `*NEW BOUTIQUE ORDER* — ${storeName}`,
      `Order Code: *${confirmedOrder.orderCode || confirmedOrder.id}*`,
      `Customer: ${customerName}`,
      `Phone: ${customerPhone}`,
      `Hostel / Drop: ${confirmedOrder.location}${roomNumber ? ` (Room ${roomNumber})` : ''}`,
      `Payment: ${paymentMethod}`,
      ``,
      `*Items Ordered (${sentPieces} pcs):*`,
      ...sentItems.map(
        (i, idx) =>
          `${idx + 1}. ${i.product_name} (${i.color}, Size ${i.size}) x${i.quantity} = ₵${i.line_total}`
      ),
      ``,
      ...(confirmedOrder.discountCode
        ? [
            Number(confirmedOrder.discountGhs || 0) > 0
              ? `Code ${confirmedOrder.discountCode}: -₵${Number(confirmedOrder.discountGhs).toFixed(2)}`
              : `Code ${confirmedOrder.discountCode}: ${confirmedOrder.offerUsed || 'offer'}`,
          ]
        : []),
      `*TOTAL: ₵${totalAmount.toFixed(2)}*`,
    ];
    if (specsNote) lines.push(`Note: ${specsNote}`);
    lines.push(``, `Please confirm delivery time!`);

    const phoneDigits = (whatsappNumber || '233241234567').replace(/\D/g, '');
    return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg my-8 overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-[#FAF8F6]">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[#5B0B21]" />
            <h3 className="text-sm font-extrabold text-[#1D1417]">
              {confirmedOrder ? 'Order Confirmed!' : `Your Shopping Bag (${totalPieces})`}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
            }}
            className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Confirmed State */}
        {confirmedOrder ? (
          <div className="p-6 text-center space-y-4 overflow-y-auto">
            <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-xs">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h4 className="text-xl font-black text-[#1D1417]">Order Placed!</h4>
              <p className="text-xs text-slate-500 mt-1">
                Your order is logged. Tap below to send your order receipt directly to WhatsApp for priority delivery.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#FAF8F6] border border-slate-200 space-y-2 text-xs text-left">
              <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                <span className="text-slate-500">Order Code:</span>
                <span className="font-mono font-black text-sm text-[#5B0B21]">
                  {confirmedOrder.orderCode || confirmedOrder.id}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Hostel Location:</span>
                <span className="font-bold text-slate-900">{confirmedOrder.location}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Amount:</span>
                <span className="font-mono font-bold text-slate-900">{formatGhs(totalAmount)}</span>
              </div>
            </div>

            <a
              href={buildWhatsappUrl()}
              target="_blank"
              rel="noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-[#157A4B] hover:bg-[#126840] text-white font-extrabold text-sm shadow-md transition"
            >
              <MessageCircle className="w-5 h-5 text-white" />
              Confirm Order on WhatsApp
            </a>

            <button
              type="button"
              onClick={() => {
                setConfirmedOrder(null);
                onClose();
              }}
              className="text-xs text-slate-500 font-semibold hover:text-slate-800"
            >
              Continue Browsing
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              
              {/* Cart Items List */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                  Items Selected
                </span>
                {items.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl">
                    Your bag is empty.
                  </div>
                ) : (
                  items.map((item) => (
                    <div
                      key={item.cartKey}
                      className="p-3 rounded-2xl border border-slate-200 bg-white flex items-center justify-between gap-3 shadow-2xs"
                    >
                      <img
                        src={item.image_url}
                        alt={item.product_name}
                        className="w-12 h-12 rounded-xl object-cover bg-slate-100 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {item.product_name}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: item.color_hex }}
                          />
                          <span>{item.color}</span>
                          <span>·</span>
                          <span>Size {item.size}</span>
                        </div>
                      </div>

                      {/* Qty & Price */}
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.cartKey, -1)}
                            className="w-6 h-6 flex items-center justify-center text-xs font-bold hover:bg-white rounded"
                          >
                            -
                          </button>
                          <span className="w-5 text-center text-xs font-mono font-bold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.cartKey, 1)}
                            className="w-6 h-6 flex items-center justify-center text-xs font-bold hover:bg-white rounded"
                          >
                            +
                          </button>
                        </div>
                        <div className="font-mono font-bold text-xs text-slate-900 w-16 text-right">
                          {formatGhs(item.line_total)}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.cartKey)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Delivery Details */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <span className="text-xs font-bold text-slate-900 block">
                  Delivery Destination &amp; Address
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Your Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Kwame Mensah"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#5B0B21]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      WhatsApp Phone Number <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="e.g. 0241234567"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-mono focus:outline-none focus:border-[#5B0B21]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Delivery Area, City or Campus
                  </label>
                  <select
                    value={hostelPreset}
                    onChange={(e) => setHostelPreset(e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#5B0B21]"
                  >
                    {DEFAULT_DELIVERY_DESTINATIONS.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                    <option value="__other__">Other City / Custom Doorstep Address</option>
                  </select>
                </div>

                {hostelPreset === '__other__' && (
                  <div>
                    <input
                      type="text"
                      required
                      placeholder="Enter your exact doorstep delivery address or town..."
                      value={customHostel}
                      onChange={(e) => setCustomHostel(e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#5B0B21]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Street Address, House No., Office or Room (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. House No. 14, East Legon or call on arrival"
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#5B0B21]"
                  />
                </div>
              </div>

              {/* Welcome code */}
              <div>
                <label htmlFor="b8-discount-code" className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Discount code (optional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="b8-discount-code"
                    type="text"
                    autoComplete="off"
                    placeholder="e.g. K7Q2MX"
                    value={discountCode}
                    onChange={(e) => setDiscountCode(e.target.value.toUpperCase())}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-mono uppercase focus:outline-none focus:border-[#5B0B21]"
                  />
                  {discountCode && (
                    <button
                      type="button"
                      onClick={() => setDiscountCode('')}
                      className="shrink-0 h-9 px-3 rounded-xl text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                {appliedNote ? (
                  <p className="mt-1 text-[11px] font-semibold text-emerald-700">{appliedNote}</p>
                ) : codeEntered ? (
                  <p className="mt-1 text-[11px] text-slate-500">We check the code when you place your order.</p>
                ) : null}
              </div>

              {submitError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {submitError}
                </div>
              )}
            </div>

            {/* Bottom Bar */}
            <div className="p-4 border-t border-slate-100 bg-[#FAF8F6] flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] text-slate-500 uppercase tracking-wider block">Total Due</span>
                <span className="text-base font-black text-[#5B0B21] font-mono">
                  {formatGhs(totalAmount)}
                </span>
                {knownDiscount > 0 && (
                  <span className="block text-[10px] text-slate-400 line-through font-mono">
                    {formatGhs(subtotalAmount)}
                  </span>
                )}
              </div>
              <button
                type="submit"
                disabled={submitting || items.length === 0}
                className="elite-gradient px-6 py-2.5 rounded-xl text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50 transition cursor-pointer"
              >
                {submitting ? 'Placing Order...' : 'Place Order & WhatsApp'}
              </button>
            </div>
          </form>
        )}

      </div>
    </div>
  );
}

// ─── TRACK ORDER MODAL ────────────────────────────────────────────────────────────
function TrackOrderModal({ open, onClose, slug }) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleTrack = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError('');
    setOrder(null);
    try {
      const res = await apiFetch(`/api/funnels/${encodeURIComponent(slug)}/track/${encodeURIComponent(code.trim())}`);
      setOrder(res);
    } catch (err) {
      setError(err.message || 'Order not found. Please verify your order code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <PackageSearch className="w-5 h-5 text-[#5B0B21]" />
            <h3 className="text-base font-bold text-slate-900">Track Your Order</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setCode('');
              setOrder(null);
              setError('');
              onClose();
            }}
            className="p-1 rounded-full text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleTrack} className="flex gap-2">
          <input
            type="text"
            required
            placeholder="Enter Order Code (e.g. B8-8492)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#5B0B21] font-mono uppercase"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-[#5B0B21] text-white font-bold text-xs hover:opacity-90 disabled:opacity-50"
          >
            {loading ? 'Searching...' : 'Track'}
          </button>
        </form>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        {order && (
          <div className="p-4 rounded-2xl bg-[#FAF8F6] border border-slate-200 space-y-2.5 text-xs text-left animate-in fade-in">
            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
              <span className="text-slate-500">Status</span>
              <span className="font-bold text-xs uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                {order.orderStatus || 'Confirmed'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Order Code:</span>
              <span className="font-mono font-bold text-[#5B0B21]">{order.orderCode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Customer:</span>
              <span className="font-semibold text-slate-800">{order.customerName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Destination:</span>
              <span className="font-semibold text-slate-800">{order.location}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Amount:</span>
              <span className="font-mono font-bold text-slate-900">{formatGhs(order.amountGhs)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function getExpressCountdown(funnel) {
  const now = new Date();
  let target = null;

  if (funnel?.expressCountdownMode === 'custom' && funnel?.expressOfferEndsAt) {
    const parsed = new Date(funnel.expressOfferEndsAt);
    if (!Number.isNaN(parsed.getTime())) {
      target = parsed;
    }
  }

  if (!target) {
    target = new Date(now);
    if (now.getHours() < 16) {
      target.setHours(16, 0, 0, 0);
    } else if (now.getHours() < 22) {
      target.setHours(22, 0, 0, 0);
    } else {
      target.setDate(target.getDate() + 1);
      target.setHours(16, 0, 0, 0);
    }
  }

  const diff = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  if (diff === 0 && funnel?.expressCountdownMode === 'custom') {
    return 'Offer Ended';
  }
  const days = Math.floor(diff / 86400);
  const hrs = String(Math.floor((diff % 86400) / 3600)).padStart(2, '0');
  const mins = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
  const secs = String(diff % 60).padStart(2, '0');
  return days > 0 ? `${days}d : ${hrs}h : ${mins}m : ${secs}s` : `${hrs}h : ${mins}m : ${secs}s`;
}

function ExpressOfferFunnel({
  funnel,
  storeName,
  tagline,
  brandPrimary,
  brandSecondary,
  whatsappNumber,
  products,
  slug,
  refCode,
  trackOpen,
  setTrackOpen,
  savedLead,
  onOrderPlaced,
  leadStrip,
}) {
  const [countdown, setCountdown] = useState(() => getExpressCountdown(funnel));
  // Ad links carry ?p=<product id>: start on that product
  const [selectedProductIdx, setSelectedProductIdx] = useState(() => {
    const pid = linkedProductId();
    const i = pid ? products.findIndex((p) => String(p.id) === pid) : -1;
    return i >= 0 ? i : 0;
  });
  const activeProduct = products[selectedProductIdx] || products[0] || null;

  const [selectedSize, setSelectedSize] = useState(() => activeProduct?.sizes?.[0] || 'L');
  const [selectedColor, setSelectedColor] = useState(() => activeProduct?.colors?.[0]?.name || 'Default');
  const [quantity, setQuantity] = useState(1);
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerLocation, setBuyerLocation] = useState('');
  const [showOptional, setShowOptional] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  useEffect(() => {
    setCountdown(getExpressCountdown(funnel));
    const timer = setInterval(() => {
      setCountdown(getExpressCountdown(funnel));
    }, 1000);
    return () => clearInterval(timer);
  }, [funnel?.expressCountdownMode, funnel?.expressOfferEndsAt]);

  useEffect(() => {
    if (activeProduct?.id) trackBrowse(slug, 'ViewContent', { productId: activeProduct.id, unitPrice: activeProduct.price });
  }, [activeProduct?.id, slug]);

  useEffect(() => {
    if (activeProduct) {
      setSelectedSize(activeProduct.sizes?.[0] || 'L');
      setSelectedColor(activeProduct.colors?.[0]?.name || 'Default');
    }
  }, [selectedProductIdx]);

  const displayPrice = activeProduct ? Number(activeProduct.price) : Number(funnel.priceGhs || 250);
  const totalPrice = displayPrice * quantity;
  // Saved lead capture code: shown here, checked again by the server when the order is sent
  const leadDiscount = savedLead ? offerDiscount(savedLead.offer, totalPrice) : 0;
  const leadNote = savedLead ? offerAppliedNote(savedLead.offer, leadDiscount) : '';
  const payablePrice = totalPrice - leadDiscount;
  const displayName = activeProduct ? activeProduct.name : (funnel.headline || storeName);
  const displayImage = activeProduct?.image_url || 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80';
  const brandGradient = `linear-gradient(135deg, ${brandPrimary} 0%, ${brandSecondary} 100%)`;

  const handleExpressSubmit = async (e) => {
    e.preventDefault();
    const digits = buyerPhone.replace(/\D/g, '');
    if (digits.length < 9) {
      setSubmitError('Please enter a valid Ghana phone number (e.g. 024 123 4567).');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await apiFetch(`/api/funnels/${encodeURIComponent(slug)}/order`, {
        method: 'POST',
        body: JSON.stringify({
          productName: displayName,
          priceGhs: totalPrice,
          customerPhone: buyerPhone.trim(),
          customerName: buyerName.trim() || 'Express Buyer',
          location: buyerLocation.trim() || 'To be confirmed on WhatsApp',
          paymentMethod: 'Pay on Delivery / MoMo',
          orderMode: 'express_offer',
          items: activeProduct
            ? [
                {
                  product_id: activeProduct.id,
                  product_name: activeProduct.name,
                  color: selectedColor,
                  size: selectedSize,
                  fit: 'Standard',
                  quantity,
                  unit_price: displayPrice,
                  line_total: totalPrice,
                },
              ]
            : undefined,
          ref: refCode || '',
          attribution: getAttribution(slug),
          discountCode: savedLead?.code || undefined,
        }),
      });

      // Same event id as the server-side event, so Meta counts this order once
      if (window.fbq && res.order?.id) {
        window.fbq('track', 'Lead', {
          content_name: displayName,
          value: Number(res.order.amountGhs ?? payablePrice),
          currency: 'GHS',
        }, { eventID: res.order.id });
      }

      setConfirmedOrder(res.order);
      onOrderPlaced?.(res.order);
    } catch (err) {
      setSubmitError(err.message || 'Could not submit your order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const buildWhatsappFollowupUrl = () => {
    const rawDigits = (whatsappNumber || '233240000001').replace(/\D/g, '');
    const phoneDigits = rawDigits.startsWith('0') && rawDigits.length === 10 ? `233${rawDigits.slice(1)}` : rawDigits;
    const msg = [
      `Hi ${storeName}! I just reserved an Express Order on Base 8:`,
      `Order Code: *${confirmedOrder?.orderCode || ''}*`,
      `Item: *${displayName}*${selectedSize ? ` (Size ${selectedSize})` : ''}${selectedColor && selectedColor !== 'Default' ? ` - ${selectedColor}` : ''} x${quantity}`,
      confirmedOrder?.discountCode
        ? `Code ${confirmedOrder.discountCode}: ${
            Number(confirmedOrder.discountGhs || 0) > 0 ? `-${formatGhs(confirmedOrder.discountGhs)}` : confirmedOrder.offerUsed || 'offer'
          }`
        : '',
      `Price: *${formatGhs(Number(confirmedOrder?.amountGhs ?? totalPrice))}* (Pay on Delivery)`,
      `My Number: ${buyerPhone}`,
      buyerLocation ? `Location: ${buyerLocation}` : '',
      `Please confirm delivery!`,
    ]
      .filter(Boolean)
      .join('\n');
    return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div className="min-h-screen bg-[#F8F6F4] text-[#1D1417] font-sans flex flex-col">
      {/* Top Batch Countdown Bar */}
      <div
        className="w-full text-white px-4 py-2.5 text-center shadow-xs sticky top-0 z-30"
        style={{ background: brandGradient }}
      >
        <div className="max-w-lg mx-auto flex flex-col items-center justify-center gap-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-white/90 uppercase">
            <Clock className="w-3.5 h-3.5 text-white/80 shrink-0" />
            <span>{funnel.expressOfferLabel || "Today's Dispatch Batch"} · Offer ends in</span>
          </div>
          <div className="font-mono bg-black/25 backdrop-blur-xs px-3.5 py-1 rounded-full text-xs font-bold text-white tracking-wider">
            {countdown}
          </div>
        </div>
      </div>

      {/* Store Header */}
      <header className="bg-white border-b border-[#EAE1E4] px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {funnel.logoUrl ? (
              <img
                src={funnel.logoUrl}
                alt={storeName}
                className="w-8 h-8 rounded-xl object-cover border border-[#EAE1E4] shrink-0 bg-white"
              />
            ) : (
              <div
                className="w-8 h-8 rounded-xl text-white flex items-center justify-center font-bold text-xs shrink-0"
                style={{ backgroundColor: brandPrimary }}
              >
                {storeName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-bold text-sm text-[#1D1417] truncate leading-tight">{storeName}</div>
              <div className="text-[10px] text-[#7A6B70] uppercase tracking-wider truncate">{tagline}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setTrackOpen(true)}
            className="inline-flex items-center gap-1 rounded-full border border-[#E4D9DD] bg-[#FAF8F6] px-3 py-1.5 text-[11px] font-semibold text-[#5B0B21]"
          >
            <PackageSearch className="w-3.5 h-3.5" />
            <span>Track</span>
          </button>
        </div>
      </header>

      {leadStrip}

      {/* Main Express Conversion Card */}
      <main className="flex-1 w-full max-w-lg mx-auto px-3.5 py-4 space-y-4">
        {/* Product Switcher if multiple products exist */}
        {products.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
            {products.map((p, idx) => (
              <button
                key={p.id || idx}
                type="button"
                onClick={() => {
                  setSelectedProductIdx(idx);
                  setConfirmedOrder(null);
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-left shrink-0 transition-all cursor-pointer ${
                  idx === selectedProductIdx
                    ? 'bg-white border-slate-900 shadow-xs ring-1 ring-slate-900'
                    : 'bg-white/70 border-[#EAE1E4] text-slate-600'
                }`}
              >
                <img
                  src={p.image_url}
                  alt={p.name}
                  className="w-7 h-7 rounded-lg object-cover shrink-0 bg-slate-100"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-slate-900 truncate max-w-[110px]">{p.name}</div>
                  <div className="text-[10px] font-mono font-bold text-emerald-700">{formatGhs(p.price)}</div>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Spotlight Card */}
        <div className="bg-white rounded-3xl border border-[#EAE1E4] shadow-sm overflow-hidden">
          <div className="relative aspect-[4/3] w-full bg-[#F5F2EF] overflow-hidden">
            <img src={displayImage} alt={displayName} className="w-full h-full object-cover" />
            {activeProduct?.badge && (
              <div className="absolute top-3 right-3 rounded-full bg-black/70 backdrop-blur-xs px-2.5 py-1 text-[10px] font-bold text-white uppercase tracking-wide">
                {activeProduct.badge}
              </div>
            )}
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold text-[#1D1417] leading-snug">
                  {displayName}
                </h1>
                <p className="text-xs text-[#7A6B70] mt-1">
                  {activeProduct?.description || funnel.subheadline || 'Fast nationwide delivery. Inspect & pay on delivery.'}
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xl font-extrabold font-mono text-[#1D1417]">
                  {formatGhs(payablePrice)}
                </div>
                {leadDiscount > 0 && (
                  <div className="text-[10px] font-mono text-slate-400 line-through">{formatGhs(totalPrice)}</div>
                )}
                <div className="text-[10px] font-semibold text-emerald-700">
                  {quantity > 1 ? `${quantity} pcs · ` : ''}In Stock
                </div>
              </div>
            </div>

            {/* 1-Tap Size & Color Pickers */}
            {activeProduct?.sizes?.length > 0 && (
              <div>
                <div className="text-[11px] font-bold text-slate-700 mb-1.5">Select Size</div>
                <div className="flex flex-wrap gap-1.5">
                  {activeProduct.sizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSize(sz)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        selectedSize === sz
                          ? 'bg-[#1D1417] text-white border-[#1D1417]'
                          : 'bg-[#FAF8F6] text-slate-700 border-[#E4D9DD] hover:border-slate-400'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeProduct?.colors?.length > 0 && (
              <div>
                <div className="text-[11px] font-bold text-slate-700 mb-1.5">
                  Color: <span className="font-semibold text-slate-500">{selectedColor}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeProduct.colors.map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setSelectedColor(c.name)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                        selectedColor === c.name
                          ? 'border-[#1D1417] bg-slate-100 text-[#1D1417]'
                          : 'border-[#E4D9DD] bg-white text-slate-600'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-black/15"
                        style={{ backgroundColor: c.hex || '#18181B' }}
                      />
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity Stepper */}
            <div className="flex items-center justify-between pt-1">
              <div className="text-[11px] font-bold text-slate-700">Quantity</div>
              <div className="inline-flex items-center rounded-xl border border-[#E4D9DD] bg-[#FAF8F6] p-0.5">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-700 hover:bg-white transition cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 text-center text-xs font-extrabold font-mono text-[#1D1417]">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-700 hover:bg-white transition cursor-pointer"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Confirmation Screen OR 1-Field Phone Capture Form */}
            {confirmedOrder ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-3 text-center">
                <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-emerald-950">
                    Order Reserved! ({confirmedOrder.orderCode})
                  </div>
                  <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                    {storeName} has received your number (<span className="font-bold">{buyerPhone}</span>) and will message or call you shortly to confirm delivery.
                  </p>
                </div>

                <a
                  href={buildWhatsappFollowupUrl()}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white font-extrabold text-xs shadow-sm transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Message Seller on WhatsApp Now
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setConfirmedOrder(null);
                    setBuyerPhone('');
                  }}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Reserve another item
                </button>
              </div>
            ) : (
              <form onSubmit={handleExpressSubmit} className="rounded-2xl bg-[#FAF8F6] border border-[#E4D9DD] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="express-phone-input" className="text-xs font-extrabold text-[#1D1417] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
                    Enter WhatsApp / Phone Number to Order
                  </label>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    10-Sec Order
                  </span>
                </div>

                <input
                  id="express-phone-input"
                  type="tel"
                  required
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="e.g. 024 123 4567"
                  className="w-full px-3.5 py-3 rounded-xl bg-white border border-slate-300 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D1417] focus:ring-2 focus:ring-[#1D1417]/10"
                />

                {!showOptional ? (
                  <button
                    type="button"
                    onClick={() => setShowOptional(true)}
                    className="text-[11px] font-semibold text-[#5B0B21] hover:underline cursor-pointer"
                  >
                    + Add name or delivery area (optional)
                  </button>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Your name (optional)"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#1D1417]"
                    />
                    <input
                      type="text"
                      value={buyerLocation}
                      onChange={(e) => setBuyerLocation(e.target.value)}
                      placeholder="Area / Hostel (optional)"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#1D1417]"
                    />
                  </div>
                )}

                {savedLead && leadNote && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                    <Gift className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Code <span className="font-mono">{savedLead.code}</span>: {leadNote}
                    </span>
                  </div>
                )}

                {submitError && (
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-4 rounded-xl text-white font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  style={{ background: brandGradient }}
                >
                  <Zap className="w-4 h-4 text-amber-300" />
                  <span>{submitting ? 'Sending Order...' : 'Claim Offer & Order Now'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-[10px] text-center text-[#7A6B70]">
                  No upfront payment required. Seller contacts you on WhatsApp / phone to confirm delivery.
                </p>
              </form>
            )}
          </div>
        </div>

        {/* Location & Trust Footer */}
        <div className="text-center text-[11px] text-[#7A6B70] pb-24 space-y-1">
          <div className="inline-flex items-center gap-1 font-semibold">
            <MapPin className="w-3 h-3 text-[#5B0B21]" />
            {funnel.locationBanner || 'Accra · Kumasi · Nationwide Delivery'}
          </div>
          <div className="text-[10px]">Powered by Base 8</div>
        </div>
      </main>

      <TrackOrderModal open={trackOpen} onClose={() => setTrackOpen(false)} slug={slug} />
    </div>
  );
}
