import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import {
  isWhatsAppConfigured,
  normalizeIndianPhone,
  sendWhatsAppOrderAlert,
  sendWhatsAppOtp,
  sendPushNotification,
} from './lib/notifications.js';
import {
  generateOtpCode,
  getOtpPepper,
  hashOtpCode,
  verifyOtpHash,
  buildPhoneUid,
  maskPhoneForDisplay,
} from './lib/whatsapp_auth.js';
import {
  isEmailOtpConfigured,
  normalizeEmailAddress,
  buildEmailDocKey,
  buildEmailUid,
  maskEmailForDisplay,
  sendEmailOtp,
} from './lib/email_auth.js';
import {
  buildOrdersCsv,
  buildSettlementsCsv,
  pickNearestOnlineRider,
} from './lib/operations.js';
import {
  isBannerActiveNow,
  groupItemsByRestaurant,
  isValidIndianPincode,
} from './lib/catalog_extensions.js';
import {
  createTtlCache,
  createRateLimiter,
  createCompressionMiddleware,
  securityHeadersMiddleware,
  createCircuitBreaker,
  createLatencyTracker,
  paginateArray,
  optimizeImageUrl,
  verifyRazorpayWebhookSignature,
  createErrorTracker,
  createOriginGuard,
  isSafePublicHttpsUrl,
  computeAuditHash,
  verifyAuditChain,
} from './lib/resilience.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const ADMIN_EMAIL = 's29706404@gmail.com';
const ALLOWED_ORDER_STATUSES = [
  'placed',
  'accepted',
  'preparing',
  'ready',
  'picked_up',
  'delivered',
  'cancelled',
];

const adminApp =
  getApps()[0] ||
  initializeApp({
    projectId: firebaseConfig.projectId,
  });

const adminAuth = getAuth(adminApp);
const db = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);
const adminMessaging = getMessaging(adminApp);

async function notifyOrderEvent({ recipientUid, orderId, orderNumber, statusLabel, title, channelId = 'tasty_orders' }) {
  try {
    if (!recipientUid) return;
    const privSnap = await db.collection('users_private').doc(recipientUid).get();
    if (!privSnap.exists) return;
    const priv = privSnap.data() || {};
    const tokens = Array.isArray(priv.fcmTokens) ? priv.fcmTokens : [];
    const tasks = [];
    if (tokens.length > 0) {
      tasks.push(
        sendPushNotification({
          messaging: adminMessaging,
          tokens,
          title: title || `Order ${orderNumber}`,
          body: statusLabel,
          data: { orderId, orderNumber, status: statusLabel },
          channelId,
        })
      );
    }
    if (priv.phone && isWhatsAppConfigured()) {
      tasks.push(
        sendWhatsAppOrderAlert({
          toPhone: priv.phone,
          orderNumber,
          statusLabel,
        })
      );
    }
    if (tasks.length > 0) await Promise.allSettled(tasks);
  } catch (err) {
    logJson('WARNING', 'order_notify_failed', { orderId, error: err?.message });
  }
}

const appCache = createTtlCache({ maxEntries: 500, defaultTtlMs: 30_000 });
const latencyTracker = createLatencyTracker({ maxSamples: 500 });
const errorTracker = createErrorTracker({ maxEntries: 100 });
const razorpayBreaker = createCircuitBreaker({
  name: 'razorpay',
  failureThreshold: 5,
  resetTimeoutMs: 30_000,
});

const perCustomerOrderLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 10,
  keyFn: (req) => `uid:${req.user?.uid || req.ip || 'anon'}`,
  message: 'Too many requests from your account. Please wait a minute and try again.',
});

function invalidateCatalogCache() {
  appCache.invalidatePrefix('catalog:');
  appCache.del('settings:config');
}

async function writeAuditLog({
  actorUid = '',
  actorEmail = '',
  action = '',
  targetType = '',
  targetId = '',
  summary = '',
  requestId = '',
}) {
  try {
    const metaRef = db.collection('audit_logs').doc('_chain_head');
    const entryRef = db.collection('audit_logs').doc();
    const ts = new Date().toISOString();
    await db.runTransaction(async (tx) => {
      const mSnap = await tx.get(metaRef);
      const prevHash = mSnap.exists ? String(mSnap.data().lastHash || 'GENESIS') : 'GENESIS';
      const seq = mSnap.exists ? Number(mSnap.data().seq || 0) + 1 : 1;
      const entry = {
        seq,
        prevHash,
        actorUid: String(actorUid).slice(0, 128),
        actorEmail: String(actorEmail).slice(0, 320),
        action: String(action).slice(0, 80),
        targetType: String(targetType).slice(0, 60),
        targetId: String(targetId).slice(0, 128),
        summary: String(summary).slice(0, 400),
        requestId: String(requestId).slice(0, 128),
        createdAt: ts,
      };
      entry.hash = computeAuditHash(prevHash, entry);
      tx.set(entryRef, entry);
      tx.set(metaRef, { lastHash: entry.hash, seq, updatedAt: ts });
    });
  } catch (err) {
    logJson('ERROR', 'audit_log_write_failed', { action, targetId, error: err?.message });
  }
}

function logJson(severity, message, extra = {}) {
  const line = JSON.stringify({
    severity,
    message,
    service: 'tasty-platform',
    timestamp: new Date().toISOString(),
    ...extra,
  });
  if (severity === 'ERROR') {
    console.error(line);
  } else {
    console.log(line);
  }
}

const app = express();
app.set('trust proxy', 1);

// Force HTTPS redirect on Cloud Run ingress
app.use((req, res, next) => {
  if (process.env.K_SERVICE && req.headers['x-forwarded-proto'] === 'http') {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    if (host) return res.redirect(301, `https://${host}${req.originalUrl}`);
  }
  return next();
});

app.disable('x-powered-by');
app.use(securityHeadersMiddleware());
app.use(createCompressionMiddleware({ minBytes: 1024 }));
const ALLOWED_WEB_ORIGINS = [
  'https://tasty-app-987225304322.asia-southeast1.run.app',
  'https://tasty-app-mzpiuc65oa-as.a.run.app',
];
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_WEB_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    maxAge: 600,
  })
);
app.use(
  createOriginGuard({
    allowedOrigins: ALLOWED_WEB_ORIGINS,
  })
);
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      if (req.originalUrl && req.originalUrl.startsWith('/api/payments/razorpay/webhook')) {
        req.rawBody = buf;
      }
    },
  })
);

// Request trace ID, structured JSON logging, and rolling p95 latency tracking
app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  const cloudTrace = String(req.headers['x-cloud-trace-context'] || '').split('/')[0];
  const reqId = String(req.headers['x-request-id'] || cloudTrace || crypto.randomUUID());
  req.requestId = reqId;
  res.setHeader('X-Request-Id', reqId);

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    if (req.path.startsWith('/api/')) {
      latencyTracker.record(durationMs, res.statusCode);
      if (req.path !== '/api/health') {
        logJson(res.statusCode >= 500 ? 'ERROR' : 'INFO', 'api_request', {
          requestId: reqId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          latencyMs: Math.round(durationMs * 100) / 100,
          uid: req.user?.uid || '',
        });
      }
    }
  });
  next();
});

const apiRateLimiter = createRateLimiter({ windowMs: 60_000, max: 120 });
const writeRateLimiter = createRateLimiter({ windowMs: 60_000, max: 25 });
app.use('/api/', apiRateLimiter);
app.use('/api/orders', (req, res, next) => (req.method === 'POST' ? writeRateLimiter(req, res, next) : next()));
app.use('/api/public/account-deletion', writeRateLimiter);
app.use('/api/grievances', writeRateLimiter);
app.use('/api/errors', writeRateLimiter);
app.use('/api/payments/', writeRateLimiter);

app.use(
  [
    '/api/admin/restaurants',
    '/api/admin/menu-items',
    '/api/admin/coupons',
    '/api/admin/campaigns',
    '/api/admin/settings',
    '/api/admin/seed',
    '/api/vendor/restaurants',
    '/api/vendor/menu',
  ],
  (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      res.on('finish', () => {
        if (res.statusCode < 400) invalidateCatalogCache();
      });
    }
    next();
  }
);

const AD_PLANS = {
  starter: { label: 'Starter (Search Boost)', placement: 'search_top', feeInr: 1499 },
  growth: { label: 'Growth (Featured Card)', placement: 'featured_card', feeInr: 2499 },
  top_banner: { label: 'Top Banner (Home + Search)', placement: 'home_banner', feeInr: 3999 },
};

const DEFAULT_SETTINGS = {
  brandName: 'Tasty',
  launchCity: 'Chakdaha',
  maxDeliveryRadiusKm: 18,
  ratePerKmBelowThreshold: 5,
  freeDeliveryMinOrder: 399,
  freeDeliveryKm: 5,
  ratePerKmAfterFreeKm: 4,
  minOrder0To5Km: 99,
  minOrder5To10Km: 249,
  minOrder10To18Km: 499,
  cashbackPct: 5,
  maxCashbackPerOrder: 30,
  platformFee: 8,
  baseDeliveryFee: 25,
  gstFoodPct: 5,
  gstDeliveryPct: 5,
  defaultCommissionPct: 0,
  paymentGateway: 'razorpay',
  supportEmail: 'support@tastyapp.in',
  supportPhone: '+91-9876543210',
  grievanceOfficerName: 'Grievance Officer (Update in Admin)',
  grievanceOfficerEmail: ADMIN_EMAIL,
  grievanceOfficerPhone: '+91-9876543210',
  companyLegalName: 'Tasty Foods Private Limited (Draft)',
  companyAddress: 'Chakdaha, Nadia, West Bengal — Update exact office address in Admin Settings',
  fssaiCentralLicense: 'Pending Central FSSAI License',
  gstin: 'Pending GSTIN',
};

function getMinOrderForDistance(distanceKm, settings) {
  const d = Math.max(0, Number(distanceKm) || 0);
  if (d <= 5) return toSafeNumber(settings.minOrder0To5Km, 99, 0, 5000);
  if (d <= 10) return toSafeNumber(settings.minOrder5To10Km, 249, 0, 5000);
  return toSafeNumber(settings.minOrder10To18Km, 499, 0, 10000);
}

function haversineRoadKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const straightKm = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0.5, Math.round(straightKm * 1.25 * 10) / 10);
}

function calculateDeliveryFee(distanceKm, subtotalAfterDiscount, settings) {
  const maxKm = toSafeNumber(settings.maxDeliveryRadiusKm, 18, 1, 50);
  const d = Math.max(0, Math.round((Number(distanceKm) || 0) * 10) / 10);
  if (d > maxKm) {
    return {
      allowed: false,
      fee: 0,
      distanceKm: d,
      maxKm,
      reason: `Delivery is currently available within ${maxKm} km of ${settings.launchCity || 'Chakdaha'}.`,
    };
  }
  const minRequired = getMinOrderForDistance(d, settings);
  if (subtotalAfterDiscount < minRequired) {
    return {
      allowed: false,
      fee: 0,
      distanceKm: d,
      maxKm,
      minRequired,
      reason: `Minimum order for ${d} km delivery is ₹${minRequired}. Add ₹${Math.round((minRequired - subtotalAfterDiscount) * 100) / 100} more.`,
    };
  }
  const threshold = toSafeNumber(settings.freeDeliveryMinOrder, 399, 0, 50000);
  const freeKm = toSafeNumber(settings.freeDeliveryKm, 5, 0, 30);
  const rateBelow = toSafeNumber(settings.ratePerKmBelowThreshold, 5, 0, 100);
  const rateAfter = toSafeNumber(settings.ratePerKmAfterFreeKm, 4, 0, 100);

  if (subtotalAfterDiscount >= threshold) {
    const billableKm = Math.max(0, Math.round((d - freeKm) * 10) / 10);
    const fee = Math.round(billableKm * rateAfter * 100) / 100;
    return {
      allowed: true,
      fee,
      distanceKm: d,
      maxKm,
      minRequired,
      ruleLabel:
        billableKm === 0
          ? `FREE (₹${threshold}+ within ${freeKm} km)`
          : `${freeKm} km FREE + ₹${rateAfter}/km (${billableKm} km)`,
    };
  }
  const fee = Math.round(d * rateBelow * 100) / 100;
  return {
    allowed: true,
    fee,
    distanceKm: d,
    maxKm,
    minRequired,
    ruleLabel: `₹${rateBelow}/km (${d} km)`,
  };
}

function nowIso() {
  return new Date().toISOString();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanString(value, maxLen = 200) {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function toSafeNumber(value, fallback = 0, min = 0, max = 100000) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function isSafeUrl(url) {
  return isSafePublicHttpsUrl(url);
}

function isValidEmail(email) {
  return (
    typeof email === 'string' &&
    email.length <= 320 &&
    /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)
  );
}

function isValidPhone(phone) {
  if (!phone) return true;
  return typeof phone === 'string' && /^[+]?[0-9\s-]{8,18}$/.test(phone);
}

function isValidPincode(pin) {
  if (!pin) return true;
  return typeof pin === 'string' && /^[1-9][0-9]{5}$/.test(pin);
}

function randomOtp() {
  return String(crypto.randomInt(1000, 10000));
}

function isAdminToken(decoded) {
  return (
    Boolean(decoded) &&
    decoded.email === ADMIN_EMAIL &&
    decoded.email_verified === true
  );
}

async function getSettings() {
  return appCache.getOrLoad(
    'settings:config',
    async () => {
      const snap = await db.collection('platform_settings').doc('config').get();
      return snap.exists
        ? { ...DEFAULT_SETTINGS, ...snap.data() }
        : { ...DEFAULT_SETTINGS, updatedAt: nowIso() };
    },
    60_000
  );
}

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing Authorization Bearer token' });
    }
    const idToken = header.slice(7).trim();
    if (!idToken) {
      return res.status(401).json({ error: 'Empty ID token' });
    }
    // checkRevoked=true rejects tokens invalidated by logout-all or security events
    const decoded = await adminAuth.verifyIdToken(idToken, true);
    req.user = decoded;
    req.isAdmin = isAdminToken(decoded);
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid, revoked, or expired authentication token' });
  }
}

function requireAdmin(req, res, next) {
  if (!req.isAdmin) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  if (
    process.env.ENFORCE_ADMIN_MFA === 'true' &&
    !req.user?.firebase?.sign_in_second_factor
  ) {
    return res.status(403).json({
      error: 'Two-factor authentication (MFA) is required for admin access.',
      mfaRequired: true,
    });
  }
  next();
}

