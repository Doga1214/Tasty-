# Tasty — Chakdaha 18 km Food Delivery Platform

Multi-restaurant food delivery platform built for **Chakdaha, West Bengal (18 km radius)** with **0% restaurant commission**, closed-loop **5% cashback wallet** (up to ₹30), **OTP-verified pickup/drop handoff**, Sponsored Ads, dual **WhatsApp & Gmail OTP** login, and **3 Android Flutter apps**.

## Brand & UI Edition
**Crisp White + Coral Orange (`#FC8019`)** — deployed across Web Storefront, Admin Console, Login, and all 3 Flutter Android apps (commit `a14facb`):
- Primary Orange: `#FC8019` (`#E06B0D` dark, `#FFF3E8` soft tint, `#FFD6B5` border)
- Clean Canvas & Cards: `#F8F9FB` background, `#FFFFFF` cards, `#EAECEF` borders
- Veg / Ratings / Success: `#1BA672` | Non-Veg / Error: `#E23744` | Deal Price Pill: `#FFE066`
- QuickLyt-style layout: curved Coral Orange header, pill search bar, animated **`VEG` toggle switch**, promo banner carousel, overlapping `FROM ₹...` category cards, `Meals under ₹299` quick-add grid, and fixed mobile bottom navigation (`Explore | Cart | Orders | Login`).
- *(Previous Burgundy/Gold UI preserved on local branch `backup/pre-white-orange-ui` at commit `ef89159`.)*

## Live Links
- **Storefront & Admin Web Panel:** https://tasty-app-987225304322.asia-southeast1.run.app (`tasty-app-00020-wp9`, `asia-southeast1`)
- **Dual OTP Login (WhatsApp + Gmail + Google):** https://tasty-app-987225304322.asia-southeast1.run.app/login
- **Health Check:** `/api/health`
- **Legal Pages:** `/privacy-policy` • `/terms` • `/refund-policy` • `/delete-account`

## Architecture
- **Backend & Admin Panel:** Node.js Express 5 + React/Vite/Tailwind v4 (`server.js`, `src/`, `lib/` — 90+ API routes, 10-tab lazy-loaded Admin Console)
- **Key Backend Modules (`lib/`):**
  - `catalog_extensions.js` — Dynamic banners (`startsAt`/`expiresAt`), dynamic categories, `/api/catalog/deals`, saved addresses, favorites, multi-restaurant split checkout (`POST /api/orders/multi`)
  - `whatsapp_auth.js` & `email_auth.js` — Fail-closed single-use HMAC-SHA256 OTP gateways (Resend/Brevo + WhatsApp Cloud API)
  - `notifications.js` — WhatsApp order alerts & FCM push adapters
- **Database & Auth:** Firestore Enterprise (`tasty-db`, **9/9 composite indexes `READY`**, Pass 8 rules released) + Firebase Auth
- **Chakdaha Business Rules:**
  - Delivery `< ₹399`: `₹5/km` | `>= ₹399`: first `5 km` FREE, then `₹4/km` (max `18 km`)
  - Min Order: `0–5 km: ₹99` • `5–10 km: ₹249` • `10–18 km: ₹499`
  - Commission: **`0%`** | Platform Fee: `₹8` | GST u/s 9(5): `5%`
  - Sponsored Ad Plans (30 days): `₹1,499` (Starter) / `₹2,499` (Growth) / `₹3,999` (Top Banner)
- **Android Flutter Apps:**
  - `tasty_app/` — Customer App (`com.tasty.customer`)
  - `tasty_vendor_app/` — Restaurant Partner App (`com.tasty.vendor`)
  - `tasty_rider_app/` — Delivery Partner App (`com.tasty.rider`)

## Scripts & Tests
```bash
npm run check   # Syntax check server.js
npm test        # 31 Node unit, auth, security & resilience tests
npm run build   # Build React/Vite SPA (keep devDependencies pruned for Cloud Run)
```

For Flutter apps (`tasty_app/`, `tasty_vendor_app/`, `tasty_rider_app/`):
```bash
flutter analyze && flutter test
```

## CI/CD — Android APKs & AABs
Push to `main` (or run manually in **Actions → Build All Tasty Android APKs & AABs**) to build all 6 artifacts. Add `[skip ci]` to docs-only commits.

**Latest Verified Build:** [Run #53025908192](https://github.com/Doga1214/Tasty-/actions/runs/53025908192) (commit `a14facb` — Crisp White + Coral Orange UI)
- `tasty-customer-apk` (23.2 MB) / `tasty-customer-aab` (48.7 MB)
- `tasty-vendor-apk` (21.1 MB) / `tasty-vendor-aab` (44.6 MB)
- `tasty-rider-apk` (21.5 MB) / `tasty-rider-aab` (45.3 MB)

## Pre-Launch Checklist (Remaining)
- [ ] Sign in as Admin on live site and click **Load Sample Catalog** (populate real restaurants & `Meals under ₹299`)
- [ ] Run 1 end-to-end order test (`Place → Vendor Accept → Pickup OTP → Rider Deliver / Drop OTP → 5% Cashback`)
- [ ] Download APKs from Run #53025908192 and switch this GitHub repository back to **Private**
- [ ] Configure live keys in Cloud Run env / Secret Manager: `RAZORPAY_*`, WhatsApp Cloud API, Resend/Brevo Email OTP, `FIELD_ENCRYPTION_KEY`, Maps API
- [ ] Generate private **Release `.jks` keystore** + `android/key.properties` (already `.gitignore`d & wired in all 3 `build.gradle.kts`)
- [ ] Complete India compliance: Udyam MSME / Entity, **GST ECO u/s 9(5)**, **Central FSSAI**, Google Play Console (`US$25`)
- [ ] Upgrade Cloud Run from Starter Tier to Standard/Blaze billing before public launch (autoscaling, backups, uptime alerts, custom domain)

*(Security Note: Never commit `android/key.properties`, `*.jks`, or secret API keys.)*
