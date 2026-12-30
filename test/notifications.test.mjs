import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isWhatsAppConfigured,
  normalizeIndianPhone,
  sendWhatsAppOrderAlert,
  sendPushNotification,
} from '../lib/notifications.js';

test('normalizeIndianPhone handles 10-digit and 91-prefixed numbers', () => {
  assert.equal(normalizeIndianPhone('9876543210'), '919876543210');
  assert.equal(normalizeIndianPhone('+91 98765-43210'), '919876543210');
  assert.equal(normalizeIndianPhone('12345'), '');
});

test('sendWhatsAppOrderAlert skips safely when env vars are missing and sends template when configured', async () => {
  assert.equal(isWhatsAppConfigured({}), false);
  const skipped = await sendWhatsAppOrderAlert({
    toPhone: '9876543210',
    orderNumber: 'TST-100',
    statusLabel: 'Placed',
    env: {},
  });
  assert.equal(skipped.skipped, true);

  let calledUrl = '';
  let sentBody = null;
  const ok = await sendWhatsAppOrderAlert({
    toPhone: '+91 98765 43210',
    orderNumber: 'TST-101',
    statusLabel: 'Out for delivery',
    env: { WHATSAPP_ACCESS_TOKEN: 'tok', WHATSAPP_PHONE_NUMBER_ID: '12345' },
    fetchImpl: async (url, opts) => {
      calledUrl = url;
      sentBody = JSON.parse(opts.body);
      return { ok: true, status: 200 };
    },
  });
  assert.equal(ok.sent, true);
  assert.ok(calledUrl.includes('/12345/messages'));
  assert.equal(sentBody.to, '919876543210');
  assert.equal(sentBody.template.name, 'tasty_order_update');
});

test('sendPushNotification deduplicates tokens and skips when empty', async () => {
  const skipped = await sendPushNotification({ messaging: null, tokens: [] });
  assert.equal(skipped.skipped, true);

  let received = null;
  const mockMessaging = {
    async sendEachForMulticast(payload) {
      received = payload;
      return { successCount: payload.tokens.length, failureCount: 0 };
    },
  };
  const tok = 'a'.repeat(32);
  const res = await sendPushNotification({
    messaging: mockMessaging,
    tokens: [tok, tok, 'short'],
    title: 'New Order',
    body: 'Order TST-102 ready',
    data: { orderId: 'ord_1' },
    channelId: 'tasty_vendor_alarm',
  });
  assert.equal(res.sent, 1);
  assert.equal(received.tokens.length, 1);
  assert.equal(received.android.notification.channelId, 'tasty_vendor_alarm');
});