function sortByCreatedDesc(items) {
  return items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

// ---------------------------------------------------------------------------
// Public Legal & Play Store Compliance HTML Pages
// ---------------------------------------------------------------------------
function renderLegalPage({ title, subtitle, bodyHtml, settings }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — ${escapeHtml(settings.brandName)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #fafaf9; color: #1c1917; line-height: 1.65; }
    header { background: linear-gradient(135deg, #ea580c, #c2410c); color: #fff; padding: 36px 20px; }
    .wrap { max-width: 820px; margin: 0 auto; }
    header a { color: #ffedd5; text-decoration: none; font-weight: 600; font-size: 14px; }
    h1 { margin: 10px 0 6px; font-size: 28px; }
    main { max-width: 820px; margin: -18px auto 48px; padding: 0 16px; }
    .card { background: #fff; border: 1px solid #e7e5e4; border-radius: 16px; padding: 28px; box-shadow: 0 4px 20px rgba(0,0,0,0.04); }
    h2 { font-size: 18px; margin: 22px 0 8px; color: #9a3412; }
    p, li { color: #44403c; font-size: 15px; }
    .box { background: #fff7ed; border: 1px solid #fed7aa; border-radius: 12px; padding: 14px 16px; margin: 14px 0; }
    label { display: block; font-weight: 600; font-size: 14px; margin: 12px 0 4px; }
    input, textarea, select { width: 100%; padding: 10px 12px; border: 1px solid #d6d3d1; border-radius: 10px; font-size: 14px; font-family: inherit; }
    button { margin-top: 14px; background: #ea580c; color: #fff; border: 0; padding: 11px 20px; border-radius: 10px; font-weight: 700; cursor: pointer; font-size: 14px; }
    button:hover { background: #c2410c; }
    footer { text-align: center; color: #78716c; font-size: 13px; padding: 16px 20px 36px; }
    footer a { color: #ea580c; margin: 0 8px; text-decoration: none; }
    .msg { display: none; margin-top: 12px; padding: 12px; border-radius: 10px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; font-weight: 600; }
    .err { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
  </style>
</head>
<body>
  <header>
    <div class="wrap">
      <a href="/">&larr; Back to ${escapeHtml(settings.brandName)} Hub</a>
      <h1>${escapeHtml(title)}</h1>
      <p style="margin:0;color:#ffedd5">${escapeHtml(subtitle)}</p>
    </div>
  </header>
  <main><div class="card">${bodyHtml}</div></main>
  <footer>
    <div>${escapeHtml(settings.companyLegalName)} &bull; FSSAI: ${escapeHtml(settings.fssaiCentralLicense)} &bull; GSTIN: ${escapeHtml(settings.gstin)}</div>
    <div style="margin-top:6px">
      <a href="/privacy-policy">Privacy Policy</a>
      <a href="/terms">Terms &amp; Conditions</a>
      <a href="/refund-policy">Refund Policy</a>
      <a href="/delete-account">Delete Account</a>
    </div>
  </footer>
</body>
</html>`;
}

app.get('/privacy-policy', async (_req, res) => {
  const settings = await getSettings();
  res.type('html').send(
    renderLegalPage({
      title: 'Privacy Policy',
      subtitle: 'Draft policy for review before production Play Store launch',
      settings,
      bodyHtml: `
        <p><strong>Effective Date:</strong> December 29, 2026</p>
        <p>${escapeHtml(settings.companyLegalName)} ("${escapeHtml(settings.brandName)}") operates a multi-restaurant food ordering and delivery platform in India. This Privacy Policy explains how we collect, use, store, and protect your personal information.</p>
        <h2>1. Information We Collect</h2>
        <ul>
          <li>Account details: name, email address, profile photo (via Google Sign-In), and phone number.</li>
          <li>Delivery details: saved street addresses, landmarks, and optional order instructions.</li>
          <li>Order &amp; payment metadata: ordered items, totals, GST breakdown, and payment status (card/UPI credentials are handled by PCI-DSS compliant payment partners).</li>
          <li>Location data (when granted): approximate or precise location to show nearby restaurants and deliver orders accurately.</li>
        </ul>
        <h2>2. How We Use Information</h2>
        <ul>
          <li>To process orders, coordinate pickup and delivery with partner restaurants and delivery partners, and calculate applicable taxes (including GST under Section 9(5) of the CGST Act).</li>
          <li>To send order status updates, resolve complaints, and prevent fraud.</li>
        </ul>
        <h2>3. Data Retention &amp; Account Deletion</h2>
        <p>You may request deletion of your account and personal profile directly inside the Tasty app or via our <a href="/delete-account">Account Deletion page</a>. Order/invoice records required under Indian tax laws (GST/accounting) may be retained solely as legally mandated.</p>
        <h2>4. Grievance Officer &amp; Contact</h2>
        <div class="box">
          <strong>${escapeHtml(settings.grievanceOfficerName)}</strong><br/>
          Email: ${escapeHtml(settings.grievanceOfficerEmail)}<br/>
          Phone: ${escapeHtml(settings.grievanceOfficerPhone)}<br/>
          Address: ${escapeHtml(settings.companyAddress)}
        </div>
      `,
    })
  );
});

app.get('/terms', async (_req, res) => {
  const settings = await getSettings();
  res.type('html').send(
    renderLegalPage({
      title: 'Terms & Conditions',
      subtitle: 'Consumer Protection (E-Commerce) Rules Disclosures — Draft',
      settings,
      bodyHtml: `
        <p>By using ${escapeHtml(settings.brandName)}, you agree to these terms governing orders placed through our multi-restaurant marketplace.</p>
        <h2>1. Marketplace Role &amp; Food Quality</h2>
        <p>${escapeHtml(settings.brandName)} connects customers with independent partner restaurants holding valid FSSAI registrations/licenses. Each restaurant is responsible for food preparation, hygiene, allergens, and accurate menu descriptions.</p>
        <h2>2. Pricing, GST &amp; Fees</h2>
        <p>Menu prices, delivery fees, platform fees (${escapeHtml(settings.platformFee)} INR base), discounts, and applicable GST (${escapeHtml(settings.gstFoodPct)}% under Section 9(5) on restaurant services) are shown transparently before checkout.</p>
        <h2>3. Sponsored Listings &amp; Ranking</h2>
        <p>Restaurants are ranked by relevance, ratings, delivery time, and availability. Any paid/promoted placements will be clearly labeled as Sponsored.</p>
        <h2>4. Grievance Redressal</h2>
        <div class="box">
          <strong>Grievance Officer:</strong> ${escapeHtml(settings.grievanceOfficerName)}<br/>
          <strong>Email:</strong> ${escapeHtml(settings.grievanceOfficerEmail)} | <strong>Phone:</strong> ${escapeHtml(settings.grievanceOfficerPhone)}<br/>
          <strong>SLA:</strong> Complaints are acknowledged within 48 hours and resolved within 1 month of receipt.
        </div>
        <h2>5. Entity Details</h2>
        <p>${escapeHtml(settings.companyLegalName)}<br/>Address: ${escapeHtml(settings.companyAddress)}<br/>Central FSSAI: ${escapeHtml(settings.fssaiCentralLicense)} | GSTIN: ${escapeHtml(settings.gstin)}</p>
      `,
    })
  );
});

app.get('/refund-policy', async (_req, res) => {
  const settings = await getSettings();
  res.type('html').send(
    renderLegalPage({
      title: 'Refund & Cancellation Policy',
      subtitle: 'Transparent rules for food order cancellations and refunds',
      settings,
      bodyHtml: `
        <h2>1. Order Cancellations</h2>
        <ul>
          <li><strong>Before Restaurant Acceptance:</strong> Full refund with no cancellation fee.</li>
          <li><strong>After Preparation Begins:</strong> Cancellation may be declined or incur charges up to 100% of food cost because food is perishable.</li>
        </ul>
        <h2>2. Missing, Wrong, or Damaged Items</h2>
        <p>Please report issues within 2 hours of delivery with order ID and photos via Help &amp; Support or email <strong>${escapeHtml(settings.supportEmail)}</strong>.</p>
        <h2>3. Refund Timeline</h2>
        <p>Approved online refunds are initiated back to the original payment source within 24 hours and typically reflect within 5–7 business days depending on your bank/UPI provider.</p>
      `,
    })
  );
});

app.get('/delete-account', async (_req, res) => {
  const settings = await getSettings();
  res.type('html').send(
    renderLegalPage({
      title: 'Delete Your Tasty Account',
      subtitle: 'Play Store Data & Account Deletion Request',
      settings,
      bodyHtml: `
        <p>You can delete your ${escapeHtml(settings.brandName)} account immediately inside the Android app under <strong>Profile &rarr; Delete Account</strong>, or submit a verified deletion request below.</p>
        <div class="box">
          <strong>What gets deleted:</strong> Profile name, email, phone number, and saved delivery addresses.<br/>
          <strong>What may be retained:</strong> Completed tax/GST invoice records strictly as required by Indian law.
        </div>
        <form id="delForm">
          <label for="name">Full Name</label>
          <input id="name" required maxlength="100" placeholder="Your registered name" />
          <label for="email">Registered Email Address</label>
          <input id="email" type="email" required maxlength="320" placeholder="you@example.com" />
          <label for="reason">Additional Notes (Optional)</label>
          <textarea id="reason" rows="3" maxlength="1000" placeholder="Reason for account deletion"></textarea>
          <button type="submit">Submit Deletion Request</button>
          <div id="statusMsg" class="msg"></div>
        </form>
        <script>
          document.getElementById('delForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const msg = document.getElementById('statusMsg');
            msg.style.display = 'block';
            msg.className = 'msg';
            msg.textContent = 'Submitting request...';
            try {
              const res = await fetch('/api/public/account-deletion', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: document.getElementById('name').value,
                  email: document.getElementById('email').value,
                  message: document.getElementById('reason').value || 'User requested account deletion via web portal.'
                })
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Failed to submit request');
              msg.textContent = 'Request submitted! Ticket ID: ' + data.id + '. Our team will process deletion within 48 hours.';
              e.target.reset();
            } catch (err) {
              msg.className = 'msg err';
              msg.textContent = err.message;
            }
          });
        </script>
      `,
    })
  );
});

// ---------------------------------------------------------------------------
// Public API Routes
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'tasty-platform', timestamp: nowIso() });
});

app.get('/api/config', async (_req, res) => {
  try {
    const settings = await getSettings();
    res.json({
      brandName: settings.brandName,
      launchCity: settings.launchCity,
      maxDeliveryRadiusKm: settings.maxDeliveryRadiusKm,
      ratePerKmBelowThreshold: settings.ratePerKmBelowThreshold,
      freeDeliveryMinOrder: settings.freeDeliveryMinOrder,
      freeDeliveryKm: settings.freeDeliveryKm,
      ratePerKmAfterFreeKm: settings.ratePerKmAfterFreeKm,
      minOrder0To5Km: settings.minOrder0To5Km,
      minOrder5To10Km: settings.minOrder5To10Km,
      minOrder10To18Km: settings.minOrder10To18Km,
      cashbackPct: settings.cashbackPct,
      maxCashbackPerOrder: settings.maxCashbackPerOrder,
      adPlans: AD_PLANS,
      platformFee: settings.platformFee,
      baseDeliveryFee: settings.baseDeliveryFee,
      gstFoodPct: settings.gstFoodPct,
      gstDeliveryPct: settings.gstDeliveryPct,
      defaultCommissionPct: settings.defaultCommissionPct,
      paymentGateway: 'razorpay',
      razorpayConfigured: Boolean(
        process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
      ),
      whatsappConfigured: isWhatsAppConfigured(),
      emailOtpConfigured: isEmailOtpConfigured(),
      fcmReady: true,
      supportEmail: settings.supportEmail,
      supportPhone: settings.supportPhone,
      grievanceOfficerName: settings.grievanceOfficerName,
      grievanceOfficerEmail: settings.grievanceOfficerEmail,
      grievanceOfficerPhone: settings.grievanceOfficerPhone,
      companyLegalName: settings.companyLegalName,
      fssaiCentralLicense: settings.fssaiCentralLicense,
      gstin: settings.gstin,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load platform config' });
  }
});

app.get('/api/catalog/restaurants', async (req, res) => {
  try {
    const q = cleanString(req.query.q, 80).toLowerCase();
    const city = cleanString(req.query.city, 80).toLowerCase();
    const vegOnly = req.query.vegOnly === 'true';

    const baseList = await appCache.getOrLoad(
      'catalog:restaurants',
      async () => {
        const [snap, campSnap] = await Promise.all([
          db.collection('restaurants').where('isApproved', '==', true).get(),
          db.collection('sponsored_campaigns').where('isActive', '==', true).get(),
        ]);
        const todayIso = nowIso().slice(0, 10);
        const rankWeight = { home_banner: 3, featured_card: 2, search_top: 1 };
        const sponsoredMap = new Map();
        for (const d of campSnap.docs) {
          const c = d.data();
          if (c.endDate && c.endDate < todayIso) continue;
          if (c.startDate && c.startDate > todayIso) continue;
          const existing = sponsoredMap.get(c.restaurantId);
          const w = rankWeight[c.placement] || 1;
          if (!existing || w > existing.weight) {
            sponsoredMap.set(c.restaurantId, {
              placement: c.placement || 'search_top',
              plan: c.plan || 'starter',
              weight: w,
            });
          }
        }

        const loaded = snap.docs.map((doc) => {
          const { ownerId, commissionPct, gstNumber, ...pub } = doc.data();
          const sp = sponsoredMap.get(doc.id);
          return {
            id: doc.id,
            ...pub,
            imageUrl: optimizeImageUrl(pub.imageUrl),
            isSponsored: Boolean(sp),
            sponsoredPlacement: sp?.placement || '',
            sponsoredWeight: sp?.weight || 0,
            sponsoredLabel: sp ? 'Sponsored' : '',
          };
        });
        loaded.sort(
          (a, b) =>
            Number(b.sponsoredWeight || 0) - Number(a.sponsoredWeight || 0) ||
            Number(b.isFeatured || 0) - Number(a.isFeatured || 0) ||
            Number(b.rating || 0) - Number(a.rating || 0)
        );
        return loaded;
      },
      30_000
    );

    let list = baseList;
    if (city) list = list.filter((r) => String(r.city || '').toLowerCase().includes(city));
    if (vegOnly) list = list.filter((r) => Boolean(r.isVegOnly));
    if (q) {
      list = list.filter(
        (r) =>
          String(r.name || '').toLowerCase().includes(q) ||
          String(r.cuisine || '').toLowerCase().includes(q) ||
          String(r.city || '').toLowerCase().includes(q)
      );
    }

    const { items, pagination } = paginateArray(list, req.query, 50, 100);
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({ restaurants: items, pagination });
  } catch (err) {
    logJson('ERROR', 'catalog_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Failed to fetch restaurants' });
  }
});

app.get('/api/catalog/restaurants/:id', async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    const cacheKey = `catalog:restaurant:${id}`;
    const cached = appCache.get(cacheKey);
    if (cached) {
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
      return res.json(cached);
    }
    const restSnap = await db.collection('restaurants').doc(id).get();
    if (!restSnap.exists || !restSnap.data().isApproved) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }
    const { ownerId, commissionPct, gstNumber, ...pubRest } = restSnap.data();
    const [menuSnap, revSnap] = await Promise.all([
      db.collection('menu_items').where('restaurantId', '==', id).get(),
      db.collection('reviews').where('restaurantId', '==', id).limit(20).get(),
    ]);
    const menuItems = menuSnap.docs.map((d) => {
      const { vendorId, ...pubItem } = d.data();
      return { id: d.id, ...pubItem, imageUrl: optimizeImageUrl(pubItem.imageUrl) };
    });
    const reviews = sortByCreatedDesc(
      revSnap.docs.map((d) => {
        const { orderId, customerId, ...pubRev } = d.data();
        return { id: d.id, ...pubRev };
      })
    );
    const payload = {
      restaurant: { id: restSnap.id, ...pubRest, imageUrl: optimizeImageUrl(pubRest.imageUrl) },
      menuItems,
      reviews,
    };
    appCache.set(cacheKey, payload, 30_000);
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch restaurant details' });
  }
});

app.get('/api/catalog/coupons', async (_req, res) => {
  try {
    const coupons = await appCache.getOrLoad(
      'catalog:coupons',
      async () => {
        const snap = await db.collection('coupons').where('isActive', '==', true).get();
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      },
      60_000
    );
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    res.json({ coupons });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch coupons' });
  }
});

app.get('/api/catalog/deals', async (req, res) => {
  try {
    const maxPrice = toSafeNumber(req.query.maxPrice, 299, 50, 2000);
    const vegOnly = req.query.vegOnly === 'true';
    const q = cleanString(req.query.q, 80).toLowerCase();
    const baseDeals = await appCache.getOrLoad(
      'catalog:deals:all',
      async () => {
        const [restSnap, menuSnap] = await Promise.all([
          db.collection('restaurants').where('isApproved', '==', true).get(),
          db.collection('menu_items').where('isAvailable', '==', true).limit(300).get(),
        ]);
        const restMap = new Map();
        for (const d of restSnap.docs) {
          const { ownerId, commissionPct, gstNumber, ...pub } = d.data();
          if (pub.isOpen !== false) {
            restMap.set(d.id, { id: d.id, ...pub });
          }
        }
        const items = [];
        for (const d of menuSnap.docs) {
          const { vendorId, ...m } = d.data();
          const rest = restMap.get(m.restaurantId);
          if (!rest) continue;
          const price = Number(m.price || 0);
          const originalPrice = Number(m.originalPrice || m.mrp || 0);
          const discountPct =
            originalPrice > price && price > 0
              ? Math.round(((originalPrice - price) / originalPrice) * 100)
              : 0;
          items.push({
            id: d.id,
            restaurantId: rest.id,
            restaurantName: rest.name || 'Kitchen',
            restaurantRating: Number(rest.rating || 4.5),
            deliveryTimeMins: Number(rest.deliveryTimeMins || 30),
            deliveryFee: Number(rest.deliveryFee || 0),
            name: m.name || 'Dish',
            description: m.description || '',
            category: m.category || 'Recommended',
            price,
            originalPrice: originalPrice > price ? originalPrice : 0,
            discountPct,
            imageUrl: optimizeImageUrl(m.imageUrl || rest.imageUrl || ''),
            isVeg: m.isVeg !== false,
            isBestseller: Boolean(m.isBestseller),
            isAvailable: true,
          });
        }
        items.sort((a, b) => {
          if (a.isBestseller !== b.isBestseller) return b.isBestseller ? 1 : -1;
          if (b.discountPct !== a.discountPct) return b.discountPct - a.discountPct;
          return a.price - b.price;
        });
        return items;
      },
      30_000
    );

    const filtered = baseDeals.filter((item) => {
      if (item.price > maxPrice) return false;
      if (vegOnly && !item.isVeg) return false;
      if (q) {
        const hay = `${item.name} ${item.category} ${item.restaurantName} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({ deals: filtered.slice(0, 40), maxPrice });
  } catch (err) {
    logJson('ERROR', 'deals_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Failed to load meal deals' });
  }
});

app.post('/api/public/account-deletion', async (req, res) => {
  try {
    const name = cleanString(req.body?.name, 100);
    const email = cleanString(req.body?.email, 320);
    const message = cleanString(req.body?.message, 1500);
    if (!name || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Valid name and email are required' });
    }
    const ts = nowIso();
    const docRef = await db.collection('grievances').add({
      ownerId: 'web_deletion_request',
      name,
      email,
      type: 'account_deletion',
      orderId: '',
      subject: `Account Deletion Request: ${email}`,
      message: message || 'Account deletion requested via public web form.',
      status: 'open',
      createdAt: ts,
      updatedAt: ts,
    });
    res.status(201).json({ id: docRef.id, status: 'open' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit deletion request' });
  }
});

// ---------------------------------------------------------------------------
// Authenticated User Routes
// ---------------------------------------------------------------------------
const whatsappOtpIpLimiter = createRateLimiter({
  windowMs: 10 * 60_000,
  max: 8,
  keyFn: (req) => `waotp:${req.ip || 'anon'}`,
  message: 'Too many OTP requests. Please wait 10 minutes before trying again.',
});

app.post('/api/auth/whatsapp/send-otp', whatsappOtpIpLimiter, async (req, res) => {
  try {
    const normalized = normalizeIndianPhone(req.body?.phone);
    if (!normalized) {
      return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
    }
    if (!isWhatsAppConfigured()) {
      return res.status(503).json({
        configured: false,
        error:
          'WhatsApp OTP login is not configured yet. Please add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID on the server, or continue with Google Sign-In.',
      });
    }
    const pepper = getOtpPepper();
    if (!pepper || pepper.length < 8) {
      return res.status(503).json({
        configured: false,
        error: 'WhatsApp OTP secret is not configured on the server.',
      });
    }

    const challengeRef = db.collection('whatsapp_otp_challenges').doc(normalized);
    const nowMs = Date.now();
    const existing = await challengeRef.get();
    if (existing.exists) {
      const data = existing.data() || {};
      const lastSentMs = Number(data.lastSentMs || 0);
      if (nowMs - lastSentMs < 45_000) {
        const waitSec = Math.ceil((45_000 - (nowMs - lastSentMs)) / 1000);
        return res.status(429).json({
          error: `Please wait ${waitSec}s before requesting another OTP.`,
          retryAfterSec: waitSec,
        });
      }
      const hourWindowMs = Number(data.hourWindowMs || nowMs);
      const sentCountHour = nowMs - hourWindowMs > 3600_000 ? 0 : Number(data.sentCountHour || 0);
      if (sentCountHour >= 5) {
        return res.status(429).json({
          error: 'Hourly OTP limit reached for this number. Please try again later.',
        });
      }
    }

    const otp = generateOtpCode();
    const sendResult = await sendWhatsAppOtp({ toPhone: normalized, otp });
    if (!sendResult.sent) {
      logJson('WARNING', 'whatsapp_otp_send_failed', {
        requestId: req.requestId,
        status: sendResult.status || 0,
        reason: sendResult.reason || 'provider_error',
      });
      return res.status(502).json({
        error: 'Could not deliver OTP on WhatsApp right now. Please try again or use Google Sign-In.',
      });
    }

    const prevData = existing.exists ? existing.data() || {} : {};
    const prevWindow = Number(prevData.hourWindowMs || nowMs);
    const sameWindow = nowMs - prevWindow <= 3600_000;
    await challengeRef.set({
      phone: normalized,
      otpHash: hashOtpCode(normalized, otp, pepper),
      expiresAtMs: nowMs + 5 * 60_000,
      lastSentMs: nowMs,
      hourWindowMs: sameWindow ? prevWindow : nowMs,
      sentCountHour: sameWindow ? Number(prevData.sentCountHour || 0) + 1 : 1,
      attempts: 0,
      createdAt: nowIso(),
    });

    res.json({
      ok: true,
      maskedPhone: maskPhoneForDisplay(normalized),
      expiresInSec: 300,
      resendAfterSec: 45,
    });
  } catch (err) {
    logJson('ERROR', 'whatsapp_send_otp_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Unable to send WhatsApp OTP right now.' });
  }
});

app.post('/api/auth/whatsapp/verify-otp', whatsappOtpIpLimiter, async (req, res) => {
  try {
    const normalized = normalizeIndianPhone(req.body?.phone);
    const otpInput = String(req.body?.otp || '').replace(/\D/g, '');
    if (!normalized || otpInput.length !== 6) {
      return res.status(400).json({ error: 'Enter a valid mobile number and 6-digit OTP.' });
    }
    if (!isWhatsAppConfigured()) {
      return res.status(503).json({
        configured: false,
        error:
          'WhatsApp OTP login is not configured yet. Please continue with Google Sign-In.',
      });
    }
    const pepper = getOtpPepper();
    if (!pepper || pepper.length < 8) {
      return res.status(503).json({ configured: false, error: 'WhatsApp OTP secret is not configured.' });
    }

    const challengeRef = db.collection('whatsapp_otp_challenges').doc(normalized);
    const nowMs = Date.now();
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(challengeRef);
      if (!snap.exists) {
        const e = new Error('OTP expired or not requested. Please request a new OTP.');
        e.statusCode = 400;
        throw e;
      }
      const data = snap.data() || {};
      if (nowMs > Number(data.expiresAtMs || 0)) {
        tx.delete(challengeRef);
        const e = new Error('OTP has expired. Please request a new OTP.');
        e.statusCode = 400;
        throw e;
      }
      const attempts = Number(data.attempts || 0);
      if (attempts >= 5) {
        tx.delete(challengeRef);
        const e = new Error('Too many wrong attempts. Please request a new OTP.');
        e.statusCode = 429;
        throw e;
      }
      const ok = verifyOtpHash(normalized, otpInput, data.otpHash, pepper);
      if (!ok) {
        tx.update(challengeRef, { attempts: attempts + 1 });
        const e = new Error('Invalid OTP code. Please check WhatsApp and try again.');
        e.statusCode = 401;
        throw e;
      }
      // Single-use OTP: delete immediately upon verification
      tx.delete(challengeRef);
    });

    const uid = buildPhoneUid(normalized);
    const e164Phone = `+${normalized}`;
    let isNewUser = false;
    try {
      await adminAuth.getUser(uid);
    } catch (err) {
      if (err?.code === 'auth/user-not-found') {
        isNewUser = true;
        await adminAuth.createUser({
          uid,
          phoneNumber: e164Phone,
          displayName: `Tasty User ${normalized.slice(-4)}`,
        });
      } else {
        throw err;
      }
    }

    const customToken = await adminAuth.createCustomToken(uid, {
      authProvider: 'whatsapp',
      phone_verified: true,
    });

    await db.collection('users_private').doc(uid).set(
      {
        uid,
        phone: e164Phone,
        authProvider: 'whatsapp',
        updatedAt: nowIso(),
      },
      { merge: true }
    );

    await writeAuditLog({
      actorUid: uid,
      actorEmail: '',
      action: 'auth.whatsapp_login',
      targetType: 'user',
      targetId: uid,
      summary: `phone=${maskPhoneForDisplay(normalized)} isNewUser=${isNewUser}`,
      requestId: req.requestId,
    });

    res.json({
      customToken,
      maskedPhone: maskPhoneForDisplay(normalized),
      isNewUser,
    });
  } catch (err) {
    if (err?.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    logJson('ERROR', 'whatsapp_verify_otp_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Could not verify OTP right now. Please try again.' });
  }
});

app.post('/api/auth/email/send-otp', whatsappOtpIpLimiter, async (req, res) => {
  try {
    const normalized = normalizeEmailAddress(req.body?.email);
    if (!normalized) {
      return res.status(400).json({ error: 'Enter a valid email address (e.g. name@gmail.com).' });
    }
    if (normalized === ADMIN_EMAIL.toLowerCase()) {
      return res.status(403).json({
        error: 'Admin account must sign in with verified Google Sign-In.',
      });
    }
    if (!isEmailOtpConfigured()) {
      return res.status(503).json({
        configured: false,
        error:
          'Email OTP gateway is not configured yet. Please add RESEND_API_KEY (or BREVO_API_KEY) and EMAIL_FROM on the server, or continue with Google Sign-In.',
      });
    }
    const pepper =
      process.env.EMAIL_OTP_SECRET ||
      process.env.RESEND_API_KEY ||
      process.env.BREVO_API_KEY ||
      getOtpPepper();
    if (!pepper || pepper.length < 8) {
      return res.status(503).json({
        configured: false,
        error: 'Email OTP secret is not configured on the server.',
      });
    }

    const docKey = buildEmailDocKey(normalized);
    const challengeRef = db.collection('email_otp_challenges').doc(docKey);
    const nowMs = Date.now();
    const existing = await challengeRef.get();
    if (existing.exists) {
      const data = existing.data() || {};
      const lastSentMs = Number(data.lastSentMs || 0);
      if (nowMs - lastSentMs < 45_000) {
        const waitSec = Math.ceil((45_000 - (nowMs - lastSentMs)) / 1000);
        return res.status(429).json({
          error: `Please wait ${waitSec}s before requesting another OTP.`,
          retryAfterSec: waitSec,
        });
      }
      const hourWindowMs = Number(data.hourWindowMs || nowMs);
      const sentCountHour = nowMs - hourWindowMs > 3600_000 ? 0 : Number(data.sentCountHour || 0);
      if (sentCountHour >= 5) {
        return res.status(429).json({
          error: 'Hourly OTP limit reached for this email. Please try again later.',
        });
      }
    }

    const otp = generateOtpCode();
    const sendResult = await sendEmailOtp({ toEmail: normalized, otp });
    if (!sendResult.sent) {
      logJson('WARNING', 'email_otp_send_failed', {
        requestId: req.requestId,
        provider: sendResult.provider || 'none',
        status: sendResult.status || 0,
      });
      return res.status(502).json({
        error: 'Could not deliver OTP email right now. Please try again or use Google Sign-In.',
      });
    }

    const prevData = existing.exists ? existing.data() || {} : {};
    const prevWindow = Number(prevData.hourWindowMs || nowMs);
    const sameWindow = nowMs - prevWindow <= 3600_000;
    await challengeRef.set({
      emailHash: docKey,
      otpHash: hashOtpCode(normalized, otp, pepper),
      expiresAtMs: nowMs + 5 * 60_000,
      lastSentMs: nowMs,
      hourWindowMs: sameWindow ? prevWindow : nowMs,
      sentCountHour: sameWindow ? Number(prevData.sentCountHour || 0) + 1 : 1,
      attempts: 0,
      createdAt: nowIso(),
    });

    res.json({
      ok: true,
      maskedEmail: maskEmailForDisplay(normalized),
      expiresInSec: 300,
      resendAfterSec: 45,
    });
  } catch (err) {
    logJson('ERROR', 'email_send_otp_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Unable to send email OTP right now.' });
  }
});

app.post('/api/auth/email/verify-otp', whatsappOtpIpLimiter, async (req, res) => {
  try {
    const normalized = normalizeEmailAddress(req.body?.email);
    const otpInput = String(req.body?.otp || '').replace(/\D/g, '');
    if (!normalized || otpInput.length !== 6) {
      return res.status(400).json({ error: 'Enter a valid email address and 6-digit OTP.' });
    }
    if (normalized === ADMIN_EMAIL.toLowerCase()) {
      return res.status(403).json({
        error: 'Admin account must sign in with verified Google Sign-In.',
      });
    }
    if (!isEmailOtpConfigured()) {
      return res.status(503).json({
        configured: false,
        error: 'Email OTP gateway is not configured yet. Please continue with Google Sign-In.',
      });
    }
    const pepper =
      process.env.EMAIL_OTP_SECRET ||
      process.env.RESEND_API_KEY ||
      process.env.BREVO_API_KEY ||
      getOtpPepper();
    if (!pepper || pepper.length < 8) {
      return res.status(503).json({ configured: false, error: 'Email OTP secret is not configured.' });
    }

    const docKey = buildEmailDocKey(normalized);
    const challengeRef = db.collection('email_otp_challenges').doc(docKey);
    const nowMs = Date.now();
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(challengeRef);
      if (!snap.exists) {
        const e = new Error('OTP expired or not requested. Please request a new OTP.');
        e.statusCode = 400;
        throw e;
      }
      const data = snap.data() || {};
      if (nowMs > Number(data.expiresAtMs || 0)) {
        tx.delete(challengeRef);
        const e = new Error('OTP has expired. Please request a new OTP.');
        e.statusCode = 400;
        throw e;
      }
      const attempts = Number(data.attempts || 0);
      if (attempts >= 5) {
        tx.delete(challengeRef);
        const e = new Error('Too many wrong attempts. Please request a new OTP.');
        e.statusCode = 429;
        throw e;
      }
      const ok = verifyOtpHash(normalized, otpInput, data.otpHash, pepper);
      if (!ok) {
        tx.update(challengeRef, { attempts: attempts + 1 });
        const e = new Error('Invalid OTP code. Please check your inbox and try again.');
        e.statusCode = 401;
        throw e;
      }
      tx.delete(challengeRef);
    });

    const uid = buildEmailUid(normalized);
    let isNewUser = false;
    try {
      await adminAuth.getUser(uid);
    } catch (err) {
      if (err?.code === 'auth/user-not-found') {
        isNewUser = true;
        await adminAuth.createUser({
          uid,
          displayName: normalized.split('@')[0].slice(0, 40),
        });
      } else {
        throw err;
      }
    }

    const customToken = await adminAuth.createCustomToken(uid, {
      authProvider: 'email_otp',
    });

    await db.collection('users_private').doc(uid).set(
      {
        uid,
        contactEmail: normalized,
        authProvider: 'email_otp',
        updatedAt: nowIso(),
      },
      { merge: true }
    );

    await writeAuditLog({
      actorUid: uid,
      actorEmail: '',
      action: 'auth.email_otp_login',
      targetType: 'user',
      targetId: uid,
      summary: `email=${maskEmailForDisplay(normalized)} isNewUser=${isNewUser}`,
      requestId: req.requestId,
    });

    res.json({
      customToken,
      maskedEmail: maskEmailForDisplay(normalized),
      isNewUser,
    });
  } catch (err) {
    if (err?.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    logJson('ERROR', 'email_verify_otp_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Could not verify OTP right now. Please try again.' });
  }
});

app.post('/api/me/sync', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const ts = nowIso();
    const userRef = db.collection('users').doc(uid);
    const privateRef = db.collection('users_private').doc(uid);

    const [uSnap, pSnap] = await Promise.all([userRef.get(), privateRef.get()]);
    const displayName = cleanString(req.body?.displayName || req.user.name || req.user.email?.split('@')[0] || 'Tasty User', 100);
    const photoURL = isSafeUrl(req.user.picture || '') ? (req.user.picture || '') : '';

    if (!uSnap.exists) {
      await userRef.set({
        uid,
        displayName,
        photoURL,
        role: 'customer',
        createdAt: ts,
        updatedAt: ts,
      });
    } else {
      await userRef.update({ displayName, photoURL, updatedAt: ts });
    }

    if (!pSnap.exists) {
      await privateRef.set({
        uid,
        email: cleanString(req.user.email || '', 320),
        phone: cleanString(req.body?.phone || '', 20),
        savedAddresses: [],
        updatedAt: ts,
      });
    }

    const [freshUser, freshPriv] = await Promise.all([userRef.get(), privateRef.get()]);
    res.json({
      user: freshUser.data(),
      privateData: freshPriv.data(),
      isAdmin: req.isAdmin,
    });
  } catch (err) {
    console.error('Sync user error:', err);
    res.status(500).json({ error: 'Failed to sync user profile' });
  }
});

app.get('/api/me', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const [uSnap, pSnap] = await Promise.all([
      db.collection('users').doc(uid).get(),
      db.collection('users_private').doc(uid).get(),
    ]);
    res.json({
      user: uSnap.exists ? uSnap.data() : null,
      privateData: pSnap.exists ? pSnap.data() : null,
      isAdmin: req.isAdmin,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

app.put('/api/me/private', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const phone = cleanString(req.body?.phone, 20);
    if (!isValidPhone(phone)) {
      return res.status(400).json({ error: 'Invalid phone number format' });
    }
    const rawAddresses = Array.isArray(req.body?.savedAddresses) ? req.body.savedAddresses.slice(0, 10) : [];
    const savedAddresses = rawAddresses.map((addr) => {
      const pincode = cleanString(addr?.pincode, 12);
      return {
        id: cleanString(addr?.id || crypto.randomUUID(), 64),
        label: cleanString(addr?.label || 'Home', 40),
        line1: cleanString(addr?.line1, 240),
        city: cleanString(addr?.city, 80),
        pincode: isValidPincode(pincode) ? pincode : '',
      };
    }).filter((a) => a.line1.length > 0);

    const payload = {
      uid,
      email: cleanString(req.user.email || '', 320),
      phone,
      savedAddresses,
      updatedAt: nowIso(),
    };
    await db.collection('users_private').doc(uid).set(payload, { merge: true });
    res.json({ privateData: payload });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update contact details' });
  }
});

app.post('/api/me/fcm-token', requireAuth, async (req, res) => {
  try {
    const token = cleanString(req.body?.token, 512);
    if (!token || token.length < 20) {
      return res.status(400).json({ error: 'Valid FCM device token is required' });
    }
    const privRef = db.collection('users_private').doc(req.user.uid);
    const snap = await privRef.get();
    const existing = snap.exists && Array.isArray(snap.data()?.fcmTokens) ? snap.data().fcmTokens : [];
    const nextTokens = [token, ...existing.filter((t) => t !== token)].slice(0, 5);
    await privRef.set({ uid: req.user.uid, fcmTokens: nextTokens, updatedAt: nowIso() }, { merge: true });
    res.json({ registered: true, count: nextTokens.length });
  } catch (err) {
    res.status(500).json({ error: 'Failed to register push token' });
  }
});

app.post('/api/me/logout-all', requireAuth, async (req, res) => {
  try {
    await adminAuth.revokeRefreshTokens(req.user.uid);
    await writeAuditLog({
      actorUid: req.user.uid,
      actorEmail: req.user.email || '',
      action: 'auth.logout_all',
      targetType: 'user',
      targetId: req.user.uid,
      summary: 'User revoked all active refresh tokens',
      requestId: req.requestId,
    });
    logJson('INFO', 'user_tokens_revoked', { requestId: req.requestId, uid: req.user.uid });
    res.json({ revoked: true, message: 'Signed out from all devices.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to revoke active sessions' });
  }
});

app.delete('/api/me', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    await Promise.all([
      db.collection('users').doc(uid).delete(),
      db.collection('users_private').doc(uid).delete(),
      adminAuth.revokeRefreshTokens(uid).catch(() => {}),
    ]);
    await writeAuditLog({
      actorUid: uid,
      actorEmail: req.user.email || '',
      action: 'user.delete_self',
      targetType: 'user',
      targetId: uid,
      summary: 'User deleted profile data and revoked tokens',
      requestId: req.requestId,
    });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete user data' });
  }
});

// Server-authoritative delivery quote (Chakdaha 18 km rules, min-order guardrail, GST u/s 9(5), cashback preview)
app.post('/api/orders/quote', async (req, res) => {
  try {
    const subtotal = toSafeNumber(req.body?.subtotal, 0, 0, 500000);
    const discountAmount = Math.min(subtotal, toSafeNumber(req.body?.discountAmount, 0, 0, 50000));
    const distanceKm = toSafeNumber(req.body?.distanceKm, 3, 0.5, 50);
    const settings = await getSettings();
    const taxableFood = Math.max(0, subtotal - discountAmount);
    const feeCalc = calculateDeliveryFee(distanceKm, taxableFood, settings);
    const platformFee = feeCalc.allowed ? toSafeNumber(settings.platformFee, 8, 0, 500) : 0;
    const gstAmount = feeCalc.allowed
      ? Math.round(((taxableFood * Number(settings.gstFoodPct || 5)) / 100) * 100) / 100
      : 0;
    const totalAmount = feeCalc.allowed
      ? Math.round((taxableFood + (feeCalc.fee || 0) + platformFee + gstAmount) * 100) / 100
      : 0;
    const pct = toSafeNumber(settings.cashbackPct, 5, 0, 50);
    const cap = toSafeNumber(settings.maxCashbackPerOrder, 30, 0, 500);
    const estimatedCashback = feeCalc.allowed
      ? Math.min(cap, Math.round(((taxableFood * pct) / 100) * 100) / 100)
      : 0;
    res.json({
      allowed: feeCalc.allowed,
      reason: feeCalc.reason || '',
      distanceKm: feeCalc.distanceKm,
      maxKm: feeCalc.maxKm,
      minRequired: feeCalc.minRequired ?? 0,
      ruleLabel: feeCalc.ruleLabel || '',
      subtotal,
      discountAmount,
      deliveryFee: feeCalc.fee || 0,
      platformFee,
      gstAmount,
      totalAmount,
      estimatedCashback,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to calculate quote' });
  }
});

// Server-authoritative Order Creation (GST u/s 9(5), coupon validation, OTP generation)
app.post('/api/orders', requireAuth, perCustomerOrderLimiter, async (req, res) => {
  try {
    const restaurantId = cleanString(req.body?.restaurantId, 128);
    const requestedItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const couponCode = cleanString(req.body?.couponCode, 32).toUpperCase();
    const paymentMethod = req.body?.paymentMethod === 'UPI_RAZORPAY' ? 'UPI_RAZORPAY' : 'COD';
    const notes = cleanString(req.body?.notes, 300);
    const addr = req.body?.deliveryAddress || {};
    const deliveryAddress = {
      label: cleanString(addr.label || 'Home', 40),
      line1: cleanString(addr.line1, 240),
      city: cleanString(addr.city, 80),
      pincode: cleanString(addr.pincode, 12),
    };

    if (!restaurantId || requestedItems.length === 0 || requestedItems.length > 30) {
      return res.status(400).json({ error: 'Valid restaurantId and 1–30 cart items are required' });
    }
    if (!deliveryAddress.line1) {
      return res.status(400).json({ error: 'Delivery address is required' });
    }

    const restSnap = await db.collection('restaurants').doc(restaurantId).get();
    if (!restSnap.exists || !restSnap.data().isApproved) {
      return res.status(404).json({ error: 'Restaurant unavailable' });
    }
    const restaurant = restSnap.data();
    if (!restaurant.isOpen) {
      return res.status(400).json({ error: 'This restaurant is currently closed' });
    }

    const menuSnap = await db.collection('menu_items').where('restaurantId', '==', restaurantId).get();
    const menuMap = new Map(menuSnap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));

    const orderItems = [];
    let subtotal = 0;
    for (const line of requestedItems) {
      const itemId = cleanString(line?.itemId, 128);
      const qty = Math.floor(toSafeNumber(line?.quantity, 0, 1, 20));
      const menu = menuMap.get(itemId);
      if (!menu || !menu.isAvailable || qty < 1) {
        return res.status(400).json({ error: 'One or more cart items are unavailable' });
      }
      const lineTotal = Math.round(Number(menu.price) * qty * 100) / 100;
      subtotal += lineTotal;
      orderItems.push({
        itemId: menu.id,
        name: menu.name,
        price: Number(menu.price),
        quantity: qty,
        isVeg: Boolean(menu.isVeg),
        lineTotal,
      });
    }

    const settings = await getSettings();
    let discountAmount = 0;
    let appliedCoupon = '';
    if (couponCode) {
      const couponSnap = await db
        .collection('coupons')
        .where('code', '==', couponCode)
        .where('isActive', '==', true)
        .limit(1)
        .get();
      if (!couponSnap.empty) {
        const coupon = couponSnap.docs[0].data();
        const minOrder = Number(coupon.minOrder || 0);
        if (subtotal >= minOrder) {
          appliedCoupon = couponCode;
          if (coupon.discountType === 'percent') {
            discountAmount = (subtotal * Number(coupon.discountValue)) / 100;
            if (coupon.maxDiscount) {
              discountAmount = Math.min(discountAmount, Number(coupon.maxDiscount));
            }
          } else {
            discountAmount = Number(coupon.discountValue);
          }
          discountAmount = Math.min(subtotal, Math.round(discountAmount * 100) / 100);
        }
      }
    }

    const useCashback = req.body?.useCashback === true;
    const custLat = Number(addr.lat);
    const custLng = Number(addr.lng);
    const restLat = Number(restaurant.lat);
    const restLng = Number(restaurant.lng);
    const hasCoords =
      Number.isFinite(custLat) &&
      Number.isFinite(custLng) &&
      Number.isFinite(restLat) &&
      Number.isFinite(restLng) &&
      Math.abs(custLat) <= 90 &&
      Math.abs(restLat) <= 90 &&
      Math.abs(custLng) <= 180 &&
      Math.abs(restLng) <= 180 &&
      !(custLat === 0 && custLng === 0) &&
      !(restLat === 0 && restLng === 0);
    const distanceKm = hasCoords
      ? haversineRoadKm(restLat, restLng, custLat, custLng)
      : toSafeNumber(req.body?.distanceKm, 3, 0.5, 50);
    const taxableFood = Math.max(0, subtotal - discountAmount);
    const feeCalc = calculateDeliveryFee(distanceKm, taxableFood, settings);
    if (!feeCalc.allowed) {
      return res.status(400).json({ error: feeCalc.reason });
    }
    const deliveryFee = feeCalc.fee;
    const platformFee = toSafeNumber(settings.platformFee, 8, 0, 500);
    const gstAmount = Math.round(((taxableFood * Number(settings.gstFoodPct || 5)) / 100) * 100) / 100;
    const grossTotal = Math.round((taxableFood + deliveryFee + platformFee + gstAmount) * 100) / 100;

    const ts = nowIso();
    const orderNumber = `TST-${Date.now().toString().slice(-6)}-${crypto.randomInt(10, 99)}`;
    const pickupOtp = randomOtp();
    const dropOtp = randomOtp();
    const orderRef = db.collection('orders').doc();
    const walletRef = db.collection('wallets').doc(req.user.uid);

    const idempotencyKey = cleanString(String(req.headers['idempotency-key'] || ''), 128);
    const idempRef = idempotencyKey
      ? db
          .collection('order_idempotency')
          .doc(crypto.createHash('sha256').update(`${req.user.uid}:${idempotencyKey}`).digest('hex'))
      : null;

    let savedOrder = null;
    let idempotentReplay = false;
    await db.runTransaction(async (tx) => {
      // Phase 1: All reads before any writes
      const [idempSnap, wSnap] = await Promise.all([
        idempRef ? tx.get(idempRef) : Promise.resolve(null),
        useCashback ? tx.get(walletRef) : Promise.resolve(null),
      ]);
      if (idempSnap && idempSnap.exists) {
        const existingId = idempSnap.data().orderId;
        const existingSnap = await tx.get(db.collection('orders').doc(existingId));
        if (existingSnap.exists) {
          savedOrder = { id: existingSnap.id, ...existingSnap.data() };
          idempotentReplay = true;
          return;
        }
      }

      // Phase 2: Writes only after all reads complete
      let cashbackRedeemed = 0;
      if (useCashback && wSnap) {
        const bal = wSnap.exists ? Number(wSnap.data().balance || 0) : 0;
        const maxRedeem = Math.min(bal, taxableFood);
        cashbackRedeemed = Math.max(0, Math.round(maxRedeem * 100) / 100);
        if (cashbackRedeemed > 0) {
          const prevSpent = wSnap.exists ? Number(wSnap.data().totalSpent || 0) : 0;
          const prevEarned = wSnap.exists ? Number(wSnap.data().totalEarned || 0) : 0;
          tx.set(walletRef, {
            uid: req.user.uid,
            balance: Math.round((bal - cashbackRedeemed) * 100) / 100,
            totalEarned: prevEarned,
            totalSpent: Math.round((prevSpent + cashbackRedeemed) * 100) / 100,
            updatedAt: ts,
          });
          tx.set(db.collection('wallet_transactions').doc(), {
            uid: req.user.uid,
            orderId: orderRef.id,
            type: 'redeem',
            amount: cashbackRedeemed,
            note: `Redeemed on ${orderNumber}`,
            createdAt: ts,
          });
        }
      }

      const totalAmount = Math.max(0, Math.round((grossTotal - cashbackRedeemed) * 100) / 100);
      const orderDoc = {
        orderNumber,
        customerId: req.user.uid,
        customerName: cleanString(req.user.name || req.user.email?.split('@')[0] || 'Customer', 100),
        restaurantId,
        restaurantName: restaurant.name,
        vendorId: restaurant.ownerId,
        riderId: '',
        riderName: '',
        items: orderItems,
        distanceKm: feeCalc.distanceKm,
        deliveryFeeRule: feeCalc.ruleLabel,
        subtotal: Math.round(subtotal * 100) / 100,
        deliveryFee,
        platformFee,
        discountAmount,
        cashbackRedeemed,
        cashbackCredited: false,
        cashbackRefunded: false,
        gstAmount,
        totalAmount,
        couponCode: appliedCoupon,
        paymentMethod,
        paymentStatus: 'pending',
        orderStatus: 'placed',
        deliveryAddress,
        notes,
        createdAt: ts,
        updatedAt: ts,
      };

      tx.set(orderRef, orderDoc);
      tx.set(orderRef.collection('secrets').doc('pickup'), { otp: pickupOtp, createdAt: ts });
      tx.set(orderRef.collection('secrets').doc('drop'), { otp: dropOtp, createdAt: ts });
      if (idempRef) {
        tx.set(idempRef, { uid: req.user.uid, orderId: orderRef.id, createdAt: ts });
      }
      savedOrder = { id: orderRef.id, ...orderDoc, dropOtp };
    });

    if (!idempotentReplay && savedOrder) {
      void notifyOrderEvent({
        recipientUid: savedOrder.customerId,
        orderId: savedOrder.id,
        orderNumber: savedOrder.orderNumber,
        statusLabel: `Order placed at ${savedOrder.restaurantName} (₹${savedOrder.totalAmount})`,
        title: `Order Confirmed — ${savedOrder.orderNumber}`,
      });
      void notifyOrderEvent({
        recipientUid: savedOrder.vendorId,
        orderId: savedOrder.id,
        orderNumber: savedOrder.orderNumber,
        statusLabel: `New order ${savedOrder.orderNumber} received — ₹${savedOrder.totalAmount}`,
        title: `New Tasty Order!`,
        channelId: 'tasty_vendor_alarm',
      });
    }

    res.status(idempotentReplay ? 200 : 201).json({ order: savedOrder, idempotentReplay });
  } catch (err) {
    logJson('ERROR', 'create_order_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Failed to place order' });
  }
});

// Customer closed-loop Tasty Cashback Wallet (non-withdrawable promotional credits)
app.get('/api/wallet', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const [wSnap, txSnap] = await Promise.all([
      db.collection('wallets').doc(uid).get(),
      db.collection('wallet_transactions').where('uid', '==', uid).limit(30).get(),
    ]);
    const wallet = wSnap.exists
      ? wSnap.data()
      : { uid, balance: 0, totalEarned: 0, totalSpent: 0, updatedAt: nowIso() };
    const transactions = sortByCreatedDesc(txSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    res.json({ wallet, transactions });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load cashback wallet' });
  }
});

// Razorpay UPI/Card Checkout — create gateway order (keys read from env secrets)
app.post('/api/payments/razorpay/create-order', requireAuth, perCustomerOrderLimiter, async (req, res) => {
  try {
    const keyId = process.env.RAZORPAY_KEY_ID || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    if (!keyId || !keySecret) {
      return res.status(503).json({
        configured: false,
        error: 'Razorpay keys are not configured yet. Please complete Razorpay KYC and set RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET, or use Cash on Delivery (COD).',
      });
    }
    const orderId = cleanString(req.body?.orderId, 128);
    if (!orderId) return res.status(400).json({ error: 'orderId is required' });

    const orderRef = db.collection('orders').doc(orderId);
    const snap = await orderRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Order not found' });
    const order = snap.data();
    if (!req.isAdmin && order.customerId !== req.user.uid) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (order.paymentStatus === 'paid') {
      return res.status(409).json({ error: 'Order is already paid' });
    }

    const amountPaise = Math.round(Number(order.totalAmount || 0) * 100);
    if (amountPaise < 100) {
      return res.status(400).json({ error: 'Minimum online payment is ₹1.00' });
    }

    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const { ok, rzpData } = await razorpayBreaker.execute(async () => {
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: order.orderNumber,
          notes: { tastyOrderId: orderId },
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const json = await rzpRes.json().catch(() => ({}));
      if (rzpRes.status >= 500) {
        throw new Error(json?.error?.description || `Razorpay upstream ${rzpRes.status}`);
      }
      return { ok: rzpRes.ok, rzpData: json };
    });
    if (!ok || !rzpData.id) {
      return res.status(502).json({
        error: rzpData?.error?.description || 'Failed to create Razorpay order',
      });
    }

    await orderRef.update({
      razorpayOrderId: rzpData.id,
      paymentMethod: 'UPI_RAZORPAY',
      updatedAt: nowIso(),
    });

    res.json({
      configured: true,
      keyId,
      razorpayOrderId: rzpData.id,
      amountPaise,
      currency: 'INR',
      orderNumber: order.orderNumber,
    });
  } catch (err) {
    logJson('ERROR', 'razorpay_create_error', { requestId: req.requestId, error: err.message });
    res.status(err?.statusCode || 500).json({
      error: err?.code === 'CIRCUIT_OPEN' ? err.message : 'Failed to initialize Razorpay payment',
    });
  }
});

// Razorpay HMAC-SHA256 signature verification
app.post('/api/payments/razorpay/verify', requireAuth, async (req, res) => {
  try {
    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    if (!keySecret) {
      return res.status(503).json({ configured: false, error: 'Razorpay not configured' });
    }
    const orderId = cleanString(req.body?.orderId, 128);
    const rzpOrderId = cleanString(req.body?.razorpay_order_id, 128);
    const rzpPaymentId = cleanString(req.body?.razorpay_payment_id, 128);
    const rzpSignature = cleanString(req.body?.razorpay_signature, 256);
    if (!orderId || !rzpOrderId || !rzpPaymentId || !rzpSignature) {
      return res.status(400).json({ error: 'Missing Razorpay verification fields' });
    }

    const orderRef = db.collection('orders').doc(orderId);
    const snap = await orderRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Order not found' });
    const order = snap.data();
    if (!req.isAdmin && order.customerId !== req.user.uid) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (order.razorpayOrderId !== rzpOrderId) {
      return res.status(400).json({ error: 'Razorpay order mismatch' });
    }

    const expectedHex = crypto
      .createHmac('sha256', keySecret)
      .update(`${rzpOrderId}|${rzpPaymentId}`)
      .digest('hex');
    const a = Buffer.from(expectedHex, 'utf8');
    const b = Buffer.from(rzpSignature, 'utf8');
    const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!valid) {
      return res.status(400).json({ error: 'Invalid payment signature' });
    }

    await orderRef.update({
      paymentStatus: 'paid',
      razorpayPaymentId: rzpPaymentId,
      updatedAt: nowIso(),
    });
    res.json({ verified: true, paymentStatus: 'paid', orderId });
  } catch (err) {
    logJson('ERROR', 'razorpay_verify_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Failed to verify Razorpay payment' });
  }
});

