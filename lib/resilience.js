import zlib from 'node:zlib';
import crypto from 'node:crypto';

/**
 * In-memory TTL cache with bounded size, prefix invalidation, and hit/miss stats.
 * Swap this adapter for Redis/Memorystore when scaling beyond a single instance.
 */
export function createTtlCache({ maxEntries = 500, defaultTtlMs = 30_000 } = {}) {
  const store = new Map();
  const inFlight = new Map();
  let hits = 0;
  let misses = 0;
  let coalesced = 0;

  function pruneExpired(now) {
    for (const [key, entry] of store) {
      if (entry.expiresAt <= now) store.delete(key);
    }
  }

  function setEntry(key, value, ttlMs = defaultTtlMs) {
    const now = Date.now();
    if (store.size >= maxEntries) {
      pruneExpired(now);
      if (store.size >= maxEntries) {
        const oldestKey = store.keys().next().value;
        if (oldestKey !== undefined) store.delete(oldestKey);
      }
    }
    store.set(key, { value, expiresAt: now + ttlMs });
    return value;
  }

  function getEntry(key) {
    const now = Date.now();
    const entry = store.get(key);
    if (!entry || entry.expiresAt <= now) {
      if (entry) store.delete(key);
      misses += 1;
      return undefined;
    }
    hits += 1;
    return entry.value;
  }

  return {
    get: getEntry,
    set: setEntry,
    async getOrLoad(key, loader, ttlMs = defaultTtlMs) {
      const hit = getEntry(key);
      if (hit !== undefined) return hit;
      if (inFlight.has(key)) {
        coalesced += 1;
        return inFlight.get(key);
      }
      const promise = Promise.resolve()
        .then(loader)
        .then((val) => {
          setEntry(key, val, ttlMs);
          return val;
        })
        .finally(() => {
          inFlight.delete(key);
        });
      inFlight.set(key, promise);
      return promise;
    },
    del(key) {
      store.delete(key);
    },
    invalidatePrefix(prefix) {
      let removed = 0;
      for (const key of store.keys()) {
        if (key.startsWith(prefix)) {
          store.delete(key);
          removed += 1;
        }
      }
      return removed;
    },
    clear() {
      store.clear();
    },
    stats() {
      const total = hits + misses;
      return {
        entries: store.size,
        hits,
        misses,
        coalesced,
        hitRatePct: total > 0 ? Math.round((hits / total) * 1000) / 10 : 0,
      };
    },
  };
}

/**
 * Lightweight fixed-window rate limiter middleware (no external dependencies).
 * Respects Cloud Run proxy IP via req.ip when trust proxy is enabled.
 */
export function createRateLimiter({
  windowMs = 60_000,
  max = 120,
  keyFn = (req) => req.ip || req.socket?.remoteAddress || 'unknown',
  message = 'Too many requests. Please slow down and try again.',
} = {}) {
  const buckets = new Map();
  let lastCleanup = Date.now();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    if (now - lastCleanup > windowMs) {
      for (const [k, b] of buckets) {
        if (b.resetAt <= now) buckets.delete(k);
      }
      lastCleanup = now;
    }

    const key = String(keyFn(req));
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;

    const remaining = Math.max(0, max - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({ error: message, retryAfterSeconds: retryAfter });
    }
    return next();
  };
}

/**
 * Built-in HTTP response compression preferring Brotli (br) with gzip fallback.
 * Skips small payloads (< minBytes) and already-encoded/binary responses.
 */
