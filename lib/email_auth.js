import crypto from 'node:crypto';

/**
 * Zero-dependency Email / Gmail OTP gateway adapter.
 * Supports Resend HTTPS API (RESEND_API_KEY + EMAIL_FROM) or Brevo HTTPS API
 * (BREVO_API_KEY + EMAIL_FROM). Fails closed when unconfigured.
 */

export function isEmailOtpConfigured(env = process.env) {
  const hasProvider = Boolean(env.RESEND_API_KEY || env.BREVO_API_KEY);
  return Boolean(hasProvider && env.EMAIL_FROM);
}

export function getEmailOtpProvider(env = process.env) {
  if (env.RESEND_API_KEY && env.EMAIL_FROM) return 'resend';
  if (env.BREVO_API_KEY && env.EMAIL_FROM) return 'brevo';
  return 'none';
}

export function normalizeEmailAddress(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (clean.length < 5 || clean.length > 254) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return '';
  return clean;
}

export function buildEmailDocKey(normalizedEmail) {
  return crypto.createHash('sha256').update(String(normalizedEmail || '')).digest('hex');
}

export function buildEmailUid(normalizedEmail) {
  return `em_${buildEmailDocKey(normalizedEmail).slice(0, 24)}`;
}

export function maskEmailForDisplay(normalizedEmail) {
  const [local, domain] = String(normalizedEmail || '').split('@');
  if (!local || !domain) return '••••@••••';
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}•••@${domain}`;
}

export async function sendEmailOtp({
  toEmail,
  otp,
  brandName = 'Tasty',
  env = process.env,
  fetchImpl = globalThis.fetch,
}) {
  if (!isEmailOtpConfigured(env)) {
    return { sent: false, skipped: true, reason: 'email_otp_not_configured' };
  }
  const normalized = normalizeEmailAddress(toEmail);
  if (!normalized) {
    return { sent: false, skipped: true, reason: 'invalid_email' };
  }
  const cleanOtp = String(otp || '').replace(/\D/g, '').slice(0, 6);
  if (cleanOtp.length !== 6) {
    return { sent: false, skipped: true, reason: 'invalid_otp' };
  }

  const subject = `${cleanOtp} is your ${brandName} login OTP`;
  const html = `
    <div style="font-family:Arial,sans-serif;background:#F7F3EA;padding:24px;color:#292525;">
      <div style="max-width:440px;margin:0 auto;background:#ffffff;border:1px solid #D8B66B;border-radius:16px;overflow:hidden;">
        <div style="background:#4A0712;color:#F0D9A0;padding:18px 22px;border-bottom:2px solid #D8B66B;">
          <strong style="font-size:18px;letter-spacing:1px;">${brandName.toUpperCase()}</strong>
          <div style="font-size:11px;color:#D8B66B;margin-top:2px;">Food • Faster • Near You</div>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 10px;font-size:14px;">Your one-time login verification code is:</p>
          <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#4A0712;background:#F7F3EA;border:1px dashed #D8B66B;border-radius:12px;padding:14px;text-align:center;">
            ${cleanOtp}
          </div>
          <p style="margin:14px 0 0;font-size:12px;color:#89817E;">
            Valid for 5 minutes. Never share this code with anyone. If you did not request it, ignore this email.
          </p>
        </div>
      </div>
    </div>
  `.trim();

  const provider = getEmailOtpProvider(env);
  if (provider === 'resend') {
    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [normalized],
        subject,
        html,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return { sent: false, skipped: false, provider, status: res.status };
    return { sent: true, provider, to: normalized };
  }

  if (provider === 'brevo') {
    const res = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: brandName, email: env.EMAIL_FROM },
        to: [{ email: normalized }],
        subject,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return { sent: false, skipped: false, provider, status: res.status };
    return { sent: true, provider, to: normalized };
  }

  return { sent: false, skipped: true, reason: 'email_otp_not_configured' };
}