// Razorpay server-to-server webhook with HMAC-SHA256 raw-body verification & idempotency
app.post('/api/payments/razorpay/webhook', async (req, res) => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
    if (!webhookSecret) {
      return res.status(503).json({ configured: false, error: 'Webhook secret not configured yet' });
    }
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const rawBody = req.rawBody;
    if (!verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret)) {
      logJson('WARNING', 'razorpay_webhook_invalid_signature', { requestId: req.requestId });
      return res.status(400).json({ error: 'Invalid webhook signature' });
    }

    const event = req.body || {};
    const eventType = cleanString(event.event, 80);
    const eventId =
      cleanString(String(req.headers['x-razorpay-event-id'] || ''), 128) ||
      crypto.createHash('sha256').update(rawBody).digest('hex').slice(0, 32);
    const paymentEntity = event?.payload?.payment?.entity || {};
    const rzpOrderId = cleanString(paymentEntity.order_id, 128);
    const rzpPaymentId = cleanString(paymentEntity.id, 128);
    const tastyOrderId = cleanString(paymentEntity?.notes?.tastyOrderId, 128);
    const ts = nowIso();

    const eventRef = db.collection('webhook_events').doc(eventId);
    const orderRef = tastyOrderId ? db.collection('orders').doc(tastyOrderId) : null;
    let duplicate = false;

    await db.runTransaction(async (tx) => {
      // Phase 1: All reads before any writes
      const [evSnap, oSnap] = await Promise.all([
        tx.get(eventRef),
        orderRef ? tx.get(orderRef) : Promise.resolve(null),
      ]);
      if (evSnap.exists) {
        duplicate = true;
        return;
      }

      // Phase 2: Writes
      tx.set(eventRef, {
        provider: 'razorpay',
        eventType,
        orderId: tastyOrderId || '',
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        processedAt: ts,
      });

      if (oSnap && oSnap.exists) {
        const order = oSnap.data();
        const matchesOrder = !order.razorpayOrderId || !rzpOrderId || order.razorpayOrderId === rzpOrderId;
        if (matchesOrder && eventType === 'payment.captured') {
          tx.update(orderRef, {
            paymentStatus: 'paid',
            razorpayPaymentId: rzpPaymentId || order.razorpayPaymentId || '',
            updatedAt: ts,
          });
        } else if (matchesOrder && eventType === 'payment.failed' && order.paymentStatus !== 'paid') {
          tx.update(orderRef, {
            paymentStatus: 'failed',
            updatedAt: ts,
          });
        } else if (matchesOrder && eventType === 'refund.processed') {
          tx.update(orderRef, {
            paymentStatus: 'refunded',
            updatedAt: ts,
          });
        }
      }
    });

    logJson('INFO', 'razorpay_webhook_processed', {
      requestId: req.requestId,
      eventId,
      eventType,
      duplicate,
    });
    res.json({ received: true, duplicate, eventType });
  } catch (err) {
    errorTracker.capture({
      message: err?.message || 'Webhook processing error',
      stack: err?.stack || '',
      source: 'razorpay_webhook',
      requestId: req.requestId,
      path: req.path,
    });
    logJson('ERROR', 'razorpay_webhook_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// Client error reporting endpoint (React ErrorBoundary & Flutter apps)
app.post('/api/errors', (req, res) => {
  const b = req.body || {};
  const message = cleanString(b.message, 500);
  if (!message) return res.status(400).json({ error: 'message is required' });
  const entry = errorTracker.capture({
    message,
    stack: cleanString(b.stack, 1500),
    source: cleanString(b.source || 'client', 40),
    severity: 'ERROR',
    requestId: req.requestId,
    path: cleanString(b.url || b.path, 300),
    uid: req.user?.uid || '',
  });
  logJson('ERROR', 'client_error_report', {
    requestId: req.requestId,
    fingerprint: entry.fingerprint,
    source: entry.source,
    message: entry.message,
    count: entry.count,
  });
  res.status(202).json({ recorded: true, fingerprint: entry.fingerprint });
});

app.get('/api/orders/mine', requireAuth, async (req, res) => {
  try {
    const snap = await db.collection('orders').where('customerId', '==', req.user.uid).limit(50).get();
    const sorted = sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ref: d.ref, ...d.data() })));
    // Batched secret read (fixes N+1) — only active orders need drop OTP
    const active = sorted.filter((o) => !['delivered', 'cancelled'].includes(o.orderStatus));
    const otpMap = new Map();
    if (active.length > 0) {
      const secretSnaps = await db.getAll(...active.map((o) => o.ref.collection('secrets').doc('drop')));
      active.forEach((o, i) => {
        otpMap.set(o.id, secretSnaps[i]?.exists ? secretSnaps[i].data().otp : '');
      });
    }
    const orders = sorted.map(({ ref, ...data }) => ({
      ...data,
      dropOtp: otpMap.get(data.id) || '',
    }));
    res.json({ orders });
  } catch (err) {
    logJson('ERROR', 'orders_mine_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

app.get('/api/orders/:id', requireAuth, async (req, res) => {
  try {
    const ref = db.collection('orders').doc(cleanString(req.params.id, 128));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Order not found' });
    const data = snap.data();
    const isCustomer = data.customerId === req.user.uid;
    const isVendorOrRider = data.vendorId === req.user.uid || data.riderId === req.user.uid;
    if (!req.isAdmin && !isCustomer && !isVendorOrRider) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const result = { id: snap.id, ...data };
    if (req.isAdmin || isCustomer) {
      const dropSnap = await ref.collection('secrets').doc('drop').get();
      result.dropOtp = dropSnap.exists ? dropSnap.data().otp : '';
    }
    if (req.isAdmin || isVendorOrRider) {
      const pickupSnap = await ref.collection('secrets').doc('pickup').get();
      result.pickupOtp = pickupSnap.exists ? pickupSnap.data().otp : '';
    }
    res.json({ order: result });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

app.post('/api/orders/:id/review', requireAuth, async (req, res) => {
  try {
    const orderId = cleanString(req.params.id, 128);
    const rating = Math.round(toSafeNumber(req.body?.rating, 0, 1, 5));
    const comment = cleanString(req.body?.comment, 500);
    if (rating < 1 || rating > 5) return res.status(400).json({ error: 'Rating must be 1 to 5' });

    const orderSnap = await db.collection('orders').doc(orderId).get();
    if (!orderSnap.exists) return res.status(404).json({ error: 'Order not found' });
    const order = orderSnap.data();
    if (order.customerId !== req.user.uid) return res.status(403).json({ error: 'Only the order customer can review' });
    if (order.orderStatus !== 'delivered') return res.status(400).json({ error: 'Review allowed after delivery' });

    const existing = await db.collection('reviews').where('orderId', '==', orderId).limit(1).get();
    if (!existing.empty) return res.status(409).json({ error: 'Order already reviewed' });

    const ts = nowIso();
    const revRef = await db.collection('reviews').add({
      orderId,
      restaurantId: order.restaurantId,
      customerId: req.user.uid,
      customerName: order.customerName || 'Customer',
      rating,
      comment,
      createdAt: ts,
    });

    const restRef = db.collection('restaurants').doc(order.restaurantId);
    await db.runTransaction(async (tx) => {
      const rSnap = await tx.get(restRef);
      if (!rSnap.exists) return;
      const r = rSnap.data();
      const count = Number(r.reviewCount || 0);
      const currentAvg = Number(r.rating || 0);
      const newCount = count + 1;
      const newAvg = Math.round(((currentAvg * count + rating) / newCount) * 10) / 10;
      tx.update(restRef, { rating: newAvg, reviewCount: newCount, updatedAt: ts });
    });

    res.status(201).json({ id: revRef.id, rating, comment });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit review' });
  }
});

// Customer self-cancellation (allowed only while placed or accepted; auto-refunds cashback)
app.post('/api/orders/:id/cancel', requireAuth, async (req, res) => {
  try {
    const orderId = cleanString(req.params.id, 128);
    const reason = cleanString(req.body?.reason || 'Cancelled by customer', 200);
    const orderRef = db.collection('orders').doc(orderId);
    const ts = nowIso();
    let cancelledOrder = null;
    let refundedAmount = 0;

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists) {
        const e = new Error('Order not found');
        e.statusCode = 404;
        throw e;
      }
      const order = snap.data();
      if (!req.isAdmin && order.customerId !== req.user.uid) {
        const e = new Error('Forbidden');
        e.statusCode = 403;
        throw e;
      }
      if (!['placed', 'accepted'].includes(order.orderStatus)) {
        const e = new Error(`Order cannot be cancelled after kitchen starts (${order.orderStatus})`);
        e.statusCode = 409;
        throw e;
      }

      const shouldRefund = Boolean(
        Number(order.cashbackRedeemed || 0) > 0 && !order.cashbackRefunded && order.customerId
      );
      const walletRef = shouldRefund ? db.collection('wallets').doc(order.customerId) : null;
      const wSnap = walletRef ? await tx.get(walletRef) : null;

      const update = {
        orderStatus: 'cancelled',
        cancelReason: reason,
        updatedAt: ts,
      };
      if (shouldRefund && walletRef) {
        const refundAmt = Number(order.cashbackRedeemed);
        refundedAmount = refundAmt;
        const curBal = wSnap && wSnap.exists ? Number(wSnap.data().balance || 0) : 0;
        const curEarned = wSnap && wSnap.exists ? Number(wSnap.data().totalEarned || 0) : 0;
        const curSpent = wSnap && wSnap.exists ? Number(wSnap.data().totalSpent || 0) : 0;
        tx.set(walletRef, {
          uid: order.customerId,
          balance: Math.round((curBal + refundAmt) * 100) / 100,
          totalEarned: curEarned,
          totalSpent: Math.max(0, Math.round((curSpent - refundAmt) * 100) / 100),
          updatedAt: ts,
        });
        tx.set(db.collection('wallet_transactions').doc(), {
          uid: order.customerId,
          orderId,
          type: 'refund',
          amount: refundAmt,
          note: `Cashback refunded on cancelled ${order.orderNumber || orderId}`,
          createdAt: ts,
        });
        update.cashbackRefunded = true;
      }
      tx.update(orderRef, update);
      cancelledOrder = { ...order, ...update };
    });

    if (cancelledOrder?.vendorId) {
      void notifyOrderEvent({
        recipientUid: cancelledOrder.vendorId,
        orderId,
        orderNumber: cancelledOrder.orderNumber || orderId,
        statusLabel: `Order ${cancelledOrder.orderNumber || orderId} was cancelled by customer`,
        title: `Order Cancelled`,
      });
    }
    res.json({ orderId, orderStatus: 'cancelled', cashbackRefunded: refundedAmount });
  } catch (err) {
    if (err?.statusCode) return res.status(err.statusCode).json({ error: err.message });
    res.status(500).json({ error: 'Failed to cancel order' });
  }
});

app.post('/api/grievances', requireAuth, async (req, res) => {
  try {
    const type = ['order_issue', 'account_deletion', 'general'].includes(req.body?.type) ? req.body.type : 'general';
    const subject = cleanString(req.body?.subject, 160);
    const message = cleanString(req.body?.message, 2000);
    const orderId = cleanString(req.body?.orderId, 128);
    if (subject.length < 2 || message.length < 5) {
      return res.status(400).json({ error: 'Subject and message are required' });
    }
    const ts = nowIso();
    const ref = await db.collection('grievances').add({
      ownerId: req.user.uid,
      name: cleanString(req.user.name || 'Customer', 100),
      email: cleanString(req.user.email || '', 320),
      type,
      orderId,
      subject,
      message,
      status: 'open',
      createdAt: ts,
      updatedAt: ts,
    });
    res.status(201).json({ id: ref.id, status: 'open' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create ticket' });
  }
});

// ---------------------------------------------------------------------------
// Live Order Tracking (Customer / Vendor / Rider / Admin)
// ---------------------------------------------------------------------------
app.get('/api/orders/:id/tracking', requireAuth, async (req, res) => {
  try {
    const orderId = cleanString(req.params.id, 128);
    const oSnap = await db.collection('orders').doc(orderId).get();
    if (!oSnap.exists) return res.status(404).json({ error: 'Order not found' });
    const order = oSnap.data();
    const allowed =
      req.isAdmin ||
      order.customerId === req.user.uid ||
      order.vendorId === req.user.uid ||
      order.riderId === req.user.uid;
    if (!allowed) return res.status(403).json({ error: 'Forbidden' });

    let riderLocation = null;
    if (order.riderId) {
      const lSnap = await db.collection('rider_locations').doc(order.riderId).get();
      if (lSnap.exists) riderLocation = lSnap.data();
    }
    res.json({
      orderId,
      orderStatus: order.orderStatus,
      riderId: order.riderId || '',
      riderName: order.riderName || '',
      distanceKm: order.distanceKm ?? 0,
      riderLocation,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load live tracking' });
  }
});

// ---------------------------------------------------------------------------
// Restaurant / Vendor App Routes (scoped to vendorId == uid or Admin)
// ---------------------------------------------------------------------------
app.get('/api/vendor/restaurants', requireAuth, async (req, res) => {
  try {
    const query = req.isAdmin
      ? db.collection('restaurants')
      : db.collection('restaurants').where('ownerId', '==', req.user.uid);
    const snap = await query.get();
    res.json({ restaurants: sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() }))) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load vendor restaurants' });
  }
});

app.patch('/api/vendor/restaurants/:id/open', requireAuth, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    const ref = db.collection('restaurants').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Restaurant not found' });
    if (!req.isAdmin && snap.data().ownerId !== req.user.uid) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const isOpen = Boolean(req.body?.isOpen);
    await ref.update({ isOpen, updatedAt: nowIso() });
    res.json({ id, isOpen });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update store status' });
  }
});

app.get('/api/vendor/orders', requireAuth, async (req, res) => {
  try {
    const query = req.isAdmin
      ? db.collection('orders').limit(50)
      : db.collection('orders').where('vendorId', '==', req.user.uid).limit(50);
    const snap = await query.get();
    const sorted = sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ref: d.ref, ...d.data() })));
    const active = sorted.filter((o) => !['delivered', 'cancelled'].includes(o.orderStatus));
    const otpMap = new Map();
    if (active.length > 0) {
      const pSnaps = await db.getAll(...active.map((o) => o.ref.collection('secrets').doc('pickup')));
      active.forEach((o, i) => {
        otpMap.set(o.id, pSnaps[i]?.exists ? pSnaps[i].data().otp : '');
      });
    }
    const orders = sorted.map(({ ref, ...data }) => ({
      ...data,
      pickupOtp: otpMap.get(data.id) || '',
    }));
    res.json({ orders });
  } catch (err) {
    logJson('ERROR', 'vendor_orders_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Failed to load vendor orders' });
  }
});

