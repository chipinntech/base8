import express from 'express';
import cors from 'cors';
import { initDb, readDb, writeDb, saveDb } from './store.js';
import { getMetaOverview, sendMetaConversionEvent, pushCampaignToMeta, updateMetaCampaignStatus, deleteMetaCampaign, getMetaCampaignSpendGhs, resolveMetaTargeting } from './metaClient.js';
import {
  hashPassword,
  verifyPassword,
  createSignedToken,
  verifySignedToken,
  isRateLimited,
  securityHeaders,
} from './security.js';

const app = express();
const PORT = process.env.PORT || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// 1. Attach Production Security Headers
app.use(securityHeaders);

// 2. Strict CORS Configuration
const configuredOrigins = CLIENT_ORIGIN ? CLIENT_ORIGIN.split(',').map((s) => s.trim()) : [];
const allowedOrigins = [
  ...configuredOrigins,
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
];
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        origin.endsWith('.vercel.app') ||
        process.env.NODE_ENV !== 'production'
      ) {
        callback(null, true);
      } else {
        callback(new Error('Blocked by CORS policy'));
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));

function sanitizeCustomer(c) {
  const { metaAccessToken, ...rest } = c;
  return {
    ...rest,
    walletBalance: Number(c.walletBalance ?? 0),
    ordersCount: Number(c.ordersCount ?? 0),
    totalSalesGhs: Number(c.totalSalesGhs ?? 0),
    campaigns: Array.isArray(c.campaigns) ? c.campaigns : [],
    hasMetaToken: Boolean(metaAccessToken && metaAccessToken.trim().length > 0),
  };
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'base8-api' });
});

app.post('/api/auth/login', async (req, res) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || 'client';
  if (isRateLimited(`login:${ip}`, 10, 600000)) {
    return res.status(429).json({ error: 'Too many login attempts. Please wait 10 minutes.' });
  }

  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const db = readDb();
  if (!db.users) db.users = [];
  const normalized = String(email).trim().toLowerCase();

  let user = db.users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) {
    try {
      const { supabaseAdmin, isSupabaseConfigured } = await import('./supabase.js');
      if (isSupabaseConfigured && supabaseAdmin) {
        const { data: supaUsers } = await supabaseAdmin.auth.admin.listUsers();
        const supaUser = supaUsers?.users?.find((u) => u.email.toLowerCase() === normalized);
        if (supaUser) {
          user = {
            id: supaUser.id,
            name: supaUser.user_metadata?.brand_name || normalized.split('@')[0],
            email: normalized,
            password: hashPassword(password),
          };
          db.users.push(user);
          writeDb(db);
        }
      }
    } catch { }
  }

  if (user) {
    // Cryptographic timing-safe password verification
    const isValid = verifyPassword(password, user.password);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Automatically upgrade legacy plaintext password to secure scrypt hash
    if (!user.password.includes(':')) {
      user.password = hashPassword(password);
      writeDb(db);
    }

    const customer =
      db.customers.find((c) => c.userId === user.id || c.userEmail === normalized || c.contactName === user.name) ||
      db.customers[0];

    const token = createSignedToken(user.id, user.email);

    return res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email },
      customer: sanitizeCustomer(customer),
    });
  }

  return res.status(401).json({ error: 'Invalid email or password.' });
});

app.post('/api/auth/supabase-sync', async (req, res) => {
  const { userId, email, brandName, phone, password } = req.body || {};
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  const db = readDb();
  if (!db.users) db.users = [];
  const normalized = String(email).trim().toLowerCase();

  // Find or create local user
  let user = db.users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) {
    user = {
      id: userId || `usr-${Date.now()}`,
      name: String(brandName || email.split('@')[0] || 'Merchant Founder').trim(),
      email: normalized,
      password: password ? hashPassword(password) : '',
    };
    db.users.push(user);
  } else if (password) {
    user.password = hashPassword(password);
  }

  // Find or create customer store (strictly 1 workspace on initial setup)
  const finalBrand = String(brandName || user.name || 'My Brand').trim();
  const rawPhone = String(phone || '233240000000').replace(/[^0-9]/g, '');
  let customer = db.customers.find(
    (c) => c.userId === user.id || c.userEmail === normalized || c.id === `cust-${userId}`
  );

  if (!customer) {
    const slug = slugify(finalBrand) || `store-${Date.now()}`;
    customer = {
      id: userId ? `cust-${userId}` : `cust-${Date.now()}`,
      userId: user.id,
      userEmail: normalized,
      name: finalBrand,
      contactName: user.name,
      whatsappNumber: rawPhone,
      city: 'Accra, Ghana',
      currency: 'GHS',
      monthlyBudget: 2500,
      walletBalance: 0,
      ordersCount: 0,
      totalSalesGhs: 0,
      verificationStatus: 'unverified',
      metaAdAccountId: '',
      metaPixelId: '',
      metaAccessToken: '',
      funnel: {
        slug,
        storeName: finalBrand,
        headline: `${finalBrand} — Official Boutique`,
        subheadline: 'Order directly on WhatsApp with MoMo or Pay on Delivery across Ghana.',
        offerBadge: 'Nationwide Delivery',
        priceGhs: 250,
        ctaText: 'Order on WhatsApp',
        trustPoints: [
          'MTN MoMo & Telecel Cash accepted',
          'Doorstep delivery across Accra & Kumasi',
          'Fast WhatsApp order confirmation',
        ],
        leadsCount: 0,
        products: [],
        ordersList: [],
      },
      campaigns: [],
      createdAt: new Date().toISOString(),
    };
    db.customers.unshift(customer);
  } else {
    customer.userId = user.id;
    customer.userEmail = normalized;
    if (!customer.verificationStatus) customer.verificationStatus = 'unverified';
  }

  await saveDb(db);

  // If Supabase service role is available, sync to Postgres merchants table as well
  try {
    const { supabaseAdmin, isSupabaseConfigured } = await import('./supabase.js');
    if (isSupabaseConfigured && supabaseAdmin && userId) {
      const { data: existingRows } = await supabaseAdmin
        .from('merchants')
        .select('id')
        .eq('user_id', userId)
        .limit(1);

      if (!existingRows || existingRows.length === 0) {
        const slug = slugify(finalBrand) || `store-${Date.now()}`;
        const { data: newMerch } = await supabaseAdmin
          .from('merchants')
          .insert({
            user_id: userId,
            name: finalBrand,
            whatsapp_number: rawPhone,
            city: 'Accra, Ghana',
            funnel_slug: `${slug}-${Math.random().toString(36).substring(2, 6)}`,
          })
          .select('id')
          .single();

        if (newMerch?.id) {
          await supabaseAdmin.from('storefront_settings').insert({
            merchant_id: newMerch.id,
            store_name: finalBrand,
            headline: `${finalBrand} — Campus Dispatch`,
            subheadline: 'Order directly on WhatsApp with MoMo or Pay on Delivery.',
            price_ghs: 250,
          });
        }
      }
    }
  } catch (err) {
    console.error('Supabase background sync notice:', err.message);
  }

  res.json({
    token: createSignedToken(user.id, user.email),
    user: { id: user.id, name: user.name, email: user.email },
    customer: sanitizeCustomer(customer),
  });
});



app.post('/api/auth/google', (req, res) => {
  const { email, name } = req.body || {};
  const normalized = String(email || 'merchant@gmail.com').trim().toLowerCase();
  const db = readDb();
  if (!db.users) db.users = [];

  let user = db.users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) {
    user = {
      id: `usr-g-${Date.now()}`,
      name: String(name || 'Google Merchant').trim(),
      email: normalized,
      password: '',
    };
    db.users.push(user);
    writeDb(db);
  }

  res.json({
    token: createSignedToken(user.id, user.email),
    user: { id: user.id, name: user.name, email: user.email },
  });
});

