import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateOtpCode,
  hashOtpCode,
  verifyOtpHash,
  buildPhoneUid,
  maskPhoneForDisplay,
} from '../lib/whatsapp_auth.js';
import { sendWhatsAppOtp } from '../lib/notifications.js';

test('generateOtpCode returns a 6-digit numeric string', () => {
  for (let i = 0; i < 20; i++) {
    const code = generateOtpCode();
    assert.match(code, /^\d{6}$/);
  }
});

test('hashOtpCode and verifyOtpHash verify matching OTP and reject wrong/tampered OTP', () => {
  const secret = 'test-pepper-secret-12345';
  const phone = '919876543210';
  const otp = '482910';
  const hash = hashOtpCode(phone, otp, secret);

  assert.equal(verifyOtpHash(phone, otp, hash, secret), true);
  assert.equal(verifyOtpHash(phone, '482911', hash, secret), false);
  assert.equal(verifyOtpHash('919876543211', otp, hash, secret), false);
  assert.equal(verifyOtpHash(phone, '123', hash, secret), false);
  assert.equal(verifyOtpHash(phone, otp, 'deadbeef', secret), false);
});

test('buildPhoneUid creates deterministic non-email Firebase UID and maskPhoneForDisplay hides digits', () => {
  assert.equal(buildPhoneUid('919876543210'), 'wa_919876543210');
  assert.throws(() => buildPhoneUid('12345'));
  assert.equal(maskPhoneForDisplay('919876543210'), '+91 ••••• •3210');
});

test('sendWhatsAppOtp skips safely when env vars are missing and sends template when configured', async () => {
  const skipped = await sendWhatsAppOtp({
    toPhone: '9876543210',
    otp: '654321',
    env: {},
  });
  assert.equal(skipped.sent, false);
  assert.equal(skipped.skipped, true);

  let calledUrl = '';
  let calledBody = null;
  const sent = await sendWhatsAppOtp({
    toPhone: '9876543210',
    otp: '654321',
    env: { WHATSAPP_ACCESS_TOKEN: 'tok', WHATSAPP_PHONE_NUMBER_ID: '99999' },
    fetchImpl: async (url, opts) => {
      calledUrl = url;
      calledBody = JSON.parse(opts.body);
      return { ok: true, status: 200 };
    },
  });
  assert.equal(sent.sent, true);
  assert.equal(sent.to, '919876543210');
  assert.match(calledUrl, /99999\/messages$/);
  assert.equal(calledBody.template.components[0].parameters[0].text, '654321');
});