app.patch('/api/vendor/orders/:id/status', requireAuth, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    const nextStatus = cleanString(req.body?.orderStatus, 24);
    if (!['accepted', 'preparing', 'ready', 'cancelled'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Vendor can set accepted, preparing, ready, or cancelled' });
    }
    const orderRef = db.collection('orders').doc(id);
    const ts = nowIso();
    let notifyMeta = null;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists) {
        const e = new Error('Order not found');
        e.statusCode = 404;
        throw e;
      }
      const order = snap.data();
      if (!req.isAdmin && order.vendorId !== req.user.uid) {
        const e = new Error('Forbidden');
        e.statusCode = 403;
        throw e;
      }
      const update = { orderStatus: nextStatus, updatedAt: ts };
      let refundedAmt = 0;
      if (
        nextStatus === 'cancelled' &&
        Number(order.cashbackRedeemed || 0) > 0 &&
        !order.cashbackRefunded &&
        order.customerId
      ) {
        const refundAmt = Number(order.cashbackRedeemed);
        refundedAmt = refundAmt;
        const walletRef = db.collection('wallets').doc(order.customerId);
        const wSnap = await tx.get(walletRef);
        const curBal = wSnap.exists ? Number(wSnap.data().balance || 0) : 0;
        const curEarned = wSnap.exists ? Number(wSnap.data().totalEarned || 0) : 0;
        const curSpent = wSnap.exists ? Number(wSnap.data().totalSpent || 0) : 0;
        tx.set(walletRef, {
          uid: order.customerId,
          balance: Math.round((curBal + refundAmt) * 100) / 100,
          totalEarned: curEarned,
          totalSpent: Math.max(0, Math.round((curSpent - refundAmt) * 100) / 100),
          updatedAt: ts,
        });
        tx.set(db.collection('wallet_transactions').doc(), {
          uid: order.customerId,
          orderId: id,
          type: 'refund',
          amount: refundAmt,
          note: `Cashback refunded on cancelled ${order.orderNumber || id}`,
          createdAt: ts,
        });
        update.cashbackRefunded = true;
      }
      tx.update(orderRef, update);
      notifyMeta = {
        customerId: order.customerId || '',
        orderNumber: order.orderNumber || id,
        restaurantName: order.restaurantName || 'Restaurant',
        refundedAmt,
      };
    });

    if (notifyMeta?.customerId) {
      const statusTextMap = {
        accepted: `Accepted by ${notifyMeta.restaurantName} — preparing soon`,
        preparing: `${notifyMeta.restaurantName} is preparing your food`,
        ready: `Your order is ready for rider pickup`,
        cancelled:
          notifyMeta.refundedAmt > 0
            ? `Order cancelled by restaurant (Rs ${notifyMeta.refundedAmt} cashback refunded)`
            : 'Order cancelled by restaurant',
      };
      void notifyOrderEvent({
        recipientUid: notifyMeta.customerId,
        orderId: id,
        orderNumber: notifyMeta.orderNumber,
        statusLabel: statusTextMap[nextStatus] || `Status updated to ${nextStatus}`,
        title: `Tasty Order ${notifyMeta.orderNumber}`,
      });
    }

    res.json({ id, orderStatus: nextStatus });
  } catch (err) {
    if (err?.statusCode) return res.status(err.statusCode).json({ error: err.message });
    res.status(500).json({ error: 'Failed to update vendor order status' });
  }
});