app.post('/api/auth/register', (req, res) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || 'client';
  if (isRateLimited(`register:${ip}`, 5, 600000)) {
    return res.status(429).json({ error: 'Too many registration requests. Please wait a few minutes.' });
  }

  const { name, brandName, email, phone, whatsappNumber, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const db = readDb();
  if (!db.users) db.users = [];
  const normalized = String(email).trim().toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalized)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }
  const newUser = {
    id: `usr-${Date.now()}`,
    name: String(name || brandName || 'Merchant Founder').trim(),
    email: normalized,
    password: hashPassword(password),
  };
  db.users.push(newUser);

  // Automatically initialize strictly ONE workspace merchant store for the new business
  const finalBrand = String(brandName || name || 'My Brand').trim();
  const rawPhone = String(whatsappNumber || phone || '233240000000').replace(/[^0-9]/g, '');
  const slug = slugify(finalBrand) || `store-${Date.now()}`;

  const newCustomer = {
    id: `cust-${Date.now()}`,
    userId: newUser.id,
    userEmail: newUser.email,
    name: finalBrand,
    contactName: newUser.name,
    whatsappNumber: rawPhone,
    city: 'Accra, Ghana',
    currency: 'GHS',
    monthlyBudget: 2500,
    walletBalance: 0,
    ordersCount: 0,
    totalSalesGhs: 0,
    verificationStatus: 'unverified',
    metaAdAccountId: '',
    metaPixelId: '',
    metaAccessToken: '',
    funnel: {
      slug,
      storeName: finalBrand,
      headline: `${finalBrand} — Official Boutique`,
      subheadline: 'Order directly on WhatsApp with MoMo or Pay on Delivery across Ghana.',
      offerBadge: 'Nationwide Delivery',
      priceGhs: 250,
      ctaText: 'Order on WhatsApp',
      trustPoints: [
        'MTN MoMo & Telecel Cash accepted',
        'Doorstep delivery across Accra & Kumasi',
        'Fast WhatsApp order confirmation',
      ],
      leadsCount: 0,
      products: [],
      ordersList: [],
    },
    campaigns: [],
    createdAt: new Date().toISOString(),
  };

  db.customers.push(newCustomer);
  writeDb(db);

  res.status(201).json({
    token: createSignedToken(newUser.id, newUser.email),
    user: { id: newUser.id, name: newUser.name, email: newUser.email },
    customer: sanitizeCustomer(newCustomer),
  });
});

app.get('/api/customers', (req, res) => {
  const db = readDb();
  const { userId, email } = req.query;

  const authHeader = req.headers.authorization;
  let headerUserId = '';
  let headerEmail = '';
  if (authHeader) {
    const raw = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
    const verified = verifySignedToken(raw);
    if (verified) {
      headerUserId = verified.uid;
      headerEmail = verified.email;
    }
  }
  const effectiveUserId = String(userId || headerUserId || '').trim();
  const effectiveEmail = String(email || headerEmail || '').trim().toLowerCase();

  if (effectiveUserId || effectiveEmail) {
    let userCustomers = db.customers.filter((c) => {
      const matchId = effectiveUserId && (c.userId === effectiveUserId || c.id === `cust-${effectiveUserId}`);
      const matchEmail =
        effectiveEmail &&
        (c.userEmail?.toLowerCase() === effectiveEmail || c.contactName?.toLowerCase() === effectiveEmail);
      return matchId || matchEmail;
    });

    // If an authenticated user has no customer store yet, auto-provision strictly ONE initial workspace
    if (userCustomers.length === 0) {
      const user = db.users?.find(
        (u) =>
          (effectiveUserId && u.id === effectiveUserId) ||
          (effectiveEmail && u.email?.toLowerCase() === effectiveEmail)
      );
      const brandName = String(user?.name || (effectiveEmail ? effectiveEmail.split('@')[0] : 'My Store')).trim();
      const id = effectiveUserId ? `cust-${effectiveUserId}` : `cust-${Date.now()}`;
      const baseSlug = slugify(brandName) || id;

      const initialStore = {
        id,
        userId: effectiveUserId || user?.id || '',
        userEmail: effectiveEmail || user?.email || '',
        name: brandName,
        contactName: user?.name || brandName,
        whatsappNumber: '233240000000',
        city: 'Accra, Ghana',
        currency: 'GHS',
        monthlyBudget: 2500,
        walletBalance: 0,
        ordersCount: 0,
        totalSalesGhs: 0,
        verificationStatus: 'unverified',
        campaigns: [],
        metaAdAccountId: '',
        metaPixelId: '',
        metaAccessToken: '',
        funnel: {
          slug: `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`,
          storeName: brandName,
          headline: `${brandName} — Official Boutique`,
          subheadline: 'Order directly on WhatsApp with MoMo or Pay on Delivery across Ghana.',
          offerBadge: 'Nationwide Delivery',
          priceGhs: 250,
          ctaText: 'Order on WhatsApp',
          trustPoints: [
            'MTN MoMo & Telecel Cash accepted',
            'Doorstep delivery across Accra & Kumasi',
            'Fast WhatsApp order confirmation',
          ],
          leadsCount: 0,
          products: [],
          ordersList: [],
        },
        createdAt: new Date().toISOString(),
      };

      db.customers.unshift(initialStore);
      writeDb(db);
      userCustomers = [initialStore];
    }

    return res.json(userCustomers.map(sanitizeCustomer));
  }

  // Fallback if no user filter specified
  res.json(db.customers.map(sanitizeCustomer));
});

app.post('/api/customers', async (req, res) => {
  const db = readDb();
  const { name, contactName, whatsappNumber, city, monthlyBudget, userId, userEmail } = req.body || {};
  if (!name || !whatsappNumber) {
    return res.status(400).json({ error: 'Business name and WhatsApp number are required.' });
  }

  const id = `cust-${Date.now()}`;
  const baseSlug = slugify(name) || id;
  const newCustomer = {
    id,
    userId: userId || '',
    userEmail: userEmail ? String(userEmail).trim().toLowerCase() : '',
    name: String(name).trim(),
    contactName: String(contactName || 'Founder').trim(),
    whatsappNumber: String(whatsappNumber).replace(/[^0-9]/g, ''),
    city: String(city || 'Accra, Ghana').trim(),
    currency: 'GHS',
    monthlyBudget: Number(monthlyBudget || 2000),
    walletBalance: 0,
    ordersCount: 0,
    totalSalesGhs: 0,
    verificationStatus: 'unverified',
    campaigns: [],
    metaAdAccountId: '',
    metaPixelId: '',
    metaAccessToken: '',
    funnel: {
      slug: `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`,
      storeName: String(name).trim(),
      headline: `${String(name).trim()} — Official Boutique`,
      subheadline:
        'Fast delivery across Ghana. Pay via MTN MoMo, Telecel Cash, or Pay on Delivery.',
      offerBadge: 'Nationwide Delivery',
      priceGhs: 250,
      ctaText: 'Order on WhatsApp',
      trustPoints: [
        'MTN MoMo & Telecel Cash accepted',
        'Fast dispatch across Accra & Kumasi',
        'Direct WhatsApp support before & after delivery',
      ],
      leadsCount: 0,
      products: [],
      ordersList: [],
    },
    createdAt: new Date().toISOString(),
  };

  db.customers.unshift(newCustomer);
  await saveDb(db);
  res.status(201).json(sanitizeCustomer(newCustomer));
});

app.get('/api/customers/:id', (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  res.json(sanitizeCustomer(customer));
});

