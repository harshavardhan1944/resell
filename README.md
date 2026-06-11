# Pehna — creator resale marketplace for India

> "That outfit from the reel? It's for sale."

Pehna is a full-stack e-commerce platform where Indian influencers and creators resell the clothes, accessories and products they wore on camera. Every listing passes through an AI counterfeit-screening pipeline before it goes live.

## What's inside

```
pehna/
├── server/   Node.js + Express + SQLite API
│   └── src/
│       ├── index.js                 routes: auth, listings, orders, admin
│       ├── db.js                    schema (users, listings, orders, verification_events)
│       ├── seed.js                  demo creators + listings
│       └── services/counterfeit.js  AI counterfeit screening (rules + Claude vision)
└── client/   React (Vite) single-page app
    └── src/
        ├── App.jsx      all pages: home, shop, listing, creator closets,
        │                sell flow, dashboard, admin review queue
        ├── api.js       API client
        └── styles.css   design system
```

## Quick start

```bash
# 1. API
cd server
npm install
cp .env.example .env        # add ANTHROPIC_API_KEY to enable AI vision screening
npm run seed                # demo data (all passwords: password123)
npm run dev                 # http://localhost:4000

# 2. Frontend (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

Demo logins (password `password123`): `admin@pehna.in` (admin), `ananya@example.com` / `kabir@example.com` / `zoya@example.com` (creators), `buyer@example.com` (buyer).

## How counterfeit screening works

Two layers, defined in `server/src/services/counterfeit.js`:

1. **Rule layer (free, instant).** Catches banned phrases used by fake sellers in India ("first copy", "7A quality", "mirror copy"…), prices implausibly below the brand's resale floor, and listings without enough photos to assess.

2. **Vision layer (Claude).** Listing photos plus metadata are sent to the Anthropic API. The model inspects logo geometry, stitching, brand/care tags, hardware, holograms, serial and date-code formats, sole patterns and packaging, then returns a structured JSON report: verdict, 0–1 risk score, flags, per-aspect checks, recommended action.

The combined score routes the listing: low risk → **live** automatically; medium → **pending verification** (seller asked for clearer tag/close-up photos); high → **flagged** into the admin's human review queue, sorted by risk. The AI never auto-rejects — a human makes the final call, and every event is logged in `verification_events` for an audit trail.

## Roadmap to production

- **Payments:** integrate Razorpay or Cashfree at the marked point in `POST /api/orders` (UPI is non-negotiable for India). Hold funds in escrow until delivery confirmation.
- **Logistics:** Shiprocket / Delhivery API for label generation and tracking; reverse pickup for returns.
- **Creator KYC:** verify Instagram/YouTube ownership (OAuth or code-in-bio), PAN + bank verification before payouts — also needed for TDS under Section 194-O.
- **Compliance:** GST registration, Consumer Protection (E-Commerce) Rules 2020 disclosures, a published grievance officer, and a clear IP/counterfeit takedown policy. Talk to a lawyer before launch — counterfeit liability for marketplaces is an active legal area in India.
- **Physical authentication tier:** for high-value items (luxury bags, watches, hype sneakers), route through a physical authentication hub before dispatch; AI screening becomes the first filter, not the only one.
- **Media:** move uploads from local disk to S3/Cloudflare R2; add reel-link embeds so "worn in" provenance is verifiable.
- **Scale:** swap SQLite for Postgres; add Redis for sessions; rate limiting; image perceptual-hashing to detect stolen/stock photos.