app.get('/api/vendor/menu', requireAuth, async (req, res) => {
  try {
    const query = req.isAdmin
      ? db.collection('menu_items').limit(200)
      : db.collection('menu_items').where('vendorId', '==', req.user.uid).limit(200);
    const snap = await query.get();
    res.json({ menuItems: sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() }))) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load vendor menu' });
  }
});

app.patch('/api/vendor/menu/:id', requireAuth, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    const ref = db.collection('menu_items').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Menu item not found' });
    if (!req.isAdmin && snap.data().vendorId !== req.user.uid) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const update = { updatedAt: nowIso() };
    if (typeof req.body?.isAvailable === 'boolean') update.isAvailable = req.body.isAvailable;
    if (req.body?.price !== undefined) update.price = toSafeNumber(req.body.price, 100, 1, 50000);
    await ref.update(update);
    res.json({ id, ...update });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update menu item' });
  }
});

app.get('/api/vendor/payouts', requireAuth, async (req, res) => {
  try {
    const query = req.isAdmin
      ? db.collection('orders').where('orderStatus', '==', 'delivered').limit(100)
      : db.collection('orders').where('vendorId', '==', req.user.uid).where('orderStatus', '==', 'delivered').limit(100);
    const snap = await query.get();
    const totalFoodSales = snap.docs.reduce(
      (sum, d) => sum + Math.max(0, Number(d.data().subtotal || 0) - Number(d.data().discountAmount || 0)),
      0
    );
    res.json({
      deliveredCount: snap.size,
      commissionPct: 0,
      grossFoodSales: Math.round(totalFoodSales * 100) / 100,
      netPayableToVendor: Math.round(totalFoodSales * 100) / 100,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to calculate vendor payouts' });
  }
});

// ---------------------------------------------------------------------------
// Delivery Partner / Rider App Routes
// ---------------------------------------------------------------------------
app.get('/api/rider/profile', requireAuth, async (req, res) => {
  try {
    const snap = await db.collection('rider_profiles').doc(req.user.uid).get();
    const profile = snap.exists
      ? snap.data()
      : {
          uid: req.user.uid,
          name: cleanString(req.user.name || req.user.email?.split('@')[0] || 'Rider', 100),
          phone: '',
          vehicleType: 'bike',
          vehicleNumber: '',
          isOnline: false,
          kycStatus: 'pending',
          codCashInHand: 0,
          totalEarnings: 0,
          completedDeliveries: 0,
          updatedAt: nowIso(),
        };
    res.json({ profile });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load rider profile' });
  }
});

app.put('/api/rider/profile', requireAuth, async (req, res) => {
  try {
    const ref = db.collection('rider_profiles').doc(req.user.uid);
    const snap = await ref.get();
    const existing = snap.exists ? snap.data() : {};
    const b = req.body || {};
    const vehicleType = ['bike', 'scooter', 'cycle'].includes(b.vehicleType) ? b.vehicleType : (existing.vehicleType || 'bike');
    const profile = {
      uid: req.user.uid,
      name: cleanString(b.name || existing.name || req.user.name || 'Rider', 100),
      phone: cleanString(b.phone ?? existing.phone ?? '', 20),
      vehicleType,
      vehicleNumber: cleanString(b.vehicleNumber ?? existing.vehicleNumber ?? '', 32).toUpperCase(),
      isOnline: typeof b.isOnline === 'boolean' ? b.isOnline : Boolean(existing.isOnline),
      kycStatus: existing.kycStatus || 'pending',
      codCashInHand: Number(existing.codCashInHand || 0),
      totalEarnings: Number(existing.totalEarnings || 0),
      completedDeliveries: Number(existing.completedDeliveries || 0),
      updatedAt: nowIso(),
    };
    await ref.set(profile);
    res.json({ profile });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save rider profile' });
  }
});

app.get('/api/rider/jobs', requireAuth, async (req, res) => {
  try {
    const [openSnap, mySnap] = await Promise.all([
      db.collection('orders').where('orderStatus', 'in', ['accepted', 'preparing', 'ready']).limit(40).get(),
      db.collection('orders').where('riderId', '==', req.user.uid).limit(40).get(),
    ]);
    const availableJobs = openSnap.docs
      .filter((d) => !d.data().riderId)
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          orderNumber: data.orderNumber,
          restaurantName: data.restaurantName,
          distanceKm: data.distanceKm ?? 0,
          deliveryFee: data.deliveryFee ?? 0,
          paymentMethod: data.paymentMethod,
          totalAmount: data.totalAmount,
          orderStatus: data.orderStatus,
          dropArea: data.deliveryAddress?.city || 'Chakdaha',
        };
      });
    const myJobs = sortByCreatedDesc(
      mySnap.docs.map((d) => ({ id: d.id, ...d.data() }))
    );
    res.json({ availableJobs, myJobs });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load rider jobs' });
  }
});

app.post('/api/rider/jobs/:orderId/accept', requireAuth, async (req, res) => {
  try {
    const orderId = cleanString(req.params.orderId, 128);
    const orderRef = db.collection('orders').doc(orderId);
    const rSnap = await db.collection('rider_profiles').doc(req.user.uid).get();
    if (!req.isAdmin && (!rSnap.exists || rSnap.data().kycStatus !== 'approved')) {
      return res.status(403).json({
        error: 'Rider KYC approval is required before accepting delivery jobs.',
      });
    }
    const riderName = rSnap.exists
      ? rSnap.data().name
      : cleanString(req.user.name || 'Rider', 100);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists) {
        const e = new Error('Order not found');
        e.statusCode = 404;
        throw e;
      }
      const order = snap.data();
      if (order.riderId && order.riderId !== req.user.uid) {
        const e = new Error('Order already claimed by another rider');
        e.statusCode = 409;
        throw e;
      }
      if (!['accepted', 'preparing', 'ready'].includes(order.orderStatus)) {
        const e = new Error('Order is not ready for rider assignment');
        e.statusCode = 400;
        throw e;
      }
      tx.update(orderRef, {
        riderId: req.user.uid,
        riderName,
        updatedAt: nowIso(),
      });
    });
    res.json({ assigned: true, orderId, riderName });
  } catch (err) {
    if (err?.statusCode) return res.status(err.statusCode).json({ error: err.message });
    res.status(500).json({ error: 'Failed to accept delivery job' });
  }
});

app.post('/api/rider/jobs/:orderId/pickup', requireAuth, async (req, res) => {
  try {
    const orderId = cleanString(req.params.orderId, 128);
    const otpInput = cleanString(req.body?.pickupOtp, 8);
    const orderRef = db.collection('orders').doc(orderId);
    const [oSnap, pSnap] = await Promise.all([
      orderRef.get(),
      orderRef.collection('secrets').doc('pickup').get(),
    ]);
    if (!oSnap.exists) return res.status(404).json({ error: 'Order not found' });
    const order = oSnap.data();
    if (!req.isAdmin && order.riderId !== req.user.uid) {
      return res.status(403).json({ error: 'Forbidden — not assigned to you' });
    }
    if (!['accepted', 'preparing', 'ready'].includes(order.orderStatus)) {
      return res.status(409).json({
        error: `Cannot confirm pickup for order in '${order.orderStatus}' status`,
      });
    }
    const expected = pSnap.exists ? String(pSnap.data().otp || '') : '';
    if (!expected || otpInput !== expected) {
      return res.status(400).json({ error: 'Invalid Pickup OTP' });
    }
    await orderRef.update({ orderStatus: 'picked_up', updatedAt: nowIso() });
    if (order.customerId) {
      void notifyOrderEvent({
        recipientUid: order.customerId,
        orderId,
        orderNumber: order.orderNumber || orderId,
        statusLabel: `${order.riderName || 'Your rider'} picked up your order and is on the way`,
        title: `Tasty Order ${order.orderNumber || orderId}`,
      });
    }
    res.json({ orderId, orderStatus: 'picked_up' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to confirm pickup' });
  }
});

app.post('/api/rider/jobs/:orderId/deliver', requireAuth, async (req, res) => {
  try {
    const orderId = cleanString(req.params.orderId, 128);
    const otpInput = cleanString(req.body?.dropOtp, 8);
    const orderRef = db.collection('orders').doc(orderId);
    const settings = await getSettings();
    const ts = nowIso();
    let deliveredMeta = null;

    await db.runTransaction(async (tx) => {
      // Phase 1: All Firestore transaction reads MUST execute before any writes
      const [oSnap, dSnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(orderRef.collection('secrets').doc('drop')),
      ]);
      if (!oSnap.exists) {
        const e = new Error('Order not found');
        e.statusCode = 404;
        throw e;
      }
      const order = oSnap.data();
      if (!req.isAdmin && order.riderId !== req.user.uid) {
        const e = new Error('Forbidden — not assigned to you');
        e.statusCode = 403;
        throw e;
      }
      if (order.orderStatus === 'delivered') {
        const e = new Error('Order is already delivered');
        e.statusCode = 409;
        throw e;
      }
      if (order.orderStatus !== 'picked_up') {
        const e = new Error('Confirm Pickup OTP before completing delivery');
        e.statusCode = 400;
        throw e;
      }
      const expected = dSnap.exists ? String(dSnap.data().otp || '') : '';
      if (!expected || otpInput !== expected) {
        const e = new Error('Invalid Drop OTP');
        e.statusCode = 400;
        throw e;
      }

      const riderUid = order.riderId || req.user.uid;
      const riderRef = db.collection('rider_profiles').doc(riderUid);
      const shouldCreditCashback = Boolean(!order.cashbackCredited && order.customerId);
      const walletRef = shouldCreditCashback ? db.collection('wallets').doc(order.customerId) : null;

      const [rSnap, wSnap] = await Promise.all([
        tx.get(riderRef),
        walletRef ? tx.get(walletRef) : Promise.resolve(null),
      ]);

      // Phase 2: Writes only after all reads finish
      const update = {
        orderStatus: 'delivered',
        updatedAt: ts,
      };
      if (order.paymentMethod === 'COD') {
        update.paymentStatus = 'paid';
      }

      // Rider earnings & COD cash-in-hand tracking
      const rData = rSnap.exists ? rSnap.data() : {};
      const riderPayout = Math.max(15, Number(order.deliveryFee || 0));
      const codAdd = order.paymentMethod === 'COD' ? Number(order.totalAmount || 0) : 0;
      tx.set(
        riderRef,
        {
          uid: riderUid,
          name: rData.name || order.riderName || 'Rider',
          phone: rData.phone || '',
          vehicleType: rData.vehicleType || 'bike',
          vehicleNumber: rData.vehicleNumber || '',
          isOnline: Boolean(rData.isOnline),
          kycStatus: rData.kycStatus || 'pending',
          codCashInHand: Math.round((Number(rData.codCashInHand || 0) + codAdd) * 100) / 100,
          totalEarnings: Math.round((Number(rData.totalEarnings || 0) + riderPayout) * 100) / 100,
          completedDeliveries: Number(rData.completedDeliveries || 0) + 1,
          updatedAt: ts,
        },
        { merge: true }
      );

      // Idempotent 5% closed-loop cashback credit (capped at Rs 30)
      let cashbackEarned = 0;
      if (shouldCreditCashback && walletRef) {
        const pct = toSafeNumber(settings.cashbackPct, 5, 0, 50);
        const cap = toSafeNumber(settings.maxCashbackPerOrder, 30, 0, 500);
        const foodBase = Math.max(0, Number(order.subtotal || 0) - Number(order.discountAmount || 0));
        const earned = Math.min(cap, Math.round(((foodBase * pct) / 100) * 100) / 100);
        cashbackEarned = earned;
        update.cashbackCredited = true;
        update.cashbackEarned = earned;
        if (earned > 0) {
          const curBal = wSnap && wSnap.exists ? Number(wSnap.data().balance || 0) : 0;
          const curEarned = wSnap && wSnap.exists ? Number(wSnap.data().totalEarned || 0) : 0;
          const curSpent = wSnap && wSnap.exists ? Number(wSnap.data().totalSpent || 0) : 0;
          tx.set(walletRef, {
            uid: order.customerId,
            balance: Math.round((curBal + earned) * 100) / 100,
            totalEarned: Math.round((curEarned + earned) * 100) / 100,
            totalSpent: curSpent,
            updatedAt: ts,
          });
          tx.set(db.collection('wallet_transactions').doc(), {
            uid: order.customerId,
            orderId,
            type: 'cashback',
            amount: earned,
            note: `${pct}% cashback on ${order.orderNumber || orderId}`,
            createdAt: ts,
          });
        }
      }
      tx.update(orderRef, update);
      deliveredMeta = {
        customerId: order.customerId || '',
        orderNumber: order.orderNumber || orderId,
        cashbackEarned,
      };
    });

    if (deliveredMeta?.customerId) {
      void notifyOrderEvent({
        recipientUid: deliveredMeta.customerId,
        orderId,
        orderNumber: deliveredMeta.orderNumber,
        statusLabel:
          deliveredMeta.cashbackEarned > 0
            ? `Delivered! Rs ${deliveredMeta.cashbackEarned} Tasty Cashback added to your wallet`
            : 'Delivered! Enjoy your meal from Tasty',
        title: `Tasty Order ${deliveredMeta.orderNumber}`,
      });
    }

    res.json({
      orderId,
      orderStatus: 'delivered',
      cashbackEarned: deliveredMeta?.cashbackEarned || 0,
    });
  } catch (err) {
    if (err?.statusCode) return res.status(err.statusCode).json({ error: err.message });
    res.status(500).json({ error: 'Failed to complete delivery' });
  }
});

app.post('/api/rider/location', requireAuth, async (req, res) => {
  try {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Valid lat/lng coordinates required' });
    }
    const payload = {
      riderId: req.user.uid,
      lat,
      lng,
      heading: toSafeNumber(req.body?.heading, 0, 0, 360),
      activeOrderId: cleanString(req.body?.activeOrderId, 128),
      updatedAt: nowIso(),
    };
    await db.collection('rider_locations').doc(req.user.uid).set(payload);
    res.json({ location: payload });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update rider location' });
  }
});