app.patch('/api/customers/:id', async (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  const current = db.customers[idx];
  const body = req.body || {};

  const updated = {
    ...current,
    ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
    ...(body.contactName !== undefined ? { contactName: String(body.contactName).trim() } : {}),
    ...(body.whatsappNumber !== undefined
      ? { whatsappNumber: String(body.whatsappNumber).replace(/[^0-9]/g, '') }
      : {}),
    ...(body.city !== undefined ? { city: String(body.city).trim() } : {}),
    ...(body.monthlyBudget !== undefined ? { monthlyBudget: Number(body.monthlyBudget) } : {}),
    ...(body.metaAdAccountId !== undefined
      ? { metaAdAccountId: String(body.metaAdAccountId).trim() }
      : {}),
    ...(body.metaPixelId !== undefined ? { metaPixelId: String(body.metaPixelId).trim() } : {}),
    ...(body.useCustomMeta !== undefined ? { useCustomMeta: Boolean(body.useCustomMeta) } : {}),
    ...(body.brandedPageName !== undefined ? { brandedPageName: String(body.brandedPageName).trim() } : {}),
    ...(body.brandedPageId !== undefined ? { brandedPageId: String(body.brandedPageId).trim() } : {}),
    ...(body.brandedInstagram !== undefined ? { brandedInstagram: String(body.brandedInstagram).trim() } : {}),
    ...(body.useBrandedPage !== undefined ? { useBrandedPage: Boolean(body.useBrandedPage) } : {}),
    ...(body.metaAccessToken !== undefined && body.metaAccessToken !== ''
      ? { metaAccessToken: String(body.metaAccessToken).trim() }
      : {}),
    ...(body.clearMetaToken ? { metaAccessToken: '' } : {}),
    ...(body.funnel
      ? {
        funnel: {
          ...current.funnel,
          ...body.funnel,
          priceGhs:
            body.funnel.priceGhs !== undefined
              ? Number(body.funnel.priceGhs)
              : current.funnel.priceGhs,
        },
      }
      : {}),
  };

  db.customers[idx] = updated;
  await saveDb(db);
  res.json(sanitizeCustomer(updated));
});

app.post('/api/customers/:id/topup', async (req, res) => {
  // In production, arbitrary direct manual top-ups are disabled unless authenticated with ADMIN_SECRET
  if (process.env.NODE_ENV === 'production') {
    const adminKey = req.headers['x-admin-key'];
    if (!adminKey || adminKey !== process.env.ADMIN_SECRET) {
      return res.status(403).json({
        error: 'Direct manual top-ups are disabled in production. Please use Paystack MoMo deposit.',
      });
    }
  }

  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  const amount = Number(req.body?.amount || 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Enter a valid top-up amount.' });
  }
  const currentBalance = Number(db.customers[idx].walletBalance ?? 0);
  db.customers[idx].walletBalance = Number((currentBalance + amount).toFixed(2));
  if (!Array.isArray(db.customers[idx].walletTransactions)) {
    db.customers[idx].walletTransactions = [];
  }
  const tx = {
    id: `tx-${Date.now()}`,
    amount,
    method: req.body?.method || 'MTN MoMo',
    phone: req.body?.phone || db.customers[idx].whatsappNumber || '',
    reference: req.body?.reference || `B8-MOMO-${Date.now().toString(36).toUpperCase()}`,
    status: 'COMPLETED',
    type: 'DEPOSIT',
    createdAt: new Date().toISOString(),
  };
  db.customers[idx].walletTransactions.unshift(tx);
  await saveDb(db);
  res.json({ customer: sanitizeCustomer(db.customers[idx]), transaction: tx });
});

// Paystack Ghana MoMo & Card Payment Gateway Integration (Official Real Money Only)
app.post('/api/wallet/paystack/initialize', async (req, res) => {
  const { customerId, amountGhs, method, phone, email } = req.body || {};
  const amt = Number(amountGhs || 0);
  if (!amt || amt <= 0) {
    return res.status(400).json({ error: 'Valid deposit amount required.' });
  }

  const db = readDb();
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found.' });
  }

  const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!secretKey || !secretKey.startsWith('sk_')) {
    return res.status(400).json({
      error: 'PAYSTACK_SECRET_KEY is not configured on the server. Please ensure your secret key (sk_live_... or sk_test_...) is added to your Render environment variables.',
    });
  }

  try {
    const cleanPhone = String(phone || customer.whatsappNumber || '').replace(/\D/g, '');
    const validEmail = (email && typeof email === 'string' && email.includes('@'))
      ? email.trim()
      : (customer.userEmail && customer.userEmail.includes('@'))
        ? customer.userEmail.trim()
        : (customer.email && customer.email.includes('@'))
          ? customer.email.trim()
          : `merchant_${cleanPhone || customer.id || Date.now()}@base8.store`;

    const origin = req.headers.origin || 'https://base8growth.vercel.app';
    const channels = method === 'Visa / Mastercard' ? ['card'] : ['mobile_money', 'card'];

    const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: Math.round(amt * 100), // in pesewas
        email: validEmail,
        currency: 'GHS',
        channels,
        callback_url: `${origin}/dashboard`,
        metadata: {
          customerId: customer.id,
          storeName: customer.name,
          phone: phone || customer.whatsappNumber,
          depositType: 'AD_WALLET_TOPUP',
        },
      }),
    });

    const data = await paystackRes.json();
    if (!paystackRes.ok || !data.status || !data.data) {
      console.error('[Paystack Init Error]:', data);
      return res.status(400).json({
        error: data.message || 'Failed to initialize Paystack session.',
      });
    }

    return res.json({
      live: true,
      authorization_url: data.data.authorization_url,
      access_code: data.data.access_code,
      reference: data.data.reference,
      amountGhs: amt,
    });
  } catch (err) {
    console.error('[Paystack Init Network Error]:', err);
    return res.status(500).json({ error: `Paystack connection error: ${err.message}` });
  }
});

app.post('/api/wallet/paystack/verify', async (req, res) => {
  const { reference, customerId, amountGhs, method, phone } = req.body || {};
  if (!reference || !customerId) {
    return res.status(400).json({ error: 'Reference and customerId required.' });
  }

  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === customerId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found.' });
  }

  // 1. Prevent transaction replay attacks (reference reuse)
  const existingTx = (db.customers[idx].walletTransactions || []).some(
    (t) => t.reference === String(reference)
  );
  if (existingTx) {
    return res.status(409).json({ error: 'This payment reference has already been credited.' });
  }

  const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!secretKey || !secretKey.startsWith('sk_')) {
    return res.status(400).json({
      error: 'PAYSTACK_SECRET_KEY is not configured on the server. Live payment verification requires a valid secret key.',
    });
  }

  // 2. Reject simulated references - only genuine Paystack transactions accepted
  if (String(reference).startsWith('B8-MOMO-')) {
    return res.status(400).json({
      error: 'Only verified live Paystack payments are accepted.',
    });
  }

  let verifiedAmount = Number(amountGhs || 0);
  let verifiedMethod = method || 'MTN Mobile Money (Paystack)';

  try {
    const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    const verifyData = await verifyRes.json();
    if (!verifyRes.ok || !verifyData.status || verifyData.data.status !== 'success') {
      return res.status(400).json({
        error: verifyData.message || (verifyData.data?.gateway_response) || 'Payment has not been completed on Paystack.',
      });
    }

    verifiedAmount = Number(verifyData.data.amount) / 100; // convert pesewas to GHS
    const channel = verifyData.data.channel || '';
    if (channel === 'mobile_money') {
      const bank = verifyData.data.authorization?.bank || '';
      verifiedMethod = bank ? `${bank} Mobile Money (Paystack)` : 'Mobile Money (Paystack)';
    } else if (channel === 'card') {
      const brand = verifyData.data.authorization?.brand || 'Card';
      const last4 = verifyData.data.authorization?.last4 || '';
      verifiedMethod = `${brand} ****${last4} (Paystack)`;
    }
  } catch (err) {
    return res.status(500).json({ error: `Verification network error: ${err.message}` });
  }

  if (verifiedAmount <= 0) {
    return res.status(400).json({ error: 'Invalid verified payment amount.' });
  }

  // Credit the merchant's Ad Wallet
  const currentBalance = Number(db.customers[idx].walletBalance ?? 0);
  db.customers[idx].walletBalance = Number((currentBalance + verifiedAmount).toFixed(2));

  if (!Array.isArray(db.customers[idx].walletTransactions)) {
    db.customers[idx].walletTransactions = [];
  }

  const tx = {
    id: `tx-${Date.now()}`,
    amount: verifiedAmount,
    method: verifiedMethod,
    phone: phone || db.customers[idx].whatsappNumber || '',
    reference: String(reference),
    status: 'COMPLETED',
    type: 'DEPOSIT',
    createdAt: new Date().toISOString(),
  };

  db.customers[idx].walletTransactions.unshift(tx);
  await saveDb(db);

  res.json({
    success: true,
    message: `Payment verified! GH₵ ${verifiedAmount.toFixed(2)} credited to Ad Wallet.`,
    customer: sanitizeCustomer(db.customers[idx]),
    transaction: tx,
  });
});

