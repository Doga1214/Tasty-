import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTtlCache,
  createRateLimiter,
  createCircuitBreaker,
  createLatencyTracker,
  paginateArray,
  optimizeImageUrl,
} from '../lib/resilience.js';

test('TTL cache returns hits, expires entries, and invalidates by prefix', async () => {
  const cache = createTtlCache({ maxEntries: 5, defaultTtlMs: 80 });
  assert.equal(cache.get('catalog:restaurants'), undefined);
  cache.set('catalog:restaurants', [{ id: 'r1' }]);
  cache.set('catalog:coupons', [{ id: 'c1' }]);
  cache.set('config', { fee: 8 });

  assert.deepEqual(cache.get('catalog:restaurants'), [{ id: 'r1' }]);
  const removed = cache.invalidatePrefix('catalog:');
  assert.equal(removed, 2);
  assert.equal(cache.get('catalog:restaurants'), undefined);
  assert.deepEqual(cache.get('config'), { fee: 8 });

  await new Promise((r) => setTimeout(r, 100));
  assert.equal(cache.get('config'), undefined);
  assert.ok(cache.stats().hits >= 2);
});

test('rate limiter blocks requests above max with 429 and Retry-After header', () => {
  const limiter = createRateLimiter({ windowMs: 10_000, max: 2 });
  const makeRes = () => {
    const headers = {};
    let statusCode = 200;
    let body = null;
    return {
      headers,
      get statusCode() { return statusCode; },
      get body() { return body; },
      setHeader(k, v) { headers[k] = v; },
      status(code) { statusCode = code; return this; },
      json(payload) { body = payload; return this; },
    };
  };

  let nextCalls = 0;
  const req = { ip: '203.0.113.1' };
  limiter(req, makeRes(), () => { nextCalls += 1; });
  limiter(req, makeRes(), () => { nextCalls += 1; });
  assert.equal(nextCalls, 2);

  const blocked = makeRes();
  limiter(req, blocked, () => { nextCalls += 1; });
  assert.equal(nextCalls, 2);
  assert.equal(blocked.statusCode, 429);
  assert.ok(blocked.headers['Retry-After']);
});

test('circuit breaker opens after threshold and recovers on half-open success', async () => {
  const cb = createCircuitBreaker({ name: 'test-rzp', failureThreshold: 2, resetTimeoutMs: 40 });
  await assert.rejects(() => cb.execute(async () => { throw new Error('boom'); }));
  await assert.rejects(() => cb.execute(async () => { throw new Error('boom'); }));
  assert.equal(cb.status().state, 'open');

  await assert.rejects(
    () => cb.execute(async () => 'should not run'),
    (err) => err.code === 'CIRCUIT_OPEN' && err.statusCode === 503
  );

  await new Promise((r) => setTimeout(r, 55));
  const out = await cb.execute(async () => 'ok');
  assert.equal(out, 'ok');
  assert.equal(cb.status().state, 'closed');
});

test('latency tracker computes accurate p50/p95/p99 and error rate', () => {
  const tracker = createLatencyTracker({ maxSamples: 100 });
  for (let i = 1; i <= 100; i += 1) {
    tracker.record(i, i === 100 ? 500 : 200);
  }
  const s = tracker.summary();
  assert.equal(s.p50Ms, 50);
  assert.equal(s.p95Ms, 95);
  assert.equal(s.p99Ms, 99);
  assert.equal(s.errorCount, 1);
  assert.equal(s.errorRatePct, 1);
});

test('paginateArray clamps bounds and reports hasMore correctly', () => {
  const items = Array.from({ length: 12 }, (_, i) => i + 1);
  const page1 = paginateArray(items, { limit: 5, offset: 0 });
  assert.deepEqual(page1.items, [1, 2, 3, 4, 5]);
  assert.deepEqual(page1.pagination, { total: 12, limit: 5, offset: 0, hasMore: true });

  const last = paginateArray(items, { limit: 5, offset: 10 });
  assert.deepEqual(last.items, [11, 12]);
  assert.deepEqual(last.pagination, { total: 12, limit: 5, offset: 10, hasMore: false });
});