// ---------------------------------------------------------------------------
// Admin Operations Routes
// ---------------------------------------------------------------------------
app.get('/api/admin/riders', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [profSnap, locSnap] = await Promise.all([
      db.collection('rider_profiles').limit(100).get(),
      db.collection('rider_locations').limit(100).get(),
    ]);
    const locMap = new Map(locSnap.docs.map((d) => [d.id, d.data()]));
    const riders = profSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
      location: locMap.get(d.id) || null,
    }));
    res.json({ riders });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load riders' });
  }
});

app.patch('/api/admin/riders/:riderId', requireAuth, requireAdmin, async (req, res) => {
  try {
    const riderId = cleanString(req.params.riderId, 128);
    const b = req.body || {};
    const update = { updatedAt: nowIso() };
    if (b.kycStatus && ['pending', 'approved', 'rejected'].includes(b.kycStatus)) {
      update.kycStatus = b.kycStatus;
    }
    if (b.settleCod === true) {
      update.codCashInHand = 0;
    }
    await db.collection('rider_profiles').doc(riderId).update(update);
    await writeAuditLog({
      actorUid: req.user.uid,
      actorEmail: req.user.email || '',
      action: 'admin.rider_update',
      targetType: 'rider_profile',
      targetId: riderId,
      summary: `kyc=${update.kycStatus || 'unchanged'} settleCod=${Boolean(b.settleCod)}`,
      requestId: req.requestId,
    });
    res.json({ id: riderId, ...update });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update rider' });
  }
});

app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [restSnap, menuSnap, orderSnap, userSnap, ticketSnap, couponSnap, campSnap, walletSnap] = await Promise.all([
      db.collection('restaurants').get(),
      db.collection('menu_items').get(),
      db.collection('orders').get(),
      db.collection('users').get(),
      db.collection('grievances').get(),
      db.collection('coupons').get(),
      db.collection('sponsored_campaigns').get(),
      db.collection('wallets').get(),
    ]);
    const orders = orderSnap.docs.map((d) => d.data());
    const validOrders = orders.filter((o) => o.orderStatus !== 'cancelled');
    const gmv = validOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
    const gstCollected = validOrders.reduce((s, o) => s + Number(o.gstAmount || 0), 0);
    const activeOrders = orders.filter((o) => !['delivered', 'cancelled'].includes(o.orderStatus)).length;
    const openGrievances = ticketSnap.docs.filter((d) => d.data().status !== 'resolved').length;
    const adRevenue = campSnap.docs
      .filter((d) => d.data().paymentStatus === 'paid')
      .reduce((s, d) => s + Number(d.data().feeInr || 0), 0);
    const activeCampaigns = campSnap.docs.filter((d) => d.data().isActive).length;
    const totalCashbackIssued = walletSnap.docs.reduce((s, d) => s + Number(d.data().totalEarned || 0), 0);

    res.json({
      stats: {
        restaurants: restSnap.size,
        approvedRestaurants: restSnap.docs.filter((d) => d.data().isApproved).length,
        menuItems: menuSnap.size,
        totalOrders: orderSnap.size,
        activeOrders,
        users: userSnap.size,
        activeCoupons: couponSnap.docs.filter((d) => d.data().isActive).length,
        openGrievances,
        adRevenue: Math.round(adRevenue * 100) / 100,
        activeCampaigns,
        totalCashbackIssued: Math.round(totalCashbackIssued * 100) / 100,
        gmv: Math.round(gmv * 100) / 100,
        gstCollected: Math.round(gstCollected * 100) / 100,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load dashboard overview' });
  }
});

app.get('/api/admin/restaurants', requireAuth, requireAdmin, async (_req, res) => {
  const snap = await db.collection('restaurants').get();
  res.json({ restaurants: sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() }))) });
});

app.post('/api/admin/restaurants', requireAuth, requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const name = cleanString(b.name, 120);
    const cuisine = cleanString(b.cuisine, 120);
    const city = cleanString(b.city, 80);
    if (!name || !cuisine || !city) return res.status(400).json({ error: 'name, cuisine, and city are required' });
    const ts = nowIso();
    const doc = {
      ownerId: req.user.uid,
      name,
      cuisine,
      city,
      address: cleanString(b.address, 300),
      imageUrl: isSafeUrl(b.imageUrl) ? cleanString(b.imageUrl, 2048) : '',
      rating: toSafeNumber(b.rating, 4.5, 0, 5),
      reviewCount: Math.floor(toSafeNumber(b.reviewCount, 0, 0, 10000000)),
      deliveryTimeMins: Math.floor(toSafeNumber(b.deliveryTimeMins, 30, 5, 180)),
      deliveryFee: toSafeNumber(b.deliveryFee, 29, 0, 500),
      minOrder: toSafeNumber(b.minOrder, 99, 0, 5000),
      isVegOnly: Boolean(b.isVegOnly),
      isOpen: b.isOpen !== false,
      isApproved: b.isApproved !== false,
      isFeatured: Boolean(b.isFeatured),
      fssaiNumber: cleanString(b.fssaiNumber, 32),
      gstNumber: cleanString(b.gstNumber, 32),
      commissionPct: toSafeNumber(b.commissionPct, 0, 0, 50),
      createdAt: ts,
      updatedAt: ts,
    };
    const ref = await db.collection('restaurants').add(doc);
    invalidateCatalogCache();
    res.status(201).json({ restaurant: { id: ref.id, ...doc } });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create restaurant' });
  }
});

app.patch('/api/admin/restaurants/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    const b = req.body || {};
    const update = { updatedAt: nowIso() };
    for (const key of ['isApproved', 'isOpen', 'isFeatured', 'isVegOnly']) {
      if (typeof b[key] === 'boolean') update[key] = b[key];
    }
    if (b.name !== undefined) update.name = cleanString(b.name, 120);
    if (b.cuisine !== undefined) update.cuisine = cleanString(b.cuisine, 120);
    if (b.city !== undefined) update.city = cleanString(b.city, 80);
    if (b.deliveryFee !== undefined) update.deliveryFee = toSafeNumber(b.deliveryFee, 29, 0, 500);
    if (b.commissionPct !== undefined) update.commissionPct = toSafeNumber(b.commissionPct, 0, 0, 50);
    if (b.fssaiNumber !== undefined) update.fssaiNumber = cleanString(b.fssaiNumber, 32);

    const newOwnerId = typeof b.ownerId === 'string' ? cleanString(b.ownerId, 128) : '';
    let syncedMenuCount = 0;
    if (newOwnerId) {
      update.ownerId = newOwnerId;
    }

    const restRef = db.collection('restaurants').doc(id);
    const restSnap = await restRef.get();
    if (!restSnap.exists) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }
    await restRef.update(update);

    if (newOwnerId) {
      const menuSnap = await db.collection('menu_items').where('restaurantId', '==', id).get();
      if (!menuSnap.empty) {
        const docs = menuSnap.docs;
        for (let i = 0; i < docs.length; i += 400) {
          const batch = db.batch();
          docs.slice(i, i + 400).forEach((d) => {
            batch.update(d.ref, { vendorId: newOwnerId, updatedAt: update.updatedAt });
          });
          await batch.commit();
        }
        syncedMenuCount = docs.length;
      }
      await writeAuditLog({
        actorUid: req.user.uid,
        actorEmail: req.user.email || '',
        action: 'admin.restaurant_owner_sync',
        targetType: 'restaurant',
        targetId: id,
        summary: `ownerId=${newOwnerId} syncedMenuItems=${syncedMenuCount}`,
        requestId: req.requestId,
      });
    }
    invalidateCatalogCache();
    res.json({ id, ...update, syncedMenuCount });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update restaurant' });
  }
});

app.delete('/api/admin/restaurants/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    const menuSnap = await db.collection('menu_items').where('restaurantId', '==', id).get();
    const batch = db.batch();
    menuSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(db.collection('restaurants').doc(id));
    await batch.commit();
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete restaurant' });
  }
});

app.get('/api/admin/menu-items', requireAuth, requireAdmin, async (req, res) => {
  const restaurantId = cleanString(req.query.restaurantId, 128);
  const query = restaurantId
    ? db.collection('menu_items').where('restaurantId', '==', restaurantId)
    : db.collection('menu_items');
  const snap = await query.get();
  res.json({ menuItems: sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() }))) });
});

app.post('/api/admin/menu-items', requireAuth, requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const restaurantId = cleanString(b.restaurantId, 128);
    const name = cleanString(b.name, 120);
    const category = cleanString(b.category || 'Recommended', 60);
    const price = toSafeNumber(b.price, 0, 1, 50000);
    if (!restaurantId || !name || price < 1) {
      return res.status(400).json({ error: 'restaurantId, name, and valid price are required' });
    }
    const restSnap = await db.collection('restaurants').doc(restaurantId).get();
    if (!restSnap.exists) return res.status(404).json({ error: 'Restaurant not found' });
    const ts = nowIso();
    const doc = {
      restaurantId,
      vendorId: restSnap.data().ownerId,
      name,
      description: cleanString(b.description, 500),
      category,
      price,
      imageUrl: isSafeUrl(b.imageUrl) ? cleanString(b.imageUrl, 2048) : '',
      isVeg: b.isVeg !== false,
      isAvailable: b.isAvailable !== false,
      isBestseller: Boolean(b.isBestseller),
      createdAt: ts,
      updatedAt: ts,
    };
    const ref = await db.collection('menu_items').add(doc);
    res.status(201).json({ menuItem: { id: ref.id, ...doc } });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add menu item' });
  }
});

app.patch('/api/admin/menu-items/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    const b = req.body || {};
    const update = { updatedAt: nowIso() };
    if (typeof b.isAvailable === 'boolean') update.isAvailable = b.isAvailable;
    if (typeof b.isBestseller === 'boolean') update.isBestseller = b.isBestseller;
    if (typeof b.isVeg === 'boolean') update.isVeg = b.isVeg;
    if (b.price !== undefined) update.price = toSafeNumber(b.price, 100, 1, 50000);
    if (b.name !== undefined) update.name = cleanString(b.name, 120);
    await db.collection('menu_items').doc(id).update(update);
    res.json({ id, ...update });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update menu item' });
  }
});

app.delete('/api/admin/menu-items/:id', requireAuth, requireAdmin, async (req, res) => {
  await db.collection('menu_items').doc(cleanString(req.params.id, 128)).delete();
  res.json({ deleted: true });
});

app.get('/api/admin/orders', requireAuth, requireAdmin, async (req, res) => {
  const snap = await db.collection('orders').limit(200).get();
  const sorted = sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ref: d.ref, ...d.data() })));
  const { items: pageOrders, pagination } = paginateArray(sorted, req.query, 50, 100);
  const refs = [];
  for (const o of pageOrders) {
    refs.push(o.ref.collection('secrets').doc('pickup'));
    refs.push(o.ref.collection('secrets').doc('drop'));
  }
  const secretSnaps = refs.length > 0 ? await db.getAll(...refs) : [];
  const orders = pageOrders.map(({ ref, ...data }, idx) => {
    const pSnap = secretSnaps[idx * 2];
    const dSnap = secretSnaps[idx * 2 + 1];
    return {
      ...data,
      pickupOtp: pSnap?.exists ? pSnap.data().otp : '',
      dropOtp: dSnap?.exists ? dSnap.data().otp : '',
    };
  });
  res.json({ orders, pagination });
});

app.post('/api/admin/orders/:id/auto-assign', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    const force = req.body?.force === true;
    const orderRef = db.collection('orders').doc(id);
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists) {
      return res.status(404).json({ error: 'Order not found' });
    }
    const order = orderSnap.data();
    if (['delivered', 'cancelled'].includes(order.orderStatus)) {
      return res.status(409).json({ error: `Cannot assign rider to '${order.orderStatus}' order` });
    }
    if (order.riderId && !force) {
      return res.status(409).json({ error: 'Order already has an assigned rider' });
    }

    let targetLat = 23.08;
    let targetLng = 88.52;
    if (order.restaurantId) {
      const restSnap = await db.collection('restaurants').doc(order.restaurantId).get();
      if (restSnap.exists) {
        const rd = restSnap.data();
        if (Number.isFinite(Number(rd.lat)) && Number.isFinite(Number(rd.lng))) {
          targetLat = Number(rd.lat);
          targetLng = Number(rd.lng);
        }
      }
    }

    const [ridersSnap, locsSnap] = await Promise.all([
      db.collection('rider_profiles').where('isOnline', '==', true).limit(200).get(),
      db.collection('rider_locations').limit(200).get(),
    ]);
    const riders = ridersSnap.docs.map((d) => ({ uid: d.id, ...d.data() }));
    const locations = new Map();
    locsSnap.docs.forEach((d) => {
      locations.set(d.id, d.data());
    });

    const picked = pickNearestOnlineRider({
      riders,
      locations,
      targetLat,
      targetLng,
      distanceFn: haversineRoadKm,
    });
    if (!picked) {
      return res.status(409).json({ error: 'No online KYC-approved rider available' });
    }

    const ts = nowIso();
    const assignedRiderName = cleanString(picked.rider.name || 'Rider', 100);
    let orderNumber = order.orderNumber || id;
    let customerId = order.customerId || '';
    await db.runTransaction(async (tx) => {
      const freshSnap = await tx.get(orderRef);
      if (!freshSnap.exists) {
        const e = new Error('Order not found');
        e.statusCode = 404;
        throw e;
      }
      const fresh = freshSnap.data();
      if (['delivered', 'cancelled'].includes(fresh.orderStatus)) {
        const e = new Error(`Cannot assign rider to '${fresh.orderStatus}' order`);
        e.statusCode = 409;
        throw e;
      }
      if (fresh.riderId && !force) {
        const e = new Error('Order was just assigned to another rider');
        e.statusCode = 409;
        throw e;
      }
      orderNumber = fresh.orderNumber || id;
      customerId = fresh.customerId || '';
      tx.update(orderRef, {
        riderId: picked.uid,
        riderName: assignedRiderName,
        assignedAt: ts,
        updatedAt: ts,
      });
    });

    await writeAuditLog({
      actorUid: req.user.uid,
      actorEmail: req.user.email || '',
      action: 'admin.order_auto_assign',
      targetType: 'order',
      targetId: id,
      summary: `rider=${picked.uid} (${assignedRiderName}) distKm=${picked.distanceKm ?? 'n/a'}`,
      requestId: req.requestId,
    });

    void notifyOrderEvent({
      recipientUid: picked.uid,
      orderId: id,
      orderNumber,
      statusLabel: `Assigned to you: pick up from ${order.restaurantName || 'Restaurant'}`,
      title: `New Tasty Delivery ${orderNumber}`,
      channelId: 'tasty_rider_jobs',
    });
    if (customerId) {
      void notifyOrderEvent({
        recipientUid: customerId,
        orderId: id,
        orderNumber,
        statusLabel: `${assignedRiderName} has been assigned to deliver your order`,
        title: `Tasty Order ${orderNumber}`,
      });
    }

    res.json({
      orderId: id,
      riderId: picked.uid,
      riderName: assignedRiderName,
      distanceKm: picked.distanceKm,
    });
  } catch (err) {
    if (err?.statusCode) return res.status(err.statusCode).json({ error: err.message });
    logJson('ERROR', 'admin_auto_assign_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Failed to auto-assign rider' });
  }
});

app.get('/api/admin/exports/orders.csv', requireAuth, requireAdmin, async (req, res) => {
  try {
    const statusFilter = cleanString(req.query.status, 24);
    const snap = await db.collection('orders').limit(500).get();
    let orders = sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    if (statusFilter && ALLOWED_ORDER_STATUSES.includes(statusFilter)) {
      orders = orders.filter((o) => o.orderStatus === statusFilter);
    }
    const csv = buildOrdersCsv(orders);
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="tasty-orders-${stamp}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(csv);
  } catch (err) {
    res.status(500).json({ error: 'Failed to export orders CSV' });
  }
});

app.get('/api/admin/exports/settlements.csv', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [ordersSnap, ridersSnap] = await Promise.all([
      db.collection('orders').where('orderStatus', '==', 'delivered').limit(1000).get(),
      db.collection('rider_profiles').limit(500).get(),
    ]);
    const orders = ordersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const riders = ridersSnap.docs.map((d) => ({ uid: d.id, ...d.data() }));
    const csv = buildSettlementsCsv({ orders, riders });
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="tasty-settlements-${stamp}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(csv);
  } catch (err) {
    res.status(500).json({ error: 'Failed to export settlements CSV' });
  }
});

