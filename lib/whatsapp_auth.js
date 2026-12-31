import crypto from 'node:crypto';

/**
 * Cryptographic helpers for fail-closed WhatsApp OTP login.
 * Never stores plaintext OTPs in Firestore; compares hashes in constant time.
 */

export function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

export function getOtpPepper(env = process.env) {
  return String(
    env.WHATSAPP_OTP_SECRET ||
      env.WHATSAPP_ACCESS_TOKEN ||
      env.FIELD_ENCRYPTION_KEY ||
      ''
  );
}

export function hashOtpCode(normalizedPhone, otp, secret) {
  if (!secret || String(secret).length < 8) {
    throw new Error('OTP hashing secret is not configured');
  }
  const msg = `${String(normalizedPhone || '')}:${String(otp || '').trim()}`;
  return crypto.createHmac('sha256', String(secret)).update(msg).digest('hex');
}

export function verifyOtpHash(normalizedPhone, otp, expectedHash, secret) {
  if (!expectedHash || typeof expectedHash !== 'string' || !secret) {
    return false;
  }
  const cleanOtp = String(otp || '').replace(/\D/g, '');
  if (cleanOtp.length !== 6) return false;
  const actualHex = hashOtpCode(normalizedPhone, cleanOtp, secret);
  const a = Buffer.from(actualHex, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildPhoneUid(normalizedPhone) {
  const digits = String(normalizedPhone || '').replace(/\D/g, '');
  if (!/^91\d{10}$/.test(digits)) {
    throw new Error('Invalid Indian phone number');
  }
  return `wa_${digits}`;
}

export function maskPhoneForDisplay(normalizedPhone) {
  const digits = String(normalizedPhone || '').replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `+91 ••••• •${digits.slice(-4)}`;
}