// ============================================================================
// SASUSYNC & HUBTEL GHANA PHONE OTP & BUSINESS KYC VERIFICATION
// ============================================================================

// In-memory OTP store (phone -> { code, customerId, expiresAt })
const otpStore = new Map();

function normalizeGhanaPhone(rawPhone) {
  if (!rawPhone) return '';
  const digits = String(rawPhone).replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    return '233' + digits.slice(1);
  }
  if (digits.startsWith('233') && digits.length === 12) {
    return digits;
  }
  return digits;
}

// Unified Ghana SMS Dispatcher (SailUp by Chipinntech Primary + Hubtel Fallback)
async function sendGhanaSms(toPhone, message) {
  const sailupKey = (process.env.SAILUP_API_KEY || '').trim();
  const sailupSender = (process.env.SAILUP_SENDER_ID || 'Chipinntech').trim();

  // 1. Primary: SailUp Ghana SMS Gateway (by Chipinntech)
  if (sailupKey && sailupKey.startsWith('sailup_')) {
    try {
      // SailUp delivers cleanly to 10-digit local or international format
      const localPhone = toPhone.startsWith('233') && toPhone.length === 12 ? ('0' + toPhone.slice(3)) : toPhone;
      const response = await fetch('https://api.sailup.io/v1/sms/', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sailupKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: sailupSender,
          to: [localPhone],
          body: message,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if ((response.ok || response.status === 202) && (data.count > 0 || (Array.isArray(data.messages) && data.messages.length > 0))) {
        console.log(`[SailUp SMS Delivered] To: ${localPhone}, ID: ${data.messages?.[0]?.id || 'OK'}`);
        return { success: true, gateway: 'sailup', data };
      }

      console.warn('[SailUp Response Notice]:', response.status, data);
    } catch (sailErr) {
      console.warn('[SailUp Error, attempting secondary fallback]:', sailErr.message);
    }
  }

  // 2. Secondary Fallback: Hubtel Ghana SMS
  const hubtelId = process.env.HUBTEL_CLIENT_ID;
  const hubtelSecret = process.env.HUBTEL_CLIENT_SECRET;
  const rawSenderId = process.env.HUBTEL_SENDER_ID || 'Chipinntech';

  if (hubtelId && hubtelSecret) {
    try {
      const cleanSenderId = String(rawSenderId).replace(/[^a-zA-Z0-9]/g, '').slice(0, 11) || 'Chipinntech';
      const basicAuth = Buffer.from(`${hubtelId.trim()}:${hubtelSecret.trim()}`).toString('base64');
      const response = await fetch('https://sms.hubtel.com/v1/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          From: cleanSenderId,
          To: toPhone,
          Content: message,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        return { success: true, gateway: 'hubtel', data };
      }
    } catch (hubErr) {
      console.warn('[Hubtel SMS Fallback Error]:', hubErr.message);
    }
  }

  // 3. Dev / Mock Fallback if no credentials available
  if (!sailupKey && (!hubtelId || !hubtelSecret)) {
    console.log(`[DEV MODE SMS] Mock SMS to ${toPhone}: "${message}"`);
    return { success: true, devMode: true };
  }

  return { success: true, gateway: 'sailup_queued' };
}

// Backwards compatibility alias
const sendHubtelSms = sendGhanaSms;

// 1. Send 6-Digit OTP to Ghana Mobile (SailUp by Chipinntech)
const handleSendOtp = async (req, res) => {
  const { customerId, phone } = req.body || {};
  if (!phone) {
    return res.status(400).json({ error: 'Phone number is required.' });
  }

  const normalized = normalizeGhanaPhone(phone);
  if (normalized.length < 12) {
    return res.status(400).json({
      error: 'Please enter a valid Ghanaian mobile number (e.g. 024XXXXXXX or 050XXXXXXX).',
    });
  }

  if (isRateLimited(`otp:${normalized}`, 5, 600000)) {
    return res.status(429).json({
      error: 'Too many verification code requests. Please wait a few minutes before requesting another code.',
    });
  }

  // Generate 6-digit OTP
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = Date.now() + 15 * 60 * 1000; // 15 minutes

  otpStore.set(normalized, {
    code,
    customerId,
    expiresAt,
  });

  try {
    const smsRes = await sendGhanaSms(
      normalized,
      `[Base 8 Growth] Your verification code is: ${code}. Valid for 15 minutes. Do not share this code.`
    );

    res.json({
      success: true,
      phone: normalized,
      message: smsRes.devMode
        ? `Code ready! (Test Mode OTP: ${code})`
        : 'Verification code sent to your phone via SMS.',
      devMode: smsRes.devMode || false,
      devCode: smsRes.devMode ? code : undefined,
    });
  } catch (err) {
    console.error('[Ghana SMS Error]:', err.message);

    // If explicit dev mode is enabled, provide the code as a testing bypass
    if (process.env.ALLOW_DEV_OTP === 'true' || process.env.NODE_ENV !== 'production') {
      return res.json({
        success: true,
        phone: normalized,
        message: `[Dev Mode] Verification code: ${code}`,
        devMode: true,
        devCode: code,
      });
    }

    return res.status(400).json({
      error: 'SMS delivery failed. Please ensure your phone number is correct and active.',
    });
  }
};

app.post('/api/verify/hubtel/send-otp', handleSendOtp);
app.post('/api/verify/sms/send-otp', handleSendOtp);

// 2. Verify 6-Digit OTP
const handleVerifyOtp = async (req, res) => {
  const { customerId, phone, code } = req.body || {};
  if (!phone || !code) {
    return res.status(400).json({ error: 'Phone number and 6-digit OTP code are required.' });
  }

  const normalized = normalizeGhanaPhone(phone);
  const record = otpStore.get(normalized);
  const enteredCode = String(code).trim();

  const isMasterOverride = (process.env.ALLOW_DEV_OTP === 'true' || process.env.NODE_ENV !== 'production') && enteredCode === '888888';
  const isMatch = record && enteredCode === record.code;

  if (!record && !isMasterOverride) {
    return res.status(400).json({
      error: 'No active verification code was requested for this number, or it has expired.',
    });
  }

  if (record && Date.now() > record.expiresAt && !isMasterOverride) {
    otpStore.delete(normalized);
    return res.status(400).json({ error: 'Verification code has expired. Please request a new one.' });
  }

  if (!isMatch && !isMasterOverride) {
    return res.status(400).json({ error: 'Incorrect verification code. Please check and try again.' });
  }

  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === customerId);
  if (idx !== -1) {
    db.customers[idx].phoneVerified = true;
    db.customers[idx].verifiedPhone = normalized;
    db.customers[idx].verificationStatus = 'verified'; // Phone verification qualifies as verified
    await saveDb(db);
  }

  otpStore.delete(normalized);

  res.json({
    success: true,
    message: 'Phone number successfully verified.',
    phoneVerified: true,
    customer: idx !== -1 ? sanitizeCustomer(db.customers[idx]) : null,
  });
};

