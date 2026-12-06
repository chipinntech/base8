import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Gift,
  Globe,
  Grid,
  Image as ImageIcon,
  Layers,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Palette,
  Phone,
  Plus,
  RefreshCw,
  Ruler,
  Save,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Truck,
  Upload,
  User,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, formatGhs } from '../api';
import { compressImage, formatBytes } from '../utils/imageCompressor';
import LeadCaptureCard from './LeadCaptureCard';

const COLOR_PRESETS = [
  { name: 'Burgundy (Oben Signature)', primary: '#5B0B21', secondary: '#8B1E3F' },
  { name: 'Emerald Prestige', primary: '#059669', secondary: '#0d9488' },
  { name: 'Indigo Atelier', primary: '#4f46e5', secondary: '#7c3aed' },
  { name: 'Obsidian Black', primary: '#18181b', secondary: '#3f3f46' },
  { name: 'Cobalt Royal', primary: '#2563eb', secondary: '#0284c7' },
  { name: 'Velvet Plum', primary: '#701a75', secondary: '#a21caf' },
];

const DEFAULT_COLORS = [
  { name: 'Burgundy', hex: '#5B0B21' },
  { name: 'Midnight Black', hex: '#18181B' },
  { name: 'Forest Green', hex: '#064E3B' },
  { name: 'Heather Grey', hex: '#E2E8F0' },
  { name: 'Navy Blue', hex: '#0F172A' },
];

const DEFAULT_SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL'];
const DEFAULT_FITS = ['Modern Fit', 'Oversized', 'Relaxed'];

const DEFAULT_DELIVERY_AREAS = [
  'Accra Metro — Doorstep Delivery (East Legon, Osu, Cantonments, Airport)',
  'Accra Suburbs — Spintex, Tema, Madina, Adenta, Dansoman, Kasoa',
  'Kumasi Metro — Doorstep Delivery (Ahodwo, Asokwa, KNUST, Bantama)',
  'University Campus Hostels (Legon, KNUST, UCC, UPSA, ATU)',
  'Takoradi & Western Region Courier Drop',
  'Cape Coast & Central Region Courier Drop',
  'Sunyani / Tamale / Nationwide Courier (VIP / FedEx / Pax)',
  'Custom Doorstep Address (Enter at Checkout)',
];

const SAMPLE_IMAGES = [
  {
    label: 'Vintage Oversized Hoodie',
    url: 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=600&q=80',
    category: 'Hoodies',
  },
  {
    label: 'Accra Heritage Boxy Tee',
    url: 'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=600&q=80',
    category: 'Tees',
  },
  {
    label: 'Minimalist Canvas Tote',
    url: 'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=600&q=80',
    category: 'Accessories',
  },
  {
    label: 'Mocha Suede Low Sneakers',
    url: 'https://images.unsplash.com/photo-1552374196-1ab2a1c593e8?auto=format&fit=crop&w=600&q=80',
    category: 'Footwear',
  },
  {
    label: 'Midnight Atelier Cap',
    url: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=600&q=80',
    category: 'Headwear',
  },
];

