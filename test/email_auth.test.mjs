import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeEmailAddress,
  buildEmailUid,
  maskEmailForDisplay,
  isEmailOtpConfigured,
  sendEmailOtp,
} from '../lib/email_auth.js';

test('normalizeEmailAddress validates and lowercases emails', () => {
  assert.equal(normalizeEmailAddress('  User@Gmail.COM '), 'user@gmail.com');
  assert.equal(normalizeEmailAddress('bad-email'), '');
  assert.equal(normalizeEmailAddress('a@b'), '');
});

test('buildEmailUid is deterministic and maskEmailForDisplay hides local part', () => {
  const uid1 = buildEmailUid('user@gmail.com');
  const uid2 = buildEmailUid('user@gmail.com');
  assert.equal(uid1, uid2);
  assert.match(uid1, /^em_[a-f0-9]{24}$/);
  assert.equal(maskEmailForDisplay('rohit@gmail.com'), 'ro•••@gmail.com');
});

test('sendEmailOtp skips safely when unconfigured and sends via Resend or Brevo when configured', async () => {
  assert.equal(isEmailOtpConfigured({}), false);
  const skipped = await sendEmailOtp({ toEmail: 'rohit@gmail.com', otp: '123456', env: {} });
  assert.equal(skipped.sent, false);
  assert.equal(skipped.skipped, true);

  let resendUrl = '';
  const resendRes = await sendEmailOtp({
    toEmail: 'rohit@gmail.com',
    otp: '654321',
    env: { RESEND_API_KEY: 're_test', EMAIL_FROM: 'noreply@tastyapp.in' },
    fetchImpl: async (url) => {
      resendUrl = url;
      return { ok: true, status: 200 };
    },
  });
  assert.equal(resendRes.sent, true);
  assert.equal(resendRes.provider, 'resend');
  assert.equal(resendUrl, 'https://api.resend.com/emails');

  let brevoUrl = '';
  const brevoRes = await sendEmailOtp({
    toEmail: 'rohit@gmail.com',
    otp: '654321',
    env: { BREVO_API_KEY: 'xkeysib_test', EMAIL_FROM: 'noreply@tastyapp.in' },
    fetchImpl: async (url) => {
      brevoUrl = url;
      return { ok: true, status: 201 };
    },
  });
  assert.equal(brevoRes.sent, true);
  assert.equal(brevoRes.provider, 'brevo');
  assert.equal(brevoUrl, 'https://api.brevo.com/v3/smtp/email');
});