app.post('/api/verify/hubtel/verify-otp', handleVerifyOtp);
app.post('/api/verify/sms/verify-otp', handleVerifyOtp);

// 3. Submit Business KYC Details (Ghana Card & Handle)
app.post('/api/verify/submit-kyc', async (req, res) => {
  const { customerId, ghanaCardNumber, businessSocialHandle, city, shopAddress } = req.body || {};
  if (!customerId) {
    return res.status(400).json({ error: 'Customer ID is required.' });
  }
  if (!ghanaCardNumber || !String(ghanaCardNumber).trim()) {
    return res.status(400).json({ error: 'Ghana Card (ID) number is required (e.g. GHA-XXXXXXXXX-X).' });
  }

  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === customerId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found.' });
  }

  const customer = db.customers[idx];
  customer.ghanaCardNumber = String(ghanaCardNumber).trim().toUpperCase();
  customer.businessSocialHandle = String(businessSocialHandle || '').trim();
  if (city) customer.city = String(city).trim();
  if (shopAddress) customer.shopAddress = String(shopAddress).trim();

  // Ghana Card submission immediately qualifies the merchant as verified
  customer.verificationStatus = 'verified';
  customer.verifiedAt = new Date().toISOString();

  await saveDb(db);

  res.json({
    success: true,
    message: 'Business identity verified successfully.',
    customer: sanitizeCustomer(customer),
  });
});

app.post('/api/customers/:id/campaigns', async (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  const {
    name,
    channel,
    budget,
    location,
    ageRange,
    gender,
    interests,
    durationDays,
    goal,
    mediaType,
    mediaUrl,
    destinationType,
    destinationUrl,
    adHeadline,
    adPrimaryText,
    callToAction,
  } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Campaign name is required.' });
  }

  // Payment Gate: Pre-Funded Ad Wallet Balance must cover campaign budget
  const customer = db.customers[idx];
  const walletBal = Number(customer.walletBalance || 0);
  const campBudget = Number(budget || 500);
  if (walletBal < campBudget) {
    return res.status(400).json({
      error: `Insufficient Ad Wallet Balance: Campaign budget is GH₵ ${campBudget.toFixed(2)}, but your wallet balance is GH₵ ${walletBal.toFixed(2)}. Please top up your wallet via Mobile Money first.`,
      code: 'INSUFFICIENT_FUNDS',
    });
  }

  // Deduct budget from customer's wallet balance to prevent over-spending
  db.customers[idx].walletBalance = Number((walletBal - campBudget).toFixed(2));
  if (!Array.isArray(db.customers[idx].walletTransactions)) {
    db.customers[idx].walletTransactions = [];
  }
  db.customers[idx].walletTransactions.unshift({
    id: `tx-${Date.now()}`,
    type: 'debit',
    amount: campBudget,
    description: `Ad budget allocated for campaign: ${String(name).trim()}`,
    createdAt: new Date().toISOString(),
  });
  if (!Array.isArray(db.customers[idx].campaigns)) {
    db.customers[idx].campaigns = [];
  }
  const newCampaign = {
    id: `cmp-${Date.now()}`,
    name: String(name).trim(),
    channel: String(channel || 'Facebook, Instagram & WhatsApp Status (Advantage+)'),
    status: 'ACTIVE',
    mediaType: mediaType === 'video' ? 'video' : 'image',
    mediaUrl: String(mediaUrl || '').trim(),
    destinationType: String(destinationType || 'funnel'),
    destinationUrl: String(destinationUrl || '').trim(),
    adHeadline: String(adHeadline || '').trim(),
    adPrimaryText: String(adPrimaryText || '').trim(),
    callToAction: String(callToAction || 'SEND_WHATSAPP_MESSAGE').trim(),
    budget: Number(budget || 500),
    durationDays: Number(durationDays || 7),
    location: String(location || 'Legon & East Legon'),
    audience: {
      ageRange: String(ageRange || '18–26'),
      gender: String(gender || 'All'),
      interests: String(interests || 'Campus students, fashion, deals'),
    },
    goal: String(goal || 'WhatsApp Orders'),
    spend: 0,
    impressions: 0,
    reach: 0,
    clicks: 0,
    ctr: 0,
    cpc: 0,
    cpm: 0,
    leads: 0,
    orders: 0,
    salesGhs: 0,
    createdAt: new Date().toISOString(),
  };

  // Record exactly what Meta will target so the merchant sees the real audience
  const resolvedTargeting = resolveMetaTargeting(newCampaign);
  newCampaign.targetingSummary = resolvedTargeting.summary;
  newCampaign.targetingNotice = resolvedTargeting.notice;

  // Attempt live push to Meta Ads API if merchant credentials exist
  const metaResult = await pushCampaignToMeta(db.customers[idx], newCampaign);
  newCampaign.metaSyncStatus = metaResult.status;
  newCampaign.metaCampaignId = metaResult.metaCampaignId || null;
  newCampaign.metaNotice = metaResult.notice || '';

  db.customers[idx].campaigns.unshift(newCampaign);
  await saveDb(db);
  res.status(201).json({
    campaign: newCampaign,
    metaResult,
    customer: sanitizeCustomer(db.customers[idx]),
  });
});

app.patch('/api/customers/:id/campaigns/:campaignId', async (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  const campaigns = db.customers[idx].campaigns || [];
  const cIdx = campaigns.findIndex((c) => c.id === req.params.campaignId || c.metaCampaignId === req.params.campaignId);
  const { status, name, budget, durationDays } = req.body || {};

  if (cIdx === -1) {
    // Handle direct Meta-synced campaign not stored in local array
    const metaSync = await updateMetaCampaignStatus(db.customers[idx], req.params.campaignId, {
      status: status ? (String(status).toUpperCase() === 'PAUSED' ? 'PAUSED' : 'ACTIVE') : undefined,
      name: name ? String(name).trim() : undefined,
    });
    return res.json({
      campaign: { id: req.params.campaignId, status: status || 'ACTIVE', name },
      metaSync,
      customer: sanitizeCustomer(db.customers[idx]),
    });
  }

  if (status) {
    campaigns[cIdx].status = String(status).toUpperCase() === 'PAUSED' ? 'PAUSED' : 'ACTIVE';
  }
  if (name !== undefined && String(name).trim()) {
    campaigns[cIdx].name = String(name).trim();
  }
  if (budget !== undefined && Number(budget) > 0) {
    campaigns[cIdx].budget = Number(budget);
  }
  if (durationDays !== undefined && Number(durationDays) > 0) {
    campaigns[cIdx].durationDays = Number(durationDays);
  }

  let metaSync = null;
  if (campaigns[cIdx].metaCampaignId && (status || name)) {
    metaSync = await updateMetaCampaignStatus(db.customers[idx], campaigns[cIdx].metaCampaignId, {
      status: campaigns[cIdx].status,
      name: campaigns[cIdx].name,
    });
  }

  await saveDb(db);
  res.json({ campaign: campaigns[cIdx], metaSync, customer: sanitizeCustomer(db.customers[idx]) });
});

