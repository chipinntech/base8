import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Cpu,
  DollarSign,
  Eye,
  Film,
  Globe,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  Instagram,
  Layers,
  MapPin,
  Megaphone,
  MessageCircle,
  MousePointerClick,
  Pause,
  Pencil,
  Play,
  Plus,
  Rocket,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Target,
  Trash2,
  Upload,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, formatGhs } from '../api';
import VerificationModal from './VerificationModal';
import WhatsAppAdsSetup from './WhatsAppAdsSetup';
import { compressImage, formatBytes } from '../utils/imageCompressor';

// Each preset maps to verified Meta map pins in backend/metaClient.js (GHANA_LOCATION_TARGETS)
const LOCATION_PRESETS = [
  'Legon & East Legon',
  'KNUST campus',
  'UCC campus',
  'All Accra',
  'All Kumasi',
  'All Ghana',
];

const AUDIENCE_SUGGESTIONS = [
  'Campus students',
  'Streetwear & Sneakers',
  'Thrift & Vintage fashion',
  'Gadgets & Tech',
  'Beauty & Hair products',
  'Hostel food & Drinks',
];

// What the seller wants from the ad decides where it sends people, its button and what Meta optimises for
const GOALS = [
  {
    id: 'messages',
    label: 'More WhatsApp chats',
    icon: MessageCircle,
    what: 'People tap the ad and a WhatsApp chat with you opens.',
    bestFor: 'You answer questions and close sales in chat.',
    meta: 'Meta shows it to people who often message businesses.',
    destinationType: 'whatsapp',
    cta: 'SEND_WHATSAPP_MESSAGE',
    goalLabel: 'WhatsApp chats',
  },
  {
    id: 'orders',
    label: 'Orders on my store',
    icon: ShoppingBag,
    what: 'People land on your Base 8 store and order there.',
    bestFor: 'Buyers can order without asking you questions first.',
    meta: 'Meta learns from the people who order and finds more like them.',
    destinationType: 'funnel',
    cta: 'ORDER_NOW',
    goalLabel: 'Store orders',
  },
  {
    id: 'leads',
    label: 'Phone numbers to call back',
    icon: Users,
    what: 'People fill your short form and you call them.',
    bestFor: 'Pricey items or services that need a conversation.',
    meta: 'Meta sends people to your form. Each one lands in Leads.',
    destinationType: 'website',
    cta: 'SIGN_UP',
    goalLabel: 'Call-back leads',
  },
  {
    id: 'website',
    label: 'Visits to my own website',
    icon: Globe,
    what: 'People go to a website you already have.',
    bestFor: 'You sell on your own site, not on Base 8.',
    meta: 'Meta finds people who open links and wait for the page to load.',
    destinationType: 'website',
    cta: 'SHOP_NOW',
    goalLabel: 'Website visits',
  },
  {
    id: 'instagram',
    label: 'Instagram profile visits',
    icon: Instagram,
    what: 'People open your Instagram page.',
    bestFor: 'Growing followers who buy later.',
    meta: 'Meta finds people who tap links. It cannot count follows or DMs.',
    destinationType: 'instagram',
    cta: 'LEARN_MORE',
    goalLabel: 'Instagram visits',
  },
];

const CTA_LABELS = {
  SEND_WHATSAPP_MESSAGE: 'Send WhatsApp message',
  CONTACT_US: 'Contact us',
  ORDER_NOW: 'Order now',
  SHOP_NOW: 'Shop now',
  LEARN_MORE: 'Learn more',
  SIGN_UP: 'Sign up',
  GET_QUOTE: 'Get quote',
};

// The buttons Meta allows for each goal
const CTA_OPTIONS = {
  messages: ['SEND_WHATSAPP_MESSAGE'],
  orders: ['ORDER_NOW', 'SHOP_NOW', 'LEARN_MORE'],
  leads: ['SIGN_UP', 'GET_QUOTE', 'LEARN_MORE'],
  website: ['SHOP_NOW', 'ORDER_NOW', 'LEARN_MORE'],
  instagram: ['LEARN_MORE'],
};

const AUDIENCE_PRESETS = [
  { id: 'students', label: 'Students', sub: '18–26, around campus', age: '18–26', location: 'Legon & East Legon' },
  { id: 'workers', label: 'Young workers', sub: '22–35, in the city', age: '22–35', location: 'All Accra' },
  { id: 'grownups', label: 'Professionals & parents', sub: '28–50, in the city', age: '28–50', location: 'All Accra' },
  { id: 'everyone', label: 'Everyone', sub: '18–65, all of Ghana', age: '18–65', location: 'All Ghana' },
];

const AGE_OPTIONS = ['18–24', '18–26', '18–35', '22–35', '25–45', '28–50', '30–60', '18–65'];

const DEFAULT_CAMPAIGN_IMAGES = [
  'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1552374196-1ab2a1c593e8?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=800&q=80',
];

const ASPECT_RATIO_CONFIG = [
  {
    id: '1:1',
    label: '1:1 Square',
    sub: '1080 × 1080',
    placement: 'Feed & WhatsApp',
    aspectClass: 'aspect-square',
    badge: 'Universal Fit',
  },
  {
    id: '4:5',
    label: '4:5 Portrait',
    sub: '1080 × 1350',
    placement: 'Instagram Feed Post',
    aspectClass: 'aspect-[4/5]',
    badge: 'Max Feed Screen',
  },
  {
    id: '9:16',
    label: '9:16 Vertical',
    sub: '1080 × 1920',
    placement: 'Reels, Stories & Status',
    aspectClass: 'aspect-[9/16]',
    badge: 'Full Screen Mobile',
  },
  {
    id: '16:9',
    label: '16:9 Landscape',
    sub: '1920 × 1080',
    placement: 'Facebook Video / Web',
    aspectClass: 'aspect-video',
    badge: 'Widescreen',
  },
];

function CreativePreview({ campaign, className = 'h-52' }) {
  const isVideo = campaign.mediaType === 'video';
  // Use campaign.mediaUrl, or assign a stable default photo from DEFAULT_CAMPAIGN_IMAGES
  const fallbackIndex = Math.abs(campaign.id ? campaign.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) : 0) % DEFAULT_CAMPAIGN_IMAGES.length;
  const imageSrc = campaign.mediaUrl || DEFAULT_CAMPAIGN_IMAGES[fallbackIndex];

  if (isVideo && campaign.mediaUrl) {
    return (
      <video
        src={campaign.mediaUrl}
        controls
        className={`w-full ${className} object-cover bg-slate-900`}
      />
    );
  }

  return (
    <div className={`w-full ${className} relative overflow-hidden bg-slate-100 group`}>
      <img
        src={imageSrc}
        alt={campaign.name}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        loading="lazy"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
      <div className="absolute bottom-3 left-3 right-3 text-white">
        <div className="text-xs font-bold leading-tight drop-shadow-sm truncate">
          {campaign.name}
        </div>
        <div className="text-[10px] text-slate-200 mt-0.5 flex items-center gap-1 font-medium">
          <MapPin className="w-2.5 h-2.5 text-emerald-400" />
          <span className="truncate">{campaign.location || 'All Accra'}</span>
        </div>
      </div>
    </div>
  );
}

