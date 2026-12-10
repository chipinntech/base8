import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Banknote,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  CreditCard,
  DollarSign,
  ExternalLink,
  Flame,
  MousePointerClick,
  Plus,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  TrendingUp,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, formatGhs } from '../api';
import VerificationModal from './VerificationModal';

export default function BusinessOwnerView({
  customer,
  metaData,
  metaError,
  groups = [],
  onNavigate,
  onCustomerUpdated,
}) {
  const [selectedCampaignId, setSelectedCampaignId] = useState('all');
  const [showNewCampaign, setShowNewCampaign] = useState(false);
  const [cmpName, setCmpName] = useState('');
  const [cmpChannel, setCmpChannel] = useState('Facebook, Instagram & WhatsApp Status (Advantage+)');
  const [cmpBudget, setCmpBudget] = useState('1000');
  const [savingCmp, setSavingCmp] = useState(false);

  const [showTopUp, setShowTopUp] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState('250');
  const [topUpMethod, setTopUpMethod] = useState('MTN MoMo');
  const [topUpPhone, setTopUpPhone] = useState(customer?.whatsappNumber || '0241234567');
  const [topUpStep, setTopUpStep] = useState('form'); // 'form' | 'authorizing' | 'success'
  const [topUpReceipt, setTopUpReceipt] = useState(null);
  const [topUpError, setTopUpError] = useState('');
  const [topUpAuthUrl, setTopUpAuthUrl] = useState('');
  const [savingTopUp, setSavingTopUp] = useState(false);

  const [showLogOrder, setShowLogOrder] = useState(false);
  const [orderAmount, setOrderAmount] = useState(String(customer?.funnel?.priceGhs || 280));
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);

  const [copiedLink, setCopiedLink] = useState(false);

  if (!customer) {
    return (
      <div className="space-y-6 animate-pulse">
        {/* Header Skeleton */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/60">
          <div className="space-y-2">
            <div className="h-7 w-48 bg-slate-200 rounded-lg" />
            <div className="h-3.5 w-64 bg-slate-200/70 rounded" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-32 bg-slate-200 rounded-xl" />
            <div className="h-9 w-28 bg-slate-200 rounded-xl" />
          </div>
        </div>

        {/* 4 Metric Cards Grid Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-3 w-20 bg-slate-200 rounded" />
                <div className="w-7 h-7 rounded-lg bg-slate-100" />
              </div>
              <div className="h-8 w-32 bg-slate-200 rounded-lg" />
              <div className="flex items-center gap-2 pt-1">
                <div className="h-3.5 w-16 bg-slate-100 rounded" />
                <div className="h-3.5 w-12 bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>

        {/* Middle Row: 7-Day Performance Chart & Conversion Funnel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-6">
            <div className="flex items-center justify-between">
              <div className="space-y-1.5">
                <div className="h-4 w-36 bg-slate-200 rounded" />
                <div className="h-3 w-56 bg-slate-100 rounded" />
              </div>
            </div>
            <div className="h-52 flex items-end justify-between gap-3 pt-6 pb-2 border-b border-slate-100">
              {[45, 75, 55, 90, 65, 80, 50].map((h, idx) => (
                <div key={idx} className="flex-1 flex flex-col items-center gap-2">
                  <div className="w-full max-w-[32px] rounded-t-lg bg-slate-200/80" style={{ height: `${h}%` }} />
                  <div className="h-2.5 w-6 bg-slate-100 rounded" />
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
            <div className="h-4 w-32 bg-slate-200 rounded" />
            <div className="space-y-2.5 py-2">
              {[
                { w: 'w-full', h: 'h-11', bg: 'bg-slate-800/15' },
                { w: 'w-5/6 mx-auto', h: 'h-11', bg: 'bg-sky-500/15' },
                { w: 'w-4/6 mx-auto', h: 'h-11', bg: 'bg-teal-500/15' },
                { w: 'w-3/6 mx-auto', h: 'h-11', bg: 'bg-emerald-500/20' },
              ].map((tier, idx) => (
                <div key={idx} className={`${tier.w} ${tier.h} ${tier.bg} rounded-xl`} />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const metaCampaigns = metaData?.campaigns || [];
  const customCampaigns = (customer.campaigns || []).filter(
    (cc) => !metaCampaigns.some((mc) => mc.name === cc.name)
  );
  const allCampaigns = [...customCampaigns, ...metaCampaigns];

  const activeCampaign =
    selectedCampaignId === 'all'
      ? null
      : allCampaigns.find((c) => c.id === selectedCampaignId) || null;

  const groupClicks =
    selectedCampaignId === 'all' ? groups.reduce((s, g) => s + Number(g.clicks || 0), 0) : 0;
  const groupLeads =
    selectedCampaignId === 'all' ? groups.reduce((s, g) => s + Number(g.leads || 0), 0) : 0;

  const metaSpend = activeCampaign
    ? Number(activeCampaign.spend || 0)
    : Number(metaData?.summary?.spend || 0) +
      customCampaigns.reduce((s, c) => s + Number(c.spend || 0), 0);
  const metaImpressions = activeCampaign
    ? Number(activeCampaign.impressions || 0)
    : Number(metaData?.summary?.impressions || 0) +
      customCampaigns.reduce((s, c) => s + Number(c.impressions || 0), 0);
  const metaClicks = activeCampaign
    ? Number(activeCampaign.clicks || 0)
    : Number(metaData?.summary?.clicks || 0) +
      customCampaigns.reduce((s, c) => s + Number(c.clicks || 0), 0);
  const metaLeads = activeCampaign
    ? Number(activeCampaign.leads || 0)
    : Number(metaData?.summary?.leads || 0) +
      customCampaigns.reduce((s, c) => s + Number(c.leads || 0), 0);

  const totalClicks = Number(metaClicks + groupClicks);
  const totalLeads = Number(metaLeads + groupLeads);

  // Sales & Orders (per campaign if available, or client total)
  const totalOrders = activeCampaign
    ? Number(activeCampaign.orders ?? activeCampaign.leads ?? 0)
    : Number(customer.ordersCount ?? 0);
  const totalSalesGhs = activeCampaign
    ? Number(activeCampaign.salesGhs ?? totalOrders * Number(customer.funnel?.priceGhs || 0))
    : Number(customer.totalSalesGhs ?? 0);

  const avgOrderValue = totalOrders > 0 ? totalSalesGhs / totalOrders : Number(customer.funnel?.priceGhs || 0);
  const roas = metaSpend > 0 ? (totalSalesGhs / metaSpend).toFixed(1) : '0.0';
  const costPerOrder = totalOrders > 0 ? (metaSpend / totalOrders).toFixed(2) : '0.00';

  // Real store views & visitor pipeline
  const pageViews = Number(customer.funnel?.viewsCount || 0);
  const funnelVisitors = Math.max(totalClicks, pageViews, totalOrders);
  const orderConvRate = funnelVisitors > 0 ? ((totalOrders / funnelVisitors) * 100).toFixed(1) : '0.0';

  const adSpendCap = Number(activeCampaign ? activeCampaign.budget : customer.monthlyBudget || 2500);
  const spendPct = Math.min(100, Math.max(0, Math.round((metaSpend / Math.max(adSpendCap, 1)) * 100)));
  const strokeCircumference = 2 * Math.PI * 18; // approx 113.1
  const strokeDashoffset = strokeCircumference - (strokeCircumference * spendPct) / 100;

  const groupReach =
    selectedCampaignId === 'all' ? groups.reduce((s, g) => s + Number(g.memberCount || 0), 0) : 0;
  const totalReach = Math.max(Number(metaImpressions + groupReach), funnelVisitors);

  // Real 7-day rolling window: Clicks vs Orders
  const chartData = useMemo(() => {
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
      const dateStr = d.toISOString().slice(0, 10);
      days.push({ day: dayLabel, dateStr, clicks: 0, orders: 0 });
    }

    // Tally real orders strictly from merchant's ordersList
    const ordersList = Array.isArray(customer?.funnel?.ordersList) ? customer.funnel.ordersList : [];
    ordersList.forEach((ord) => {
      if (!ord.createdAt) return;
      const ordDate = new Date(ord.createdAt).toISOString().slice(0, 10);
      const match = days.find((d) => d.dateStr === ordDate);
      if (match) {
        match.orders += 1;
      }
    });

    // Tally real clicks
    if (totalClicks > 0) {
      const dailyClicks = metaData?.dailyInsights || [];
      if (dailyClicks.length > 0) {
        dailyClicks.forEach((dc) => {
          const match = days.find((d) => d.dateStr === dc.date);
          if (match) match.clicks += Number(dc.clicks || 0);
        });
      } else {
        days[days.length - 1].clicks = totalClicks;
      }
    }

    return days;
  }, [customer?.funnel?.ordersList, totalClicks, metaData]);

  const maxChartClicks = Math.max(...chartData.map((d) => d.clicks), 1);
  const maxChartOrders = Math.max(...chartData.map((d) => d.orders), 1);

  const funnelUrl = `/f/${customer.funnel?.slug || 'store'}`;

  function copyStorefrontLink() {
    const fullUrl = `${window.location.origin}${funnelUrl}`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  }

  const funnelTiers = [
    {
      label: 'Reach & Views',
      value: totalReach.toLocaleString(),
      sub: activeCampaign ? activeCampaign.channel || 'Meta Ads' : 'Meta Placements (FB · IG · WA)',
      topPath: 'M 14,18 Q 105,30 196,18 L 180,64 Q 105,74 30,64 Z',
      foldPath: 'M 30,64 Q 105,74 180,64 L 166,78 Q 105,86 44,78 Z',
      fill: '#1e293b',
      dotY: 44,
      dotX: 187,
    },
    {
      label: 'Link Clicks',
      value: totalClicks.toLocaleString(),
      sub: activeCampaign ? `${metaClicks} campaign clicks` : `${totalClicks} Meta Clicks`,
      topPath: 'M 30,76 Q 105,86 180,76 L 166,120 Q 105,130 44,120 Z',
      foldPath: 'M 44,120 Q 105,130 166,120 L 154,134 Q 105,142 56,134 Z',
      fill: '#0284c7',
      dotY: 100,
      dotX: 172,
    },
    {
      label: 'Offer Page Views',
      value: funnelVisitors.toLocaleString(),
      sub: `${Math.max(totalLeads, totalOrders)} Store Visits & Leads`,
      topPath: 'M 44,132 Q 105,142 166,132 L 154,174 Q 105,184 56,174 Z',
      foldPath: 'M 56,174 Q 105,184 154,174 L 143,188 Q 105,196 67,188 Z',
      fill: '#0f766e',
      dotY: 155,
      dotX: 159,
    },
    {
      label: 'Total Orders',
      value: totalOrders.toLocaleString(),
      sub: `${formatGhs(totalSalesGhs)} sales`,
      topPath: 'M 56,186 Q 105,194 154,186 L 143,228 Q 105,236 67,228 Z',
      foldPath: '',
      fill: '#10b981',
      dotY: 208,
      dotX: 148,
    },
  ];

  async function handleCreateCampaign(e) {
    e.preventDefault();
    if (!cmpName.trim()) return;
    setSavingCmp(true);
    try {
      const res = await apiFetch(`/api/customers/${customer.id}/campaigns`, {
        method: 'POST',
        body: JSON.stringify({
          name: cmpName,
          channel: cmpChannel,
          budget: Number(cmpBudget || 500),
        }),
      });
      onCustomerUpdated(res.customer);
      setSelectedCampaignId(res.campaign.id);
      setCmpName('');
      setShowNewCampaign(false);
    } finally {
      setSavingCmp(false);
    }
  }

  async function handleTopUp(e) {
    e.preventDefault();
    const amt = Number(topUpAmount || 0);
    if (amt <= 0) return;
    setSavingTopUp(true);
    setTopUpError('');
    setTopUpStep('authorizing');
    setTopUpAuthUrl('');

    try {
      // 1. Initialize real Paystack transaction with backend using secret key
      const initRes = await apiFetch('/api/wallet/paystack/initialize', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer.id,
          amountGhs: amt,
          method: topUpMethod,
          phone: topUpPhone,
          email: customer.userEmail || customer.email || '',
        }),
      });

      if (!initRes || !initRes.access_code) {
        throw new Error(initRes?.error || 'Failed to initialize Paystack session.');
      }

      if (initRes.authorization_url) {
        setTopUpAuthUrl(initRes.authorization_url);
      }

      const completeVerification = async (ref) => {
        try {
          const verifyRes = await apiFetch('/api/wallet/paystack/verify', {
            method: 'POST',
            body: JSON.stringify({
              reference: ref,
              customerId: customer.id,
              amountGhs: amt,
              method: topUpMethod,
              phone: topUpPhone,
            }),
          });
          onCustomerUpdated(verifyRes.customer);
          setTopUpReceipt(verifyRes.transaction);
          setTopUpStep('success');
        } catch (err) {
          setTopUpError(err.message || 'Payment verification failed on Paystack.');
          setTopUpStep('form');
        } finally {
          setSavingTopUp(false);
        }
      };

      // 2. Open Paystack Inline Checkout Modal (v2 / v1)
      if (window.PaystackPop) {
        try {
          const popup = new window.PaystackPop();
          if (typeof popup.resumeTransaction === 'function') {
            popup.resumeTransaction(initRes.access_code, {
              onSuccess: function (transaction) {
                completeVerification(transaction.reference || initRes.reference);
              },
              onCancel: function () {
                setSavingTopUp(false);
                setTopUpStep('form');
              },
            });
            return;
          }
          if (typeof popup.checkout === 'function') {
            popup.checkout({
              accessCode: initRes.access_code,
              onSuccess: function (transaction) {
                completeVerification(transaction.reference || initRes.reference);
              },
              onCancel: function () {
                setSavingTopUp(false);
                setTopUpStep('form');
              },
            });
            return;
          }
        } catch (popErr) {
          console.warn('[PaystackPop Modal Error]:', popErr);
        }
      }

      // 3. Fallback: Direct redirect to Paystack's official hosted checkout
      if (initRes.authorization_url) {
        window.location.href = initRes.authorization_url;
        return;
      }

      throw new Error('Payment gateway ready, but checkout window could not open. Please allow popups.');
    } catch (err) {
      setTopUpError(err.message || 'Payment initialization failed.');
      setTopUpStep('form');
      setSavingTopUp(false);
    }
  }

  async function handleLogOrder(e) {
    e.preventDefault();
    const amt = Number(orderAmount || 0);
    if (amt <= 0) return;
    setSavingOrder(true);
    try {
      const updated = await apiFetch(`/api/customers/${customer.id}/orders`, {
        method: 'POST',
        body: JSON.stringify({
          amountGhs: amt,
          campaignId: selectedCampaignId !== 'all' ? selectedCampaignId : '',
        }),
      });
      onCustomerUpdated(updated);
      setShowLogOrder(false);
    } finally {
      setSavingOrder(false);
    }
  }

  return (
    <div className="space-y-5 text-slate-900 font-sans">
      {metaError && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Meta API Error:</span> {metaError}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. PROJECT / CAMPAIGN SELECTOR + AD WALLET TOP-UP BAR */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <select
            value={selectedCampaignId}
            onChange={(e) => setSelectedCampaignId(e.target.value)}
            className="w-full sm:w-auto sm:min-w-[260px] text-xs sm:text-sm font-semibold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:border-slate-950 cursor-pointer shadow-2xs"
          >
            <option value="all">All Meta Campaigns ({allCampaigns.length})</option>
            {allCampaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              // One campaign builder for everyone: it starts by asking what the ad is for
              sessionStorage.setItem('base8_open_campaign_builder', '1');
              onNavigate('campaigns');
            }}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Campaign
          </button>

          {/* Business Verification Badge (Optional) */}
          {customer?.verificationStatus === 'verified' ? (
            <button
              type="button"
              onClick={() => setShowVerificationModal(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 transition-colors cursor-pointer shadow-2xs"
              title="Verified Store (Phone & Ghana Card)"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Verified Merchant</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowVerificationModal(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 transition-colors cursor-pointer shadow-2xs"
              title="Tap to verify phone and Ghana Card (Optional badge)"
            >
              <ShieldCheck className="w-4 h-4 text-slate-400" />
              <span>Verify Store</span>
            </button>
          )}
        </div>

        {/* Ad Wallet Balance + Add Money */}
        <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-800">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                Ad Wallet
              </div>
              <div className="text-sm font-bold text-slate-950 font-mono tabular-nums">
                {formatGhs(customer.walletBalance ?? 0)}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowTopUp(true)}
            className="inline-flex items-center gap-1 text-xs font-semibold px-3.5 py-2 rounded-full bg-slate-950 hover:bg-slate-800 text-white transition-colors cursor-pointer shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5 text-[#84CC16]" /> Add Money
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. MAIN SPLIT: LEFT (SALES, ORDERS, CARDS, GRAPH) | RIGHT (CONVERSION FUNNEL) */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN */}
        <div className="xl:col-span-7 space-y-4">
          {/* ROW 1: PRIMARY OUTCOME CARDS (TOTAL SALES & TOTAL ORDERS) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* TOTAL SALES */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Total Sales
                </span>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Banknote className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-black text-slate-950 mt-2 font-mono tabular-nums tracking-tight">
                {formatGhs(totalSalesGhs)}
              </p>
              <div className="mt-2.5 flex items-center justify-between text-xs">
                <span className="text-slate-500">Return on ad spend</span>
                <span className="font-mono font-bold text-slate-950 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Flame className="w-3 h-3 text-[#84CC16]" /> {roas}x ROAS
                </span>
              </div>
            </div>

            {/* TOTAL ORDERS */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Total Orders
                </span>
                <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700">
                  <ShoppingBag className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <p className="text-2xl sm:text-3xl font-black text-slate-950 font-mono tabular-nums tracking-tight">
                  {totalOrders.toLocaleString()}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOrderAmount(String(customer?.funnel?.priceGhs || 280));
                    setShowLogOrder(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 cursor-pointer transition-colors"
                >
                  <Plus className="w-3 h-3" /> Log Order
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-2.5">
                Avg order value:{' '}
                <span className="font-mono font-bold text-slate-800">
                  {formatGhs(avgOrderValue)}
                </span>
              </p>
            </div>
          </div>

          {/* ROW 2: MARKETING EFFICIENCY CARDS (SPEND, CLICKS, COST/ORDER) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {/* AD SPEND WITH SMALL PIE CHART */}
            <div className="col-span-2 sm:col-span-1 bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-2xs flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-500 truncate">Ad Spend</span>
                  <DollarSign className="w-3 h-3 text-slate-400 shrink-0" />
                </div>
                <p className="text-base sm:text-xl font-black text-slate-950 mt-1 font-mono tabular-nums truncate">
                  {formatGhs(metaSpend)}
                </p>
                <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 truncate font-mono">
                  Cap: {formatGhs(adSpendCap)}
                </p>
              </div>

              {/* Small Donut / Pie Chart */}
              <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 44 44" className="w-full h-full -rotate-90">
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    className="stroke-slate-100"
                    strokeWidth="5"
                    fill="none"
                  />
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    stroke="#0f172a"
                    strokeWidth="5"
                    strokeDasharray={strokeCircumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    fill="none"
                    className="transition-all duration-700 ease-out"
                  />
                </svg>
                <span className="absolute text-[9px] font-black font-mono text-slate-900">
                  {spendPct}%
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 truncate">Link Clicks</span>
                <MousePointerClick className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" />
              </div>
              <p className="text-base sm:text-xl font-black text-slate-950 mt-1.5 font-mono tabular-nums">
                {totalClicks.toLocaleString()}
              </p>
              <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 truncate">
                {metaClicks} Meta · {groupClicks} Grp
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 truncate">Cost / Order</span>
                <TrendingUp className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" />
              </div>
              <p className="text-base sm:text-xl font-black text-slate-950 mt-1.5 font-mono tabular-nums truncate">
                {formatGhs(costPerOrder)}
              </p>
              <p className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5 truncate">
                Conv: <span className="text-emerald-700 font-bold">{orderConvRate}%</span>
              </p>
            </div>
          </div>

          {/* 7-DAY CLICKS & ORDERS GRAPH */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  7-Day Clicks &amp; Orders
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Daily campus &amp; Meta traffic turning into completed orders
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-200" /> Clicks
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-950 font-bold">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-950" /> Orders
                </span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-40 pt-5 border-b border-slate-100 pb-3">
              {chartData.map((d) => {
                const clickPct =
                  d.clicks > 0 ? Math.max(14, Math.round((d.clicks / maxChartClicks) * 100)) : 4;
                const orderPct =
                  d.orders > 0 ? Math.max(14, Math.round((d.orders / maxChartOrders) * 85)) : 4;
                return (
                  <div key={d.dateStr || d.day} className="flex flex-col items-center h-full justify-end group relative">
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-6 bg-slate-950 text-white text-[10px] font-mono px-2 py-0.5 rounded whitespace-nowrap pointer-events-none shadow-md z-10">
                      {d.clicks}c · {d.orders} ord
                    </div>
                    <div className="w-full max-w-[38px] flex items-end justify-center gap-1 h-full">
                      <div
                        style={{ height: `${clickPct}%` }}
                        className={`w-1/2 rounded-t-md transition-all ${
                          d.clicks > 0 ? 'bg-slate-300 group-hover:bg-slate-400' : 'bg-slate-100'
                        }`}
                      />
                      <div
                        style={{ height: `${orderPct}%` }}
                        className={`w-1/2 rounded-t-md transition-all ${
                          d.orders > 0 ? 'bg-slate-950 group-hover:bg-slate-800' : 'bg-slate-100'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-7 gap-2 sm:gap-3 pt-2 text-center">
              {chartData.map((d) => (
                <div key={d.day} className="text-[11px] font-mono font-medium text-slate-500">
                  {d.day}
                </div>
              ))}
            </div>
          </div>

          {/* ACTIVE CAMPAIGNS & CAMPUS GROUPS */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-3">
              <h3 className="text-sm font-bold text-slate-900">Active Campaigns &amp; Groups</h3>
              <button
                type="button"
                onClick={() => onNavigate('campaigns')}
                className="text-xs font-semibold text-slate-900 hover:text-slate-700 cursor-pointer inline-flex items-center gap-0.5"
              >
                <span>Manage Campaigns</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {allCampaigns.slice(0, 3).map((c) => (
                <div
                  key={c.id}
                  onClick={() => setSelectedCampaignId(c.id)}
                  className={`py-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-slate-50/80 px-2 rounded-xl transition-colors ${
                    selectedCampaignId === c.id ? 'bg-slate-50 font-bold' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900 truncate block sm:inline">
                      {c.name}
                    </span>
                    <span className="sm:ml-2 inline-block text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                      {c.channel || 'Meta Andromeda'}
                    </span>
                  </div>
                  <div className="font-mono text-slate-600 shrink-0">
                    {c.clicks}c · <span className="text-emerald-700 font-bold">{c.leads} leads</span>
                  </div>
                </div>
              ))}
              {groups.slice(0, 2).map((g) => (
                <div key={g.id} className="py-2.5 flex items-center justify-between gap-2 text-xs px-2 hover:bg-slate-50/80 rounded-xl transition-colors">
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900 truncate block sm:inline">
                      {g.groupName}
                    </span>
                    <span className="sm:ml-2 inline-block text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-mono">
                      {g.platform}
                    </span>
                  </div>
                  <div className="font-mono text-slate-600 shrink-0">
                    {g.clicks}c · <span className="text-emerald-700 font-bold">{g.leads} leads</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* RIGHT COLUMN: 3D CONVERSION FUNNEL SVG GRAPHIC */}
        {/* ========================================================================= */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4 gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900">Conversion Funnel</h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {activeCampaign ? activeCampaign.name : 'From campus & Meta reach to paid orders'}
              </p>
            </div>
            <a
              href={funnelUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 transition-colors shrink-0"
            >
              <span>Open Webpage</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* 3D LAYERED SVG FUNNEL */}
          <svg viewBox="0 0 385 248" className="w-full h-auto" role="img" aria-label="Live funnel">
            <defs>
              <linearGradient id="dashFold" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#cbd5e1" />
                <stop offset="100%" stopColor="#94a3b8" />
              </linearGradient>
            </defs>

            {funnelTiers.map((t) => (
              <g key={t.label}>
                {t.foldPath && <path d={t.foldPath} fill="url(#dashFold)" opacity="0.85" />}
                <path d={t.topPath} fill={t.fill} />
                <line
                  x1={t.dotX}
                  y1={t.dotY}
                  x2={216}
                  y2={t.dotY}
                  stroke={t.fill}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle
                  cx={t.dotX}
                  cy={t.dotY}
                  r="6"
                  fill={t.fill}
                  stroke="#ffffff"
                  strokeWidth="2.5"
                />
                <text
                  x={224}
                  y={t.dotY - 4}
                  fill="#0f172a"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="Inter, system-ui, sans-serif"
                >
                  {t.label} — {t.value}
                </text>
                <text
                  x={224}
                  y={t.dotY + 11}
                  fill="#64748b"
                  fontSize="10"
                  fontWeight="500"
                  fontFamily="Inter, system-ui, sans-serif"
                >
                  {t.sub}
                </text>
              </g>
            ))}
          </svg>

          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-500 font-medium">Click → Order Conversion</div>
              <div className="text-xl font-black text-slate-950 font-mono mt-0.5">
                {orderConvRate}%
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('storefront')}
              className="text-xs font-semibold px-4 py-2 rounded-full bg-slate-950 hover:bg-slate-800 text-white transition-colors cursor-pointer shadow-2xs"
            >
              Webpage &amp; Store
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. MODALS: NEW CAMPAIGN, AD WALLET TOP UP, LOG ORDER */}
      {/* ========================================================================= */}

      {/* Create New Campaign Modal */}
      {showNewCampaign && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-900/40 backdrop-blur-xs">
          <form
            onSubmit={handleCreateCampaign}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Create New Campaign</h3>
              <button
                type="button"
                onClick={() => setShowNewCampaign(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Campaign Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Campus Hall Week Promo"
                value={cmpName}
                onChange={(e) => setCmpName(e.target.value)}
                className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Channel Mix</label>
              <select
                value={cmpChannel}
                onChange={(e) => setCmpChannel(e.target.value)}
                className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-950 font-medium"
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

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Budget (GHS ₵)</label>
              <input
                type="number"
                required
                min="50"
                value={cmpBudget}
                onChange={(e) => setCmpBudget(e.target.value)}
                className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-950 font-mono"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewCampaign(false)}
                className="text-xs font-semibold px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCmp}
                className="text-xs font-bold px-5 py-2 rounded-full bg-slate-950 hover:bg-slate-800 text-white cursor-pointer shadow-xs disabled:opacity-50"
              >
                {savingCmp ? 'Creating...' : 'Create Campaign'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Paystack Ghana MoMo & Card Top Up Wallet Modal */}
      {showTopUp && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-5 animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-950 text-[#84CC16] flex items-center justify-center shadow-xs">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-950 leading-tight">Deposit to Ad Wallet</h3>
                  <p className="text-[11px] text-slate-500 font-mono">Secured by Paystack Ghana (MoMo &amp; Cards)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowTopUp(false);
                  setTopUpStep('form');
                  setTopUpError('');
                }}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Error Banner */}
            {topUpError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{topUpError}</span>
              </div>
            )}

            {/* STEP 1: FORM */}
            {topUpStep === 'form' && (
              <form onSubmit={handleTopUp} className="space-y-4">
                {/* Presets */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Select Deposit Amount
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {['100', '250', '500', '1000', '2500'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTopUpAmount(preset)}
                        className={`py-2 text-xs font-mono font-bold rounded-xl border transition-all cursor-pointer ${
                          topUpAmount === preset
                            ? 'bg-slate-950 text-white border-slate-950 shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        ₵{preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Amount */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Or Enter Custom Amount (GHS ₵)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-sm">₵</span>
                    <input
                      type="number"
                      required
                      min="10"
                      max="50000"
                      value={topUpAmount}
                      onChange={(e) => setTopUpAmount(e.target.value)}
                      className="w-full text-sm font-mono font-bold pl-8 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-950"
                    />
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Payment Method
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'MTN MoMo', label: 'MTN Mobile Money', color: 'bg-amber-400' },
                      { id: 'Telecel Cash', label: 'Telecel Cash', color: 'bg-red-500' },
                      { id: 'AT Money', label: 'AT Money', color: 'bg-blue-500' },
                      { id: 'Visa / Mastercard', label: 'Card (Visa / MC)', color: 'bg-slate-900' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTopUpMethod(m.id)}
                        className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                          topUpMethod === m.id
                            ? 'border-slate-950 bg-slate-50/80 shadow-2xs ring-1 ring-slate-950'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${m.color}`} />
                          <span className="text-xs font-bold text-slate-900">{m.label}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Phone Number Input (for MoMo USSD push prompt) */}
                {topUpMethod !== 'Visa / Mastercard' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {topUpMethod} Phone Number
                    </label>
                    <div className="relative">
                      <Smartphone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        placeholder="e.g. 0241234567"
                        value={topUpPhone}
                        onChange={(e) => setTopUpPhone(e.target.value)}
                        className="w-full text-xs font-mono pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-950"
                      />
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">
                      A payment approval prompt will appear on this phone screen.
                    </p>
                  </div>
                )}

                {/* Bottom Action */}
                <div className="pt-2 flex items-center justify-between">
                  <div className="text-xs text-slate-500">
                    Total: <strong className="font-mono text-slate-950 text-sm font-bold">{formatGhs(topUpAmount || 0)}</strong>
                  </div>
                  <button
                    type="submit"
                    disabled={savingTopUp || !Number(topUpAmount)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-50 text-white transition-colors cursor-pointer shadow-xs"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#84CC16]" />
                    <span>Pay {formatGhs(topUpAmount || 0)}</span>
                  </button>
                </div>
              </form>
            )}

            {/* STEP 2: AUTHORIZING / PROMPT SENT */}
            {topUpStep === 'authorizing' && (
              <div className="py-8 text-center space-y-4">
                <div className="relative w-16 h-16 mx-auto">
                  <div className="w-16 h-16 border-4 border-slate-200 border-t-[#84CC16] rounded-full animate-spin" />
                  <Smartphone className="w-7 h-7 text-slate-900 absolute inset-0 m-auto" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-slate-950">Authorizing Paystack Checkout...</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                    Follow the prompt in the Paystack window to approve <strong>{formatGhs(topUpAmount || 0)}</strong> via Mobile Money or Card.
                  </p>
                </div>
                {topUpAuthUrl && (
                  <div className="pt-2 space-y-2">
                    <p className="text-[11px] text-slate-400">If the payment modal didn't open automatically:</p>
                    <a
                      href={topUpAuthUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 transition-colors"
                    >
                      <span>Open Paystack Checkout Page</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSavingTopUp(false);
                    setTopUpStep('form');
                  }}
                  className="text-xs text-slate-400 hover:text-slate-600 block mx-auto pt-2 underline cursor-pointer"
                >
                  Cancel deposit
                </button>
              </div>
            )}

            {/* STEP 3: SUCCESSFUL RECEIPT */}
            {topUpStep === 'success' && (
              <div className="py-4 text-center space-y-4">
                <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-xs">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div>
                  <h4 className="text-lg font-bold text-slate-950">Deposit Confirmed!</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Your Base 8 Ad Wallet has been credited successfully.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Amount Deposited</span>
                    <strong className="font-mono text-emerald-600 text-sm">+{formatGhs(topUpReceipt?.amount || topUpAmount)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">New Ad Wallet Balance</span>
                    <strong className="font-mono text-slate-950 font-bold">{formatGhs(customer.walletBalance ?? 0)}</strong>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-[11px]">
                    <span className="text-slate-400">Payment Reference</span>
                    <span className="font-mono text-slate-600 font-semibold">{topUpReceipt?.reference || 'B8-MOMO-OK'}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowTopUp(false);
                    setTopUpStep('form');
                    setTopUpReceipt(null);
                  }}
                  className="w-full py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-bold text-xs transition-colors shadow-xs"
                >
                  Done
                </button>
              </div>
            )}

          </div>
        </div>
      )}

      {/* Log Campus / WhatsApp Order Modal */}
      {showLogOrder && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-900/40 backdrop-blur-xs">
          <form
            onSubmit={handleLogOrder}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Log Completed Order</h3>
              <button
                type="button"
                onClick={() => setShowLogOrder(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Order Amount (GHS ₵)
              </label>
              <input
                type="number"
                required
                min="1"
                value={orderAmount}
                onChange={(e) => setOrderAmount(e.target.value)}
                className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-950 font-mono"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLogOrder(false)}
                className="text-xs font-semibold px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingOrder}
                className="text-xs font-bold px-5 py-2 rounded-full bg-slate-950 hover:bg-slate-800 text-white cursor-pointer shadow-xs disabled:opacity-50"
              >
                {savingOrder ? 'Saving...' : 'Save Order'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Hubtel Ghana Phone & KYC Verification Modal */}
      <VerificationModal
        customer={customer}
        isOpen={showVerificationModal}
        onClose={() => setShowVerificationModal(false)}
        onVerified={(updatedCust) => {
          if (onCustomerUpdated) onCustomerUpdated(updatedCust);
        }}
      />
    </div>
  );
}