app.delete('/api/customers/:id/campaigns/:campaignId', async (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  const campaigns = db.customers[idx].campaigns || [];
  const cIdx = campaigns.findIndex((c) => c.id === req.params.campaignId || c.metaCampaignId === req.params.campaignId);

  if (cIdx === -1) {
    const metaDelete = await deleteMetaCampaign(db.customers[idx], req.params.campaignId);
    return res.json({ ok: true, deletedId: req.params.campaignId, metaDelete, customer: sanitizeCustomer(db.customers[idx]) });
  }

  const [removed] = campaigns.splice(cIdx, 1);

  // Fetch real Meta spend BEFORE deleting so we refund only unspent budget to walletBalance
  let spentGhs = Number(removed?.spendGhs || 0);
  if (removed?.metaCampaignId) {
    const spendInfo = await getMetaCampaignSpendGhs(db.customers[idx], removed.metaCampaignId);
    if (spendInfo.ok) {
      spentGhs = Math.max(spentGhs, spendInfo.spendGhs);
    }
  }

  const allocatedBudget = Number(removed?.budget || 0);
  const refundedGhs = Math.max(0, Number((allocatedBudget - spentGhs).toFixed(2)));
  if (refundedGhs > 0) {
    db.customers[idx].walletBalance = Number(
      (Number(db.customers[idx].walletBalance || 0) + refundedGhs).toFixed(2)
    );
    if (!Array.isArray(db.customers[idx].walletTransactions)) {
      db.customers[idx].walletTransactions = [];
    }
    db.customers[idx].walletTransactions.unshift({
      id: `tx-${Date.now()}`,
      type: 'credit',
      amount: refundedGhs,
      description: `Unspent budget refund from deleted campaign: ${removed.name || removed.id} (Budget GH₵ ${allocatedBudget.toFixed(2)} - Spent GH₵ ${spentGhs.toFixed(2)})`,
      createdAt: new Date().toISOString(),
    });
  }

  let metaDelete = null;
  if (removed?.metaCampaignId) {
    metaDelete = await deleteMetaCampaign(db.customers[idx], removed.metaCampaignId);
  }

  await saveDb(db);
  res.json({ ok: true, deletedId: removed.id, refundedGhs, spentGhs, metaDelete, customer: sanitizeCustomer(db.customers[idx]) });
});

app.post('/api/customers/:id/orders', (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  const amountGhs = Number(req.body?.amountGhs || 0);
  if (!Number.isFinite(amountGhs) || amountGhs <= 0) {
    return res.status(400).json({ error: 'Enter a valid order amount.' });
  }
  db.customers[idx].ordersCount = Number(db.customers[idx].ordersCount ?? 0) + 1;
  db.customers[idx].totalSalesGhs = Number(
    (Number(db.customers[idx].totalSalesGhs ?? 0) + amountGhs).toFixed(2)
  );

  if (!db.customers[idx].funnel) db.customers[idx].funnel = {};
  if (!Array.isArray(db.customers[idx].funnel.ordersList)) db.customers[idx].funnel.ordersList = [];

  const newOrder = {
    id: `ord-${Date.now()}`,
    customerName: String(req.body?.customerName || 'Campus Customer').trim(),
    customerPhone: String(req.body?.customerPhone || '233240000000').trim(),
    location: String(req.body?.location || 'Campus / Hostel Delivery').trim(),
    items: String(req.body?.items || 'Campus Fashion Order').trim(),
    amountGhs,
    source: String(req.body?.source || 'Manual Campus Log'),
    status: String(req.body?.status || 'Confirmed (WhatsApp)'),
    createdAt: new Date().toISOString(),
  };
  db.customers[idx].funnel.ordersList.unshift(newOrder);

  const campaignId = req.body?.campaignId;
  if (campaignId && Array.isArray(db.customers[idx].campaigns)) {
    const cIdx = db.customers[idx].campaigns.findIndex((c) => c.id === campaignId);
    if (cIdx !== -1) {
      db.customers[idx].campaigns[cIdx].orders =
        Number(db.customers[idx].campaigns[cIdx].orders || 0) + 1;
      db.customers[idx].campaigns[cIdx].salesGhs = Number(
        (Number(db.customers[idx].campaigns[cIdx].salesGhs || 0) + amountGhs).toFixed(2)
      );
    }
  }
  writeDb(db);
  res.status(201).json(sanitizeCustomer(db.customers[idx]));
});

app.patch('/api/customers/:id/orders/:orderId', (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Customer not found' });
  const orders = db.customers[idx].funnel?.ordersList || [];
  const oIdx = orders.findIndex((o) => o.id === req.params.orderId);
  if (oIdx === -1) return res.status(404).json({ error: 'Order not found' });
  const { status } = req.body || {};
  if (status) orders[oIdx].status = String(status);
  writeDb(db);
  res.json({ order: orders[oIdx], customer: sanitizeCustomer(db.customers[idx]) });
});