test('optimizeImageUrl upgrades Unsplash URLs to WebP without breaking others', () => {
  const u = 'https://images.unsplash.com/photo-123?w=600&q=80';
  assert.equal(optimizeImageUrl(u), 'https://images.unsplash.com/photo-123?w=600&q=80&fm=webp&auto=format&q=80');
  assert.equal(optimizeImageUrl(optimizeImageUrl(u)), optimizeImageUrl(u));
  assert.equal(optimizeImageUrl('https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png');
});

test('verifyRazorpayWebhookSignature accepts valid HMAC and rejects tampered/missing payloads', async () => {
  const { createHmac } = await import('node:crypto');
  const { verifyRazorpayWebhookSignature } = await import('../lib/resilience.js');
  const raw = Buffer.from('{"event":"payment.captured","id":"evt_123"}', 'utf8');
  const secret = 'test_webhook_secret';
  const validSig = createHmac('sha256', secret).update(raw).digest('hex');

  assert.equal(verifyRazorpayWebhookSignature(raw, validSig, secret), true);
  assert.equal(verifyRazorpayWebhookSignature(raw, validSig, 'wrong_secret'), false);
  assert.equal(verifyRazorpayWebhookSignature(Buffer.from('tampered'), validSig, secret), false);
  assert.equal(verifyRazorpayWebhookSignature(raw, '', secret), false);
  assert.equal(verifyRazorpayWebhookSignature(raw, validSig, ''), false);
});

test('createErrorTracker deduplicates repeated errors by fingerprint and tracks counts', async () => {
  const { createErrorTracker } = await import('../lib/resilience.js');
  const tracker = createErrorTracker({ maxEntries: 5 });
  tracker.capture({ message: 'Boom', stack: 'Error: Boom\n at a.js:1', source: 'api', requestId: 'r1' });
  tracker.capture({ message: 'Boom', stack: 'Error: Boom\n at a.js:1', source: 'api', requestId: 'r2' });
  tracker.capture({ message: 'Other', stack: 'Error: Other\n at b.js:2', source: 'web', requestId: 'r3' });

  const sum = tracker.summary();
  assert.equal(sum.uniqueIssues, 2);
  assert.equal(sum.totalEvents, 3);
  const boom = tracker.list().find((e) => e.message === 'Boom');
  assert.equal(boom.count, 2);
  assert.equal(boom.lastRequestId, 'r2');
});

test('buildCspHeader sets object-src none and optional upgrade-insecure-requests', async () => {
  const { buildCspHeader } = await import('../lib/resilience.js');
  const devCsp = buildCspHeader({ upgradeInsecure: false });
  assert.ok(devCsp.includes("object-src 'none'"));
  assert.ok(devCsp.includes("default-src 'self'"));
  assert.ok(!devCsp.includes('upgrade-insecure-requests'));

  const prodCsp = buildCspHeader({ upgradeInsecure: true });
  assert.ok(prodCsp.includes('upgrade-insecure-requests'));
});

test('validateImageUpload allows valid JPEG/PNG/WebP and rejects bad types or oversized files', async () => {
  const { validateImageUpload } = await import('../lib/resilience.js');
  assert.equal(validateImageUpload({ mimeType: 'image/webp', sizeBytes: 1024 }).ok, true);
  assert.equal(validateImageUpload({ mimeType: 'application/x-msdownload', sizeBytes: 1024 }).ok, false);
  assert.equal(validateImageUpload({ mimeType: 'image/png', sizeBytes: 10 * 1024 * 1024 }).ok, false);
  assert.equal(validateImageUpload({ mimeType: 'image/jpeg', sizeBytes: 0 }).ok, false);
});

test('createOriginGuard blocks cross-site state changes and allows same-origin or mobile apps', async () => {
  const { createOriginGuard } = await import('../lib/resilience.js');
  const guard = createOriginGuard({ allowedOrigins: ['https://tasty.example.com'] });
  const makeRes = () => {
    let code = 200;
    return { get code() { return code; }, status(c) { code = c; return this; }, json() { return this; } };
  };

  let passed = 0;
  guard({ method: 'POST', path: '/api/orders', headers: {} }, makeRes(), () => { passed += 1; }); // mobile app
  guard({ method: 'POST', path: '/api/orders', headers: { origin: 'https://tasty.example.com', host: 'other.run.app' } }, makeRes(), () => { passed += 1; });
  guard({ method: 'POST', path: '/api/orders', headers: { origin: 'https://tasty.run.app', host: 'tasty.run.app' } }, makeRes(), () => { passed += 1; });
  guard({ method: 'POST', path: '/api/payments/razorpay/webhook', headers: { origin: 'https://evil.test' } }, makeRes(), () => { passed += 1; });
  assert.equal(passed, 4);

  const blocked = makeRes();
  guard({ method: 'POST', path: '/api/orders', headers: { origin: 'https://evil.test', host: 'tasty.run.app' } }, blocked, () => { passed += 1; });
  assert.equal(passed, 4);
  assert.equal(blocked.code, 403);
});

test('createTtlCache.getOrLoad coalesces concurrent cache misses to prevent stampedes', async () => {
  const cache = createTtlCache({ defaultTtlMs: 500 });
  let loads = 0;
  const loader = async () => {
    loads += 1;
    await new Promise((r) => setTimeout(r, 30));
    return { ok: true, n: loads };
  };
  const results = await Promise.all([
    cache.getOrLoad('hot', loader),
    cache.getOrLoad('hot', loader),
    cache.getOrLoad('hot', loader),
  ]);
  assert.equal(loads, 1);
  assert.equal(cache.stats().coalesced, 2);
  assert.deepEqual(results.map((r) => r.n), [1, 1, 1]);
});

test('isSafePublicHttpsUrl blocks SSRF private/loopback/metadata/non-HTTPS URLs', async () => {
  const { isSafePublicHttpsUrl } = await import('../lib/resilience.js');
  assert.equal(isSafePublicHttpsUrl(''), true);
  assert.equal(isSafePublicHttpsUrl('https://images.unsplash.com/photo-1?w=400'), true);
  assert.equal(isSafePublicHttpsUrl('http://images.unsplash.com/photo-1'), false);
  assert.equal(isSafePublicHttpsUrl('https://127.0.0.1/secret'), false);
  assert.equal(isSafePublicHttpsUrl('https://169.254.169.254/computeMetadata/v1/'), false);
  assert.equal(isSafePublicHttpsUrl('https://10.0.0.5/internal'), false);
  assert.equal(isSafePublicHttpsUrl('https://192.168.1.1/admin'), false);
  assert.equal(isSafePublicHttpsUrl('https://localhost:8080/api'), false);
  assert.equal(isSafePublicHttpsUrl('https://user:pass@example.com/a'), false);
});

test('AES-256-GCM encryptField/decryptField round-trips and rejects tampering', async () => {
  const { randomBytes } = await import('node:crypto');
  const { encryptField, decryptField, maskSensitive } = await import('../lib/resilience.js');
  const key = randomBytes(32).toString('base64');
  const enc = encryptField('ABCDE1234F', key);
  assert.ok(enc.startsWith('v1:'));
  assert.equal(decryptField(enc, key), 'ABCDE1234F');
  assert.throws(() => decryptField(enc.slice(0, -2) + 'aa', key));
  assert.equal(maskSensitive('ABCDE1234F', 4), '******234F');
});

test('computeAuditHash and verifyAuditChain detect modified or reordered log entries', async () => {
  const { computeAuditHash, verifyAuditChain } = await import('../lib/resilience.js');
  const e1 = { action: 'settings.update', targetId: 'config', createdAt: '2026-12-30T00:00:00.000Z', prevHash: 'GENESIS' };
  e1.hash = computeAuditHash(e1.prevHash, e1);
  const e2 = { action: 'rider.kyc', targetId: 'r1', createdAt: '2026-12-30T00:01:00.000Z', prevHash: e1.hash };
  e2.hash = computeAuditHash(e2.prevHash, e2);

  assert.equal(verifyAuditChain([e1, e2]).valid, true);
  assert.equal(verifyAuditChain([e1, { ...e2, targetId: 'r999' }]).valid, false);
});