export default function StorefrontView({
  customer,
  onCustomerUpdated,
  initialTab = 'webpage',
  standaloneSection = false,
}) {
  const [activeTab, setActiveTab] = useState(initialTab); // 'webpage' | 'products' | 'orders' | 'leads'
  const [settingsSubTab, setSettingsSubTab] = useState('brand'); // 'brand' | 'hero' | 'delivery'

  useEffect(() => {
    setActiveTab(initialTab);
    if (initialTab === 'orders' && customer?.id) {
      apiFetch(`/api/customers/${customer.id}`)
        .then((fresh) => {
          if (fresh?.funnel?.ordersList) setOrders(fresh.funnel.ordersList);
        })
        .catch(() => {});
    }
  }, [initialTab, customer?.id]);

  // Webpage Brand & Identity Settings (Boutique & Express Templates)
  const [template, setTemplate] = useState('boutique'); // 'boutique' | 'express'
  const [expressOfferLabel, setExpressOfferLabel] = useState("Today's Dispatch Batch");
  const [expressCountdownMode, setExpressCountdownMode] = useState('daily'); // 'daily' | 'custom'
  const [expressOfferEndsAt, setExpressOfferEndsAt] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoCompressing, setLogoCompressing] = useState(false);
  const [logoCompressNotice, setLogoCompressNotice] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#5B0B21');
  const [secondaryColor, setSecondaryColor] = useState('#8B1E3F');
  const [storeName, setStoreName] = useState('');
  const [tagline, setTagline] = useState('');
  const [headline, setHeadline] = useState('');
  const [subheadline, setSubheadline] = useState('');
  const [offerBadge, setOfferBadge] = useState('');
  const [locationBanner, setLocationBanner] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [hostelsList, setHostelsList] = useState(DEFAULT_DELIVERY_AREAS);
  const [newHostelInput, setNewHostelInput] = useState('');

  // Products
  const [products, setProducts] = useState([]);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const [prodName, setProdName] = useState('');
  const [prodPrice, setProdPrice] = useState('280');
  const [prodCategory, setProdCategory] = useState('Hoodies');
  const [prodBadge, setProdBadge] = useState('Best Seller');
  const [prodImage, setProdImage] = useState(SAMPLE_IMAGES[0].url);
  const [prodInStock, setProdInStock] = useState(true);
  const [prodDescription, setProdDescription] = useState('Heavyweight custom cut & sew with hand-finished detailing.');
  const [prodSizes, setProdSizes] = useState(['S', 'M', 'L', 'XL', 'XXL']);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [prodCompressing, setProdCompressing] = useState(false);
  const [prodCompressNotice, setProdCompressNotice] = useState('');

  // Interactive Simulator Overlay States (Mirrors oben Storefront UX)
  const [simSelectedProduct, setSimSelectedProduct] = useState(null);
  const [simSelectedColor, setSimSelectedColor] = useState('Burgundy');
  const [simSelectedSize, setSimSelectedSize] = useState('L');
  const [simSelectedFit, setSimSelectedFit] = useState('Modern Fit');
  const [simQty, setSimQty] = useState(1);
  const [simSpecsNote, setSimSpecsNote] = useState('');
  const [simBag, setSimBag] = useState([]);
  const [simShowCheckout, setSimShowCheckout] = useState(false);
  const [simShowTrack, setSimShowTrack] = useState(false);
  const [simSearchTerm, setSimSearchTerm] = useState('');
  const [simToast, setSimToast] = useState(null);

  // Orders
  const [orders, setOrders] = useState([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [showAddOrder, setShowAddOrder] = useState(false);
  const [newOrderCustomer, setNewOrderCustomer] = useState('');
  const [newOrderPhone, setNewOrderPhone] = useState('');
  const [newOrderLocation, setNewOrderLocation] = useState('East Legon, Accra');
  const [newOrderItems, setNewOrderItems] = useState('');
  const [newOrderAmount, setNewOrderAmount] = useState('250');
  const [simPlacingOrder, setSimPlacingOrder] = useState(false);

  // Notifications & Links
  const [savingSettings, setSavingSettings] = useState(false);
  const [saveToast, setSaveToast] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [simCountdown, setSimCountdown] = useState('03:42:18');

  useEffect(() => {
    const computeSimCountdown = () => {
      const now = new Date();
      let target = null;
      if (expressCountdownMode === 'custom' && expressOfferEndsAt) {
        const parsed = new Date(expressOfferEndsAt);
        if (!Number.isNaN(parsed.getTime())) target = parsed;
      }
      if (!target) {
        target = new Date(now);
        if (now.getHours() < 16) target.setHours(16, 0, 0, 0);
        else if (now.getHours() < 22) target.setHours(22, 0, 0, 0);
        else {
          target.setDate(target.getDate() + 1);
          target.setHours(16, 0, 0, 0);
        }
      }
      const diff = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
      if (diff === 0 && expressCountdownMode === 'custom') return 'Offer Ended';
      const days = Math.floor(diff / 86400);
      const hrs = String(Math.floor((diff % 86400) / 3600)).padStart(2, '0');
      const mins = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
      const secs = String(diff % 60).padStart(2, '0');
      return days > 0 ? `${days}d : ${hrs}h : ${mins}m : ${secs}s` : `${hrs}h : ${mins}m : ${secs}s`;
    };
    setSimCountdown(computeSimCountdown());
    const t = setInterval(() => setSimCountdown(computeSimCountdown()), 1000);
    return () => clearInterval(t);
  }, [expressCountdownMode, expressOfferEndsAt]);

  useEffect(() => {
    if (!customer) return;
    const f = customer.funnel || {};
    setTemplate(f.template === 'express' ? 'express' : 'boutique');
    setExpressOfferLabel(f.expressOfferLabel || "Today's Dispatch Batch");
    setExpressCountdownMode(f.expressCountdownMode === 'custom' ? 'custom' : 'daily');
    setExpressOfferEndsAt(f.expressOfferEndsAt || '');
    setLogoUrl(f.logoUrl || '');
    setPrimaryColor(f.primaryColor || '#5B0B21');
    setSecondaryColor(f.secondaryColor || '#8B1E3F');
    setStoreName(f.storeName || customer.name || 'Kente & Co. Boutique');
    setTagline(f.tagline || 'Fine Wear · Nationwide Delivery Atelier');
    setHeadline(f.headline || 'Handwoven Accra Streetwear — Pay on Delivery or MoMo');
    setSubheadline(
      f.subheadline ||
        'Same-day doorstep drop across Accra & Kumasi, swift nationwide courier across all regions.'
    );
    setOfferBadge(f.offerBadge || '✨ OFFICIAL BOUTIQUE DROP');
    setLocationBanner(f.locationBanner || '🚚 Same-Day Accra & Kumasi · Nationwide Courier');
    setWhatsappNumber(customer.whatsappNumber || '233240000001');

    if (Array.isArray(f.defaultHostels) && f.defaultHostels.length > 0) {
      setHostelsList(f.defaultHostels);
    } else {
      setHostelsList(DEFAULT_DELIVERY_AREAS);
    }

    setProducts(Array.isArray(f.products) ? f.products : []);
    setOrders(Array.isArray(f.ordersList) ? f.ordersList : []);
    // Only re-hydrate form inputs when switching stores (customer.id), so background auto-saves never overwrite active edits
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer?.id]);

  const brandGradient = `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`;
  const publicSlug = customer?.funnel?.slug || customer?.id || 'demo';
  const publicUrl = `/f/${publicSlug}`;

  const copyStoreLink = () => {
    const fullUrl = `${window.location.origin}${publicUrl}`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // Save Settings to Backend
  async function handleSaveSettings(e) {
    if (e) e.preventDefault();
    setSavingSettings(true);
    setSaveToast('');
    try {
      const updated = await apiFetch(`/api/customers/${customer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          whatsappNumber,
          funnel: {
            ...customer.funnel,
            template,
            expressOfferLabel,
            expressCountdownMode,
            expressOfferEndsAt,
            logoUrl,
            primaryColor,
            secondaryColor,
            storeName,
            tagline,
            headline,
            subheadline,
            offerBadge,
            locationBanner,
            defaultHostels: hostelsList,
            products,
            ordersList: orders,
          },
        }),
      });
      onCustomerUpdated(updated);
      setSaveToast(`Saved! Live boutique published on /f/${publicSlug}`);
      setTimeout(() => setSaveToast(''), 3000);
    } catch (err) {
      alert(`Error saving: ${err.message}`);
    } finally {
      setSavingSettings(false);
    }
  }

  // Centralized background auto-sync to backend
  const persistFunnelChanges = async (partial) => {
    try {
      const mergedFunnel = {
        ...customer.funnel,
        template,
        expressOfferLabel,
        expressCountdownMode,
        expressOfferEndsAt,
        logoUrl,
        primaryColor,
        secondaryColor,
        storeName,
        tagline,
        headline,
        subheadline,
        offerBadge,
        locationBanner,
        defaultHostels: hostelsList,
        products,
        ordersList: orders,
        ...partial,
      };
      const updated = await apiFetch(`/api/customers/${customer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          whatsappNumber,
          funnel: mergedFunnel,
        }),
      });
      if (onCustomerUpdated) onCustomerUpdated(updated);
      return updated;
    } catch (err) {
      console.error('Failed to sync changes to backend:', err);
    }
  };

  // Reload real orders from server anytime
  const handleRefreshOrders = async () => {
    try {
      const fresh = await apiFetch(`/api/customers/${customer.id}`);
      if (fresh) {
        if (Array.isArray(fresh.funnel?.ordersList)) {
          setOrders(fresh.funnel.ordersList);
        }
        if (onCustomerUpdated) onCustomerUpdated(fresh);
        setSaveToast('Live orders refreshed');
        setTimeout(() => setSaveToast(''), 2000);
      }
    } catch (err) {
      console.error('Error refreshing orders:', err);
    }
  };

  // Product Actions
  const handleOpenAddProduct = () => {
    setEditingProductId(null);
    setProdName('');
    setProdPrice('250');
    setProdCategory('Apparel');
    setProdBadge('New Arrival');
    setProdImage(SAMPLE_IMAGES[0].url);
    setProdInStock(true);
    setProdDescription('Premium boutique piece crafted with quality materials.');
    setProdSizes(['S', 'M', 'L', 'XL']);
    setProdCompressNotice('');
    setShowAddProduct(true);
  };

  const handleOpenEditProduct = (p) => {
    setEditingProductId(p.id);
    setProdName(p.name);
    setProdPrice(String(p.priceGhs));
    setProdCategory(p.category || 'Apparel');
    setProdBadge(p.badge || '');
    setProdImage(p.image || SAMPLE_IMAGES[0].url);
    setProdInStock(p.inStock !== false);
    setProdDescription(p.description || '');
    setProdSizes(Array.isArray(p.sizes) ? p.sizes : ['S', 'M', 'L', 'XL']);
    setProdCompressNotice('');
    setShowAddProduct(true);
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoCompressing(true);
    setLogoCompressNotice('Compressing logo...');
    try {
      const result = await compressImage(file, { maxWidth: 400, maxHeight: 400, quality: 0.85 });
      setLogoUrl(result.dataUrl);
      setLogoCompressNotice(
        `Optimized: ${formatBytes(result.originalSize)} → ${formatBytes(result.compressedSize)} (${result.reductionRatio} smaller)`
      );
      persistFunnelChanges({ logoUrl: result.dataUrl });
    } catch (err) {
      console.warn('Logo compression error, using raw file:', err);
      const reader = new FileReader();
      reader.onload = () => {
        setLogoUrl(reader.result);
        persistFunnelChanges({ logoUrl: reader.result });
      };
      reader.readAsDataURL(file);
    } finally {
      setLogoCompressing(false);
    }
  };

  const handleRemoveLogo = () => {
    setLogoUrl('');
    setLogoCompressNotice('');
    persistFunnelChanges({ logoUrl: '' });
  };

  const handleProductImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProdCompressing(true);
    setProdCompressNotice('Compressing photo...');
    try {
      const result = await compressImage(file, { maxWidth: 1200, maxHeight: 1200, quality: 0.82 });
      setProdImage(result.dataUrl);
      setProdCompressNotice(`Optimized: ${formatBytes(result.originalSize)} → ${formatBytes(result.compressedSize)} (${result.reductionRatio} smaller)`);
    } catch (err) {
      console.warn('Image compression error, using raw file:', err);
      const reader = new FileReader();
      reader.onload = () => setProdImage(reader.result);
      reader.readAsDataURL(file);
    } finally {
      setProdCompressing(false);
    }
  };

  const handleSaveProductForm = async (e) => {
    e.preventDefault();
    if (!prodName.trim()) return;

    let updatedProducts;
    if (editingProductId) {
      updatedProducts = products.map((p) =>
        p.id === editingProductId
          ? {
              ...p,
              name: prodName.trim(),
              priceGhs: Number(prodPrice) || 0,
              category: prodCategory,
              badge: prodBadge.trim(),
              image: prodImage,
              inStock: prodInStock,
              description: prodDescription.trim(),
              sizes: prodSizes,
            }
          : p
      );
    } else {
      const newProd = {
        id: `prod-${Date.now()}`,
        name: prodName.trim(),
        priceGhs: Number(prodPrice) || 0,
        category: prodCategory,
        badge: prodBadge.trim(),
        image: prodImage,
        inStock: prodInStock,
        description: prodDescription.trim(),
        sizes: prodSizes,
        colors: DEFAULT_COLORS.slice(0, 3),
      };
      updatedProducts = [newProd, ...products];
    }
    setProducts(updatedProducts);
    setShowAddProduct(false);
    setEditingProductId(null);
    await persistFunnelChanges({ products: updatedProducts });
    setSaveToast('Product published to live storefront!');
    setTimeout(() => setSaveToast(''), 3000);
  };

  const handleToggleStock = async (prodId, current) => {
    const updated = products.map((p) => (p.id === prodId ? { ...p, inStock: !current } : p));
    setProducts(updated);
    await persistFunnelChanges({ products: updated });
  };

  const handleDeleteProduct = async (prodId) => {
    if (confirm('Are you sure you want to delete this boutique item?')) {
      const updated = products.filter((p) => p.id !== prodId);
      setProducts(updated);
      await persistFunnelChanges({ products: updated });
      setSaveToast('Item removed from boutique');
      setTimeout(() => setSaveToast(''), 2500);
    }
  };

  // Hostels Actions
  const handleAddHostel = async (e) => {
    e.preventDefault();
    if (!newHostelInput.trim()) return;
    if (!hostelsList.includes(newHostelInput.trim())) {
      const updated = [...hostelsList, newHostelInput.trim()];
      setHostelsList(updated);
      await persistFunnelChanges({ defaultHostels: updated });
    }
    setNewHostelInput('');
  };

  const handleRemoveHostel = async (hostel) => {
    const updated = hostelsList.filter((h) => h !== hostel);
    setHostelsList(updated);
    await persistFunnelChanges({ defaultHostels: updated });
  };

  // Orders Actions
  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    const updated = orders.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o));
    setOrders(updated);
    await persistFunnelChanges({ ordersList: updated });
  };

  const handleCreateManualOrder = async (e) => {
    e.preventDefault();
    if (!newOrderCustomer || !newOrderPhone) return;
    const newOrd = {
      id: `ord-${Date.now()}`,
      orderCode: `B8-${Math.floor(1000 + Math.random() * 9000)}`,
      customerName: newOrderCustomer.trim(),
      customerPhone: newOrderPhone.trim(),
      location: newOrderLocation.trim(),
      items: newOrderItems.trim() || 'Store Item',
      amountGhs: Number(newOrderAmount) || 0,
      paymentMethod: 'Pay on Room Delivery',
      status: 'Pending Confirmation',
      createdAt: new Date().toISOString(),
    };
    const updated = [newOrd, ...orders];
    setOrders(updated);
    setShowAddOrder(false);
    setNewOrderCustomer('');
    setNewOrderPhone('');
    setNewOrderItems('');
    await persistFunnelChanges({ ordersList: updated });
    setSaveToast('Manual order logged & synced!');
    setTimeout(() => setSaveToast(''), 3000);
  };

  // Simulator helper: Place Order & WhatsApp
  const handleSimPlaceOrder = async () => {
    if (simBag.length === 0) return;
    setSimPlacingOrder(true);
    try {
      const orderPayload = {
        customerName: 'Phone Simulator Customer',
        customerPhone: whatsappNumber || '233240000000',
        location: hostelsList[0] || 'Accra Delivery',
        paymentMethod: 'Ghana MoMo / Pay on Delivery',
        items: simBag.map((i) => ({
          product_name: i.name,
          color: i.color,
          size: i.size,
          quantity: i.quantity,
          unit_price: i.price,
          line_total: i.price * i.quantity,
        })),
        priceGhs: simTotalBagAmount,
      };

      const res = await apiFetch(`/api/funnels/${publicSlug}/order`, {
        method: 'POST',
        body: JSON.stringify(orderPayload),
      });

      if (res.order) {
        setOrders((prev) => [res.order, ...prev]);
        setSimBag([]);
        setSimShowCheckout(false);
        setSimToast(`Order ${res.order.orderCode} placed! Check Orders tab.`);
        setTimeout(() => setSimToast(null), 3500);

        // Also refresh customer to sync orders count and sales
        const refreshed = await apiFetch(`/api/customers/${customer.id}`);
        if (refreshed && onCustomerUpdated) {
          onCustomerUpdated(refreshed);
        }

        // Open WhatsApp link
        const waText = `Hi ${storeName}, I want to order from the boutique:\n` +
          orderPayload.items.map((i) => `• ${i.product_name} (${i.color}, ${i.size}) x${i.quantity}`).join('\n') +
          `\nTotal: GHS ${simTotalBagAmount}\nOrder Code: ${res.order.orderCode}`;
        window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(waText)}`, '_blank');
      }
    } catch (err) {
      alert(`Could not place order: ${err.message}`);
    } finally {
      setSimPlacingOrder(false);
    }
  };

  // Simulator helper: Add to Bag
  const handleSimAddToBag = () => {
    if (!simSelectedProduct) return;
    const item = {
      cartKey: `${simSelectedProduct.id}-${simSelectedColor}-${simSelectedSize}-${simSelectedFit}`,
      productId: simSelectedProduct.id,
      name: simSelectedProduct.name,
      priceGhs: simSelectedProduct.priceGhs,
      image: simSelectedProduct.image,
      color: simSelectedColor,
      size: simSelectedSize,
      fit: simSelectedFit,
      quantity: simQty,
      specsNote: simSpecsNote,
      lineTotal: simSelectedProduct.priceGhs * simQty,
    };

    setSimBag((prev) => {
      const idx = prev.findIndex((i) => i.cartKey === item.cartKey);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx].quantity += simQty;
        copy[idx].lineTotal = copy[idx].quantity * copy[idx].priceGhs;
        return copy;
      }
      return [...prev, item];
    });

    setSimSelectedProduct(null);
    setSimToast(`Added ${item.name} (${item.size}) to Shopping Bag`);
    setTimeout(() => setSimToast(null), 2500);
  };

  const simTotalBagAmount = simBag.reduce((s, i) => s + i.lineTotal, 0);
  const simTotalBagQty = simBag.reduce((s, i) => s + i.quantity, 0);

  // Category filter
  const categories = ['all', ...new Set(products.map((p) => p.category).filter(Boolean))];
  const filteredProducts = products.filter((p) => {
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    return true;
  });

  const simFilteredProducts = products.filter((p) => {
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    if (simSearchTerm.trim() && !p.name.toLowerCase().includes(simSearchTerm.toLowerCase())) {
      return false;
    }
    return true;
  });

  const totalRevenue = orders.reduce((s, o) => s + Number(o.amountGhs || 0), 0);

  return (
    <div className="space-y-4">
      {/* ========================================================================= */}
      {/* TOP COMMAND BAR */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Left: Main Tabs (Products & Orders together, OR Webpage & Lead Capture) */}
        {standaloneSection ? (
          <div className="grid grid-cols-2 sm:flex w-full sm:w-auto items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold rounded-md transition-all cursor-pointer ${
                activeTab === 'products'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span><span className="sm:hidden">Products</span><span className="hidden sm:inline">Products &amp; Catalogue</span></span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-slate-200 text-slate-700">
                {products.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('orders');
                handleRefreshOrders();
              }}
              className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold rounded-md transition-all cursor-pointer ${
                activeTab === 'orders'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span><span className="sm:hidden">Orders</span><span className="hidden sm:inline">Live Orders</span></span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-emerald-100 text-emerald-800">
                {orders.length}
              </span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:flex w-full sm:w-auto items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('webpage')}
              className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold rounded-md transition-all cursor-pointer ${
                activeTab === 'webpage'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span><span className="sm:hidden">Store</span><span className="hidden sm:inline">Storefront &amp; Studio</span></span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('leads')}
              className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold rounded-md transition-all cursor-pointer ${
                activeTab === 'leads'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
              }`}
            >
              <Gift className="w-3.5 h-3.5" />
              <span><span className="sm:hidden">Leads</span><span className="hidden sm:inline">Lead Capture</span></span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                customer?.leadCapture?.enabled
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-200 text-slate-600'
              }`}>
                {customer?.leadCapture?.enabled ? 'On' : 'Off'}
              </span>
            </button>
          </div>
        )}

        {/* Right: Quick Actions */}
        <div className="flex items-center gap-2">
          {activeTab === 'products' && (
            <button
              type="button"
              onClick={handleOpenAddProduct}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Product</span>
            </button>
          )}

          {activeTab === 'orders' && (
            <button
              type="button"
              onClick={() => setShowAddOrder(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Manual Order</span>
            </button>
          )}

          <div className="hidden sm:flex items-center gap-1 text-[11px] text-slate-500 bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200 font-mono">
            <span>/f/{publicSlug}</span>
          </div>

          <button
            type="button"
            onClick={copyStoreLink}
            title="Copy Public Link"
            className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
            <span className="hidden md:inline">{copiedLink ? 'Copied' : 'Copy'}</span>
          </button>

          <a
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
          >
            <span>Open Live Store</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {saveToast && (
        <div className="py-2.5 px-4 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold rounded-xl flex items-center justify-between shadow-xs">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {saveToast}
          </span>
          <a href={publicUrl} target="_blank" rel="noreferrer" className="underline font-bold text-emerald-700 text-xs">
            Preview Now →
          </a>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: WEBPAGE & STOREFRONT STUDIO */}
      {/* ========================================================================= */}
      {activeTab === 'webpage' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Interactive Boutique Phone Simulator */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-[370px]">
              <div className="flex items-center justify-between mb-2 px-1 text-[11px] text-slate-500 font-medium">
                <span className="flex items-center gap-1.5 text-slate-900 font-bold">
                  <Smartphone className="w-3.5 h-3.5 text-[#5B0B21]" />
                  Boutique Live Simulator
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  Interactive Mobile Store
                </span>
              </div>

              {/* iPhone Mockup Bezel */}
              <div className="relative mx-auto rounded-[42px] border-[9px] border-slate-950 bg-slate-950 shadow-2xl p-0.5 overflow-hidden ring-1 ring-slate-800">
                {/* Dynamic Island */}
                <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-24 h-4.5 bg-black rounded-full z-40 flex items-center justify-end px-2">
                  <div className="w-2 h-2 rounded-full bg-slate-900 ring-1 ring-slate-800" />
                </div>

                {/* Inner Screen Display (Ivory #F8F6F4 aesthetic matching oben) */}
                <div className="relative w-full h-[680px] bg-[#F8F6F4] overflow-y-auto rounded-[34px] text-stone-900 select-none text-left scrollbar-thin scroll-smooth font-sans">
                  {/* Status Bar */}
                  <div className="sticky top-0 z-30 bg-[#F8F6F4]/90 backdrop-blur-md px-6 pt-3 pb-1.5 flex items-center justify-between text-[10px] font-semibold text-stone-700">
                    <span>9:41</span>
                    <div className="flex items-center gap-1 text-[9px]">
                      <span>5G</span>
                      <div className="w-3.5 h-1.5 border border-stone-700 rounded-[2px] p-[1px] flex items-center">
                        <div className="w-full h-full bg-stone-800 rounded-[1px]" />
                      </div>
                    </div>
                  </div>

                  {/* Boutique Header */}
                  <header className="sticky top-[27px] z-20 bg-white/95 backdrop-blur-md border-b border-stone-200/80 px-3.5 py-2.5 flex items-center justify-between shadow-2xs">
                    <div className="flex items-center gap-2">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={storeName}
                          className="w-7 h-7 rounded-lg object-cover border border-stone-200 shadow-xs shrink-0 bg-white"
                        />
                      ) : (
                        <div
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-white font-black text-xs shadow-xs shrink-0"
                          style={{ background: brandGradient }}
                        >
                          {storeName.charAt(0) || 'B'}
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="text-xs font-black tracking-tight text-stone-900 block truncate leading-none">
                          {storeName}
                        </span>
                        <span className="text-[9px] font-medium text-stone-500 tracking-wider uppercase block mt-0.5">
                          {tagline}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSimShowTrack(!simShowTrack)}
                        className="text-[9px] font-bold px-2 py-1 rounded-md border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 cursor-pointer"
                      >
                        Track
                      </button>
                      <button
                        type="button"
                        onClick={() => setSimShowCheckout(true)}
                        className="relative p-1.5 rounded-lg bg-stone-900 text-white cursor-pointer hover:bg-stone-800"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        {simTotalBagQty > 0 && (
                          <span
                            className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center text-white shadow-xs"
                            style={{ backgroundColor: primaryColor }}
                          >
                            {simTotalBagQty}
                          </span>
                        )}
                      </button>
                    </div>
                  </header>

                  {/* Notification Toast */}
                  {simToast && (
                    <div className="sticky top-16 z-30 mx-3 my-2 px-3 py-1.5 rounded-lg bg-stone-900 text-white text-[10px] font-medium flex items-center gap-1.5 shadow-lg animate-fade-in">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span className="truncate">{simToast}</span>
                    </div>
                  )}

                  {template === 'express' ? (
                    <div className="p-3 space-y-3">
                      {/* Express Batch Countdown Bar */}
                      <div
                        className="rounded-2xl px-3.5 py-2.5 text-white text-center shadow-sm space-y-1"
                        style={{ background: brandGradient }}
                      >
                        <div className="text-[9px] font-semibold tracking-wide text-white/85 uppercase">
                          {expressOfferLabel || "Today's Dispatch Batch"} · Offer ends in
                        </div>
                        <div className="inline-block bg-black/25 backdrop-blur-xs px-3 py-1 rounded-lg font-mono text-[11px] font-bold text-white tracking-wider">
                          {simCountdown}
                        </div>
                      </div>

                      {/* Express Featured Product Card */}
                      {(() => {
                        const featured = products[0] || {
                          name: headline || 'Signature Streetwear Drop',
                          priceGhs: 250,
                          imageUrl: SAMPLE_IMAGES[0].url,
                          sizes: ['M', 'L', 'XL'],
                        };
                        return (
                          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm">
                            <div className="aspect-[4/3] bg-stone-100 relative overflow-hidden">
                              <img
                                src={featured.imageUrl || SAMPLE_IMAGES[0].url}
                                alt={featured.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="p-3 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="text-xs font-extrabold text-stone-900 leading-tight">
                                  {featured.name}
                                </h4>
                                <span className="text-sm font-black text-stone-900 shrink-0">
                                  {formatGhs(featured.priceGhs)}
                                </span>
                              </div>

                              <div className="flex flex-wrap gap-1">
                                {(featured.sizes || ['M', 'L', 'XL']).slice(0, 5).map((sz, i) => (
                                  <span
                                    key={sz}
                                    className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${
                                      i === 0
                                        ? 'bg-stone-900 text-white border-stone-900'
                                        : 'bg-stone-50 text-stone-600 border-stone-200'
                                    }`}
                                  >
                                    {sz}
                                  </span>
                                ))}
                              </div>

                              <div className="space-y-1.5 pt-1 border-t border-stone-100">
                                <label className="block text-[9px] font-bold text-stone-700">
                                  Enter Your Phone Number to Order
                                </label>
                                <div className="w-full px-2.5 py-2 rounded-xl border border-stone-300 bg-stone-50 text-[10px] text-stone-400 font-mono">
                                  024 123 4567
                                </div>
                                <div
                                  className="w-full py-2 rounded-xl text-center text-[10px] font-extrabold text-white shadow-sm"
                                  style={{ background: brandGradient }}
                                >
                                  Claim Offer &amp; Order Now →
                                </div>
                                <p className="text-[8px] text-center text-stone-400">
                                  We&apos;ll message you on WhatsApp in ~5 mins to confirm delivery.
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <>
                  {/* Compact Luxury Boutique Hero Card */}
                  <div className="p-3">
                    <div
                      className="relative overflow-hidden rounded-2xl p-3.5 text-white shadow-md space-y-2.5"
                      style={{ background: brandGradient }}
                    >
                      {/* Ambient background glow */}
                      <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-white/10 blur-xl pointer-events-none" />

                      <div className="flex items-center justify-between gap-2">
                        {offerBadge && (
                          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2 py-0.5 text-[8px] font-bold tracking-wider text-white uppercase backdrop-blur-xs">
                            <Sparkles className="w-2.5 h-2.5 text-[#FCA572]" />
                            <span>{offerBadge}</span>
                          </div>
                        )}
                        <span className="text-[8px] font-semibold text-white/80 bg-black/20 px-2 py-0.5 rounded-full">
                          Doorstep &amp; Nationwide
                        </span>
                      </div>

                      <div>
                        <h1 className="text-xs font-black tracking-tight text-white leading-snug">
                          {headline || storeName}
                        </h1>
                        <p className="mt-0.5 text-[9px] text-white/85 leading-relaxed line-clamp-2">
                          {subheadline || 'Swift doorstep delivery across Accra, Kumasi & nationwide. Order on WhatsApp with MoMo or Cash.'}
                        </p>
                      </div>

                      {/* Badges Row */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[8px] font-semibold text-white/90">
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2 py-0.5">
                          <MapPin className="w-2.5 h-2.5 text-[#FCA572]" />
                          <span className="truncate max-w-[160px]">{locationBanner || 'Accra, Kumasi & Nationwide Delivery'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5">
                          <ShieldCheck className="w-2.5 h-2.5 text-emerald-300" />
                          <span>MoMo &amp; Cash</span>
                        </span>
                      </div>

                      {/* Micro 3-Step Value Ribbon (Wide Delivery Specs) */}
                      <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-white/15 text-[8px]">
                        <div className="rounded-lg bg-white/10 px-1.5 py-1 text-center backdrop-blur-xs">
                          <span className="font-mono font-bold text-[#FCA572] block leading-none">01</span>
                          <span className="font-bold text-white block mt-0.5 truncate">Pick Item</span>
                        </div>
                        <div className="rounded-lg bg-white/10 px-1.5 py-1 text-center backdrop-blur-xs">
                          <span className="font-mono font-bold text-[#FCA572] block leading-none">02</span>
                          <span className="font-bold text-white block mt-0.5 truncate">Your Specs</span>
                        </div>
                        <div className="rounded-lg bg-white/10 px-1.5 py-1 text-center backdrop-blur-xs">
                          <span className="font-mono font-bold text-[#FCA572] block leading-none">03</span>
                          <span className="font-bold text-white block mt-0.5 truncate">Fast Drop</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Filter & Live Search Bar */}
                  <div className="px-3.5 py-2 space-y-2">
                    <div className="relative">
                      <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
                      <input
                        type="text"
                        placeholder="Search drops, hoodies, tees..."
                        value={simSearchTerm}
                        onChange={(e) => setSimSearchTerm(e.target.value)}
                        className="w-full pl-7 pr-3 py-1.5 bg-white border border-stone-200 rounded-lg text-[10px] text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-400"
                      />
                    </div>

                    {/* Category Scroll Pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className={`text-[9px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider shrink-0 transition-all cursor-pointer ${
                            categoryFilter === cat
                              ? 'bg-stone-900 text-white shadow-xs'
                              : 'bg-white text-stone-600 border border-stone-200'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Boutique Product Cards Grid */}
                  <div className="px-3.5 py-2 grid grid-cols-2 gap-2.5 pb-20">
                    {simFilteredProducts.length === 0 ? (
                      <div className="col-span-2 py-8 px-4 text-center rounded-2xl border border-dashed border-stone-200 bg-stone-50/70 my-2">
                        <ShoppingBag className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                        <p className="text-xs font-bold text-stone-800">No Products in Boutique Yet</p>
                        <p className="text-[10px] text-stone-500 mt-0.5">
                          Click &ldquo;Catalogue&rdquo; above to add your first real item.
                        </p>
                      </div>
                    ) : (
                      simFilteredProducts.map((p) => (
                      <div
                        key={p.id}
                        className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between"
                      >
                        <div>
                          <div className="relative aspect-[4/3] bg-stone-100 overflow-hidden group">
                            <img
                              src={p.image || SAMPLE_IMAGES[0].url}
                              alt={p.name}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                            {p.badge && (
                              <span
                                className="absolute top-1.5 left-1.5 text-[8px] font-bold px-1.5 py-0.5 rounded text-white shadow-xs uppercase tracking-wider"
                                style={{ backgroundColor: primaryColor }}
                              >
                                {p.badge}
                              </span>
                            )}
                            <span
                              className={`absolute top-1.5 right-1.5 text-[7px] font-bold px-1 py-0.5 rounded ${
                                p.inStock ? 'bg-emerald-600 text-white' : 'bg-stone-500 text-white'
                              }`}
                            >
                              {p.inStock ? 'In Stock' : 'Sold Out'}
                            </span>
                          </div>

                          <div className="p-2 space-y-1">
                            <span className="text-[8px] font-bold text-stone-400 uppercase tracking-wider block">
                              {p.category}
                            </span>
                            <h4 className="text-[10px] font-bold text-stone-900 leading-tight line-clamp-1">
                              {p.name}
                            </h4>
                            <p className="text-xs font-black text-stone-900 font-mono">
                              {formatGhs(p.priceGhs)}
                            </p>

                            {/* Color Dots */}
                            {Array.isArray(p.colors) && p.colors.length > 0 && (
                              <div className="flex items-center gap-1 pt-0.5">
                                {p.colors.map((c) => (
                                  <span
                                    key={c.name}
                                    title={c.name}
                                    className="w-2.5 h-2.5 rounded-full border border-stone-300 shadow-2xs shrink-0"
                                    style={{ backgroundColor: c.hex }}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Card CTA */}
                        <div className="p-2 pt-0">
                          <button
                            type="button"
                            onClick={() => {
                              setSimSelectedProduct(p);
                              setSimSelectedColor(p.colors?.[0]?.name || 'Burgundy');
                              setSimSelectedSize(p.sizes?.[0] || 'L');
                              setSimSelectedFit('Modern Fit');
                              setSimQty(1);
                            }}
                            className="w-full py-1.5 px-2 rounded-lg text-[9px] font-bold text-white transition-all shadow-xs flex items-center justify-center gap-1 cursor-pointer"
                            style={{ background: brandGradient }}
                          >
                            <span>Customize &amp; Order</span>
                            <ArrowRight className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      </div>
                    )))}
                  </div>
                    </>
                  )}

                  {/* Simulator Interactive Product Customizer Modal Overlay (oben ProductModal style) */}
                  {simSelectedProduct && (
                    <div className="absolute inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-end">
                      <div className="w-full bg-white rounded-t-[28px] p-4 max-h-[90%] overflow-y-auto space-y-3 shadow-2xl animate-slide-up border-t border-stone-200">
                        <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                          <div className="min-w-0">
                            <span className="text-[8px] font-bold text-stone-400 uppercase tracking-wider block">
                              {simSelectedProduct.category}
                            </span>
                            <h3 className="text-xs font-black text-stone-900 truncate">
                              {simSelectedProduct.name}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSimSelectedProduct(null)}
                            className="p-1 rounded-full bg-stone-100 text-stone-500 hover:text-stone-900 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-3">
                          <img
                            src={simSelectedProduct.image}
                            alt=""
                            className="w-14 h-14 rounded-xl object-cover border border-stone-200 shrink-0"
                          />
                          <div>
                            <span className="text-sm font-black text-stone-950 font-mono">
                              {formatGhs(simSelectedProduct.priceGhs)}
                            </span>
                            <p className="text-[9px] text-stone-500 line-clamp-2 mt-0.5">
                              {simSelectedProduct.description || 'Premium atelier fabrication.'}
                            </p>
                          </div>
                        </div>

                        {/* Color Selector */}
                        <div>
                          <label className="text-[9px] font-bold text-stone-700 uppercase tracking-wider block mb-1">
                            Color: <span className="text-stone-950 font-semibold">{simSelectedColor}</span>
                          </label>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {(simSelectedProduct.colors || DEFAULT_COLORS).map((c) => (
                              <button
                                key={c.name}
                                type="button"
                                onClick={() => setSimSelectedColor(c.name)}
                                className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[8px] font-semibold transition-all cursor-pointer ${
                                  simSelectedColor === c.name
                                    ? 'border-stone-950 bg-stone-50 ring-1 ring-stone-950'
                                    : 'border-stone-200'
                                }`}
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-stone-300"
                                  style={{ backgroundColor: c.hex }}
                                />
                                <span>{c.name}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Size Selector */}
                        <div>
                          <label className="text-[9px] font-bold text-stone-700 uppercase tracking-wider block mb-1">
                            Size: <span className="text-stone-950 font-semibold">{simSelectedSize}</span>
                          </label>
                          <div className="grid grid-cols-5 gap-1">
                            {(simSelectedProduct.sizes || DEFAULT_SIZES).map((sz) => (
                              <button
                                key={sz}
                                type="button"
                                onClick={() => setSimSelectedSize(sz)}
                                className={`py-1 rounded-lg border text-[9px] font-bold transition-all cursor-pointer ${
                                  simSelectedSize === sz
                                    ? 'bg-stone-900 text-white border-stone-900 shadow-2xs'
                                    : 'border-stone-200 bg-white text-stone-800'
                                }`}
                              >
                                {sz}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Fit Picker */}
                        <div>
                          <label className="text-[9px] font-bold text-stone-700 uppercase tracking-wider block mb-1">
                            Fit Silhouette
                          </label>
                          <div className="grid grid-cols-3 gap-1">
                            {DEFAULT_FITS.map((fit) => (
                              <button
                                key={fit}
                                type="button"
                                onClick={() => setSimSelectedFit(fit)}
                                className={`py-1 text-[8px] font-bold rounded-lg border transition-all cursor-pointer ${
                                  simSelectedFit === fit
                                    ? 'border-[#5B0B21] bg-[#5B0B21]/10 text-[#5B0B21]'
                                    : 'border-stone-200 text-stone-600'
                                }`}
                              >
                                {fit}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Qty & Add to Bag */}
                        <div className="flex items-center gap-2 pt-1 border-t border-stone-100">
                          <div className="flex items-center border border-stone-200 rounded-lg overflow-hidden shrink-0">
                            <button
                              type="button"
                              onClick={() => setSimQty(Math.max(1, simQty - 1))}
                              className="px-2 py-1 text-stone-600 hover:bg-stone-100 text-xs font-bold"
                            >
                              -
                            </button>
                            <span className="px-2.5 py-1 text-xs font-bold font-mono">
                              {simQty}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSimQty(simQty + 1)}
                              className="px-2 py-1 text-stone-600 hover:bg-stone-100 text-xs font-bold"
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={handleSimAddToBag}
                            className="flex-1 py-2 px-3 rounded-xl text-white font-bold text-[10px] tracking-wide shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                            style={{ background: brandGradient }}
                          >
                            <ShoppingBag className="w-3 h-3" />
                            <span>Add to Bag • {formatGhs(simSelectedProduct.priceGhs * simQty)}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Simulator Checkout Drawer Overlay */}
                  {simShowCheckout && (
                    <div className="absolute inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-end">
                      <div className="w-full bg-white rounded-t-[28px] p-4 max-h-[92%] overflow-y-auto space-y-3 shadow-2xl animate-slide-up border-t border-stone-200">
                        <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                          <div className="flex items-center gap-1.5">
                            <ShoppingBag className="w-3.5 h-3.5 text-[#5B0B21]" />
                            <h3 className="text-xs font-black text-stone-900">
                              Shopping Bag ({simTotalBagQty} items)
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSimShowCheckout(false)}
                            className="p-1 rounded-full bg-stone-100 text-stone-500 hover:text-stone-900 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {simBag.length === 0 ? (
                          <div className="py-8 text-center text-stone-400 space-y-2">
                            <ShoppingBag className="w-8 h-8 mx-auto opacity-30" />
                            <p className="text-[11px] font-medium">Your shopping bag is empty</p>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {simBag.map((item, idx) => (
                              <div
                                key={item.cartKey}
                                className="flex items-center justify-between gap-2 p-2 rounded-xl bg-stone-50 border border-stone-200/70 text-[9px]"
                              >
                                <div className="min-w-0">
                                  <span className="font-bold text-stone-900 block truncate">
                                    {item.name}
                                  </span>
                                  <span className="text-stone-500 block">
                                    {item.color} · Size {item.size} · {item.fit} x {item.quantity}
                                  </span>
                                </div>
                                <div className="text-right shrink-0">
                                  <span className="font-bold font-mono text-stone-950">
                                    {formatGhs(item.lineTotal)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSimBag((prev) => prev.filter((_, i) => i !== idx))
                                    }
                                    className="block text-red-500 font-semibold text-[8px] hover:underline mt-0.5 ml-auto"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            ))}

                            <div className="pt-2 border-t border-stone-100 space-y-1">
                              <div className="flex justify-between text-[10px]">
                                <span className="text-stone-500">Subtotal</span>
                                <span className="font-bold font-mono">{formatGhs(simTotalBagAmount)}</span>
                              </div>
                              <div className="flex justify-between text-[10px]">
                                <span className="text-stone-500">Campus Delivery</span>
                                <span className="font-bold text-emerald-600">FREE</span>
                              </div>
                              <div className="flex justify-between text-xs font-black pt-1 border-t border-stone-100">
                                <span>Total Payable</span>
                                <span className="font-mono text-[#5B0B21]">
                                  {formatGhs(simTotalBagAmount)}
                                </span>
                              </div>
                            </div>

                            <div className="pt-2">
                              <button
                                type="button"
                                onClick={handleSimPlaceOrder}
                                disabled={simPlacingOrder}
                                className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs tracking-wide shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>{simPlacingOrder ? 'Logging Order...' : 'Order on WhatsApp (1-Tap)'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Simulator Sticky Bottom Bar when Bag has items */}
                  {simTotalBagQty > 0 && !simShowCheckout && !simSelectedProduct && (
                    <div className="sticky bottom-2 z-20 px-3">
                      <button
                        type="button"
                        onClick={() => setSimShowCheckout(true)}
                        className="w-full py-2.5 px-4 rounded-2xl bg-stone-900 text-white shadow-xl flex items-center justify-between text-xs font-bold cursor-pointer hover:bg-stone-800"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center text-white"
                            style={{ backgroundColor: primaryColor }}
                          >
                            {simTotalBagQty}
                          </span>
                          <span>View Bag</span>
                        </div>
                        <span className="font-mono font-black">{formatGhs(simTotalBagAmount)}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Boutique Settings & Customization Studio */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
            {/* Studio Navigation Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 bg-slate-50/70">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSettingsSubTab('brand')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    settingsSubTab === 'brand'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  1. Brand &amp; Colors
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsSubTab('hero')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    settingsSubTab === 'hero'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  2. Hero &amp; Value Props
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsSubTab('delivery')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    settingsSubTab === 'delivery'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  3. Delivery &amp; WhatsApp
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveSettings}
                disabled={savingSettings}
                className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingSettings ? 'Publishing...' : 'Save & Publish'}</span>
              </button>
            </div>

            <div className="p-5">
              {/* SUB-TAB 1: BRAND & COLORS */}
              {settingsSubTab === 'brand' && (
                <div className="space-y-3">
                  {/* Storefront Template Selector */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-800">
                        Storefront Template
                      </label>
                      <span className="text-[10px] font-semibold text-slate-500">
                        {template === 'express' ? 'Express Phone Order Active' : 'Boutique Storefront Active'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTemplate('boutique');
                          persistFunnelChanges({ template: 'boutique' });
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          template === 'boutique'
                            ? 'border-slate-900 bg-[#F5F5F7] ring-1 ring-slate-900 shadow-xs'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-xs font-bold tracking-tight text-slate-900">
                            Boutique Storefront
                          </span>
                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                            template === 'boutique' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {template === 'boutique' ? 'Selected' : 'Multi-Item'}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 leading-snug">
                          Full catalog, shopping bag &amp; checkout for 3+ items.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTemplate('express');
                          persistFunnelChanges({ template: 'express' });
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          template === 'express'
                            ? 'border-slate-900 bg-[#F5F5F7] ring-1 ring-slate-900 shadow-xs'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-xs font-bold tracking-tight text-slate-900 flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-slate-700" />
                            Express Phone Order
                          </span>
                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                            template === 'express' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                          }`}>
                            {template === 'express' ? 'Selected' : 'High-Convert'}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 leading-snug">
                          Countdown + 1-field phone capture &amp; instant seller SMS.
                        </p>
                      </button>
                    </div>

                    {template === 'express' && (
                      <div className="p-3 rounded-xl bg-[#F5F5F7] border border-slate-200/90 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                              Batch / Offer Label
                            </label>
                            <input
                              type="text"
                              value={expressOfferLabel}
                              onChange={(e) => setExpressOfferLabel(e.target.value)}
                              placeholder="Today's Dispatch Batch"
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                              Countdown Mode
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setExpressCountdownMode('daily');
                                  persistFunnelChanges({ expressCountdownMode: 'daily' });
                                }}
                                className={`px-2 py-1.5 rounded-lg text-[10px] font-semibold border text-center transition cursor-pointer ${
                                  expressCountdownMode === 'daily'
                                    ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                Daily Cutoff
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  let nextDate = expressOfferEndsAt;
                                  if (!nextDate) {
                                    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
                                    nextDate = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
                                      .toISOString()
                                      .slice(0, 16);
                                    setExpressOfferEndsAt(nextDate);
                                  }
                                  setExpressCountdownMode('custom');
                                  persistFunnelChanges({
                                    expressCountdownMode: 'custom',
                                    expressOfferEndsAt: nextDate,
                                  });
                                }}
                                className={`px-2 py-1.5 rounded-lg text-[10px] font-semibold border text-center transition cursor-pointer ${
                                  expressCountdownMode === 'custom'
                                    ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                Custom Date
                              </button>
                            </div>
                          </div>
                        </div>

                        {expressCountdownMode === 'custom' && (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-0.5">
                            <input
                              type="datetime-local"
                              value={expressOfferEndsAt}
                              onChange={(e) => {
                                const val = e.target.value;
                                setExpressOfferEndsAt(val);
                                persistFunnelChanges({
                                  expressCountdownMode: 'custom',
                                  expressOfferEndsAt: val,
                                });
                              }}
                              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                            />
                            <div className="flex items-center gap-1 shrink-0">
                              {[
                                { label: '+24h', hours: 24 },
                                { label: '+3d', hours: 72 },
                                { label: '+7d', hours: 168 },
                              ].map((preset) => (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() => {
                                    const d = new Date(Date.now() + preset.hours * 60 * 60 * 1000);
                                    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
                                      .toISOString()
                                      .slice(0, 16);
                                    setExpressOfferEndsAt(local);
                                    persistFunnelChanges({
                                      expressCountdownMode: 'custom',
                                      expressOfferEndsAt: local,
                                    });
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[10px] font-semibold text-slate-700 hover:border-slate-400 hover:text-slate-900 transition cursor-pointer"
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Store Logo Upload & Compression (Compact Row) */}
                  <div className="p-2.5 rounded-xl bg-[#F5F5F7] border border-slate-200/90 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt="Store logo preview"
                          className="w-9 h-9 rounded-lg object-cover border border-slate-200 bg-white shadow-2xs shrink-0"
                        />
                      ) : (
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-white font-bold text-sm shadow-xs shrink-0"
                          style={{ background: brandGradient }}
                        >
                          {storeName.charAt(0) || 'B'}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 leading-tight">Store Logo</div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {logoCompressNotice || 'Auto-compressed for fast mobile loading'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {logoUrl && (
                        <button
                          type="button"
                          onClick={handleRemoveLogo}
                          className="text-[10px] font-semibold text-slate-500 hover:text-red-600 transition cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-[11px] font-semibold text-slate-800 shadow-2xs cursor-pointer transition">
                        <Upload className="w-3 h-3 text-slate-600" />
                        <span>{logoCompressing ? 'Compressing...' : logoUrl ? 'Change' : 'Upload Logo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload}
                          disabled={logoCompressing}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Brand Presets */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Curated Brand Palettes
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {COLOR_PRESETS.map((preset) => (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => {
                            setPrimaryColor(preset.primary);
                            setSecondaryColor(preset.secondary);
                          }}
                          className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                            primaryColor === preset.primary
                              ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900 shadow-2xs'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div
                            className="w-5 h-5 rounded-full shrink-0 shadow-xs border border-white"
                            style={{
                              background: `linear-gradient(135deg, ${preset.primary}, ${preset.secondary})`,
                            }}
                          />
                          <div className="min-w-0">
                            <span className="text-[11px] font-bold text-slate-900 block truncate">
                              {preset.name}
                            </span>
                            <span className="text-[9px] text-slate-500 font-mono">
                              {preset.primary}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Custom Hex Inputs */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Primary Accent (Buttons &amp; Badges)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={primaryColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                          className="w-8 h-8 rounded-lg border border-slate-200 p-0.5 cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={primaryColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                          className="w-full text-xs font-mono px-2.5 py-1.5 rounded-lg border border-slate-200 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Secondary Gradient Accent
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={secondaryColor}
                          onChange={(e) => setSecondaryColor(e.target.value)}
                          className="w-8 h-8 rounded-lg border border-slate-200 p-0.5 cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={secondaryColor}
                          onChange={(e) => setSecondaryColor(e.target.value)}
                          className="w-full text-xs font-mono px-2.5 py-1.5 rounded-lg border border-slate-200 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Store Name & Tagline */}
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Store Name
                      </label>
                      <input
                        type="text"
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        placeholder="e.g. Kente & Co. Apparel"
                        className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Tagline / Sub-Brand
                      </label>
                      <input
                        type="text"
                        value={tagline}
                        onChange={(e) => setTagline(e.target.value)}
                        placeholder="e.g. Fine Wear · Campus Drop Atelier"
                        className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="pt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setSettingsSubTab('hero')}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 hover:text-emerald-700 cursor-pointer"
                    >
                      <span>Next: Hero &amp; Value Props</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* SUB-TAB 2: HERO & COPY */}
              {settingsSubTab === 'hero' && (
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Offer Pill / Badge Text
                    </label>
                    <input
                      type="text"
                      value={offerBadge}
                      onChange={(e) => setOfferBadge(e.target.value)}
                      placeholder="✨ LUXURY CAMPUS ATELIER"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Main Boutique Headline
                    </label>
                    <input
                      type="text"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder="Handwoven Accra Streetwear — Pay on Delivery or MoMo"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 font-semibold focus:border-slate-900 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Subheadline / Value Pitch
                    </label>
                    <textarea
                      rows={2}
                      value={subheadline}
                      onChange={(e) => setSubheadline(e.target.value)}
                      placeholder="Same-day hostel drop across Legon, KNUST & UCC. Reserve your custom fit in 60 seconds."
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Campus Delivery Banner Pill
                    </label>
                    <input
                      type="text"
                      value={locationBanner}
                      onChange={(e) => setLocationBanner(e.target.value)}
                      placeholder="🚚 Legon · KNUST · UCC Express Drop"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none"
                    />
                  </div>

                  <div className="pt-3 flex justify-between items-center border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSettingsSubTab('brand')}
                      className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      ← Back to Brand &amp; Colors
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettingsSubTab('delivery')}
                      className="inline-flex items-center gap-1 text-xs font-bold text-slate-900 hover:text-emerald-700 cursor-pointer"
                    >
                      <span>Next: Delivery &amp; WhatsApp</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* SUB-TAB 3: DELIVERY & WHATSAPP */}
              {settingsSubTab === 'delivery' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Merchant WhatsApp Number (For 1-Tap Orders)
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-600">
                        <Phone className="w-3.5 h-3.5 text-emerald-600" />
                        <span>GH</span>
                      </div>
                      <input
                        type="text"
                        value={whatsappNumber}
                        onChange={(e) => setWhatsappNumber(e.target.value)}
                        placeholder="233240000001"
                        className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 font-mono focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 block mt-1">
                      Include country code (e.g. 233). Incoming customer orders dispatch directly to this line with variant details pre-filled.
                    </span>
                  </div>

                  {/* Configured Delivery Areas & Courier Routes */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Configured Delivery Areas &amp; Cities ({hostelsList.length})
                      </label>
                      <span className="text-[10px] text-slate-400">Doorstep, campuses &amp; courier</span>
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-1.5 p-2.5 bg-slate-50 rounded-xl border border-slate-200/80">
                      {hostelsList.map((h) => (
                        <div
                          key={h}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-200/70 text-xs shadow-2xs"
                        >
                          <span className="font-medium text-slate-800 truncate">{h}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveHostel(h)}
                            className="text-slate-400 hover:text-red-500 cursor-pointer p-0.5"
                            title="Remove area"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <form onSubmit={handleAddHostel} className="flex items-center gap-2 mt-2">
                      <input
                        type="text"
                        placeholder="Add delivery town, area, campus or courier stop..."
                        value={newHostelInput}
                        onChange={(e) => setNewHostelInput(e.target.value)}
                        className="flex-1 text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        Add Area
                      </button>
                    </form>
                  </div>

                  <div className="pt-3 flex justify-between items-center border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSettingsSubTab('hero')}
                      className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      ← Back to Hero
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveSettings}
                      disabled={savingSettings}
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingSettings ? 'Publishing...' : 'Save & Publish Store'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: PRODUCTS CATALOGUE STUDIO */}
      {/* ========================================================================= */}
      {activeTab === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`text-xs px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer shrink-0 ${
                    categoryFilter === cat
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {cat === 'all' ? `All Items (${products.length})` : cat}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleOpenAddProduct}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Boutique Item</span>
            </button>
          </div>

          {/* Luxury Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto text-slate-400">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">Your Boutique Catalogue is Empty</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Add your first real product with pricing, photos, and sizes. It will immediately be available on your live boutique site.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenAddProduct}
                className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Your First Product</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs hover:border-slate-300 hover:shadow-sm transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                      <img
                        src={p.image || SAMPLE_IMAGES[0].url}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                      {p.badge && (
                        <span
                          className="absolute top-2 left-2 text-[9px] font-bold px-2 py-0.5 rounded text-white shadow-xs uppercase tracking-wider"
                          style={{ backgroundColor: primaryColor }}
                        >
                          {p.badge}
                        </span>
                      )}
                      <span
                        className={`absolute top-2 right-2 text-[9px] font-bold px-2 py-0.5 rounded ${
                          p.inStock ? 'bg-emerald-600 text-white' : 'bg-red-500 text-white'
                        }`}
                      >
                        {p.inStock ? 'In Stock' : 'Sold Out'}
                      </span>
                    </div>

                    <div className="p-3.5 space-y-1.5">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        {p.category}
                      </span>
                      <h3 className="text-xs font-bold text-slate-900 leading-snug line-clamp-1">
                        {p.name}
                      </h3>
                      <p className="text-sm font-black text-slate-900 font-mono">
                        {formatGhs(p.priceGhs)}
                      </p>

                      {/* Sizes preview */}
                      {Array.isArray(p.sizes) && (
                        <div className="flex items-center gap-1 pt-1 flex-wrap">
                          {p.sizes.map((sz) => (
                            <span
                              key={sz}
                              className="text-[9px] px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-bold"
                            >
                              {sz}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-3.5 py-2.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleStock(p.id, p.inStock)}
                        className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        {p.inStock ? 'Mark Out' : 'Mark In'}
                      </button>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() => handleOpenEditProduct(p)}
                        className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(p.id)}
                      className="text-slate-400 hover:text-red-600 cursor-pointer p-1"
                      title="Delete item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add / Edit Product Modal */}
          {showAddProduct && (
            <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-950/50 backdrop-blur-xs">
              <form
                onSubmit={handleSaveProductForm}
                className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-5 space-y-3.5 max-h-[90vh] overflow-y-auto"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="text-sm font-bold text-slate-900">
                    {editingProductId ? 'Edit Boutique Item' : 'Add New Boutique Item'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddProduct(false)}
                    className="p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Product Title
                  </label>
                  <input
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="e.g. Vintage Oversized Hoodie"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Price (GHS ₵)
                    </label>
                    <input
                      type="number"
                      required
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 font-mono focus:border-slate-900 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                    <select
                      value={prodCategory}
                      onChange={(e) => setProdCategory(e.target.value)}
                      className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
                    >
                      <option value="Hoodies">Hoodies</option>
                      <option value="Tees">Tees</option>
                      <option value="Footwear">Footwear</option>
                      <option value="Accessories">Accessories</option>
                      <option value="Headwear">Headwear</option>
                      <option value="Bottoms">Bottoms</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Badge Text
                    </label>
                    <input
                      type="text"
                      value={prodBadge}
                      onChange={(e) => setProdBadge(e.target.value)}
                      placeholder="e.g. Best Seller, Limited Drop"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Stock Status
                    </label>
                    <select
                      value={prodInStock ? 'yes' : 'no'}
                      onChange={(e) => setProdInStock(e.target.value === 'yes')}
                      className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
                    >
                      <option value="yes">In Stock (Available)</option>
                      <option value="no">Sold Out</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={prodDescription}
                    onChange={(e) => setProdDescription(e.target.value)}
                    placeholder="Short summary of fabric, specs and fit..."
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:border-slate-900 focus:outline-none resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Product Photo (Auto-Compressed)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <label className="inline-flex items-center justify-center gap-1.5 text-xs font-bold px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 cursor-pointer shadow-xs shrink-0 transition-colors">
                      <Upload className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{prodCompressing ? 'Compressing...' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleProductImageUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={prodImage.startsWith('data:') ? 'Custom compressed photo attached' : prodImage}
                      onChange={(e) => setProdImage(e.target.value)}
                      placeholder="Or paste direct image URL (https://...)"
                      className="flex-1 text-xs px-3 py-2 rounded-xl border border-slate-200 font-mono text-[11px] focus:border-slate-900 focus:outline-none"
                    />
                  </div>

                  {prodCompressNotice && (
                    <div className="mt-2 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-medium">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>{prodCompressNotice}</span>
                    </div>
                  )}

                  {/* Thumbnail Preview */}
                  {prodImage && (
                    <div className="mt-2.5 flex items-center gap-3 p-2 bg-slate-50 rounded-xl border border-slate-200/80">
                      <img src={prodImage} alt="Preview" className="w-12 h-12 rounded-lg object-cover bg-slate-200 shrink-0" />
                      <div className="min-w-0 text-[11px]">
                        <span className="font-bold text-slate-900 block truncate">Selected Photo</span>
                        <span className="text-slate-500 text-[10px]">Optimized for fast mobile loading</span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2 overflow-x-auto pt-2 pb-1">
                    {SAMPLE_IMAGES.map((img) => (
                      <button
                        key={img.label}
                        type="button"
                        onClick={() => {
                          setProdImage(img.url);
                          if (!prodName) setProdName(img.label);
                          setProdCategory(img.category);
                        }}
                        className={`p-1 rounded-lg border text-left shrink-0 transition-all cursor-pointer ${
                          prodImage === img.url
                            ? 'border-slate-900 ring-2 ring-slate-900/10'
                            : 'border-slate-200'
                        }`}
                      >
                        <img src={img.url} alt="" className="w-10 h-10 rounded object-cover" />
                        <span className="block text-[8px] font-medium text-slate-600 mt-0.5 truncate max-w-[50px]">
                          {img.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddProduct(false)}
                    className="text-xs px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="text-xs font-bold px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                  >
                    {editingProductId ? 'Update Item' : 'Add to Catalogue'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: LIVE ORDERS & REVENUE */}
      {/* ========================================================================= */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {/* Top Revenue Summary */}
          <div className="bg-slate-950 text-white rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-bold">
                  Boutique Gross Sales
                </span>
                <span className="text-xl font-black text-emerald-400 font-mono">
                  {formatGhs(totalRevenue)}
                </span>
              </div>
              <div className="h-8 w-px bg-slate-800 hidden sm:block" />
              <div>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-bold">
                  Total Orders
                </span>
                <span className="text-xl font-black text-white font-mono">{orders.length}</span>
              </div>
              <div className="h-8 w-px bg-slate-800 hidden sm:block" />
              <div>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-bold">
                  Payment Channels
                </span>
                <span className="text-xs font-semibold text-slate-300">
                  Ghana MoMo + Cash on Delivery
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRefreshOrders}
                className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 shadow-xs cursor-pointer transition-colors"
                title="Fetch latest orders from server"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddOrder(true)}
                className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Log Manual Order</span>
              </button>
            </div>
          </div>

          {/* Orders Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200/80 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Order Code</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Campus Hostel / Room</th>
                    <th className="px-4 py-3">Items &amp; Specs</th>
                    <th className="px-4 py-3">Total Payable</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="px-4 py-12 text-center text-slate-400">
                        <div className="max-w-xs mx-auto space-y-2">
                          <ShoppingBag className="w-8 h-8 text-slate-300 mx-auto" />
                          <p className="text-sm font-bold text-slate-700">No Orders Yet</p>
                          <p className="text-xs text-slate-500">
                            When customers order from your live boutique site or WhatsApp storefront, orders appear here in real time.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    orders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        {o.orderCode || o.id}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-bold text-slate-900 block">{o.customerName}</span>
                        <a
                          href={`https://wa.me/${o.customerPhone?.replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-emerald-700 hover:underline inline-flex items-center gap-1 font-mono mt-0.5"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>{o.customerPhone}</span>
                        </a>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <span className="block font-medium">{o.location}</span>
                        {o.paymentMethod && (
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            {o.paymentMethod}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 max-w-xs">
                        {Array.isArray(o.items)
                          ? o.items
                              .map((it) =>
                                it && typeof it === 'object'
                                  ? `${it.product_name || it.productName || 'Item'}${it.size ? ` (${it.size})` : ''}${it.quantity ? ` x${it.quantity}` : ''}`
                                  : String(it || '')
                              )
                              .join(', ')
                          : typeof o.items === 'object' && o.items !== null
                          ? o.items.product_name || o.items.productName || JSON.stringify(o.items)
                          : o.items}
                      </td>
                      <td className="px-4 py-3 font-mono font-black text-slate-900">
                        {formatGhs(o.amountGhs)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={o.status || 'Pending Confirmation'}
                          onChange={(e) => handleUpdateOrderStatus(o.id, e.target.value)}
                          className={`text-[10px] font-bold px-2 py-1 rounded-lg border cursor-pointer focus:outline-none ${
                            o.status === 'Delivered & Paid'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : o.status === 'Out for Delivery'
                              ? 'bg-blue-50 text-blue-800 border-blue-300'
                              : 'bg-amber-50 text-amber-800 border-amber-300'
                          }`}
                        >
                          <option value="Pending Confirmation">Pending Confirmation</option>
                          <option value="Packed & Ready">Packed &amp; Ready</option>
                          <option value="Out for Delivery">Out for Delivery</option>
                          <option value="Delivered & Paid">Delivered &amp; Paid</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <a
                          href={`https://wa.me/${o.customerPhone?.replace(/\D/g, '')}?text=${encodeURIComponent(
                            `Hi ${o.customerName}, this is ${storeName}. Regarding your order ${o.orderCode || o.id} (${
                              Array.isArray(o.items)
                                ? o.items
                                    .map((it) =>
                                      it && typeof it === 'object'
                                        ? `${it.product_name || it.productName || 'Item'}${it.size ? ` (${it.size})` : ''}${it.quantity ? ` x${it.quantity}` : ''}`
                                        : String(it || '')
                                    )
                                    .join(', ')
                                : typeof o.items === 'object' && o.items !== null
                                ? o.items.product_name || o.items.productName || ''
                                : o.items
                            }): `
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline px-2 py-1 rounded-md bg-emerald-50 border border-emerald-200"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>Message</span>
                        </a>
                      </td>
                    </tr>
                  )))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Add Order Modal */}
          {showAddOrder && (
            <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-950/50 backdrop-blur-xs">
              <form
                onSubmit={handleCreateManualOrder}
                className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="text-sm font-bold text-slate-900">Log Manual Student Order</h3>
                  <button
                    type="button"
                    onClick={() => setShowAddOrder(false)}
                    className="p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Student / Customer Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newOrderCustomer}
                    onChange={(e) => setNewOrderCustomer(e.target.value)}
                    placeholder="e.g. Samuel Boateng"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      WhatsApp Phone
                    </label>
                    <input
                      type="text"
                      required
                      value={newOrderPhone}
                      onChange={(e) => setNewOrderPhone(e.target.value)}
                      placeholder="024XXXXXXX"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 font-mono focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Amount (GHS)
                    </label>
                    <input
                      type="number"
                      required
                      value={newOrderAmount}
                      onChange={(e) => setNewOrderAmount(e.target.value)}
                      placeholder="280"
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 font-mono focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hostel &amp; Room
                  </label>
                  <input
                    type="text"
                    required
                    value={newOrderLocation}
                    onChange={(e) => setNewOrderLocation(e.target.value)}
                    placeholder="e.g. Evandy Hostel Room 412"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Item Description &amp; Variant Specs
                  </label>
                  <input
                    type="text"
                    required
                    value={newOrderItems}
                    onChange={(e) => setNewOrderItems(e.target.value)}
                    placeholder="e.g. Kente Hoodie (Size L, Burgundy)"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddOrder(false)}
                    className="text-xs px-3.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="text-xs font-bold px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                  >
                    Record Order
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: LEAD CAPTURE (FIRST-ORDER DISCOUNT CODES & SMS FOLLOW-UP)   */}
      {/* =================================================================== */}
      {activeTab === 'leads' && (
        <div className="max-w-3xl">
          <LeadCaptureCard customer={customer} />
        </div>
      )}
    </div>
  );
}