export function createCompressionMiddleware({ minBytes = 1024 } = {}) {
  const compressibleRe = /^(text\/|application\/(json|javascript|xml|x-javascript)|image\/svg\+xml)/i;

  return function compressionMiddleware(req, res, next) {
    const accept = String(req.headers['accept-encoding'] || '');
    const method = accept.includes('br') ? 'br' : accept.includes('gzip') ? 'gzip' : null;
    if (!method || req.method === 'HEAD') return next();

    const origEnd = res.end.bind(res);
    const origWrite = res.write.bind(res);
    const chunks = [];
    let bypassed = false;

    function shouldBypass() {
      if (bypassed || res.headersSent) return true;
      if (res.getHeader('Content-Encoding')) return true;
      const ctype = String(res.getHeader('Content-Type') || '');
      if (ctype && !compressibleRe.test(ctype)) return true;
      return false;
    }

    res.write = function patchedWrite(chunk, encoding, cb) {
      if (bypassed || res.headersSent) return origWrite(chunk, encoding, cb);
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      if (typeof cb === 'function') cb();
      return true;
    };

    res.end = function patchedEnd(chunk, encoding, cb) {
      if (bypassed || res.headersSent) return origEnd(chunk, encoding, cb);
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      const body = chunks.length > 0 ? Buffer.concat(chunks) : Buffer.alloc(0);

      if (shouldBypass() || body.length < minBytes) {
        if (body.length > 0 && !res.headersSent) {
          res.setHeader('Content-Length', String(body.length));
        }
        return origEnd(body, cb);
      }

      const done = (err, compressed) => {
        if (err || !compressed || compressed.length >= body.length) {
          if (!res.headersSent) {
            res.setHeader('Content-Length', String(body.length));
          }
          return origEnd(body, cb);
        }
        res.setHeader('Content-Encoding', method);
        res.setHeader('Vary', 'Accept-Encoding');
        res.removeHeader('Content-Length');
        res.setHeader('Content-Length', String(compressed.length));
        return origEnd(compressed, cb);
      };

      if (method === 'br') {
        zlib.brotliCompress(
          body,
          { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
          done
        );
      } else {
        zlib.gzip(body, { level: 6 }, done);
      }
      return undefined;
    };

    // If res.flushHeaders is called directly, bypass buffering
    const origFlush = res.flushHeaders.bind(res);
    res.flushHeaders = function patchedFlush() {
      bypassed = true;
      return origFlush();
    };

    return next();
  };
}

/**
 * Build a strict yet compatible Content-Security-Policy header for Tasty's SPA & API.
 */
export function buildCspHeader({ upgradeInsecure = false } = {}) {
  const directives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.gstatic.com https://checkout.razorpay.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: https: blob:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://api.razorpay.com wss://*.firebaseio.com",
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://api.razorpay.com https://checkout.razorpay.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://api.razorpay.com",
    "frame-ancestors 'self'",
  ];
  if (upgradeInsecure) directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}

/**
 * Security response headers tailored for API + SPA using Bearer ID tokens.
 */
