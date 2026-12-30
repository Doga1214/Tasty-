# Tasty — Chakdaha 18 km Food Delivery Platform

Multi-restaurant food delivery platform built for **Chakdaha, West Bengal (18 km radius)** with **0% restaurant commission**, closed-loop cashback wallet, OTP-verified pickup/drop handoff, Sponsored Ads, and 3 Android Flutter apps.

## Architecture
- **Backend & Admin Web Panel:** Node.js Express 5 + React/Vite/Tailwind v4 (`server.js`, `src/`, `lib/`)
- **Database & Auth:** Firestore Enterprise (`tasty-db`) + Firebase Auth
- **Hosting:** Google Cloud Run (`asia-southeast1`) — https://tasty-app-987225304322.asia-southeast1.run.app
- **Android Flutter Apps (`3.50.0`):**
  - `tasty_app/` — Customer App (`com.tasty.customer`)
  - `tasty_vendor_app/` — Restaurant Partner App (`com.tasty.vendor`)
  - `tasty_rider_app/` — Delivery Partner App (`com.tasty.rider`)

## Scripts
```bash
npm run check   # Syntax check server.js
npm test        # 18 Node unit & resilience tests
npm run build   # Build React/Vite SPA
```

## CI/CD — Build All 3 Android APKs & AABs
Push to `main` (or run manually in **Actions → Build All Tasty Android APKs & AABs**) to build and download:
- `tasty-customer-apk` / `tasty-customer-aab`
- `tasty-vendor-apk` / `tasty-vendor-aab`
- `tasty-rider-apk` / `tasty-rider-aab`

*(Note: Never commit `android/key.properties`, `*.jks`, or secret keys — use GitHub Secrets / Cloud Secret Manager.)*