app.patch('/api/admin/orders/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    const b = req.body || {};
    const settings = await getSettings();
    const ts = nowIso();
    const orderRef = db.collection('orders').doc(id);

    let resultUpdate = null;
    await db.runTransaction(async (tx) => {
      const oSnap = await tx.get(orderRef);
      if (!oSnap.exists) {
        const notFound = new Error('Order not found');
        notFound.statusCode = 404;
        throw notFound;
      }
      const order = oSnap.data();
      const update = { updatedAt: ts };
      if (b.orderStatus && ALLOWED_ORDER_STATUSES.includes(b.orderStatus)) {
        update.orderStatus = b.orderStatus;
      }
      if (b.paymentStatus && ['pending', 'paid', 'refunded'].includes(b.paymentStatus)) {
        update.paymentStatus = b.paymentStatus;
      }
      if (b.riderName !== undefined) update.riderName = cleanString(b.riderName, 100);
      if (b.riderId !== undefined) update.riderId = cleanString(b.riderId, 128);

      const newStatus = update.orderStatus || order.orderStatus;
      const walletRef = db.collection('wallets').doc(order.customerId);

      // Idempotent 5% closed-loop cashback credit (capped at Rs 30) on delivery
      if (newStatus === 'delivered' && !order.cashbackCredited && order.customerId) {
        const pct = toSafeNumber(settings.cashbackPct, 5, 0, 50);
        const cap = toSafeNumber(settings.maxCashbackPerOrder, 30, 0, 500);
        const foodBase = Math.max(0, Number(order.subtotal || 0) - Number(order.discountAmount || 0));
        const earned = Math.min(cap, Math.round(((foodBase * pct) / 100) * 100) / 100);
        update.cashbackCredited = true;
        update.cashbackEarned = earned;
        if (earned > 0) {
          const wSnap = await tx.get(walletRef);
          const curBal = wSnap.exists ? Number(wSnap.data().balance || 0) : 0;
          const curEarned = wSnap.exists ? Number(wSnap.data().totalEarned || 0) : 0;
          const curSpent = wSnap.exists ? Number(wSnap.data().totalSpent || 0) : 0;
          tx.set(walletRef, {
            uid: order.customerId,
            balance: Math.round((curBal + earned) * 100) / 100,
            totalEarned: Math.round((curEarned + earned) * 100) / 100,
            totalSpent: curSpent,
            updatedAt: ts,
          });
          tx.set(db.collection('wallet_transactions').doc(), {
            uid: order.customerId,
            orderId: id,
            type: 'cashback',
            amount: earned,
            note: `${pct}% cashback on ${order.orderNumber || id}`,
            createdAt: ts,
          });
        }
      }

      // Refund redeemed cashback if cancelled
      if (
        newStatus === 'cancelled' &&
        Number(order.cashbackRedeemed || 0) > 0 &&
        !order.cashbackRefunded &&
        order.customerId
      ) {
        const refundAmt = Number(order.cashbackRedeemed);
        const wSnap = await tx.get(walletRef);
        const curBal = wSnap.exists ? Number(wSnap.data().balance || 0) : 0;
        const curEarned = wSnap.exists ? Number(wSnap.data().totalEarned || 0) : 0;
        const curSpent = wSnap.exists ? Number(wSnap.data().totalSpent || 0) : 0;
        tx.set(walletRef, {
          uid: order.customerId,
          balance: Math.round((curBal + refundAmt) * 100) / 100,
          totalEarned: curEarned,
          totalSpent: Math.max(0, Math.round((curSpent - refundAmt) * 100) / 100),
          updatedAt: ts,
        });
        tx.set(db.collection('wallet_transactions').doc(), {
          uid: order.customerId,
          orderId: id,
          type: 'refund',
          amount: refundAmt,
          note: `Cashback refunded on cancelled ${order.orderNumber || id}`,
          createdAt: ts,
        });
        update.cashbackRefunded = true;
      }

      tx.update(orderRef, update);
      resultUpdate = update;
    });

    res.json({ id, ...resultUpdate });
  } catch (err) {
    if (err?.statusCode === 404) return res.status(404).json({ error: 'Order not found' });
    console.error('Order status update error:', err);
    res.status(500).json({ error: 'Failed to update order status' });
  }
});

app.get('/api/admin/coupons', requireAuth, requireAdmin, async (_req, res) => {
  const snap = await db.collection('coupons').get();
  res.json({ coupons: sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() }))) });
});

app.post('/api/admin/coupons', requireAuth, requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const code = cleanString(b.code, 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const title = cleanString(b.title, 120);
    if (!code || !title) return res.status(400).json({ error: 'code and title are required' });
    const discountType = b.discountType === 'percent' ? 'percent' : 'flat';
    const maxVal = discountType === 'percent' ? 100 : 5000;
    const ts = nowIso();
    const doc = {
      code,
      title,
      discountType,
      discountValue: toSafeNumber(b.discountValue, 10, 1, maxVal),
      minOrder: toSafeNumber(b.minOrder, 199, 0, 50000),
      maxDiscount: toSafeNumber(b.maxDiscount, 150, 0, 10000),
      isActive: b.isActive !== false,
      createdAt: ts,
      updatedAt: ts,
    };
    const ref = await db.collection('coupons').add(doc);
    res.status(201).json({ coupon: { id: ref.id, ...doc } });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create coupon' });
  }
});

app.patch('/api/admin/coupons/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = cleanString(req.params.id, 128);
  const isActive = Boolean(req.body?.isActive);
  await db.collection('coupons').doc(id).update({ isActive, updatedAt: nowIso() });
  res.json({ id, isActive });
});

app.delete('/api/admin/coupons/:id', requireAuth, requireAdmin, async (req, res) => {
  await db.collection('coupons').doc(cleanString(req.params.id, 128)).delete();
  res.json({ deleted: true });
});

app.get('/api/admin/users', requireAuth, requireAdmin, async (_req, res) => {
  const snap = await db.collection('users').limit(100).get();
  res.json({ users: sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() }))) });
});

app.get('/api/admin/grievances', requireAuth, requireAdmin, async (_req, res) => {
  const snap = await db.collection('grievances').limit(100).get();
  res.json({ grievances: sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() }))) });
});

app.patch('/api/admin/grievances/:id', requireAuth, requireAdmin, async (req, res) => {
  const status = ['open', 'acknowledged', 'resolved'].includes(req.body?.status) ? req.body.status : 'open';
  const id = cleanString(req.params.id, 128);
  await db.collection('grievances').doc(id).update({ status, updatedAt: nowIso() });
  res.json({ id, status });
});

app.get('/api/admin/campaigns', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const snap = await db.collection('sponsored_campaigns').limit(100).get();
    res.json({
      campaigns: sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      plans: AD_PLANS,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load campaigns' });
  }
});

app.post('/api/admin/campaigns', requireAuth, requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const restaurantId = cleanString(b.restaurantId, 128);
    const planKey = Object.keys(AD_PLANS).includes(b.plan) ? b.plan : 'starter';
    const planDef = AD_PLANS[planKey];
    if (!restaurantId) return res.status(400).json({ error: 'restaurantId is required' });
    const restSnap = await db.collection('restaurants').doc(restaurantId).get();
    if (!restSnap.exists) return res.status(404).json({ error: 'Restaurant not found' });

    const ts = nowIso();
    const startDate = cleanString(b.startDate || ts.slice(0, 10), 10);
    const endDt = new Date();
    endDt.setDate(endDt.getDate() + 30);
    const endDate = cleanString(b.endDate || endDt.toISOString().slice(0, 10), 10);

    const doc = {
      restaurantId,
      restaurantName: restSnap.data().name || 'Partner',
      plan: planKey,
      placement: planDef.placement,
      feeInr: toSafeNumber(b.feeInr ?? planDef.feeInr, planDef.feeInr, 0, 100000),
      paymentStatus: b.paymentStatus === 'paid' ? 'paid' : 'pending',
      isActive: b.isActive !== false,
      startDate,
      endDate,
      createdAt: ts,
      updatedAt: ts,
    };
    const ref = await db.collection('sponsored_campaigns').add(doc);
    res.status(201).json({ campaign: { id: ref.id, ...doc } });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create campaign' });
  }
});

app.patch('/api/admin/campaigns/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    const b = req.body || {};
    const update = { updatedAt: nowIso() };
    if (typeof b.isActive === 'boolean') update.isActive = b.isActive;
    if (b.paymentStatus && ['pending', 'paid'].includes(b.paymentStatus)) {
      update.paymentStatus = b.paymentStatus;
    }
    if (b.endDate) update.endDate = cleanString(b.endDate, 10);
    await db.collection('sponsored_campaigns').doc(id).update(update);
    res.json({ id, ...update });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update campaign' });
  }
});

app.delete('/api/admin/campaigns/:id', requireAuth, requireAdmin, async (req, res) => {
  await db.collection('sponsored_campaigns').doc(cleanString(req.params.id, 128)).delete();
  res.json({ deleted: true });
});

app.get('/api/admin/settings', requireAuth, requireAdmin, async (_req, res) => {
  res.json({ settings: await getSettings() });
});

app.put('/api/admin/settings', requireAuth, requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const payload = {
      brandName: cleanString(b.brandName || 'Tasty', 60),
      launchCity: cleanString(b.launchCity || 'Chakdaha', 80),
      maxDeliveryRadiusKm: toSafeNumber(b.maxDeliveryRadiusKm, 18, 1, 50),
      ratePerKmBelowThreshold: toSafeNumber(b.ratePerKmBelowThreshold, 5, 0, 100),
      freeDeliveryMinOrder: toSafeNumber(b.freeDeliveryMinOrder, 399, 0, 50000),
      freeDeliveryKm: toSafeNumber(b.freeDeliveryKm, 5, 0, 30),
      ratePerKmAfterFreeKm: toSafeNumber(b.ratePerKmAfterFreeKm, 4, 0, 100),
      minOrder0To5Km: toSafeNumber(b.minOrder0To5Km, 99, 0, 5000),
      minOrder5To10Km: toSafeNumber(b.minOrder5To10Km, 249, 0, 5000),
      minOrder10To18Km: toSafeNumber(b.minOrder10To18Km, 499, 0, 10000),
      cashbackPct: toSafeNumber(b.cashbackPct, 5, 0, 50),
      maxCashbackPerOrder: toSafeNumber(b.maxCashbackPerOrder, 30, 0, 500),
      platformFee: toSafeNumber(b.platformFee, 8, 0, 500),
      baseDeliveryFee: toSafeNumber(b.baseDeliveryFee, 25, 0, 500),
      gstFoodPct: toSafeNumber(b.gstFoodPct, 5, 0, 28),
      gstDeliveryPct: toSafeNumber(b.gstDeliveryPct, 5, 0, 28),
      defaultCommissionPct: toSafeNumber(b.defaultCommissionPct, 0, 0, 50),
      paymentGateway: 'razorpay',
      supportEmail: cleanString(b.supportEmail, 320),
      supportPhone: cleanString(b.supportPhone, 24),
      grievanceOfficerName: cleanString(b.grievanceOfficerName, 100),
      grievanceOfficerEmail: cleanString(b.grievanceOfficerEmail, 320),
      grievanceOfficerPhone: cleanString(b.grievanceOfficerPhone, 24),
      companyLegalName: cleanString(b.companyLegalName, 160),
      companyAddress: cleanString(b.companyAddress, 300),
      fssaiCentralLicense: cleanString(b.fssaiCentralLicense, 40),
      gstin: cleanString(b.gstin, 32),
      updatedAt: nowIso(),
    };
    await db.collection('platform_settings').doc('config').set(payload);
    await writeAuditLog({
      actorUid: req.user.uid,
      actorEmail: req.user.email || '',
      action: 'admin.settings_update',
      targetType: 'platform_settings',
      targetId: 'config',
      summary: `city=${payload.launchCity} radius=${payload.maxDeliveryRadiusKm}km fee=${payload.platformFee} comm=${payload.defaultCommissionPct}%`,
      requestId: req.requestId,
    });
    res.json({ settings: payload });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save settings' });
  }
});