export function securityHeadersMiddleware() {
  return function setSecurityHeaders(req, res, next) {
    const isHttps = Boolean(
      process.env.K_SERVICE || req.secure || req.headers['x-forwarded-proto'] === 'https'
    );
    res.setHeader('Content-Security-Policy', buildCspHeader({ upgradeInsecure: isHttps }));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    if (isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  };
}

/**
 * Validate image upload metadata (type allowlist + size limit) before accepting uploads.
 */
export function validateImageUpload({
  mimeType = '',
  sizeBytes = 0,
  maxBytes = 5 * 1024 * 1024,
  allowedTypes = ['image/jpeg', 'image/png', 'image/webp'],
} = {}) {
  const mime = String(mimeType).toLowerCase().trim();
  const size = Number(sizeBytes);
  if (!allowedTypes.includes(mime)) {
    return { ok: false, error: `Unsupported image type. Allowed: ${allowedTypes.join(', ')}` };
  }
  if (!Number.isFinite(size) || size <= 0 || size > maxBytes) {
    return {
      ok: false,
      error: `Image size must be between 1 byte and ${Math.round(maxBytes / (1024 * 1024))} MB`,
    };
  }
  return { ok: true, mimeType: mime, sizeBytes: size };
}

/**
 * Defense-in-depth CSRF Origin / Sec-Fetch-Site guard for state-changing API requests.
 * Allows requests with no Origin header (Flutter mobile apps, curl, webhooks).
 */
export function createOriginGuard({ allowedOrigins = [] } = {}) {
  const allowed = new Set(allowedOrigins.map((o) => String(o).toLowerCase()));

  return function originGuard(req, res, next) {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    if (req.path === '/api/payments/razorpay/webhook') return next();

    const origin = String(req.headers.origin || '').trim();
    if (!origin) return next();

    const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    if (secFetchSite === 'same-origin') return next();

    try {
      const originUrl = new URL(origin);
      const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
      if (originUrl.host.toLowerCase() === reqHost) return next();
      if (allowed.has(originUrl.origin.toLowerCase())) return next();
      if (originUrl.hostname === 'localhost' || originUrl.hostname === '127.0.0.1') return next();
    } catch {
      return res.status(403).json({ error: 'Invalid Origin header' });
    }
    return res.status(403).json({ error: 'Cross-site request blocked' });
  };
}

/**
 * Circuit breaker for outbound HTTP calls (e.g., Razorpay, WhatsApp, Maps).
 */
export function createCircuitBreaker({
  name = 'external',
  failureThreshold = 5,
  resetTimeoutMs = 30_000,
} = {}) {
  let state = 'closed'; // closed | open | half_open
  let failures = 0;
  let lastFailureAt = 0;
  let openedAt = 0;
  let successes = 0;

  return {
    async execute(fn) {
      const now = Date.now();
      if (state === 'open') {
        if (now - openedAt >= resetTimeoutMs) {
          state = 'half_open';
        } else {
          const err = new Error(`Service temporarily unavailable (${name} circuit open)`);
          err.code = 'CIRCUIT_OPEN';
          err.statusCode = 503;
          throw err;
        }
      }

      try {
        const result = await fn();
        failures = 0;
        successes += 1;
        state = 'closed';
        return result;
      } catch (err) {
        failures += 1;
        lastFailureAt = Date.now();
        if (failures >= failureThreshold || state === 'half_open') {
          state = 'open';
          openedAt = lastFailureAt;
        }
        throw err;
      }
    },
    status() {
      return { name, state, failures, successes, failureThreshold, resetTimeoutMs };
    },
  };
}

/**
 * Rolling-window API latency tracker exposing p50, p95, p99 and error rate.
 */
export function createLatencyTracker({ maxSamples = 500 } = {}) {
  const samples = [];
  let totalRequests = 0;
  let errorCount = 0;

  function percentile(sorted, p) {
    if (sorted.length === 0) return 0;
    const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
    return Math.round(sorted[Math.max(0, idx)] * 100) / 100;
  }

  return {
    record(durationMs, statusCode) {
      totalRequests += 1;
      if (statusCode >= 500) errorCount += 1;
      samples.push(Math.max(0, Number(durationMs) || 0));
      if (samples.length > maxSamples) samples.shift();
    },
    summary() {
      const sorted = [...samples].sort((a, b) => a - b);
      return {
        totalRequests,
        sampleCount: sorted.length,
        errorCount,
        errorRatePct:
          totalRequests > 0 ? Math.round((errorCount / totalRequests) * 1000) / 10 : 0,
        p50Ms: percentile(sorted, 50),
        p95Ms: percentile(sorted, 95),
        p99Ms: percentile(sorted, 99),
      };
    },
  };
}

/**
 * Slice an array using ?limit= and ?offset= query params with sane bounds.
 */
export function paginateArray(items, query = {}, defaultLimit = 50, maxLimit = 100) {
  const rawLimit = Number(query.limit);
  const rawOffset = Number(query.offset);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(maxLimit, Math.max(1, Math.floor(rawLimit)))
    : defaultLimit;
  const offset = Number.isFinite(rawOffset)
    ? Math.max(0, Math.floor(rawOffset))
    : 0;
  const total = items.length;
  const paged = items.slice(offset, offset + limit);
  return {
    items: paged,
    pagination: {
      total,
      limit,
      offset,
      hasMore: offset + paged.length < total,
    },
  };
}

/**
 * Automatically request WebP format for supported Unsplash image URLs.
 */
export function optimizeImageUrl(url) {
  const s = typeof url === 'string' ? url.trim() : '';
  if (!s) return '';
  if (s.includes('images.unsplash.com') && !s.includes('fm=webp')) {
    const sep = s.includes('?') ? '&' : '?';
    return `${s}${sep}fm=webp&auto=format&q=80`;
  }
  return s;
}

/**
 * Constant-time HMAC-SHA256 verification for Razorpay webhook raw bodies.
 */
export function verifyRazorpayWebhookSignature(rawBody, signature, secret) {
  if (!secret || !signature || !rawBody) return false;
  const buf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
  const expectedHex = crypto.createHmac('sha256', String(secret)).update(buf).digest('hex');
  const a = Buffer.from(expectedHex, 'utf8');
  const b = Buffer.from(String(signature).trim(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * In-memory deduplicated error tracker (zero-cost Sentry-ready buffer).
 * Groups repeated errors by fingerprint so error bursts don't hide unique bugs.
 */
export function createErrorTracker({ maxEntries = 100 } = {}) {
  const issues = new Map();
  let totalEvents = 0;

  return {
    capture({
      message = 'Unknown error',
      stack = '',
      source = 'server',
      severity = 'ERROR',
      requestId = '',
      path = '',
      uid = '',
    } = {}) {
      totalEvents += 1;
      const cleanMsg = String(message || 'Unknown error').slice(0, 500);
      const stackTop = String(stack || '').split('\n').slice(0, 3).join('\n').slice(0, 600);
      const fingerprint = crypto
        .createHash('sha1')
        .update(`${source}|${cleanMsg}|${stackTop.split('\n')[0] || ''}`)
        .digest('hex')
        .slice(0, 12);
      const now = new Date().toISOString();
      const existing = issues.get(fingerprint);
      if (existing) {
        existing.count += 1;
        existing.lastSeen = now;
        existing.lastRequestId = String(requestId || '');
        return existing;
      }
      if (issues.size >= maxEntries) {
        const oldestKey = issues.keys().next().value;
        if (oldestKey !== undefined) issues.delete(oldestKey);
      }
      const entry = {
        fingerprint,
        severity,
        source: String(source).slice(0, 40),
        message: cleanMsg,
        stackTop,
        path: String(path || '').slice(0, 300),
        uid: String(uid || '').slice(0, 128),
        lastRequestId: String(requestId || ''),
        count: 1,
        firstSeen: now,
        lastSeen: now,
      };
      issues.set(fingerprint, entry);
      return entry;
    },
    list() {
      return [...issues.values()].sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
    },
    summary() {
      return {
        uniqueIssues: issues.size,
        totalEvents,
      };
    },
  };
}

/**
 * SSRF-safe public HTTPS URL validator (blocks localhost, internal domains, private/link-local/metadata IPs, and credentials).
 */
export function isSafePublicHttpsUrl(rawUrl) {
  if (!rawUrl) return true;
  if (typeof rawUrl !== 'string' || rawUrl.length > 2048) return false;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  // Block bracketed IPv6 loopback / unique-local / link-local
  if (host.startsWith('[')) {
    const ip6 = host.slice(1, -1);
    if (ip6 === '::1' || ip6 === '::' || ip6.startsWith('fc') || ip6.startsWith('fd') || ip6.startsWith('fe80:')) {
      return false;
    }
  }
  // Block private, loopback, link-local (cloud metadata 169.254.169.254), and 0.x IPv4 ranges
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
  }
  return true;
}

function parseAesKey(keyMaterial) {
  const raw = String(keyMaterial || '').trim();
  if (!raw) {
    throw new Error('FIELD_ENCRYPTION_KEY is not configured');
  }
  const buf = /^[0-9a-fA-F]{64}$/.test(raw)
    ? Buffer.from(raw, 'hex')
    : Buffer.from(raw, 'base64');
  if (buf.length !== 32) {
    throw new Error('FIELD_ENCRYPTION_KEY must decode to 32 bytes (AES-256)');
  }
  return buf;
}

/**
 * Encrypt a sensitive string field (e.g. PAN, bank account, Aadhaar ref) using AES-256-GCM.
 */
export function encryptField(plaintext, keyMaterial = process.env.FIELD_ENCRYPTION_KEY) {
  const key = parseAesKey(keyMaterial);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${ct.toString('base64')}`;
}

/**
 * Decrypt an AES-256-GCM field produced by encryptField().
 */
export function decryptField(payload, keyMaterial = process.env.FIELD_ENCRYPTION_KEY) {
  const parts = String(payload || '').split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted field format');
  }
  const key = parseAesKey(keyMaterial);
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const ct = Buffer.from(parts[3], 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

export function maskSensitive(value, visibleEnd = 4) {
  const s = String(value || '');
  if (s.length <= visibleEnd) return '*'.repeat(s.length);
  return `${'*'.repeat(s.length - visibleEnd)}${s.slice(-visibleEnd)}`;
}

/**
 * Compute SHA-256 hash-chain link for tamper-evident append-only audit logs.
 */
export function computeAuditHash(prevHash, entry) {
  const canonical = JSON.stringify({
    prevHash: String(prevHash || 'GENESIS'),
    action: String(entry.action || ''),
    actorUid: String(entry.actorUid || ''),
    targetType: String(entry.targetType || ''),
    targetId: String(entry.targetId || ''),
    summary: String(entry.summary || ''),
    createdAt: String(entry.createdAt || ''),
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function verifyAuditChain(entries = []) {
  let prev = 'GENESIS';
  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i];
    if (String(e.prevHash || 'GENESIS') !== prev) {
      return { valid: false, brokenAtIndex: i, reason: 'prevHash_mismatch' };
    }
    const expected = computeAuditHash(prev, e);
    if (e.hash !== expected) {
      return { valid: false, brokenAtIndex: i, reason: 'hash_mismatch' };
    }
    prev = e.hash;
  }
  return { valid: true, checked: entries.length };
}