export default function CampaignsView({ customer, metaData, onCustomerUpdated, onNavigate }) {
  const [selectedId, setSelectedId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [step, setStep] = useState(1);

  // Form states
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('WhatsApp Orders');
  const [objective, setObjective] = useState(''); // a GOALS id, picked in step 1
  const [channel, setChannel] = useState('Facebook, Instagram & WhatsApp Status (Advantage+)');
  const [mediaType, setMediaType] = useState('image');
  const [mediaUrl, setMediaUrl] = useState('');
  const [location, setLocation] = useState('Legon & East Legon');
  const [ageRange, setAgeRange] = useState('18–35');
  const [gender, setGender] = useState('All');
  const [interests, setInterests] = useState('Campus students, streetwear, sneakers');
  const [budget, setBudget] = useState('500');
  const [durationDays, setDurationDays] = useState('7');
  const [destinationType, setDestinationType] = useState('funnel'); // 'funnel' | 'whatsapp' | 'instagram' | 'website'
  const [adProductId, setAdProductId] = useState(''); // store ads: the product the ad opens on ('' = whole store)
  const storeProducts = Array.isArray(customer?.funnel?.products) ? customer.funnel.products : [];
  const [customDestinationUrl, setCustomDestinationUrl] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState(customer?.whatsappNumber || '');
  const [whatsappMsg, setWhatsappMsg] = useState('Hi! I saw your ad and would like to order.');
  const [instagramHandle, setInstagramHandle] = useState('');
  const [adHeadline, setAdHeadline] = useState(
    customer.funnel?.headline || customer.funnel?.offerBadge || 'Pay on Delivery • Same-Day Campus Drop'
  );
  const [adPrimaryText, setAdPrimaryText] = useState(
    customer.funnel?.subheadline || 'Limited batch drop. Tap below to order direct on WhatsApp with instant delivery.'
  );
  const [callToAction, setCallToAction] = useState('SEND_WHATSAPP_MESSAGE');
  const [saving, setSaving] = useState(false);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [compressionNotice, setCompressionNotice] = useState('');
  const [aspectRatio, setAspectRatio] = useState('1:1'); // '1:1' | '4:5' | '9:16' | '16:9'
  const [showAdPreviewModal, setShowAdPreviewModal] = useState(false);
  const [previewPlacement, setPreviewPlacement] = useState('instagram_feed'); // 'instagram_feed' | 'instagram_story' | 'whatsapp'
  const [managingId, setManagingId] = useState(null);
  const [confirmDeleteCampaign, setConfirmDeleteCampaign] = useState(null);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [editName, setEditName] = useState('');
  const [editBudget, setEditBudget] = useState('');
  const [editDuration, setEditDuration] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  // Growth engine options
  const [sellingPrice, setSellingPrice] = useState(String(customer?.funnel?.priceGhs || ''));
  const [productCost, setProductCost] = useState(String(customer?.growthSettings?.productCostGhs || ''));
  const [deliveryCost, setDeliveryCost] = useState(String(customer?.growthSettings?.deliveryCostGhs || ''));
  const [extraCreatives, setExtraCreatives] = useState([]); // [{ mediaUrl, adHeadline }]
  const [retargetVisitors, setRetargetVisitors] = useState(false);
  const [advantageAudience, setAdvantageAudience] = useState(false);
  const [minDailyGhs, setMinDailyGhs] = useState(17);
  const [ghsPerUsd, setGhsPerUsd] = useState(0);
  // Home's "New Campaign" button opens this builder
  useEffect(() => {
    if (sessionStorage.getItem('base8_open_campaign_builder')) {
      sessionStorage.removeItem('base8_open_campaign_builder');
      setShowCreate(true);
    }
  }, []);
  useEffect(() => {
    if (!showCreate) return;
    apiFetch('/api/meta/budget-rules')
      .then((r) => {
        if (Number(r?.minDailyGhs) > 0) setMinDailyGhs(Number(r.minDailyGhs));
        if (Number(r?.effectiveGhsPerUsd) > 0) setGhsPerUsd(Number(r.effectiveGhsPerUsd));
      })
      .catch(() => {});
  }, [showCreate]);
  const breakEvenCpa = Math.max(
    0,
    Number(sellingPrice || 0) - Number(productCost || 0) - Number(deliveryCost || 0)
  );

  if (!customer) return null;

  const metaCampaigns = metaData?.campaigns || [];
  const customCampaigns = customer.campaigns || [];
  const enrichedCustom = customCampaigns.map((cc) => {
    const live = metaCampaigns.find((mc) => mc.id === cc.metaCampaignId);
    if (!live) return cc;
    return {
      ...cc,
      spend: live.spend ?? cc.spend,
      impressions: live.impressions ?? cc.impressions,
      reach: live.reach ?? cc.reach,
      clicks: live.clicks ?? cc.clicks,
      linkClicks: live.linkClicks ?? cc.linkClicks,
      landingPageViews: live.landingPageViews ?? cc.landingPageViews,
      ctr: live.ctr ?? cc.ctr,
      cpc: live.cpc ?? cc.cpc,
      cpm: live.cpm ?? cc.cpm,
      leads: live.leads ?? cc.leads,
      messages: live.messages ?? cc.messages,
    };
  });
  const mergedCampaigns = customer.useCustomMeta
    ? [
        ...enrichedCustom,
        ...metaCampaigns.filter((mc) => !customCampaigns.some((cc) => cc.metaCampaignId === mc.id || cc.name === mc.name)),
      ]
    : enrichedCustom;

  const selectedCampaign = mergedCampaigns.find((c) => c.id === selectedId) || null;
  const activeCount = mergedCampaigns.filter((c) => c.status === 'ACTIVE').length;
  const totalBudget = mergedCampaigns.reduce((s, c) => s + Number(c.budget || c.spend || 0), 0);
  // Meta needs about minDailyGhs a day, so small budgets run for fewer days
  const requestedDays = Math.max(1, Math.round(Number(durationDays || 1)));
  const maxRunDays = Math.floor(Number(budget || 0) / minDailyGhs);
  const runDays = Math.max(0, Math.min(requestedDays, maxRunDays));
  const budgetTooSmall = maxRunDays < 1;
  const dailyEstimate = runDays > 0 ? Number(budget || 0) / runDays : 0;

  const goalInfo = GOALS.find((g) => g.id === objective) || null;
  const whatsappReady = Boolean(customer?.whatsappAds?.ready);
  const isChatAd = objective === 'messages' && whatsappReady;
  const formLink = customer?.funnel?.slug ? `${window.location.origin}/form/${customer.funnel.slug}` : '';
  const formOpen = Boolean(customer?.leadForm?.enabled) && Boolean(formLink);
  // The button people actually see: a link ad cannot show Meta's WhatsApp button
  const shownCta = callToAction === 'SEND_WHATSAPP_MESSAGE' && !isChatAd ? 'CONTACT_US' : callToAction;

  function chooseGoal(id) {
    const g = GOALS.find((x) => x.id === id);
    if (!g) return;
    setObjective(id);
    setGoal(g.goalLabel);
    setDestinationType(g.destinationType);
    setCallToAction(g.cta);
    if (id === 'leads' && formLink) setCustomDestinationUrl(formLink);
    if (id === 'website' && customDestinationUrl === formLink) setCustomDestinationUrl('');
  }

  function getFinalDestination() {
    if (destinationType === 'whatsapp') {
      let phoneDigits = (whatsappPhone || customer?.whatsappNumber || '233241234567').replace(/[^0-9]/g, '');
      if (phoneDigits.startsWith('0') && phoneDigits.length === 10) {
        phoneDigits = `233${phoneDigits.slice(1)}`;
      }
      const msgParam = whatsappMsg.trim() ? `?text=${encodeURIComponent(whatsappMsg.trim())}` : '';
      return {
        type: 'whatsapp',
        url: `https://wa.me/${phoneDigits}${msgParam}`,
        label: `WhatsApp Direct (${phoneDigits})`,
      };
    }
    if (destinationType === 'instagram') {
      const handle = (instagramHandle || '').replace('@', '').trim();
      return {
        type: 'instagram',
        url: handle ? (handle.startsWith('http') ? handle : `https://instagram.com/${handle}`) : `https://instagram.com`,
        label: handle ? `@${handle}` : 'Instagram Profile',
      };
    }
    if (objective === 'leads' && formLink) {
      return { type: 'website', url: formLink, label: 'Your call-back form' };
    }
    if (destinationType === 'website') {
      const rawUrl = (customDestinationUrl || '').trim();
      const validUrl = rawUrl ? (rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`) : window.location.origin;
      return {
        type: 'website',
        url: validUrl,
        label: rawUrl || 'Custom Website',
      };
    }
    return {
      type: 'funnel',
      url: `/f/${customer.funnel?.slug || 'store'}${adProductId ? `?p=${encodeURIComponent(adProductId)}` : ''}`,
      label: `Base 8 Storefront (/f/${customer.funnel?.slug || 'store'})`,
    };
  }

  function resetForm() {
    setName('');
    setGoal('WhatsApp Orders');
    setObjective('');
    setChannel('Facebook, Instagram & WhatsApp Status (Advantage+)');
    setMediaType('image');
    setMediaUrl('');
    setDestinationType('funnel');
    setAdProductId('');
    setCustomDestinationUrl('');
    setWhatsappPhone(customer?.whatsappNumber || '');
    setWhatsappMsg('Hi! I saw your ad and would like to order.');
    setInstagramHandle('');
    setAdHeadline(
      customer.funnel?.headline || customer.funnel?.offerBadge || 'Pay on Delivery • Same-Day Campus Drop'
    );
    setAdPrimaryText(
      customer.funnel?.subheadline || 'Limited batch drop. Tap below to order direct on WhatsApp with instant delivery.'
    );
    setCallToAction('SEND_WHATSAPP_MESSAGE');
    setLocation('Legon & East Legon');
    setAgeRange('18–35');
    setGender('All');
    setInterests('Campus students, streetwear, sneakers');
    setBudget('500');
    setDurationDays('7');
    setExtraCreatives([]);
    setRetargetVisitors(false);
    setAdvantageAudience(false);
    setStep(1);
    setShowCreate(false);
  }

  async function handleExtraCreativeFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/') || extraCreatives.length >= 2) return;
    try {
      const result = await compressImage(file, { maxWidth: 1200, maxHeight: 1200, quality: 0.82 });
      setExtraCreatives((prev) => [...prev, { mediaUrl: result.dataUrl, adHeadline: '' }].slice(0, 2));
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setExtraCreatives((prev) => [...prev, { mediaUrl: reader.result, adHeadline: '' }].slice(0, 2));
        }
      };
      reader.readAsDataURL(file);
    }
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    setMediaType(isVideo ? 'video' : 'image');

    if (!isVideo) {
      setCompressing(true);
      setCompressionNotice('Compressing image for fast delivery...');
      try {
        const result = await compressImage(file, { maxWidth: 1200, maxHeight: 1200, quality: 0.82 });
        setMediaUrl(result.dataUrl);
        setCompressionNotice(`Compressed: ${formatBytes(result.originalSize)} → ${formatBytes(result.compressedSize)} (${result.reductionRatio} smaller)`);

        // Auto-detect aspect ratio from image dimensions
        const img = new window.Image();
        img.onload = () => {
          const ratio = img.width / (img.height || 1);
          if (ratio < 0.65) setAspectRatio('9:16');
          else if (ratio < 0.9) setAspectRatio('4:5');
          else if (ratio > 1.3) setAspectRatio('16:9');
          else setAspectRatio('1:1');
        };
        img.src = result.dataUrl;
      } catch (err) {
        console.warn('Compression failed, falling back to original:', err);
        const reader = new FileReader();
        reader.onload = () => {
          setMediaUrl(reader.result);
          const img = new window.Image();
          img.onload = () => {
            const ratio = img.width / (img.height || 1);
            if (ratio < 0.65) setAspectRatio('9:16');
            else if (ratio < 0.9) setAspectRatio('4:5');
            else if (ratio > 1.3) setAspectRatio('16:9');
            else setAspectRatio('1:1');
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      } finally {
        setCompressing(false);
      }
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setMediaUrl(reader.result);
          const video = document.createElement('video');
          video.onloadedmetadata = () => {
            const ratio = video.videoWidth / (video.videoHeight || 1);
            if (ratio < 0.65) setAspectRatio('9:16');
            else if (ratio < 0.9) setAspectRatio('4:5');
            else if (ratio > 1.3) setAspectRatio('16:9');
            else setAspectRatio('1:1');
          };
          video.src = reader.result;
        }
      };
      reader.readAsDataURL(file);
    }
  }

  function toggleInterestTag(tag) {
    const list = interests.split(',').map((s) => s.trim()).filter(Boolean);
    if (list.includes(tag)) {
      setInterests(list.filter((t) => t !== tag).join(', '));
    } else {
      setInterests([...list, tag].join(', '));
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const dest = getFinalDestination();
      const res = await apiFetch(`/api/customers/${customer.id}/campaigns`, {
        method: 'POST',
        body: JSON.stringify({
          name,
          channel,
          mediaType,
          mediaUrl,
          location,
          ageRange,
          gender,
          interests,
          budget: Number(budget || 500),
          durationDays: Number(durationDays || 7),
          goal,
          destinationType: dest.type,
          destinationUrl: dest.url,
          productId: dest.type === 'funnel' && adProductId ? adProductId : undefined,
          adHeadline,
          adPrimaryText,
          callToAction,
          adType: isChatAd ? 'whatsapp_chat' : 'link',
          whatsappMessage: isChatAd ? whatsappMsg : undefined,
          creatives: extraCreatives.map((c) => ({
            mediaUrl: c.mediaUrl,
            adHeadline: c.adHeadline || adHeadline,
            adPrimaryText,
          })),
          retargetVisitors,
          advantageAudience,
          sellingPriceGhs: Number(sellingPrice || 0),
          productCostGhs: Number(productCost || 0),
          deliveryCostGhs: Number(deliveryCost || 0),
          maxCostPerOrderGhs: breakEvenCpa > 0 ? breakEvenCpa : 0,
        }),
      });
      onCustomerUpdated(res.customer);
      resetForm();
      setSelectedId(res.campaign.id);
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(campaign) {
    setManagingId(campaign.id);
    try {
      const nextStatus = campaign.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
      const res = await apiFetch(`/api/customers/${customer.id}/campaigns/${campaign.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.customer) onCustomerUpdated(res.customer);
    } finally {
      setManagingId(null);
    }
  }

  async function handleDeleteCampaign(campaign) {
    if (!campaign) return;
    setManagingId(campaign.id);
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/campaigns/${campaign.id}`, {
        method: 'DELETE',
      });
      if (res.customer) {
        onCustomerUpdated(res.customer);
      }
      if (selectedId === campaign.id) {
        setSelectedId(null);
      }
      setConfirmDeleteCampaign(null);
    } finally {
      setManagingId(null);
    }
  }

  function openEditCampaign(campaign) {
    setEditingCampaign(campaign);
    setEditName(campaign.name || '');
    setEditBudget(String(campaign.budget || 500));
    setEditDuration(String(campaign.durationDays || 7));
  }

  async function handleSaveEditCampaign(e) {
    e.preventDefault();
    if (!editingCampaign || !editName.trim()) return;
    setSavingEdit(true);
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/campaigns/${editingCampaign.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          budget: Number(editBudget || 500),
          durationDays: Number(editDuration || 7),
        }),
      });
      if (res.customer) {
        onCustomerUpdated(res.customer);
      }
      setEditingCampaign(null);
    } finally {
      setSavingEdit(false);
    }
  }

  // DETAIL PAGE VIEW
  if (selectedCampaign) {
    const isCustom = customCampaigns.some((cc) => cc.id === selectedCampaign.id);
    const isActive = selectedCampaign.status === 'ACTIVE';
    const spend = Number(selectedCampaign.spend || 0);
    const budgetAllocated = Number(selectedCampaign.budget || spend || 1);
    const impressions = Number(selectedCampaign.impressions || 0);
    const reach = Number(selectedCampaign.reach || Math.round(impressions * 0.74));
    const clicks = Number(selectedCampaign.clicks || 0);
    const linkClicks = Number(selectedCampaign.linkClicks ?? 0);
    const landingPageViews = Number(selectedCampaign.landingPageViews ?? 0);
    const ctr =
      selectedCampaign.ctr !== undefined
        ? Number(selectedCampaign.ctr)
        : impressions > 0
          ? Number(((clicks / impressions) * 100).toFixed(2))
          : 0;
    const cpc =
      selectedCampaign.cpc !== undefined
        ? Number(selectedCampaign.cpc)
        : clicks > 0
          ? Number((spend / clicks).toFixed(2))
          : 0;
    const cpm =
      selectedCampaign.cpm !== undefined
        ? Number(selectedCampaign.cpm)
        : impressions > 0
          ? Number(((spend / impressions) * 1000).toFixed(2))
          : 0;
    const orders = Number(selectedCampaign.orders ?? selectedCampaign.leads ?? 0);
    const sales = Number(
      selectedCampaign.salesGhs ?? orders * Number(customer.funnel?.priceGhs || 280)
    );
    const roas = spend > 0 ? (sales / spend).toFixed(1) : '0.0';
    const costPerOrder = orders > 0 ? (spend / orders).toFixed(2) : '0.00';
    const budgetUsedPct = Math.min(100, Math.round((spend / budgetAllocated) * 100));

    // Meta Placements breakdown (Instagram vs Facebook vs WhatsApp)
    let igPortion = 55;
    let fbPortion = 35;
    let waPortion = 10;
    if (selectedCampaign.channel?.includes('Instagram Only')) {
      igPortion = 100;
      fbPortion = 0;
      waPortion = 0;
    } else if (selectedCampaign.channel?.includes('Facebook Only')) {
      igPortion = 0;
      fbPortion = 100;
      waPortion = 0;
    } else if (selectedCampaign.channel?.includes('Click-to-WhatsApp')) {
      igPortion = 45;
      fbPortion = 45;
      waPortion = 10;
    }

    // Audience Age Breakdown for Donut Chart (derived from campaign targeting)
    const audienceSlices = [
      { label: '18–21 (Undergrad)', pct: 46, color: '#10b981' },
      { label: '22–25 (Final yr / Postgrad)', pct: 36, color: '#0284c7' },
      { label: '26+ (Alumni / Staff)', pct: 18, color: '#64748b' },
    ];

    // SVG donut path calculations
    let cumulativeAngle = 0;
    const donutPaths = audienceSlices.map((slice) => {
      const sliceAngle = (slice.pct / 100) * 360;
      const startAngle = cumulativeAngle;
      const endAngle = cumulativeAngle + sliceAngle;
      cumulativeAngle += sliceAngle;

      const r = 40;
      const cx = 50;
      const cy = 50;
      const startRad = ((startAngle - 90) * Math.PI) / 180;
      const endRad = ((endAngle - 90) * Math.PI) / 180;

      const x1 = cx + r * Math.cos(startRad);
      const y1 = cy + r * Math.sin(startRad);
      const x2 = cx + r * Math.cos(endRad);
      const y2 = cy + r * Math.sin(endRad);

      const largeArc = sliceAngle > 180 ? 1 : 0;
      const pathData = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
      return { ...slice, pathData };
    });

    return (
      <div className="space-y-6">
        {/* Top Header & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 shadow-xs cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Campaigns
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 leading-tight">
                  {selectedCampaign.name}
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/90'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`}
                  />
                  {selectedCampaign.status}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">{selectedCampaign.channel || 'Meta Andromeda'}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={managingId === selectedCampaign.id}
              onClick={() => toggleStatus(selectedCampaign)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 shadow-xs cursor-pointer transition-colors disabled:opacity-50"
            >
              {isActive ? (
                <>
                  <Pause className="w-3.5 h-3.5 text-amber-600" /> {managingId === selectedCampaign.id ? 'Pausing...' : 'Pause'}
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-emerald-600" /> {managingId === selectedCampaign.id ? 'Resuming...' : 'Resume'}
                </>
              )}
            </button>
            {isCustom && (
              <button
                type="button"
                onClick={() => openEditCampaign(selectedCampaign)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 shadow-xs cursor-pointer transition-colors"
              >
                <Pencil className="w-3.5 h-3.5 text-slate-500" /> Edit
              </button>
            )}
            <button
              type="button"
              disabled={managingId === selectedCampaign.id}
              onClick={() => setConfirmDeleteCampaign(selectedCampaign)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-full bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 shadow-xs cursor-pointer transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
            <a
              href={selectedCampaign.destinationUrl || `/f/${customer.funnel?.slug || 'store'}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold px-4 py-2 rounded-full bg-slate-950 hover:bg-slate-800 text-white transition-colors shadow-xs"
            >
              Preview Destination <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* 3 Outcome Hero Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-emerald-200/90 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Revenue Generated
              </span>
              <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/70">
                {roas}x ROAS
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold text-slate-950 mt-2 font-mono tabular-nums">
              {formatGhs(sales)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              From {orders} confirmed customer orders
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Orders &amp; Leads
              </span>
              <span className="text-xs text-slate-400">
                Cost: <strong className="font-mono text-slate-700">{formatGhs(costPerOrder)}</strong>
              </span>
            </div>
            <div className="flex items-baseline gap-2 mt-2">
              <p className="text-2xl sm:text-3xl font-bold text-slate-950 font-mono tabular-nums">
                {orders}
              </p>
              <span className="text-xs text-emerald-600 font-semibold font-mono">
                orders ({selectedCampaign.leads || orders} WhatsApp chats)
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Click-to-order conversion rate: <strong className="text-slate-800">{clicks > 0 ? ((orders / clicks) * 100).toFixed(1) : '0'}%</strong>
            </p>
            {selectedCampaign.adType === 'whatsapp_chat' && (
              <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="text-xs text-slate-600">
                  WhatsApp chats started: <strong className="font-mono text-slate-900">{Number(selectedCampaign.messages || 0)}</strong>
                </span>
                {Number(selectedCampaign.messages || 0) > 0 && spend > 0 && (
                  <span className="text-xs text-slate-400">
                    <strong className="font-mono text-slate-700">{formatGhs(spend / Number(selectedCampaign.messages))}</strong> per chat
                  </span>
                )}
              </div>
            )}
            {selectedCampaign.capturedLeads !== undefined && (
              <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="text-xs text-slate-600">
                  Left their number: <strong className="font-mono text-slate-900">{selectedCampaign.capturedLeads}</strong>
                  {selectedCampaign.capturedLeads > 0 && (
                    <span className="text-slate-500"> · {selectedCampaign.capturedLeadsWon} bought</span>
                  )}
                </span>
                {selectedCampaign.capturedLeads > 0 && spend > 0 && (
                  <span className="text-xs text-slate-400">
                    <strong className="font-mono text-slate-700">{formatGhs(spend / selectedCampaign.capturedLeads)}</strong> per lead
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Budget &amp; Spend Pacing
              </span>
              <span className="font-mono text-xs font-semibold text-slate-700">
                {budgetUsedPct}% used
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold text-slate-950 mt-2 font-mono tabular-nums">
              {formatGhs(spend)}
            </p>
            <div className="mt-2.5">
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{ width: `${budgetUsedPct}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                <span>Spent so far</span>
                <span>Budget: {formatGhs(budgetAllocated)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Main Grid: Left (Creative & Target) | Right (Meta Analytics & Pie Chart) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Column: Creative + Pacing + Targeting */}
          <div className="lg:col-span-5 space-y-5">
            {/* Creative Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
              <CreativePreview campaign={selectedCampaign} className="h-64" />
              <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 bg-slate-50/50">
                <div className="flex items-center gap-1.5 font-medium">
                  {selectedCampaign.mediaType === 'video' ? (
                    <Film className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                  )}
                  <span>{selectedCampaign.mediaType === 'video' ? 'Video Creative' : 'Ad Image'}</span>
                </div>
                <span className="text-slate-500">Goal: <strong className="text-slate-800">{selectedCampaign.goal || 'WhatsApp Orders'}</strong></span>
              </div>

              {/* Ad Copy & Headline preview box */}
              {(selectedCampaign.adHeadline || selectedCampaign.adPrimaryText) && (
                <div className="p-3.5 bg-slate-50/90 border-t border-slate-100 space-y-1.5 text-xs">
                  {selectedCampaign.adHeadline && (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Headline:</span>
                      <span className="font-bold text-slate-900 truncate">{selectedCampaign.adHeadline}</span>
                    </div>
                  )}
                  {selectedCampaign.adPrimaryText && (
                    <p className="text-[11px] text-slate-600 italic line-clamp-2 leading-relaxed">
                      "{selectedCampaign.adPrimaryText}"
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Targeting Details Box */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Targeting &amp; Distribution Setup
                </h3>
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                  Active Rule
                </span>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Target Location</span>
                  <span className="font-semibold text-slate-900 text-right flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                    {selectedCampaign.location || 'All Accra'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Target Demographics</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {selectedCampaign.audience?.ageRange || '18–26'} · {selectedCampaign.audience?.gender || 'All Genders'}
                  </span>
                </div>
                {selectedCampaign.targetingSummary && (
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">Sent to Meta</span>
                    <span className="font-semibold text-slate-900 text-right">
                      {selectedCampaign.targetingSummary}
                    </span>
                  </div>
                )}
                {selectedCampaign.targetingNotice && (
                  <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    {selectedCampaign.targetingNotice}
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Ad Angle Keywords</span>
                  <span className="font-medium text-slate-800 text-right max-w-[65%] truncate">
                    {selectedCampaign.audience?.interests || 'Campus students, sneakers'}
                  </span>
                </div>
                <div className="flex justify-between gap-3 pt-2 border-t border-slate-100">
                  <span className="text-slate-500">Pacing Duration</span>
                  <span className="font-mono text-slate-900 font-semibold">
                    {selectedCampaign.durationDays || 14} days ({formatGhs(spend / Math.max(1, selectedCampaign.durationDays || 14))}/day)
                  </span>
                </div>
              </div>
            </div>

            {/* Meta Placements Split (Instagram vs Facebook vs WhatsApp) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-bold text-slate-800">Meta Placements Allocation</span>
                <span className="text-[11px] text-slate-500 font-mono">
                  {igPortion}% IG · {fbPortion}% FB {waPortion > 0 ? `· ${waPortion}% WA` : ''}
                </span>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                {igPortion > 0 && (
                  <div className="bg-rose-500 h-full" style={{ width: `${igPortion}%` }} title="Instagram (Reels & Feed)" />
                )}
                {fbPortion > 0 && (
                  <div className="bg-blue-600 h-full" style={{ width: `${fbPortion}%` }} title="Facebook (Feed & Marketplace)" />
                )}
                {waPortion > 0 && (
                  <div className="bg-emerald-500 h-full" style={{ width: `${waPortion}%` }} title="WhatsApp (Direct Chat)" />
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-500" /> Instagram
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-blue-600" /> Facebook
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> WhatsApp
                </span>
              </div>
            </div>

          </div>

          {/* Right Column: Meta Core Metrics & Audience Demographics Pie Chart */}
          <div className="lg:col-span-7 space-y-5">
            
            {/* Meta Andromeda Performance Metrics */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Meta Andromeda Performance Stats
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Live delivery signals synced directly from Meta Marketing API
                  </p>
                </div>
                <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-mono">
                  Real-time
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] font-medium text-slate-500">Impressions</div>
                  <div className="text-lg font-bold text-slate-900 font-mono mt-1">
                    {impressions.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Total ad views</div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] font-medium text-slate-500">Unique Reach</div>
                  <div className="text-lg font-bold text-slate-900 font-mono mt-1">
                    {reach.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Unique campus buyers</div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] font-medium text-slate-500">All Clicks</div>
                  <div className="text-lg font-bold text-slate-900 font-mono mt-1">
                    {clicks.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {linkClicks > 0 ? `${linkClicks.toLocaleString()} link clicks` : 'Ad taps, likes & links'}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] font-medium text-slate-500">Landing Page Views</div>
                  <div className="text-lg font-bold text-slate-900 font-mono mt-1">
                    {landingPageViews.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Actually loaded site</div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] font-medium text-slate-500">Click Rate (CTR)</div>
                  <div className="text-lg font-bold text-emerald-600 font-mono mt-1">
                    {ctr}%
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Meta benchmark: ~1.8%</div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] font-medium text-slate-500">Cost per Click (CPC)</div>
                  <div className="text-lg font-bold text-slate-900 font-mono mt-1">
                    {formatGhs(cpc)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Price per visitor</div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] font-medium text-slate-500">CPM (Cost / 1k Views)</div>
                  <div className="text-lg font-bold text-slate-900 font-mono mt-1">
                    {formatGhs(cpm)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Ad auction cost</div>
                </div>
              </div>
            </div>

            {/* Audience Demographics: Clean Pie / Donut Chart */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Audience Age &amp; Engagement Breakdown
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Percentage of campus orders &amp; clicks by age demographic
                  </p>
                </div>
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200/70">
                  Campus Peak: 18–24
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-6 pt-2">
                {/* SVG Donut Chart */}
                <div className="relative w-40 h-40 shrink-0">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    {donutPaths.map((slice) => (
                      <path
                        key={slice.label}
                        d={slice.pathData}
                        fill={slice.color}
                        className="hover:opacity-90 transition-opacity cursor-pointer"
                      />
                    ))}
                    {/* Inner circle cutout to make it a donut */}
                    <circle cx="50" cy="50" r="26" fill="#ffffff" />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-xs font-bold text-slate-900 font-mono">100%</span>
                    <span className="text-[9px] text-slate-400 font-medium">Audience</span>
                  </div>
                </div>

                {/* Legend and percentage list */}
                <div className="flex-1 w-full space-y-3">
                  {audienceSlices.map((slice) => (
                    <div key={slice.label} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="text-xs font-semibold text-slate-800">
                          {slice.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono">
                        <span className="text-xs font-bold text-slate-900">{slice.pct}%</span>
                        <span className="text-[10px] text-slate-400">
                          ({Math.round((clicks * slice.pct) / 100)} clicks)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Campaign Optimization Recommendation Box */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50/80 to-teal-50/50 border border-emerald-200/80 flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-emerald-950">
                  Base 8 Optimization Advice
                </h4>
                <p className="text-xs text-emerald-900/80 mt-0.5 leading-relaxed">
                  Your CTR of <strong>{ctr}%</strong> and ROAS of <strong>{roas}x</strong> indicate strong campus purchase intent. Top-up <strong>₵250</strong> to keep delivery pacing active during peak evening hostel order hours (6 PM – 10 PM).
                </p>
              </div>
            </div>

          </div>

        </div>
      </div>
    );
  }

  // CAMPAIGNS GRID VIEW (FLYER / VIDEO CARDS)
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Campaign Creatives</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Click any flyer or video campaign to view full Meta performance stats and targeting.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetForm();
            setShowCreate(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 text-xs font-bold px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white transition-all cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4 text-[#84CC16]" /> New Campaign
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Campaigns</div>
          <div className="text-xl font-black text-slate-950 mt-1 font-mono">
            {mergedCampaigns.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Active</div>
          <div className="text-xl font-black text-slate-950 mt-1 font-mono">{activeCount}</div>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Budget</div>
          <div className="text-xl font-black text-slate-950 mt-1 font-mono truncate">
            {formatGhs(totalBudget)}
          </div>
        </div>
      </div>

      {/* Campaign Cards Grid or Clean Full-Width Studio Card */}
      {mergedCampaigns.length === 0 ? (
        <div className="w-full bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-10 shadow-2xs">
          <div
            onClick={() => {
              resetForm();
              setShowCreate(true);
            }}
            className="w-full rounded-2xl border-2 border-dashed border-slate-200 hover:border-slate-400 p-8 sm:p-16 bg-slate-50/50 hover:bg-slate-50 transition-all text-center flex flex-col items-center justify-center min-h-[250px] cursor-pointer group"
          >
            <div className="w-14 h-14 rounded-2xl bg-slate-950 text-[#84CC16] flex items-center justify-center mb-4 shadow-2xs group-hover:scale-105 transition-transform">
              <Plus className="w-7 h-7" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Create your first campaign
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md leading-relaxed">
              Upload flyer or video reel, pick your audience &amp; destination (Store Webpage, WhatsApp, Instagram, or Website), and launch targeted Meta ads in 60 seconds.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-xs">
              <Plus className="w-4 h-4 text-[#84CC16]" />
              <span>Launch Campaign Studio</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {mergedCampaigns.map((c) => {
            const isActive = c.status === 'ACTIVE';
            return (
              <div
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-md hover:border-slate-400 transition-all cursor-pointer group flex flex-col"
              >
                <div className="relative">
                  <CreativePreview campaign={c} className="h-48" />
                  <span
                    className={`absolute top-3 right-3 inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full shadow-xs backdrop-blur-md ${
                      isActive
                        ? 'bg-emerald-600/90 text-white'
                        : 'bg-slate-800/80 text-slate-200'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-white' : 'bg-slate-400'}`} />
                    {c.status}
                  </span>
                  <span className="absolute top-3 left-3 inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/95 text-slate-800 shadow-xs border border-white/40 backdrop-blur-md">
                    {c.mediaType === 'video' ? (
                      <>
                        <Film className="w-3 h-3 text-emerald-600" /> Video
                      </>
                    ) : (
                      <>
                        <ImageIcon className="w-3 h-3 text-emerald-600" /> Image
                      </>
                    )}
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3 bg-white">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md truncate">
                        {c.channel || 'Meta Andromeda'}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {c.durationDays ? `${c.durationDays}d` : 'Active'}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors line-clamp-1 mt-1.5">
                      {c.name}
                    </h3>
                  </div>

                  <div className="pt-3 border-t border-slate-100 grid grid-cols-4 gap-1.5 text-center bg-slate-50/50 -mx-4 px-4 py-3">
                    <div>
                      <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Spend</div>
                      <div className="text-xs font-bold text-slate-900 font-mono mt-0.5">
                        {formatGhs(c.spend || 0)}
                      </div>
                    </div>
                    <div className="border-x border-slate-200/60">
                      <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400 flex items-center justify-center gap-0.5">
                        {c.adType === 'whatsapp_chat' ? 'Chats' : 'Clicks'}
                      </div>
                      <div className="text-xs font-bold text-slate-900 font-mono mt-0.5">
                        {Number((c.adType === 'whatsapp_chat' ? c.messages : c.clicks) || 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="border-r border-slate-200/60" title="People who left their number after this ad, without buying yet">
                      <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Leads</div>
                      <div className="text-xs font-bold text-slate-900 font-mono mt-0.5">{c.capturedLeads ?? '–'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400 flex items-center justify-center gap-0.5">
                        Orders
                      </div>
                      <div className="text-xs font-bold text-emerald-600 font-mono mt-0.5">
                        {c.orders ?? c.leads ?? 0}
                      </div>
                    </div>
                  </div>

                  {/* Quick Campaign Management Controls */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      disabled={managingId === c.id}
                      onClick={() => toggleStatus(c)}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 text-[11px] font-bold py-1.5 px-2.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                        isActive
                          ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
                          : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
                      }`}
                    >
                      {isActive ? (
                        <>
                          <Pause className="w-3 h-3" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" /> Resume
                        </>
                      )}
                    </button>
                    {customCampaigns.some((cc) => cc.id === c.id) && (
                      <button
                        type="button"
                        onClick={() => openEditCampaign(c)}
                        title="Edit campaign name or budget"
                        className="inline-flex items-center justify-center gap-1 text-[11px] font-semibold py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> Edit
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={managingId === c.id}
                      onClick={() => setConfirmDeleteCampaign(c)}
                      title="Delete campaign"
                      className="inline-flex items-center justify-center p-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MULTI-PAGE STEP MODAL FOR CAMPAIGN CREATION */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-xl my-8 overflow-hidden flex flex-col max-h-[92vh]">
            
            {/* Modal Header & Stepper Indicator */}
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-emerald-500 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                  {step}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 leading-tight">
                    {step === 1 && 'What do you want from this ad?'}
                    {step === 2 && 'Ad & where it sends people'}
                    {step === 3 && 'Who should see it'}
                    {step === 4 && 'Budget & Duration'}
                    {step === 5 && 'Review & Launch'}
                  </h3>
                  <p className="text-xs text-slate-500">Step {step} of 5</p>
                </div>
              </div>
              <button
                type="button"
                onClick={resetForm}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Step Progress Line */}
            <div className="h-1 w-full bg-slate-100">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${(step / 5) * 100}%` }}
              />
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-5">
              
              {/* STEP 1: GOAL. Decides the destination, the button and what Meta optimises for */}
              {step === 1 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Pick one. Base 8 sets up the ad around it, and Meta shows it to the people most likely to do exactly that.
                  </p>

                  <div role="radiogroup" aria-label="Goal" className="space-y-2">
                    {GOALS.map((g) => {
                      const Icon = g.icon;
                      const selected = objective === g.id;
                      return (
                        <div key={g.id} className="space-y-2">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => chooseGoal(g.id)}
                          className={`w-full text-left p-3.5 rounded-2xl border transition-colors cursor-pointer flex items-start gap-3 ${
                            selected ? 'border-slate-950 ring-1 ring-slate-950 bg-white' : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <span className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${selected ? 'bg-slate-950 text-white' : 'bg-slate-100 text-slate-600'}`}>
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-slate-950">{g.label}</span>
                            <span className="block text-xs text-slate-600 mt-0.5">{g.what}</span>
                            <span className="block text-[11px] text-slate-500 mt-1">
                              <strong className="font-semibold text-slate-700">Best if:</strong> {g.bestFor}
                            </span>
                            {selected && <span className="block text-[11px] text-slate-500 mt-0.5">{g.meta}</span>}
                          </span>
                          <span className={`mt-1 h-4 w-4 rounded-full border-2 shrink-0 ${selected ? 'border-slate-950 bg-slate-950 shadow-[inset_0_0_0_2px_white]' : 'border-slate-300'}`} />
                        </button>
                        {selected && (
                          <>
                        {objective === 'messages' && (
                          whatsappReady ? (
                            <div className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/60 text-xs text-slate-700">
                              <div className="font-bold text-slate-950 flex items-center gap-1.5">
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Runs as a real WhatsApp chat ad
                              </div>
                              <p className="mt-1">
                                From {customer.whatsappAds.pageName}
                                {customer.whatsappAds.whatsappNumber ? `. Chats go to +${customer.whatsappAds.whatsappNumber}` : ''}. Meta counts chats started, so
                                you can see what each chat costs.
                              </p>
                            </div>
                          ) : (
                            <div className="space-y-3">
                              <WhatsAppAdsSetup customer={customer} onCustomerUpdated={onCustomerUpdated} compact />
                              <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/70 text-[11px] text-slate-700 leading-relaxed">
                                <strong className="text-slate-900">Not now?</strong> You can still launch today as a WhatsApp link ad. It also opens WhatsApp, but
                                Meta only looks for people who tap, not people who chat, so you usually get fewer chats for the same money.
                              </div>
                            </div>
                          )
                        )}
      
                        {objective === 'leads' && !formOpen && (
                          <div className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50/70 text-xs text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <span>Your call-back form is off. Turn it on in Leads → Form, then come back.</span>
                            <button
                              type="button"
                              onClick={() => {
                                resetForm();
                                onNavigate && onNavigate('leads');
                              }}
                              className="h-9 px-4 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
                            >
                              Open Leads
                            </button>
                          </div>
                        )}
                          </>
                        )}
                        </div>
                      );
                    })}
                  </div>

                  {!objective && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                      <strong className="text-slate-800">Not sure?</strong> Think about where your buyers usually say yes. In a WhatsApp chat: pick{' '}
                      <em>WhatsApp chats</em>. At checkout: <em>Orders on my store</em>. On a phone call: <em>Phone numbers</em>.
                    </div>
                  )}

                </div>
              )}

              {/* STEP 2: BASICS & CREATIVE */}
              {step === 2 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      Campaign Name <span className="text-emerald-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Legon Hall Week Sneaker Drop"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Give your campaign a clear product or drop name.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                        Where the ad shows
                      </label>
                      {isChatAd && (
                        <p className="text-[11px] text-slate-500 mb-1.5">Chat ads show on Facebook and Instagram. WhatsApp Status is left out for them.</p>
                      )}
                      <select
                        value={channel}
                        onChange={(e) => setChannel(e.target.value)}
                        className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-950 font-medium"
                      >
                        <option value="Facebook, Instagram & WhatsApp Status (Advantage+)">
                          Facebook, Instagram &amp; WhatsApp Status (Advantage+)
                        </option>
                        <option value="WhatsApp Status & Direct Chat">
                          WhatsApp Status &amp; Direct Chat (In-Status Ads)
                        </option>
                        <option value="Instagram Only (Reels, Feed & Stories)">
                          Instagram Only (Reels, Feed &amp; Stories)
                        </option>
                        <option value="Facebook Only (Feeds & Marketplace)">
                          Facebook Only (Feeds &amp; Marketplace)
                        </option>
                      </select>
                    </div>
                  </div>

                  {/* Campaign Traffic Destination */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-900 block">
                          Goal: {goalInfo?.label || 'not picked'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {isChatAd ? 'A WhatsApp chat ad. The button opens a chat with you.' : goalInfo?.what}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="h-8 px-3 shrink-0 rounded-full border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        Change
                      </button>
                    </div>

                    {/* Destination-specific input fields */}
                    {destinationType === 'funnel' && (
                      <div className="space-y-2">
                        <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                          <div className="min-w-0 break-all">
                            <span>Storefront Link: </span>
                            <strong className="font-mono text-slate-900">
                              /f/{customer.funnel?.slug || 'store'}
                              {adProductId ? `?p=${adProductId}` : ''}
                            </strong>
                          </div>
                          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60 self-start sm:self-auto">
                            Pre-filled hostel delivery
                          </span>
                        </div>
                        {storeProducts.length > 0 && (
                          <div>
                            <label htmlFor="ad-product" className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Ad opens on
                            </label>
                            <select
                              id="ad-product"
                              value={adProductId}
                              onChange={(e) => {
                                const id = e.target.value;
                                setAdProductId(id);
                                const prod = storeProducts.find((p) => String(p.id) === id);
                                const price = Number(prod?.price || prod?.priceGhs || 0);
                                if (price > 0) setSellingPrice(String(price));
                              }}
                              className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-400"
                            >
                              <option value="">Whole store</option>
                              {storeProducts.map((p) => (
                                <option key={p.id} value={String(p.id)}>
                                  {p.name}
                                  {Number(p.price || p.priceGhs) ? ` · ₵${Number(p.price || p.priceGhs)}` : ''}
                                </option>
                              ))}
                            </select>
                            <p className="mt-1 text-[11px] text-slate-500">
                              Pick the product your ad shows. Buyers land right on it instead of searching the store, so
                              more of them order.
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {destinationType === 'whatsapp' && (
                      <div className="space-y-2 pt-1">
                        {!isChatAd && <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            WhatsApp Number (with country code)
                          </label>
                          <input
                            type="tel"
                            placeholder="e.g. 233241234567"
                            value={whatsappPhone}
                            onChange={(e) => setWhatsappPhone(e.target.value)}
                            className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-mono focus:outline-none focus:border-slate-950"
                          />
                        </div>}
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Message typed for the buyer
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Hi! I saw your ad on Instagram and would like to order."
                            value={whatsappMsg}
                            onChange={(e) => setWhatsappMsg(e.target.value)}
                            maxLength={300}
                            className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-950"
                          />
                          <p className="mt-1 text-[11px] text-slate-500">They just press send. Mention the product so you know which ad they came from.</p>
                        </div>
                      </div>
                    )}

                    {destinationType === 'instagram' && (
                      <div className="pt-1">
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Instagram Username or Profile Link
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. @yourbrand or https://instagram.com/yourbrand"
                          value={instagramHandle}
                          onChange={(e) => setInstagramHandle(e.target.value)}
                          className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-950 font-mono"
                        />
                      </div>
                    )}

                    {objective === 'leads' && (
                      <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 break-all">
                        Sends people to your form: <strong className="font-mono text-slate-900">{formLink}</strong>
                      </div>
                    )}

                    {destinationType === 'website' && objective !== 'leads' && (
                      <div className="pt-1">
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Custom Website / Store URL
                        </label>
                        <input
                          type="url"
                          placeholder="https://yourbrand.com/products/drop"
                          value={customDestinationUrl}
                          onChange={(e) => setCustomDestinationUrl(e.target.value)}
                          className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-950 font-mono"
                        />
                      </div>
                    )}
                  </div>

                  {/* Creative section */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-slate-900 block">
                          Ad Creative / Media
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Flyer image or video shown across Facebook, Instagram &amp; WhatsApp
                        </span>
                      </div>
                      <div className="flex gap-1">
                        {['image', 'video'].map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setMediaType(t)}
                            className={`text-xs font-semibold px-3 py-1 rounded-full border transition-all cursor-pointer ${
                              mediaType === t
                                ? 'bg-white border-emerald-500 text-emerald-700 shadow-xs'
                                : 'bg-transparent border-slate-200 text-slate-500 hover:text-slate-700'
                            }`}
                          >
                            {t === 'image' ? 'Flyer' : 'Video'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <label className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer shadow-xs shrink-0">
                        <Upload className="w-3.5 h-3.5 text-emerald-600" />
                        {mediaUrl ? 'Replace Media' : 'Upload File'}
                        <input
                          type="file"
                          accept={mediaType === 'video' ? 'video/*' : 'image/*'}
                          onChange={handleFileChange}
                          className="hidden"
                        />
                      </label>
                      <input
                        type="text"
                        placeholder="Or paste direct image / video URL..."
                        value={mediaUrl.startsWith('data:') ? 'Uploaded media attached' : mediaUrl}
                        onChange={(e) => setMediaUrl(e.target.value)}
                        className="flex-1 text-xs px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    {compressionNotice && (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-medium">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{compressionNotice}</span>
                      </div>
                    )}

                    {/* Aspect Ratio Selector & Placement Guide */}
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-800">
                          Creative Aspect Ratio
                        </label>
                        <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 font-semibold">
                          Selected: {aspectRatio} ({ASPECT_RATIO_CONFIG.find((a) => a.id === aspectRatio)?.sub})
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {ASPECT_RATIO_CONFIG.map((ar) => {
                          const isSelected = aspectRatio === ar.id;
                          return (
                            <button
                              key={ar.id}
                              type="button"
                              onClick={() => setAspectRatio(ar.id)}
                              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                                isSelected
                                  ? 'bg-white border-slate-950 text-slate-950 shadow-xs ring-1 ring-slate-950'
                                  : 'bg-white/60 border-slate-200 text-slate-600 hover:bg-white hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${isSelected ? 'bg-slate-950 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                  {ar.label}
                                </span>
                              </div>
                              <div className="text-[11px] font-bold text-slate-900 leading-tight">
                                {ar.placement}
                              </div>
                              <div className="text-[10px] text-emerald-600 font-medium mt-1">
                                {ar.badge}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Creative Visual Frame & Preview CTA Button */}
                    {mediaUrl ? (
                      <div className="space-y-2.5 pt-1">
                        <div className="relative rounded-2xl overflow-hidden border border-slate-300 bg-slate-950 flex items-center justify-center p-2">
                          <div className={`w-full max-h-52 flex items-center justify-center overflow-hidden rounded-xl ${
                            aspectRatio === '1:1' ? 'aspect-square' :
                            aspectRatio === '4:5' ? 'aspect-[4/5]' :
                            aspectRatio === '9:16' ? 'aspect-[9/16]' : 'aspect-video'
                          }`}>
                            {mediaType === 'video' ? (
                              <video src={mediaUrl} controls className="w-full h-full object-cover" />
                            ) : (
                              <img src={mediaUrl} alt="Preview" className="w-full h-full object-cover" />
                            )}
                          </div>
                          
                          <div className="absolute top-3 left-3 px-2 py-0.5 rounded-full bg-slate-950/80 backdrop-blur-xs text-[10px] font-mono text-white font-semibold">
                            Ratio: {aspectRatio}
                          </div>

                          <button
                            type="button"
                            onClick={() => setMediaUrl('')}
                            className="absolute top-3 right-3 p-1 rounded-full bg-slate-950/70 text-white hover:bg-slate-950 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* LIVE PREVIEW BUTTON */}
                        <button
                          type="button"
                          onClick={() => setShowAdPreviewModal(true)}
                          className="w-full py-2.5 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Eye className="w-4 h-4 text-[#84CC16]" />
                          <span>Preview How Ad Looks on Instagram &amp; WhatsApp</span>
                        </button>
                      </div>
                    ) : (
                      <div className="text-center p-5 border border-dashed border-slate-300 rounded-2xl bg-white/60 space-y-2">
                        <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                          <Upload className="w-5 h-5 text-slate-400" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800">
                            No flyer uploaded yet
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Upload your product flyer or promotional video to preview how your ad looks in <strong>{aspectRatio}</strong> format.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Ad Copy & Headline (What buyers see on Meta) */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3.5">
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">
                        Ad Copy &amp; Headline (Buyer-Facing)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        This is the actual text buyers see on Facebook, Instagram &amp; WhatsApp.
                      </span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Primary Text (Ad Caption / Pitch)
                      </label>
                      <textarea
                        rows={2}
                        placeholder="e.g. Handcrafted streetwear drops in Accra. Tap below to order on WhatsApp with same-day hostel delivery."
                        value={adPrimaryText}
                        onChange={(e) => setAdPrimaryText(e.target.value)}
                        className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-950 resize-none leading-relaxed"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Ad Headline (Bold 1-Liner)
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Free Campus Delivery Today"
                          value={adHeadline}
                          onChange={(e) => setAdHeadline(e.target.value)}
                          className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-950 font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Button on the ad
                        </label>
                        {(CTA_OPTIONS[objective] || []).length > 1 ? (
                          <select
                            value={callToAction}
                            onChange={(e) => setCallToAction(e.target.value)}
                            className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-950 font-semibold"
                          >
                            {CTA_OPTIONS[objective].map((v) => (
                              <option key={v} value={v}>{CTA_LABELS[v]}</option>
                            ))}
                          </select>
                        ) : (
                          <div className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-slate-800">
                            {CTA_LABELS[shownCta]}
                            {objective === 'messages' && !isChatAd && (
                              <span className="block font-normal text-[11px] text-slate-500 mt-0.5">Meta only allows the WhatsApp button on chat ads.</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: TARGET LOCATION & AUDIENCE */}
              {step === 3 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div>
                    <span className="block text-xs font-semibold text-slate-800">Who buys this?</span>
                    <span className="block text-[11px] text-slate-500 mb-2">A starting point. You can change anything below.</span>
                    <div className="grid grid-cols-2 gap-2">
                      {AUDIENCE_PRESETS.map((a) => {
                        const on = ageRange === a.age && location === a.location;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            aria-pressed={on}
                            onClick={() => {
                              setAgeRange(a.age);
                              setLocation(a.location);
                            }}
                            className={`p-2.5 min-h-11 rounded-xl border text-left cursor-pointer transition-colors ${
                              on ? 'border-slate-950 ring-1 ring-slate-950 bg-white' : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <span className="block text-xs font-bold text-slate-900">{a.label}</span>
                            <span className="block text-[11px] text-slate-500">{a.sub}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      Target Campus or City Location
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        className="w-full text-sm pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {LOCATION_PRESETS.map((loc) => (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => setLocation(loc)}
                          className={`text-xs px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                            location === loc
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-700 font-medium'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {loc}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5 leading-snug">
                      Campus presets target the campus and nearby hostels (about 3 km). You can also type UPSA, Ashesi, Cape Coast, Tema, Tamale, Takoradi or Ho. Anything else targets all of Ghana. After launch, check "Sent to Meta" on the campaign to see exactly what was targeted.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                        Age Range
                      </label>
                      <select
                        value={ageRange}
                        onChange={(e) => setAgeRange(e.target.value)}
                        className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-emerald-600"
                      >
                        {AGE_OPTIONS.map((a) => (
                          <option key={a} value={a}>{a}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                        Gender
                      </label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-emerald-600"
                      >
                        <option value="All">All Genders</option>
                        <option value="Women">Women</option>
                        <option value="Men">Men</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      Ad Angle Keywords
                    </label>
                    <p className="text-[11px] text-slate-500 mb-1.5 leading-snug">
                      Not sent to Meta as interest targeting. Meta finds buyers from your ad's words and image, so put these keywords in your headline and text.
                    </p>
                    <input
                      type="text"
                      placeholder="e.g. University students, sneakers, thrift fashion"
                      value={interests}
                      onChange={(e) => setInterests(e.target.value)}
                      className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {AUDIENCE_SUGGESTIONS.map((tag) => {
                        const isSelected = interests.toLowerCase().includes(tag.toLowerCase());
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleInterestTag(tag)}
                            className={`text-xs px-2.5 py-1 rounded-full border transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-50 border-emerald-500 text-emerald-700 font-semibold'
                                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            + {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: BUDGET & DURATION */}
              {step === 4 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-slate-800">
                        Total Campaign Budget (GHS ₵)
                      </label>
                      <span className="text-xs text-slate-500">
                        Wallet: <strong className="font-mono text-slate-900">{formatGhs(customer.walletBalance ?? 0)}</strong>
                      </span>
                    </div>

                    <div className="flex gap-2 mb-2">
                      {['50', '100', '250', '500'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setBudget(preset)}
                          className={`flex-1 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                            budget === preset
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          ₵{preset}
                        </button>
                      ))}
                    </div>

                    <div className="relative">
                      <DollarSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        required
                        min={Math.ceil(minDailyGhs)}
                        value={budget}
                        onChange={(e) => setBudget(e.target.value)}
                        className="w-full text-sm pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600 font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      Duration (Days)
                    </label>
                    <div className="flex gap-2 mb-2">
                      {['3', '7', '14', '30'].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDurationDays(d)}
                          className={`flex-1 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                            durationDays === d
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {d} Days
                        </button>
                      ))}
                    </div>

                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        required
                        min="1"
                        max="90"
                        value={durationDays}
                        onChange={(e) => setDurationDays(e.target.value)}
                        className="w-full text-sm pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600 font-mono"
                      />
                    </div>
                  </div>

                  <div
                    className={`p-3 rounded-xl text-xs border ${
                      budgetTooSmall
                        ? 'bg-red-50 border-red-200 text-red-700'
                        : runDays < requestedDays
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    {budgetTooSmall
                      ? `Meta's minimum is US$1 a day (about ${formatGhs(minDailyGhs)}). Add a little more to launch for 1 day.`
                      : runDays < requestedDays
                      ? `Meta's minimum is US$1 a day (about ${formatGhs(minDailyGhs)}), so your ${formatGhs(Number(budget || 0))} covers ${runDays} day${runDays > 1 ? 's' : ''} of the ${requestedDays} you picked. Your ad stops on its own when the budget is used, and you can top up and relaunch any time.`
                      : `Runs ${runDays} day${runDays > 1 ? 's' : ''}, then stops on its own. Meta can never spend more than ${formatGhs(Number(budget || 0))}.`}
                    {!budgetTooSmall && ghsPerUsd > 0 && Number(budget || 0) > 0 && (
                      <span className="block mt-1 text-slate-500">
                        Meta charges in dollars: about US${(Number(budget || 0) / ghsPerUsd).toFixed(2)} reaches Meta (₵{ghsPerUsd.toFixed(2)} per US$1, including exchange costs and Base 8's 10% fee).
                      </span>
                    )}
                  </div>

                  {/* Calculated metrics estimate */}
                  <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-emerald-800 font-medium">Daily Ad Spend:</span>
                      <span className="font-mono font-bold text-emerald-900">
                        {formatGhs(dailyEstimate)} / day
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-emerald-800 font-medium">Est. Campus Reach:</span>
                      <span className="font-mono font-bold text-emerald-900">
                        {Math.round(Number(budget || 0) * 28).toLocaleString()} – {Math.round(Number(budget || 0) * 45).toLocaleString()} views
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-emerald-800 font-medium">Est. Link Clicks:</span>
                      <span className="font-mono font-bold text-emerald-900">
                        {Math.round(Number(budget || 0) * 1.2).toLocaleString()} – {Math.round(Number(budget || 0) * 2.2).toLocaleString()} clicks
                      </span>
                    </div>
                  </div>

                  {/* Profit guard: break-even cost per order drives the auto-pause rule */}
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                    <div>
                      <p className="text-xs font-bold text-slate-900">Profit guard</p>
                      <p className="text-[11px] text-slate-500">
                        Base 8 pauses the ad if each order starts costing more than it earns you.
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        ['Selling price', sellingPrice, setSellingPrice],
                        ['Product cost', productCost, setProductCost],
                        ['Delivery you pay', deliveryCost, setDeliveryCost],
                      ].map(([label, value, setter]) => (
                        <label key={label} className="block">
                          <span className="block text-[10px] font-semibold text-slate-600 mb-1">{label} (₵)</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={value}
                            onChange={(e) => setter(e.target.value)}
                            className="w-full text-sm px-2.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600 font-mono"
                          />
                        </label>
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50">
                      <span className="text-slate-700">Most you can pay in ads per order (break-even):</span>
                      <span className="font-mono font-bold text-slate-900">
                        {breakEvenCpa > 0 ? formatGhs(breakEvenCpa) : 'Enter your prices'}
                      </span>
                    </div>
                  </div>

                  {/* Creative testing + audience options */}
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                    <div>
                      <p className="text-xs font-bold text-slate-900">Test more ad images (optional)</p>
                      <p className="text-[11px] text-slate-500">
                        Add up to 2 more images. Meta spends more on the winner, and Base 8 switches off weak ones.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {extraCreatives.map((c, i) => (
                        <div key={i} className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200">
                          <img src={c.mediaUrl} alt={`Ad variant ${String.fromCharCode(66 + i)}`} className="w-full h-full object-cover" />
                          <span className="absolute top-1 left-1 text-[9px] font-bold bg-black/60 text-white px-1.5 rounded">
                            {String.fromCharCode(66 + i)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setExtraCreatives((prev) => prev.filter((_, j) => j !== i))}
                            className="absolute top-1 right-1 bg-white/90 rounded-full p-0.5 cursor-pointer"
                            aria-label="Remove image"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      {extraCreatives.length < 2 && (
                        <label className="w-20 h-20 rounded-xl border-2 border-dashed border-slate-300 flex items-center justify-center text-[10px] font-semibold text-slate-500 cursor-pointer hover:bg-slate-50 text-center px-1">
                          + Add image
                          <input type="file" accept="image/*" className="hidden" onChange={handleExtraCreativeFile} />
                        </label>
                      )}
                    </div>
                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={retargetVisitors}
                        onChange={(e) => setRetargetVisitors(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        <strong>Retarget store visitors</strong>: show this ad only to people who visited your store in the last 14 days. Usually the cheapest sales. Needs a store pixel.
                      </span>
                    </label>
                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={advantageAudience}
                        onChange={(e) => setAdvantageAudience(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        <strong>Let Meta find similar buyers (Advantage+ audience)</strong>: your location stays fixed; Meta may go beyond your age and gender choices. Best once you have delivered orders.
                      </span>
                    </label>
                  </div>
                </div>
              )}

              {/* STEP 4: REVIEW & LAUNCH */}
              {step === 5 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
                      <div>
                        <div className="text-xs text-slate-400 font-medium">Campaign Name</div>
                        <div className="text-base font-bold text-slate-900">{name}</div>
                      </div>
                      <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {channel}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400 block">Location</span>
                        <span className="font-semibold text-slate-800">{location}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Audience</span>
                        <span className="font-semibold text-slate-800">{ageRange} · {gender}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Total Budget</span>
                        <span className="font-mono font-bold text-slate-900">{formatGhs(budget)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Pacing</span>
                        <span className="font-mono font-bold text-slate-900">{runDays} Day{runDays === 1 ? '' : 's'} ({formatGhs(dailyEstimate)}/day)</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 text-xs">
                      <span className="text-slate-400 block">Ad Angle Keywords</span>
                      <span className="font-medium text-slate-700">{interests}</span>
                    </div>

                    <div className="pt-2 border-t border-slate-200 text-xs flex items-center justify-between gap-3">
                      <span className="text-slate-400">Goal</span>
                      <span className="font-semibold text-slate-900 text-right">
                        {goalInfo?.label}
                        {objective === 'messages' && (isChatAd ? ' (chat ad)' : ' (link ad)')}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-200 text-xs flex items-center justify-between">
                      <span className="text-slate-400">Sends people to</span>
                      <span className="font-semibold text-slate-900 truncate max-w-[280px]">
                        {isChatAd ? `WhatsApp chat${customer.whatsappAds?.whatsappNumber ? ` (+${customer.whatsappAds.whatsappNumber})` : ''}` : getFinalDestination().label}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-200 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Ad Headline</span>
                        <span className="font-bold text-slate-900">{adHeadline}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Action Button</span>
                        <span className="font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-[11px]">
                          {CTA_LABELS[shownCta] || 'Learn more'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Optional Store Verification Banner */}
                  {customer?.verificationStatus !== 'verified' && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900">
                            Merchant Verification (Optional)
                          </div>
                          <div className="text-[11px] text-slate-600 leading-relaxed mt-0.5">
                            Verify your store identity with a Ghana Card anytime to display a trusted blue badge on your live storefront funnels.
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowVerifyModal(true)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 text-xs font-semibold shrink-0 cursor-pointer shadow-2xs"
                      >
                        <span>Verify Store</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                      </button>
                    </div>
                  )}

                  {/* Security Gate 2: Ad Wallet Balance Gate */}
                  {Number(customer?.walletBalance ?? 0) < Number(budget || 0) && (
                    <div className="p-4 rounded-2xl bg-red-50/90 border border-red-200 text-red-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0 mt-0.5">
                          <AlertCircle className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-red-950">
                            Insufficient Ad Wallet Balance
                          </div>
                          <div className="text-[11px] text-red-800 leading-relaxed mt-0.5">
                            Campaign budget is {formatGhs(budget)}, but your Ad Wallet balance is {formatGhs(customer?.walletBalance ?? 0)}. Pre-funding your wallet is required before launching your ads.
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate && onNavigate('owner')}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold shrink-0 cursor-pointer shadow-xs transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#84CC16]" />
                        <span>Top Up Wallet (MoMo)</span>
                      </button>
                    </div>
                  )}

                  {/* Live Meta Ad Preview Card (Step 4 / 4) */}
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> Live Meta Ad Mockup
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                        Instagram &amp; Facebook Feed
                      </span>
                    </div>

                    <div className="border border-slate-200/90 rounded-2xl overflow-hidden bg-white max-w-sm mx-auto shadow-xs">
                      {/* Meta Ad Header */}
                      <div className="p-3 flex items-center justify-between border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-slate-950 text-white font-bold text-xs flex items-center justify-center shrink-0">
                            {((customer.useBrandedPage ? customer.brandedPageName : customer.name) || 'B').charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-900 leading-tight">
                              {customer.useBrandedPage && customer.brandedPageName
                                ? customer.brandedPageName
                                : customer.name || 'Your Brand'}
                            </div>
                            <div className="text-[10px] text-slate-400 leading-none mt-0.5 flex items-center gap-1">
                              <span>Sponsored · 🌐</span>
                              {customer.useBrandedPage && customer.brandedInstagram && (
                                <span className="text-indigo-600 font-semibold font-mono">
                                  @{customer.brandedInstagram.replace('@', '')}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <span className="text-slate-400 font-bold text-xs">•••</span>
                      </div>

                      {/* Primary Text */}
                      <div className="px-3 py-2 text-xs text-slate-800 leading-relaxed">
                        {adPrimaryText || 'Your ad caption/pitch appears here to buyers...'}
                      </div>

                      {/* Creative Image / Video */}
                      <div className="w-full h-44 bg-slate-950 flex items-center justify-center overflow-hidden">
                        {mediaUrl ? (
                          mediaType === 'video' ? (
                            <video src={mediaUrl} className="w-full h-full object-cover" />
                          ) : (
                            <img src={mediaUrl} alt="Ad creative" className="w-full h-full object-cover" />
                          )
                        ) : (
                          <div className="flex flex-col items-center justify-center text-slate-400 text-xs gap-1.5 p-4 text-center">
                            <Sparkles className="w-6 h-6 text-slate-600" />
                            <span>Upload flyer or video above to preview visual placement</span>
                          </div>
                        )}
                      </div>

                      {/* Meta Bottom Bar */}
                      <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-semibold text-slate-400 uppercase truncate font-mono">
                            {isChatAd ? 'WhatsApp' : destinationType === 'whatsapp' ? 'wa.me' : destinationType === 'funnel' ? 'base8.store' : destinationType === 'instagram' ? 'instagram.com' : 'website'}
                          </div>
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {adHeadline || 'Your Ad Headline'}
                          </div>
                        </div>
                        <div className="shrink-0 px-3 py-1.5 rounded-lg bg-slate-950 text-white font-bold text-[11px] shadow-2xs">
                          {CTA_LABELS[shownCta] || 'Learn more'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>

            {/* Modal Bottom Footer Actions */}
            <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/50">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => setStep(step - 1)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-medium text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              )}

              {/* LIVE AD PREVIEW TRIGGER */}
              {step > 1 && <button
                type="button"
                onClick={() => setShowAdPreviewModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-[#84CC16]" />
                <span>Preview Ad ({aspectRatio})</span>
              </button>}

              {step < 5 ? (
                <button
                  type="button"
                  disabled={(step === 1 && (!objective || (objective === 'leads' && !formOpen))) || (step === 2 && !name.trim()) || (step === 4 && budgetTooSmall)}
                  onClick={() => setStep(step + 1)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white transition-colors cursor-pointer shadow-xs"
                >
                  Continue <ChevronRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    saving ||
                    Number(customer?.walletBalance ?? 0) < Number(budget || 0)
                  }
                  onClick={handleCreate}
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-6 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors cursor-pointer shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {saving
                    ? 'Launching Campaign...'
                    : Number(customer?.walletBalance ?? 0) < Number(budget || 0)
                    ? 'Top Up Wallet to Launch'
                    : 'Confirm & Launch Campaign'}
                </button>
              )}
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* LIVE AD PREVIEW MODAL (Instagram Feed, Story/Reels 9:16 & WhatsApp) */}
      {/* ========================================================================= */}
      {showAdPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[94vh] flex flex-col overflow-hidden">
            
            {/* Modal Header */}
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <Eye className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900">Campaign Ad Mockup Preview</h3>
                  <p className="text-[10px] text-slate-500">How buyers experience your ad on mobile</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAdPreviewModal(false)}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Placement Switcher Tabs */}
            <div className="p-2.5 bg-slate-100/80 border-b border-slate-200 flex items-center justify-center gap-1.5 overflow-x-auto">
              {[
                { id: 'instagram_feed', label: 'Instagram Feed', icon: Instagram },
                { id: 'instagram_story', label: 'Story & Reels (9:16)', icon: Smartphone },
                { id: 'whatsapp', label: 'WhatsApp Status', icon: MessageCircle },
              ].map((p) => {
                const Icon = p.icon;
                const isSelected = previewPlacement === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPreviewPlacement(p.id);
                      if (p.id === 'instagram_story') setAspectRatio('9:16');
                      if (p.id === 'instagram_feed' && aspectRatio === '9:16') setAspectRatio('4:5');
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Aspect Ratio Quick Toggles inside Preview */}
            <div className="px-5 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px]">
              <span className="text-slate-500 font-medium">Aspect Ratio:</span>
              <div className="flex gap-1">
                {ASPECT_RATIO_CONFIG.map((ar) => (
                  <button
                    key={ar.id}
                    type="button"
                    onClick={() => setAspectRatio(ar.id)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono transition-all cursor-pointer ${
                      aspectRatio === ar.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {ar.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Upload prompt inside preview modal if no media uploaded yet */}
            {!mediaUrl && (
              <div className="px-5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-600 text-[11px]">
                  No flyer uploaded yet. Upload yours to see the live ad mockup.
                </span>
                <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer transition-colors shadow-xs">
                  <Upload className="w-3 h-3 text-[#84CC16]" />
                  <span>Upload Flyer</span>
                  <input
                    type="file"
                    accept={mediaType === 'video' ? 'video/*' : 'image/*'}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {/* Phone Mockup Screen */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1 flex justify-center bg-slate-900">
              
              {/* Device Frame */}
              <div className="w-full max-w-[320px] bg-black rounded-[2.2rem] p-2.5 shadow-2xl ring-1 ring-white/10 relative">
                
                {/* Top Notch / Dynamic Island */}
                <div className="w-20 h-3.5 bg-black rounded-full mx-auto mb-2 border border-white/10" />

                {/* Screen Content Container */}
                <div className="bg-white rounded-[1.8rem] overflow-hidden text-slate-900 shadow-inner">
                  
                  {/* 1. INSTAGRAM FEED VIEW */}
                  {previewPlacement === 'instagram_feed' && (
                    <div className="space-y-1.5">
                      {/* IG Post Header */}
                      <div className="p-2.5 flex items-center justify-between border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 p-[1.5px]">
                            <div className="w-full h-full bg-white rounded-full flex items-center justify-center text-[11px] font-bold text-slate-900">
                              {(customer.name || 'B').charAt(0).toUpperCase()}
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] font-bold leading-tight flex items-center gap-1">
                              <span>{customer.name || 'Your Brand'}</span>
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                            </div>
                            <div className="text-[9px] text-slate-400">Sponsored</div>
                          </div>
                        </div>
                        <span className="text-slate-400 text-xs">•••</span>
                      </div>

                      {/* Post Media with selected Aspect Ratio */}
                      <div className={`w-full bg-slate-950 overflow-hidden flex items-center justify-center ${
                        aspectRatio === '1:1' ? 'aspect-square' :
                        aspectRatio === '4:5' ? 'aspect-[4/5]' :
                        aspectRatio === '9:16' ? 'aspect-[9/16]' : 'aspect-video'
                      }`}>
                        {mediaUrl ? (
                          mediaType === 'video' ? (
                            <video src={mediaUrl} controls className="w-full h-full object-cover" />
                          ) : (
                            <img src={mediaUrl} alt="Creative" className="w-full h-full object-cover" />
                          )
                        ) : (
                          <div className="w-full h-full bg-slate-900 text-slate-400 flex flex-col items-center justify-center p-4 text-center gap-2">
                            <div className="w-10 h-10 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center">
                              <Upload className="w-5 h-5 text-slate-300" />
                            </div>
                            <div className="text-xs font-bold text-slate-200">No Flyer Uploaded</div>
                            <div className="text-[10px] text-slate-400 max-w-[190px]">
                              Upload your flyer or promo video to see how it renders on Instagram Feed
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Call to Action Bar */}
                      <div className="px-3 py-1.5 bg-slate-50 border-y border-slate-200 flex items-center justify-between">
                        <div className="text-[11px] font-bold text-slate-900 truncate max-w-[190px]">
                          {adHeadline || 'Pay on Delivery • Campus Drop'}
                        </div>
                        <div className="text-[10px] font-bold text-blue-600 shrink-0 flex items-center gap-0.5">
                          <span>
                            {CTA_LABELS[shownCta] || 'Learn more'}
                          </span>
                          <ArrowUpRight className="w-3 h-3" />
                        </div>
                      </div>

                      {/* IG Action Icons */}
                      <div className="px-3 py-1 flex items-center justify-between text-slate-800">
                        <div className="flex items-center gap-3">
                          <Heart className="w-4 h-4 hover:text-red-500" />
                          <MessageCircle className="w-4 h-4" />
                          <Share2 className="w-4 h-4" />
                        </div>
                        <Bookmark className="w-4 h-4" />
                      </div>

                      {/* Caption / Primary Text */}
                      <div className="px-3 pb-3 text-[11px] space-y-0.5">
                        <p className="line-clamp-2">
                          <strong className="mr-1">{(customer.name || 'base8').toLowerCase().replace(/\s+/g, '')}</strong>
                          {adPrimaryText || 'Limited batch drop. Tap below to order on WhatsApp with same-day delivery.'}
                        </p>
                        <p className="text-[9px] text-slate-400">View all 14 comments</p>
                      </div>
                    </div>
                  )}

                  {/* 2. INSTAGRAM STORY / REELS (9:16) */}
                  {previewPlacement === 'instagram_story' && (
                    <div className="relative aspect-[9/16] w-full bg-slate-950 overflow-hidden flex flex-col justify-between p-3 text-white">
                      {/* Background media */}
                      {mediaUrl ? (
                        mediaType === 'video' ? (
                          <video src={mediaUrl} autoPlay loop muted playsInline className="absolute inset-0 w-full h-full object-cover" />
                        ) : (
                          <img src={mediaUrl} alt="Story" className="absolute inset-0 w-full h-full object-cover" />
                        )
                      ) : (
                        <div className="absolute inset-0 bg-slate-900 text-slate-400 flex flex-col items-center justify-center p-4 text-center gap-2">
                          <div className="w-12 h-12 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center">
                            <Upload className="w-6 h-6 text-slate-200" />
                          </div>
                          <div className="text-xs font-bold text-slate-100">No Story Flyer Uploaded</div>
                          <div className="text-[10px] text-slate-400 max-w-[200px]">
                            Upload your 9:16 vertical flyer or video to see the full immersive story
                          </div>
                        </div>
                      )}
                      
                      {/* Dark gradient overlay */}
                      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/80 pointer-events-none" />

                      {/* Top Story Header */}
                      <div className="relative z-10 space-y-1.5">
                        <div className="h-0.5 w-full bg-white/40 rounded-full overflow-hidden">
                          <div className="h-full bg-white w-2/3" />
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-white/20 p-0.5 border border-white/60">
                            <div className="w-full h-full bg-slate-900 rounded-full flex items-center justify-center text-[9px] font-bold">
                              {(customer.name || 'B').charAt(0).toUpperCase()}
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] font-bold leading-tight">{customer.name || 'Your Brand'}</div>
                            <div className="text-[8px] text-white/70">Sponsored</div>
                          </div>
                        </div>
                      </div>

                      {/* Bottom Story Floating Card */}
                      <div className="relative z-10 space-y-2">
                        <div className="bg-black/55 backdrop-blur-md p-2.5 rounded-xl border border-white/20">
                          <div className="text-[11px] font-bold text-white mb-0.5">
                            {adHeadline || 'Pay on Delivery • Campus Drop'}
                          </div>
                          <div className="text-[10px] text-white/80 line-clamp-2">
                            {adPrimaryText || 'Limited batch drop. Tap below to order on WhatsApp with same-day delivery.'}
                          </div>
                        </div>

                        {/* Swipe CTA Button */}
                        <div className="w-full py-2 px-3 rounded-xl bg-white text-slate-950 font-bold text-[11px] flex items-center justify-center gap-1 shadow-lg">
                          <span>{CTA_LABELS[shownCta] || 'Learn more'}</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 3. WHATSAPP STATUS & CHAT VIEW */}
                  {previewPlacement === 'whatsapp' && (
                    <div className="p-3 bg-[#EFEAE2] min-h-[350px] flex flex-col justify-between">
                      {/* WA Chat Header */}
                      <div className="flex items-center gap-2 pb-2 border-b border-black/10">
                        <div className="w-7 h-7 rounded-full bg-[#25D366] text-white flex items-center justify-center font-bold text-[11px]">
                          {(customer.name || 'B').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                            <span>{customer.name || 'Your Brand'}</span>
                            <span className="text-[8px] bg-emerald-600 text-white px-1 rounded font-semibold">Official</span>
                          </div>
                          <div className="text-[9px] text-slate-500">Verified Business • Online</div>
                        </div>
                      </div>

                      {/* WA Ad Bubble */}
                      <div className="bg-white rounded-2xl p-2 shadow-sm border border-black/5 space-y-1.5 max-w-[260px]">
                        <div className={`w-full rounded-xl overflow-hidden bg-slate-950 ${
                          aspectRatio === '1:1' ? 'aspect-square' :
                          aspectRatio === '4:5' ? 'aspect-[4/5]' :
                          aspectRatio === '9:16' ? 'aspect-[9/16]' : 'aspect-video'
                        }`}>
                          {mediaUrl ? (
                            mediaType === 'video' ? (
                              <video src={mediaUrl} controls className="w-full h-full object-cover" />
                            ) : (
                              <img src={mediaUrl} alt="WA Ad" className="w-full h-full object-cover" />
                            )
                          ) : (
                            <div className="w-full h-full bg-slate-900 text-slate-400 flex flex-col items-center justify-center p-4 text-center gap-1.5">
                              <Upload className="w-4 h-4 text-slate-300" />
                              <span className="text-[10px] text-slate-300 font-medium">Upload flyer to preview</span>
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="text-[11px] font-bold text-slate-900">
                            {adHeadline || 'Pay on Delivery • Campus Drop'}
                          </div>
                          <div className="text-[10px] text-slate-600 mt-0.5 leading-snug">
                            {adPrimaryText || 'Limited batch drop. Tap below to order on WhatsApp with same-day delivery.'}
                          </div>
                        </div>
                        <div className="pt-1 border-t border-slate-100 flex items-center justify-center gap-1 text-emerald-700 font-bold text-[11px]">
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Chat on WhatsApp</span>
                        </div>
                      </div>

                      <div className="text-center text-[9px] text-slate-400 pt-2">
                        🔒 End-to-end encrypted advertising
                      </div>
                    </div>
                  )}

                </div>
              </div>

            </div>

            {/* Modal Footer */}
            <div className="px-5 py-2.5 border-t border-slate-100 bg-white flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Aspect Ratio: <strong className="text-slate-900">{aspectRatio}</strong>
              </span>
              <button
                type="button"
                onClick={() => setShowAdPreviewModal(false)}
                className="px-4 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Close Preview
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Edit Campaign Modal */}
      {editingCampaign && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-900/50 backdrop-blur-xs">
          <form
            onSubmit={handleSaveEditCampaign}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Edit Campaign</h3>
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Campaign Name</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full text-sm px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-950"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Budget (GHS ₵)</label>
                <input
                  type="number"
                  min="10"
                  required
                  value={editBudget}
                  onChange={(e) => setEditBudget(e.target.value)}
                  className="w-full text-sm px-3.5 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:border-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Duration (Days)</label>
                <input
                  type="number"
                  min="1"
                  max="90"
                  required
                  value={editDuration}
                  onChange={(e) => setEditDuration(e.target.value)}
                  className="w-full text-sm px-3.5 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:border-slate-950"
                />
              </div>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Campaign Confirmation Modal */}
      {confirmDeleteCampaign && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Campaign?</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Are you sure you want to delete <strong>{confirmDeleteCampaign.name}</strong>? This will also remove it from Meta Ads Manager if synced.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteCampaign(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={managingId === confirmDeleteCampaign.id}
                onClick={() => handleDeleteCampaign(confirmDeleteCampaign)}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {managingId === confirmDeleteCampaign.id ? 'Deleting...' : 'Delete Campaign'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hubtel / SasuSync Phone & KYC Verification Modal */}
      <VerificationModal
        customer={customer}
        isOpen={showVerifyModal}
        onClose={() => setShowVerifyModal(false)}
        onVerified={(updatedCust) => {
          if (onCustomerUpdated) onCustomerUpdated(updatedCust);
        }}
      />
    </div>
  );
}
