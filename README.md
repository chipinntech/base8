# Base8 — Meta Andromeda Sales & Commerce Engine

> **The high-velocity commerce engine built for social sellers, campus merchants, and DTC scale.**  
> Built with automated Meta Andromeda AI sync, server-side Conversions API (CAPI), high-speed mobile funnels, and 1-click WhatsApp & Mobile Money checkout.

---

## ⚡ Core Features

- **🚀 Lightning-Fast Mobile Funnels:** Friction-free product landing pages and catalogs built for mobile buyers and campus traffic.
- **🎯 Meta Andromeda & Server-Side CAPI Sync:** Fires purchase and lead events directly from the server to Meta's Graph API, overcoming iOS 14.5+ ad tracking loss.
- **📱 Instant WhatsApp MoMo Checkout:** Seamless Ghanaian Mobile Money (MTN MoMo, Telecel Cash, AT Money) and Paystack card integration with automated WhatsApp order summaries.
- **🔒 Production-Hardened Security:** `scrypt` key derivation with timing-safe password verification, HMAC-SHA256 signed session tokens, Paystack idempotency safeguards, and centralized rate limiting.
- **📊 Real-Time Analytics:** Grounded 7-day order tracking, conversion funnel, and ROAS monitoring with zero synthetic dummy data.
- **⚡ Automated Supabase Heartbeat:** Scheduled GitHub Actions workflow preventing database pause on free tiers.

---

## 📁 Repository Structure

```text
base8/
├── backend/                  # Express REST API & Integrations
│   ├── data/                 # Local persistence fallback & storage
│   ├── database/             # PostgreSQL migrations & auth triggers
│   │   ├── schema.sql
│   │   ├── production_setup.sql
│   │   └── supabase_auth_trigger.sql
│   ├── index.js              # Express API server & routes
│   ├── metaClient.js         # Meta Marketing API & CAPI client
│   ├── security.js           # Password hashing, tokens & rate limits
│   ├── store.js              # Data store management
│   ├── supabase.js           # Supabase Admin client
│   ├── package.json          # Backend package config
│   └── .env.example          # Backend environment template
│
├── frontend/                 # React 19 + Vite + Tailwind CSS v4
│   ├── public/               # Static assets & icons
│   ├── src/
│   │   ├── assets/           # High-resolution hero graphics
│   │   ├── components/       # Storefront, Funnels, Dashboard & Landing Page
│   │   ├── context/          # Auth & Customer state context
│   │   ├── hooks/            # Custom React hooks
│   │   ├── utils/            # Client-side image compression & formatters
│   │   ├── App.jsx           # Main routing & state container
│   │   ├── index.css         # Tailwind v4 styles
│   │   └── main.jsx          # React DOM entrypoint
│   ├── index.html            # Vite HTML template
│   ├── vite.config.js        # Vite & reverse-proxy configuration
│   ├── package.json          # Frontend package config
│   └── .env.example          # Frontend environment template
│
├── scripts/
│   └── keep_supabase_alive.js # Heartbeat ping for Supabase free-tier
│
├── .github/
│   └── workflows/
│       └── keep_supabase_alive.yml # Automated daily cron heartbeat
│
├── .gitignore                # Production ignore rules (prevents secret leaks)
├── .env.example              # Master environment configuration template
├── package.json              # Monorepo workspaces runner
└── README.md
```

---

## 🚀 Quick Start (Local Development)

### 1. Prerequisites
- **Node.js** v20.x or higher
- **npm** v10.x or higher

### 2. Clone & Install
```bash
git clone https://github.com/chipinntech/base8.git
cd base8

# Install all workspace dependencies in one command
npm install
```

### 3. Configure Environment Variables
Copy the template and supply your credentials:
```bash
cp .env.example .env
```

Key environment variables:
| Variable | Description |
| :--- | :--- |
| `SUPABASE_URL` | Your Supabase project URL (`https://xyz.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Service Role Key (Server only) |
| `VITE_SUPABASE_ANON_KEY` | Supabase Anon Key (Frontend safe) |
| `META_AD_ACCOUNT_ID` | Meta Ads Account (`act_...`) |
| `META_ACCESS_TOKEN` | Meta System User Token for CAPI & Marketing API |
| `PAYSTACK_SECRET_KEY` | Paystack secret key for Ghana MoMo transactions |
| `JWT_SECRET` | 64-char random string for session tokens |
| `HUBTEL_CLIENT_ID` / `SECRET` | Hubtel Ghana SMS credentials for OTP |

### 4. Run Development Servers
Start both the frontend and backend servers concurrently:
```bash
npm run dev
```

- **Frontend:** [http://localhost:5173](http://localhost:5173)
- **Backend API:** [http://localhost:3001](http://localhost:3001)

Or run individually:
```bash
npm run dev:frontend    # Starts Vite dev server
npm run dev:backend     # Starts Node API server
```

---

## 🛠️ Production Build & Deployment

### Build the Frontend
```bash
npm run build
```
Build output is generated in `frontend/dist/`.

### Deployment Recommendations:
- **Frontend:** Deploy to [Vercel](https://vercel.com) or [Netlify](https://netlify.com)
  - **Root Directory:** `frontend`
  - **Build Command:** `npm run build`
  - **Output Directory:** `dist`
- **Backend:** Deploy to [Render](https://render.com), [Railway](https://railway.app), or AWS
  - **Root Directory:** `backend`
  - **Start Command:** `npm start`
- **Database:** [Supabase](https://supabase.com) (PostgreSQL)
  - Run `backend/database/production_setup.sql` in the Supabase SQL Editor.

---

## 🔒 Security
- **Never commit `.env` files.** Secrets and private API keys are strictly excluded via `.gitignore`.
- Authentication uses cryptographically secure `scrypt` hashing with constant-time comparison to prevent timing attacks.
- Paystack webhook and callback references enforce strict idempotency to prevent double-crediting.

---

## 📄 License & Organization
Developed by **Chipinn Technologies** / Silas Kwarteng.  
All rights reserved.