// One-click Sample Data Seeder (writes real documents into Firestore tasty-db)
app.post('/api/admin/seed', requireAuth, requireAdmin, async (req, res) => {
  try {
    const existing = await db.collection('restaurants').limit(1).get();
    if (!existing.empty) {
      return res.json({ seeded: false, message: 'Sample restaurants already exist in Firestore.' });
    }
    const ts = nowIso();
    const restaurantsSeed = [
      {
        name: 'Royal Biryani House',
        cuisine: 'Kolkata Biryani, Mughlai, Rolls',
        city: 'Chakdaha',
        address: 'Station Road, Chakdaha, Nadia',
        imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&q=80',
        rating: 4.6,
        reviewCount: 412,
        deliveryTimeMins: 28,
        deliveryFee: 25,
        minOrder: 149,
        isVegOnly: false,
        isFeatured: true,
        fssaiNumber: '12823000000001',
        gstNumber: '',
        commissionPct: 0,
        items: [
          { name: 'Hyderabadi Chicken Dum Biryani', description: 'Slow-cooked saffron basmati rice with spiced chicken & raita.', category: 'Biryani', price: 279, isVeg: false, isBestseller: true, imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&q=80' },
          { name: 'Paneer Subz Dum Biryani', description: 'Char-grilled paneer cubes layered with fragrant mint rice.', category: 'Biryani', price: 239, isVeg: true, isBestseller: true, imageUrl: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=500&q=80' },
          { name: 'Mirchi Ka Salan', description: 'Rich nutty & tangy Hyderabadi curry side.', category: 'Sides', price: 99, isVeg: true, isBestseller: false, imageUrl: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=500&q=80' },
          { name: 'Double Ka Meetha', description: 'Warm saffron bread pudding topped with rabri.', category: 'Desserts', price: 119, isVeg: true, isBestseller: false, imageUrl: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?w=500&q=80' },
        ],
      },
      {
        name: 'Udupi Dosa Express',
        cuisine: 'South Indian, Dosa, Filter Coffee',
        city: 'Chakdaha',
        address: 'Lalpur More, Chakdaha, Nadia',
        imageUrl: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=800&q=80',
        rating: 4.8,
        reviewCount: 685,
        deliveryTimeMins: 22,
        deliveryFee: 20,
        minOrder: 99,
        isVegOnly: true,
        isFeatured: true,
        fssaiNumber: '12823000000002',
        gstNumber: '',
        commissionPct: 0,
        items: [
          { name: 'Ghee Podi Masala Dosa', description: 'Crispy golden dosa roasted in pure ghee with spicy podi.', category: 'Dosa', price: 129, isVeg: true, isBestseller: true, imageUrl: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=500&q=80' },
          { name: 'Thatte Idli (2 pcs)', description: 'Soft steamed plate idli served with coconut chutney & sambar.', category: 'Tiffin', price: 89, isVeg: true, isBestseller: true, imageUrl: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=500&q=80' },
          { name: 'Rava Kesari Bath', description: 'Classic warm semolina sweet with cashews.', category: 'Desserts', price: 69, isVeg: true, isBestseller: false, imageUrl: 'https://images.unsplash.com/photo-1517244683847-7456b63c5969?w=500&q=80' },
          { name: 'Madras Filter Coffee', description: 'Fresh decoction coffee served piping hot.', category: 'Beverages', price: 49, isVeg: true, isBestseller: true, imageUrl: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500&q=80' },
        ],
      },
      {
        name: 'Tandoor & Spice Kitchen',
        cuisine: 'North Indian, Punjabi, Kebabs',
        city: 'Chakdaha',
        address: 'Kalyani Highway Crossing, Chakdaha',
        imageUrl: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=800&q=80',
        rating: 4.5,
        reviewCount: 320,
        deliveryTimeMins: 32,
        deliveryFee: 30,
        minOrder: 199,
        isVegOnly: false,
        isFeatured: true,
        fssaiNumber: '12823000000003',
        gstNumber: '',
        commissionPct: 0,
        items: [
          { name: 'Butter Chicken Masala', description: 'Creamy tomato-butter gravy with smoked tandoori chicken.', category: 'Main Course', price: 329, isVeg: false, isBestseller: true, imageUrl: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=500&q=80' },
          { name: 'Dal Makhani', description: '24-hour slow-simmered black lentils with butter & cream.', category: 'Main Course', price: 249, isVeg: true, isBestseller: true, imageUrl: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=500&q=80' },
          { name: 'Garlic Butter Naan', description: 'Fluffy clay-oven flatbread brushed with garlic butter.', category: 'Breads', price: 59, isVeg: true, isBestseller: false, imageUrl: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500&q=80' },
          { name: 'Paneer Tikka Platter', description: 'Charcoal-grilled cottage cheese with mint chutney.', category: 'Starters', price: 269, isVeg: true, isBestseller: false, imageUrl: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=500&q=80' },
        ],
      },
      {
        name: 'Chakdaha Street Bowls',
        cuisine: 'Chaat, Rolls, Fast Food',
        city: 'Chakdaha',
        address: 'College Road, Chakdaha, Nadia',
        imageUrl: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=800&q=80',
        rating: 4.4,
        reviewCount: 215,
        deliveryTimeMins: 24,
        deliveryFee: 20,
        minOrder: 99,
        isVegOnly: true,
        isFeatured: false,
        fssaiNumber: '12823000000004',
        gstNumber: '',
        commissionPct: 0,
        items: [
          { name: 'Mumbai Butter Pav Bhaji', description: 'Spicy mashed veggie bhaji with toasted butter pav.', category: 'Street Food', price: 149, isVeg: true, isBestseller: true, imageUrl: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=500&q=80' },
          { name: 'Classic Vada Pav Combo (2 pcs)', description: 'Mumbai favorite potato fritters with garlic chutney.', category: 'Street Food', price: 79, isVeg: true, isBestseller: true, imageUrl: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500&q=80' },
          { name: 'Masala Cutting Chai Flask', description: 'Serves 3 cups of aromatic ginger cardamom tea.', category: 'Beverages', price: 99, isVeg: true, isBestseller: false, imageUrl: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=500&q=80' },
          { name: 'Mango Lassi', description: 'Thick creamy Alphonso mango yogurt shake.', category: 'Beverages', price: 89, isVeg: true, isBestseller: false, imageUrl: 'https://images.unsplash.com/photo-1527661591475-527312dd65f5?w=500&q=80' },
        ],
      },
    ];

    for (const r of restaurantsSeed) {
      const { items, ...restData } = r;
      const rRef = await db.collection('restaurants').add({
        ...restData,
        ownerId: req.user.uid,
        isOpen: true,
        isApproved: true,
        createdAt: ts,
        updatedAt: ts,
      });
      for (const item of items) {
        await db.collection('menu_items').add({
          ...item,
          restaurantId: rRef.id,
          vendorId: req.user.uid,
          isAvailable: true,
          createdAt: ts,
          updatedAt: ts,
        });
      }
    }

    const couponsSeed = [
      { code: 'TASTY50', title: 'Flat ₹50 off on orders above ₹199', discountType: 'flat', discountValue: 50, minOrder: 199, maxDiscount: 50 },
      { code: 'WELCOME20', title: '20% off up to ₹120 on first feast', discountType: 'percent', discountValue: 20, minOrder: 249, maxDiscount: 120 },
      { code: 'BIRYANI100', title: 'Flat ₹100 off on orders above ₹449', discountType: 'flat', discountValue: 100, minOrder: 449, maxDiscount: 100 },
    ];
    for (const c of couponsSeed) {
      await db.collection('coupons').add({ ...c, isActive: true, createdAt: ts, updatedAt: ts });
    }

    await db.collection('platform_settings').doc('config').set({
      ...DEFAULT_SETTINGS,
      updatedAt: ts,
    }, { merge: true });

    res.status(201).json({ seeded: true, restaurantsCreated: restaurantsSeed.length, couponsCreated: couponsSeed.length });
  } catch (err) {
    console.error('Seed error:', err);
    res.status(500).json({ error: 'Failed to seed sample data' });
  }
});

// ---------------------------------------------------------------------------
// Tasty 3.0 Catalog Extensions: Dynamic Banners & Categories
// ---------------------------------------------------------------------------
app.get('/api/catalog/banners', async (_req, res) => {
  try {
    const banners = await appCache.getOrLoad(
      'catalog:banners',
      async () => {
        const snap = await db.collection('banners').limit(50).get();
        return snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((b) => isBannerActiveNow(b))
          .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
      },
      30_000
    );
    res.json({ banners });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load banners' });
  }
});

app.get('/api/admin/banners', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const snap = await db.collection('banners').limit(100).get();
    const banners = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
    res.json({ banners });
  } catch {
    res.status(500).json({ error: 'Failed to load admin banners' });
  }
});

app.post('/api/admin/banners', requireAuth, requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const title = cleanString(b.title, 100);
    const imageUrl = cleanString(b.imageUrl, 2048);
    if (!title) return res.status(400).json({ error: 'Banner title is required' });
    if (imageUrl && !isSafePublicHttpsUrl(imageUrl)) {
      return res.status(400).json({ error: 'Banner imageUrl must be a public HTTPS URL' });
    }
    const ts = nowIso();
    const doc = {
      title,
      subtitle: cleanString(b.subtitle, 200),
      badge: cleanString(b.badge, 40),
      imageUrl: imageUrl ? optimizeImageUrl(imageUrl, 1200) : '',
      deepLink: cleanString(b.deepLink, 240),
      restaurantId: cleanString(b.restaurantId, 128),
      sortOrder: toSafeNumber(b.sortOrder, 0, 0, 1000),
      isActive: b.isActive !== false,
      startsAt: cleanString(b.startsAt, 40),
      expiresAt: cleanString(b.expiresAt, 40),
      createdAt: ts,
      updatedAt: ts,
    };
    const ref = await db.collection('banners').add(doc);
    appCache.del('catalog:banners');
    await writeAuditLog({
      actorUid: req.user.uid,
      actorEmail: req.user.email || '',
      action: 'admin.banner_create',
      targetType: 'banner',
      targetId: ref.id,
      summary: title,
      requestId: req.requestId,
    });
    res.status(201).json({ banner: { id: ref.id, ...doc } });
  } catch {
    res.status(500).json({ error: 'Failed to create banner' });
  }
});

app.patch('/api/admin/banners/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    const b = req.body || {};
    const update = { updatedAt: nowIso() };
    if (typeof b.isActive === 'boolean') update.isActive = b.isActive;
    if (b.title !== undefined) update.title = cleanString(b.title, 100);
    if (b.subtitle !== undefined) update.subtitle = cleanString(b.subtitle, 200);
    if (b.badge !== undefined) update.badge = cleanString(b.badge, 40);
    if (b.sortOrder !== undefined) update.sortOrder = toSafeNumber(b.sortOrder, 0, 0, 1000);
    if (b.startsAt !== undefined) update.startsAt = cleanString(b.startsAt, 40);
    if (b.expiresAt !== undefined) update.expiresAt = cleanString(b.expiresAt, 40);
    if (b.imageUrl !== undefined) {
      const u = cleanString(b.imageUrl, 2048);
      if (u && !isSafePublicHttpsUrl(u)) {
        return res.status(400).json({ error: 'Banner imageUrl must be a public HTTPS URL' });
      }
      update.imageUrl = u ? optimizeImageUrl(u, 1200) : '';
    }
    await db.collection('banners').doc(id).update(update);
    appCache.del('catalog:banners');
    res.json({ id, ...update });
  } catch {
    res.status(500).json({ error: 'Failed to update banner' });
  }
});

app.delete('/api/admin/banners/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    await db.collection('banners').doc(cleanString(req.params.id, 128)).delete();
    appCache.del('catalog:banners');
    res.json({ deleted: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete banner' });
  }
});

app.get('/api/catalog/categories', async (_req, res) => {
  try {
    const categories = await appCache.getOrLoad(
      'catalog:categories',
      async () => {
        const snap = await db.collection('categories').limit(50).get();
        return snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((c) => c.isActive !== false)
          .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
      },
      60_000
    );
    res.json({ categories });
  } catch {
    res.status(500).json({ error: 'Failed to load categories' });
  }
});

app.get('/api/admin/categories', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const snap = await db.collection('categories').limit(100).get();
    const categories = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
    res.json({ categories });
  } catch {
    res.status(500).json({ error: 'Failed to load admin categories' });
  }
});

app.post('/api/admin/categories', requireAuth, requireAdmin, async (req, res) => {
  try {
    const b = req.body || {};
    const name = cleanString(b.name, 60);
    if (!name) return res.status(400).json({ error: 'Category name is required' });
    const imageUrl = cleanString(b.imageUrl, 2048);
    if (imageUrl && !isSafePublicHttpsUrl(imageUrl)) {
      return res.status(400).json({ error: 'Category imageUrl must be a public HTTPS URL' });
    }
    const ts = nowIso();
    const doc = {
      name,
      query: cleanString(b.query || name.toLowerCase(), 40),
      imageUrl: imageUrl ? optimizeImageUrl(imageUrl, 400) : '',
      sortOrder: toSafeNumber(b.sortOrder, 0, 0, 1000),
      isActive: b.isActive !== false,
      createdAt: ts,
      updatedAt: ts,
    };
    const ref = await db.collection('categories').add(doc);
    appCache.del('catalog:categories');
    res.status(201).json({ category: { id: ref.id, ...doc } });
  } catch {
    res.status(500).json({ error: 'Failed to create category' });
  }
});

app.patch('/api/admin/categories/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    const b = req.body || {};
    const update = { updatedAt: nowIso() };
    if (typeof b.isActive === 'boolean') update.isActive = b.isActive;
    if (b.name !== undefined) update.name = cleanString(b.name, 60);
    if (b.query !== undefined) update.query = cleanString(b.query, 40);
    if (b.sortOrder !== undefined) update.sortOrder = toSafeNumber(b.sortOrder, 0, 0, 1000);
    await db.collection('categories').doc(id).update(update);
    appCache.del('catalog:categories');
    res.json({ id, ...update });
  } catch {
    res.status(500).json({ error: 'Failed to update category' });
  }
});

app.delete('/api/admin/categories/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    await db.collection('categories').doc(cleanString(req.params.id, 128)).delete();
    appCache.del('catalog:categories');
    res.json({ deleted: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete category' });
  }
});

// ---------------------------------------------------------------------------
// Customer Saved Addresses & Favorites
// ---------------------------------------------------------------------------
app.get('/api/me/addresses', requireAuth, async (req, res) => {
  try {
    const snap = await db
      .collection('customer_addresses')
      .doc(req.user.uid)
      .collection('items')
      .limit(10)
      .get();
    res.json({ addresses: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  } catch {
    res.status(500).json({ error: 'Failed to load saved addresses' });
  }
});

app.post('/api/me/addresses', requireAuth, async (req, res) => {
  try {
    const b = req.body || {};
    const line1 = cleanString(b.line1, 240);
    const city = cleanString(b.city || 'Chakdaha', 80);
    const pincode = cleanString(b.pincode, 12).replace(/\D/g, '');
    if (!line1) return res.status(400).json({ error: 'Street address (line1) is required' });
    if (pincode && !isValidIndianPincode(pincode)) {
      return res.status(400).json({ error: 'Enter a valid 6-digit Indian pincode' });
    }
    const itemsCol = db
      .collection('customer_addresses')
      .doc(req.user.uid)
      .collection('items');
    const existing = await itemsCol.limit(11).get();
    if (existing.size >= 10) {
      return res.status(400).json({ error: 'Maximum 10 saved addresses allowed' });
    }
    const ts = nowIso();
    const doc = {
      label: cleanString(b.label || 'Home', 40),
      line1,
      landmark: cleanString(b.landmark, 120),
      city,
      pincode: pincode || '741222',
      lat: Number.isFinite(Number(b.lat)) ? Number(b.lat) : null,
      lng: Number.isFinite(Number(b.lng)) ? Number(b.lng) : null,
      createdAt: ts,
      updatedAt: ts,
    };
    const ref = await itemsCol.add(doc);
    res.status(201).json({ address: { id: ref.id, ...doc } });
  } catch {
    res.status(500).json({ error: 'Failed to save address' });
  }
});

app.delete('/api/me/addresses/:id', requireAuth, async (req, res) => {
  try {
    const id = cleanString(req.params.id, 128);
    await db
      .collection('customer_addresses')
      .doc(req.user.uid)
      .collection('items')
      .doc(id)
      .delete();
    res.json({ deleted: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete address' });
  }
});

app.get('/api/me/favorites', requireAuth, async (req, res) => {
  try {
    const snap = await db
      .collection('customer_favorites')
      .doc(req.user.uid)
      .collection('restaurants')
      .limit(50)
      .get();
    res.json({ favorites: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  } catch {
    res.status(500).json({ error: 'Failed to load favorites' });
  }
});

app.post('/api/me/favorites', requireAuth, async (req, res) => {
  try {
    const restaurantId = cleanString(req.body?.restaurantId, 128);
    if (!restaurantId) return res.status(400).json({ error: 'restaurantId is required' });
    const restSnap = await db.collection('restaurants').doc(restaurantId).get();
    if (!restSnap.exists) return res.status(404).json({ error: 'Restaurant not found' });
    const rd = restSnap.data();
    const doc = {
      restaurantId,
      name: cleanString(rd.name, 120),
      cuisine: cleanString(rd.cuisine, 120),
      imageUrl: cleanString(rd.imageUrl, 2048),
      createdAt: nowIso(),
    };
    await db
      .collection('customer_favorites')
      .doc(req.user.uid)
      .collection('restaurants')
      .doc(restaurantId)
      .set(doc);
    res.status(201).json({ favorite: doc });
  } catch {
    res.status(500).json({ error: 'Failed to save favorite' });
  }
});

app.delete('/api/me/favorites/:restaurantId', requireAuth, async (req, res) => {
  try {
    const restaurantId = cleanString(req.params.restaurantId, 128);
    await db
      .collection('customer_favorites')
      .doc(req.user.uid)
      .collection('restaurants')
      .doc(restaurantId)
      .delete();
    res.json({ deleted: true });
  } catch {
    res.status(500).json({ error: 'Failed to remove favorite' });
  }
});

// ---------------------------------------------------------------------------
// Multi-Restaurant Split Checkout (Strictly Separate Kitchen Orders)
// ---------------------------------------------------------------------------
app.post('/api/orders/multi', requireAuth, perCustomerOrderLimiter, async (req, res) => {
  try {
    const groups = groupItemsByRestaurant(req.body?.groups);
    if (groups.length === 0 || groups.length > 5) {
      return res.status(400).json({ error: 'Provide 1–5 restaurant groups with valid items' });
    }
    const addr = req.body?.deliveryAddress || {};
    const deliveryAddress = {
      label: cleanString(addr.label || 'Home', 40),
      line1: cleanString(addr.line1, 240),
      city: cleanString(addr.city || 'Chakdaha', 80),
      pincode: cleanString(addr.pincode || '741222', 12),
    };
    if (!deliveryAddress.line1) {
      return res.status(400).json({ error: 'Delivery address is required' });
    }
    const paymentMethod = req.body?.paymentMethod === 'UPI_RAZORPAY' ? 'UPI_RAZORPAY' : 'COD';
    const notes = cleanString(req.body?.notes, 300);
    const settings = await getSettings();
    const rawDistanceKm = toSafeNumber(req.body?.distanceKm, 3, 0.5, 50);

    // Pre-validate EVERY restaurant & menu item before creating any kitchen order
    const prepared = [];
    for (const g of groups) {
      const restSnap = await db.collection('restaurants').doc(g.restaurantId).get();
      if (!restSnap.exists || !restSnap.data().isApproved || !restSnap.data().isOpen) {
        return res.status(400).json({ error: `Restaurant ${g.restaurantId} is unavailable or closed` });
      }
      const rest = restSnap.data();
      const menuSnap = await db.collection('menu_items').where('restaurantId', '==', g.restaurantId).get();
      const menuMap = new Map(menuSnap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
      const items = [];
      let subtotal = 0;
      for (const reqItem of g.items) {
        const menu = menuMap.get(reqItem.itemId);
        if (!menu || !menu.isAvailable) {
          return res.status(400).json({ error: `One or more items from ${rest.name} are unavailable` });
        }
        const lineTotal = Math.round(Number(menu.price) * reqItem.quantity * 100) / 100;
        subtotal += lineTotal;
        items.push({
          itemId: menu.id,
          name: menu.name,
          price: Number(menu.price),
          quantity: reqItem.quantity,
          isVeg: Boolean(menu.isVeg),
          lineTotal,
        });
      }
      const feeCalc = calculateDeliveryFee(rawDistanceKm, subtotal, settings);
      if (!feeCalc.allowed) {
        return res.status(400).json({ error: `${rest.name}: ${feeCalc.reason}` });
      }
      const platformFee = toSafeNumber(settings.platformFee, 8, 0, 500);
      const gstAmount = Math.round(((subtotal * Number(settings.gstFoodPct || 5)) / 100) * 100) / 100;
      const totalAmount = Math.round((subtotal + feeCalc.fee + platformFee + gstAmount) * 100) / 100;
      prepared.push({
        restaurantId: g.restaurantId,
        restaurant: rest,
        items,
        subtotal,
        distanceKm: feeCalc.distanceKm,
        deliveryFee: feeCalc.fee,
        deliveryRuleLabel: feeCalc.ruleLabel,
        platformFee,
        gstAmount,
        totalAmount,
      });
    }

    const batchGroupId = `GRP-${Date.now().toString(36).toUpperCase()}`;
    const ts = nowIso();
    const createdOrders = [];
    const batch = db.batch();

    for (let i = 0; i < prepared.length; i++) {
      const p = prepared[i];
      const orderRef = db.collection('orders').doc();
      const orderNumber = `TST-${Date.now().toString().slice(-6)}-${i + 1}${crypto.randomInt(10, 99)}`;
      const pickupOtp = String(crypto.randomInt(1000, 9999));
      const dropOtp = String(crypto.randomInt(1000, 9999));
      const orderDoc = {
        orderNumber,
        batchGroupId,
        customerId: req.user.uid,
        customerName: cleanString(req.user.name || req.user.email || 'Tasty Customer', 100),
        customerEmail: req.user.email || '',
        restaurantId: p.restaurantId,
        restaurantName: p.restaurant.name || 'Restaurant',
        vendorId: p.restaurant.ownerId || '',
        items: p.items,
        subtotal: p.subtotal,
        discountAmount: 0,
        appliedCoupon: '',
        cashbackRedeemed: 0,
        distanceKm: p.distanceKm,
        deliveryFee: p.deliveryFee,
        deliveryRuleLabel: p.deliveryRuleLabel,
        platformFee: p.platformFee,
        gstAmount: p.gstAmount,
        totalAmount: p.totalAmount,
        paymentMethod,
        paymentStatus: 'pending',
        orderStatus: 'placed',
        riderId: '',
        riderName: '',
        deliveryAddress,
        notes,
        createdAt: ts,
        updatedAt: ts,
      };
      batch.set(orderRef, orderDoc);
      batch.set(orderRef.collection('secrets').doc('pickup'), { otp: pickupOtp, createdAt: ts });
      batch.set(orderRef.collection('secrets').doc('drop'), { otp: dropOtp, createdAt: ts });
      createdOrders.push({ id: orderRef.id, ...orderDoc, dropOtp });
    }

    await batch.commit();
    for (const o of createdOrders) {
      if (o.vendorId) {
        void notifyOrderEvent({
          recipientUid: o.vendorId,
          orderId: o.id,
          orderNumber: o.orderNumber,
          statusLabel: `New order ₹${o.totalAmount} (${o.items.length} items)`,
          title: `New Tasty Order ${o.orderNumber}`,
          channelId: 'tasty_vendor_alarm',
        });
      }
    }

    const grandTotal = Math.round(createdOrders.reduce((s, o) => s + o.totalAmount, 0) * 100) / 100;
    res.status(201).json({ batchGroupId, grandTotal, orders: createdOrders });
  } catch (err) {
    logJson('ERROR', 'multi_order_error', { requestId: req.requestId, error: err.message });
    res.status(500).json({ error: 'Failed to place multi-restaurant order' });
  }
});

app.get('/api/admin/metrics', requireAuth, requireAdmin, (_req, res) => {
  res.json({
    uptimeSec: Math.round(process.uptime()),
    memoryMb: Math.round((process.memoryUsage().rss / 1024 / 1024) * 10) / 10,
    latency: latencyTracker.summary(),
    errors: errorTracker.summary(),
    cache: appCache.stats(),
    circuitBreakers: {
      razorpay: razorpayBreaker.status(),
    },
    mfaEnforced: process.env.ENFORCE_ADMIN_MFA === 'true',
    timestamp: nowIso(),
  });
});

app.get('/api/admin/errors', requireAuth, requireAdmin, (_req, res) => {
  res.json({
    summary: errorTracker.summary(),
    issues: errorTracker.list(),
  });
});

app.get('/api/admin/audit-logs', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const snap = await db.collection('audit_logs').limit(200).get();
    const entries = snap.docs
      .filter((d) => d.id !== '_chain_head')
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => Number(a.seq || 0) - Number(b.seq || 0));
    const chainStatus = verifyAuditChain(entries);
    res.json({
      chainStatus,
      logs: entries.slice(-100).reverse(),
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load audit logs' });
  }
});

// Serve built Vite SPA with long cache on hashed assets and revalidation on HTML
const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use(
    express.static(distDir, {
      maxAge: '7d',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
  app.get('/{*splat}', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global Express error handler (malformed JSON, unexpected throws)
app.use((err, req, res, _next) => {
  const status = Number(err?.statusCode || err?.status || 500);
  if (status >= 500) {
    errorTracker.capture({
      message: err?.message || 'Unhandled server error',
      stack: err?.stack || '',
      source: 'express_handler',
      requestId: req.requestId,
      path: req.path,
      uid: req.user?.uid || '',
    });
  }
  logJson(status >= 500 ? 'ERROR' : 'WARNING', 'express_error', {
    requestId: req.requestId,
    path: req.path,
    status,
    error: err?.message || 'Request failed',
  });
  res.status(status).json({
    error: status === 400 ? 'Invalid request payload' : 'Internal server error',
    requestId: req.requestId,
  });
});

process.on('unhandledRejection', (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  errorTracker.capture({ message: err.message, stack: err.stack || '', source: 'unhandled_rejection' });
  logJson('ERROR', 'unhandled_rejection', { error: err.message });
});

process.on('uncaughtException', (err) => {
  errorTracker.capture({ message: err?.message || 'Uncaught exception', stack: err?.stack || '', source: 'uncaught_exception' });
  logJson('ERROR', 'uncaught_exception', { error: err?.message });
});

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const server = app.listen(PORT, HOST, () => {
  logJson('INFO', 'server_started', { port: PORT, host: HOST });
});
server.requestTimeout = 30_000;
server.headersTimeout = 35_000;
server.keepAliveTimeout = 65_000;

process.on('SIGTERM', () => {
  logJson('INFO', 'sigterm_received', { message: 'Closing HTTP server gracefully' });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
});