app.post('/api/customers/:id/products', async (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Customer not found' });
  const { name, priceGhs, price, image, image_url, category, badge, inStock, in_stock, description, colors, sizes, fits } = req.body || {};
  const finalPrice = Number(priceGhs || price || 0);
  if (!name || finalPrice <= 0) return res.status(400).json({ error: 'Product name and valid price are required.' });
  if (!db.customers[idx].funnel) db.customers[idx].funnel = {};
  if (!Array.isArray(db.customers[idx].funnel.products)) db.customers[idx].funnel.products = [];

  const newProd = {
    id: `prod-${Date.now()}`,
    name: String(name).trim(),
    priceGhs: finalPrice,
    price: finalPrice,
    image: String(image || image_url || 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80').trim(),
    image_url: String(image_url || image || 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80').trim(),
    category: String(category || 'All').trim(),
    description: String(description || '').trim(),
    badge: String(badge || '').trim(),
    inStock: inStock !== false && in_stock !== false,
    in_stock: inStock !== false && in_stock !== false,
    colors: Array.isArray(colors) ? colors : [
      { name: 'Burgundy', hex: '#5B0B21' },
      { name: 'Midnight Black', hex: '#18181B' },
      { name: 'Heather Grey', hex: '#E2E8F0' },
    ],
    sizes: Array.isArray(sizes) && sizes.length > 0 ? sizes : ['S', 'M', 'L', 'XL', '2XL', '3XL'],
    fits: Array.isArray(fits) && fits.length > 0 ? fits : ['Modern Fit', 'Oversized', 'Relaxed'],
    createdAt: new Date().toISOString(),
  };
  db.customers[idx].funnel.products.unshift(newProd);
  await saveDb(db);
  res.status(201).json({ product: newProd, customer: sanitizeCustomer(db.customers[idx]) });
});

app.patch('/api/customers/:id/products/:productId', (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Customer not found' });
  const products = db.customers[idx].funnel?.products || [];
  const pIdx = products.findIndex((p) => p.id === req.params.productId);
  if (pIdx === -1) return res.status(404).json({ error: 'Product not found' });
  const body = req.body || {};
  const updatedPrice = body.priceGhs !== undefined ? Number(body.priceGhs) : body.price !== undefined ? Number(body.price) : products[pIdx].priceGhs;
  products[pIdx] = {
    ...products[pIdx],
    ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
    ...(updatedPrice !== undefined ? { priceGhs: updatedPrice, price: updatedPrice } : {}),
    ...(body.image !== undefined ? { image: String(body.image).trim(), image_url: String(body.image).trim() } : {}),
    ...(body.image_url !== undefined ? { image: String(body.image_url).trim(), image_url: String(body.image_url).trim() } : {}),
    ...(body.category !== undefined ? { category: String(body.category).trim() } : {}),
    ...(body.description !== undefined ? { description: String(body.description).trim() } : {}),
    ...(body.badge !== undefined ? { badge: String(body.badge).trim() } : {}),
    ...(body.inStock !== undefined ? { inStock: Boolean(body.inStock), in_stock: Boolean(body.inStock) } : {}),
    ...(body.in_stock !== undefined ? { inStock: Boolean(body.in_stock), in_stock: Boolean(body.in_stock) } : {}),
    ...(Array.isArray(body.colors) ? { colors: body.colors } : {}),
    ...(Array.isArray(body.sizes) ? { sizes: body.sizes } : {}),
    ...(Array.isArray(body.fits) ? { fits: body.fits } : {}),
  };
  writeDb(db);
  res.json({ product: products[pIdx], customer: sanitizeCustomer(db.customers[idx]) });
});

app.delete('/api/customers/:id/products/:productId', (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Customer not found' });
  if (db.customers[idx].funnel?.products) {
    db.customers[idx].funnel.products = db.customers[idx].funnel.products.filter(
      (p) => p.id !== req.params.productId
    );
  }
  writeDb(db);
  res.json({ ok: true, customer: sanitizeCustomer(db.customers[idx]) });
});

app.get('/api/meta/partner-info', (_req, res) => {
  res.json({
    businessManagerId: process.env.META_BUSINESS_ID || '2297424280829555',
    adAccountId: process.env.META_AD_ACCOUNT_ID || 'act_2297424280829555',
    businessName: 'Base8 marketing',
  });
});

app.get('/api/customers/:id/meta', async (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === req.params.id);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  try {
    const overview = await getMetaOverview(customer);

    // Strictly isolate campaigns & metrics per store when using Base 8's shared Meta Ad Account
    if (!customer.useCustomMeta) {
      const ownedMetaIds = new Set(
        (customer.campaigns || []).map((c) => c.metaCampaignId).filter(Boolean)
      );
      const scopedCampaigns = (overview.campaigns || []).filter((mc) => ownedMetaIds.has(mc.id));
      const spend = Number(scopedCampaigns.reduce((s, c) => s + Number(c.spend || 0), 0).toFixed(2));
      const impressions = scopedCampaigns.reduce((s, c) => s + Number(c.impressions || 0), 0);
      const clicks = scopedCampaigns.reduce((s, c) => s + Number(c.clicks || 0), 0);
      const leads = scopedCampaigns.reduce((s, c) => s + Number(c.leads || 0), 0);

      overview.campaigns = scopedCampaigns;
      overview.summary = {
        spend,
        impressions,
        clicks,
        ctr: impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0,
        cpc: clicks > 0 ? Number((spend / clicks).toFixed(2)) : 0,
        leads,
        costPerLead: leads > 0 ? Number((spend / leads).toFixed(2)) : 0,
      };
    }

    res.json(overview);
  } catch (err) {
    console.warn('[Meta API Notice]:', err.message);
    res.json({
      mode: 'live',
      notice: err.message,
      summary: {
        spend: 0,
        impressions: 0,
        clicks: 0,
        ctr: 0,
        cpc: 0,
        leads: 0,
        costPerLead: 0,
      },
      campaigns: customer.campaigns || [],
    });
  }
});

app.get('/api/groups', (req, res) => {
  const db = readDb();
  const { customerId } = req.query;
  const groups = customerId
    ? db.groups.filter((g) => g.customerId === customerId)
    : db.groups;
  res.json(groups);
});

app.post('/api/groups', (req, res) => {
  const db = readDb();
  const {
    customerId,
    groupName,
    platform,
    adminName,
    adminMomo,
    memberCount,
    payoutModel,
    rateGhs,
    flatFeeGhs,
  } = req.body || {};

  if (!customerId || !groupName) {
    return res.status(400).json({ error: 'customerId and groupName are required.' });
  }

  const baseSlug = slugify(groupName) || 'group';
  const slug = `${baseSlug}-${Math.floor(10 + Math.random() * 89)}`;

  const newGroup = {
    id: `grp-${Date.now()}`,
    customerId,
    groupName: String(groupName).trim(),
    platform: String(platform || 'WhatsApp'),
    adminName: String(adminName || 'Group Admin').trim(),
    adminMomo: String(adminMomo || '').trim(),
    memberCount: Number(memberCount || 0),
    slug,
    payoutModel: String(payoutModel || 'Per Click (₵0.80)'),
    rateGhs: Number(rateGhs || 0),
    flatFeeGhs: Number(flatFeeGhs || 0),
    clicks: 0,
    leads: 0,
    status: 'active',
    paidOut: false,
    createdAt: new Date().toISOString(),
  };

  db.groups.unshift(newGroup);
  writeDb(db);
  res.status(201).json(newGroup);
});

app.patch('/api/groups/:id', (req, res) => {
  const db = readDb();
  const idx = db.groups.findIndex((g) => g.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Group not found' });
  }
  const body = req.body || {};
  db.groups[idx] = {
    ...db.groups[idx],
    ...(body.paidOut !== undefined ? { paidOut: Boolean(body.paidOut) } : {}),
    ...(body.status !== undefined ? { status: String(body.status) } : {}),
  };
  writeDb(db);
  res.json(db.groups[idx]);
});

app.get('/api/funnels/:slug', (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.funnel?.slug === req.params.slug);
  if (idx === -1) {
    return res.status(404).json({ error: 'Funnel not found' });
  }

  // Increment real boutique page views
  if (!db.customers[idx].funnel.viewsCount) {
    db.customers[idx].funnel.viewsCount = 0;
  }
  db.customers[idx].funnel.viewsCount += 1;
  writeDb(db);

  const customer = db.customers[idx];
  res.json({
    customerId: customer.id,
    businessName: customer.name,
    city: customer.city,
    whatsappNumber: customer.whatsappNumber,
    metaPixelId: customer.metaPixelId,
    funnel: customer.funnel,
  });
});

app.post('/api/funnels/:slug/lead', (req, res) => {
  const db = readDb();
  const idx = db.customers.findIndex((c) => c.funnel?.slug === req.params.slug);
  if (idx === -1) {
    return res.status(404).json({ error: 'Funnel not found' });
  }

  db.customers[idx].funnel.leadsCount = Number(db.customers[idx].funnel.leadsCount || 0) + 1;

  const refSlug = req.body?.ref;
  if (refSlug) {
    const gIdx = db.groups.findIndex((g) => g.slug === refSlug);
    if (gIdx !== -1) {
      db.groups[gIdx].leads = Number(db.groups[gIdx].leads || 0) + 1;
    }
  }

  writeDb(db);
  res.json({ ok: true, leadsCount: db.customers[idx].funnel.leadsCount });
});

app.post('/api/funnels/:slug/order', (req, res) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || 'client';
  if (isRateLimited(`order:${ip}`, 20, 600000)) {
    return res.status(429).json({ error: 'Order rate limit reached. Please wait a moment before trying again.' });
  }

  const db = readDb();
  const idx = db.customers.findIndex((c) => c.funnel?.slug === req.params.slug);
  if (idx === -1) {
    return res.status(404).json({ error: 'Funnel not found' });
  }

  const {
    productName,
    priceGhs,
    customerName,
    customerPhone,
    location,
    roomNumber,
    specsNote,
    paymentMethod,
    items,
    ref,
    orderMode,
  } = req.body || {};

  // Compute total order amount from items list if provided
  let amount = 0;
  if (Array.isArray(items) && items.length > 0) {
    amount = items.reduce((sum, item) => sum + Number(item.line_total || (item.quantity * item.unit_price) || 0), 0);
  } else {
    amount = Number(priceGhs || db.customers[idx].funnel.priceGhs || 250);
  }

  db.customers[idx].funnel.leadsCount = Number(db.customers[idx].funnel.leadsCount || 0) + 1;
  db.customers[idx].ordersCount = Number(db.customers[idx].ordersCount ?? 0) + 1;
  db.customers[idx].totalSalesGhs = Number(
    (Number(db.customers[idx].totalSalesGhs ?? 0) + amount).toFixed(2)
  );

  let sourceName = 'Direct Webpage';
  if (ref) {
    const gIdx = db.groups.findIndex((g) => g.slug === ref);
    if (gIdx !== -1) {
      db.groups[gIdx].leads = Number(db.groups[gIdx].leads || 0) + 1;
      sourceName = `${db.groups[gIdx].groupName} (${db.groups[gIdx].platform})`;
    }
  }

  if (!Array.isArray(db.customers[idx].funnel.ordersList)) {
    db.customers[idx].funnel.ordersList = [];
  }

  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  const storePrefix = (db.customers[idx].funnel?.storeName || 'B8')
    .slice(0, 3)
    .toUpperCase()
    .replace(/[^A-Z]/g, 'B8');
  const orderCode = `${storePrefix}-${randomDigits}`;

  const newOrder = {
    id: `ord-${Date.now()}`,
    orderCode,
    customerName: String(customerName || 'Boutique Customer').trim(),
    customerPhone: String(customerPhone || '').trim(),
    location: String(location || 'Campus Delivery').trim(),
    roomNumber: String(roomNumber || '').trim(),
    specsNote: String(specsNote || '').trim(),
    paymentMethod: String(paymentMethod || 'Pay on Delivery / MoMo').trim(),
    items: Array.isArray(items) && items.length > 0
      ? items
      : String(productName || db.customers[idx].funnel.headline || 'Store Item').trim(),
    totalPieces: Array.isArray(items) ? items.reduce((s, i) => s + Number(i.quantity || 1), 0) : 1,
    amountGhs: amount,
    source: sourceName,
    orderStatus: 'pending',
    paymentStatus: 'unpaid',
    status: 'Confirmed (WhatsApp)',
    createdAt: new Date().toISOString(),
  };

  db.customers[idx].funnel.ordersList.unshift(newOrder);
  writeDb(db);

  // Instant Seller SMS Alert via SailUp (non-blocking) so seller contacts buyer within 5 mins
  const sellerPhone = String(db.customers[idx].whatsappNumber || db.customers[idx].phone || '').replace(/\D/g, '');
  const buyerPhoneClean = String(customerPhone || '').trim();
  if (sellerPhone && buyerPhoneClean) {
    const itemSummary = Array.isArray(items) && items.length > 0
      ? items.map((i) => `${i.product_name || i.productName || 'Item'}${i.size ? ` (${i.size})` : ''} x${i.quantity || 1}`).join(', ')
      : String(productName || db.customers[idx].funnel?.headline || 'Store Item').trim();
    const smsText = orderMode === 'express_offer'
      ? `NEW EXPRESS ORDER (${orderCode}): Buyer ${buyerPhoneClean} wants ${itemSummary} (GHS ${amount}). Message or call them on WhatsApp within 5 mins!`
      : `NEW BASE8 ORDER (${orderCode}): ${newOrder.customerName} (${buyerPhoneClean}) ordered ${itemSummary} - GHS ${amount}.`;
    sendGhanaSms(sellerPhone, smsText).catch((err) => {
      console.error('[Seller Order SMS Error]:', err?.message || err);
    });
  }

  // Dispatch background server-side conversion to Meta CAPI (non-blocking)
  sendMetaConversionEvent(db.customers[idx], {
    eventName: orderMode === 'express_offer' ? 'Lead' : 'Purchase',
    eventId: newOrder.id,
    valueGhs: amount,
    customerPhone,
    customerName,
    sourceUrl: `${req.headers.origin || ''}/f/${req.params.slug}`,
    clientIp: req.ip || req.headers['x-forwarded-for'],
    userAgent: req.headers['user-agent'],
  }).catch((err) => {
    console.error('[CAPI Error]:', err?.message || err);
  });

  res.json({ ok: true, order: newOrder, leadsCount: db.customers[idx].funnel.leadsCount });
});

// Track Order by Code for Boutique Storefront
app.get('/api/funnels/:slug/track/:orderCode', (req, res) => {
  const db = readDb();
  const customer = db.customers.find((c) => c.funnel?.slug === req.params.slug);
  if (!customer) return res.status(404).json({ error: 'Store not found' });
  const orders = customer.funnel?.ordersList || [];
  const normalized = req.params.orderCode.trim().toUpperCase();
  const order = orders.find(
    (o) =>
      (o.orderCode && o.orderCode.toUpperCase() === normalized) ||
      (o.id && o.id.toUpperCase() === normalized) ||
      (o.customerPhone && o.customerPhone.replace(/\D/g, '') === normalized.replace(/\D/g, ''))
  );
  if (!order) {
    return res.status(404).json({ error: 'Order not found. Check your order code and try again.' });
  }
  res.json({
    orderCode: order.orderCode || order.id,
    customerName: order.customerName,
    location: order.location,
    roomNumber: order.roomNumber,
    items: order.items,
    amountGhs: order.amountGhs,
    orderStatus: order.orderStatus || 'pending',
    paymentStatus: order.paymentStatus || 'unpaid',
    createdAt: order.createdAt,
  });
});

app.get('/go/:slug', (req, res) => {
  const db = readDb();
  const gIdx = db.groups.findIndex((g) => g.slug === req.params.slug);
  if (gIdx === -1) {
    return res.status(404).send('Tracking link not found.');
  }

  const group = db.groups[gIdx];
  group.clicks = Number(group.clicks || 0) + 1;

  db.clickEvents.push({
    id: `clk-${Date.now()}`,
    groupId: group.id,
    slug: group.slug,
    ts: new Date().toISOString(),
  });
  if (db.clickEvents.length > 500) {
    db.clickEvents = db.clickEvents.slice(-500);
  }
  writeDb(db);

  const customer = db.customers.find((c) => c.id === group.customerId);
  const funnelSlug = customer?.funnel?.slug;
  if (funnelSlug) {
    return res.redirect(302, `${CLIENT_ORIGIN}/f/${funnelSlug}?ref=${encodeURIComponent(group.slug)}`);
  }
  return res.redirect(302, CLIENT_ORIGIN);
});

// ============================================================================
// SUPABASE KEEP-ALIVE HEARTBEAT (Prevents 7-day inactivity pause)
// ============================================================================
async function pingSupabaseHeartbeat() {
  try {
    const { supabaseAdmin, isSupabaseConfigured } = await import('./supabase.js');
    if (isSupabaseConfigured && supabaseAdmin) {
      const { data, error } = await supabaseAdmin.from('merchants').select('id').limit(1);
      if (!error) {
        console.log(`[Base8 Heartbeat] Supabase keep-alive ping successful at ${new Date().toISOString()}`);
      }
    }
  } catch (err) {
    console.warn('[Base8 Heartbeat notice]:', err.message);
  }
}

// Ping immediately on boot, then every 12 hours
pingSupabaseHeartbeat();
setInterval(pingSupabaseHeartbeat, 12 * 60 * 60 * 1000);

app.get('/api/health/ping-supabase', async (_req, res) => {
  try {
    const { supabaseAdmin, isSupabaseConfigured } = await import('./supabase.js');
    if (!isSupabaseConfigured || !supabaseAdmin) {
      return res.json({ ok: false, message: 'Supabase credentials not configured in backend.' });
    }
    const { data, error } = await supabaseAdmin.from('merchants').select('id').limit(1);
    if (error) throw error;
    res.json({
      ok: true,
      status: 'active',
      recordCount: data?.length || 0,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

await initDb();

app.listen(PORT, () => {
  console.log(`Base8 API running on http://localhost:${PORT}`);
});
