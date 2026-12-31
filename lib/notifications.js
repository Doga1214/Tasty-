/**
 * Zero-dependency notification adapters for WhatsApp Business Cloud API & FCM.
 * Safely no-op when credentials or device tokens are not configured yet.
 */

export function isWhatsAppConfigured(env = process.env) {
  return Boolean(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);
}

export function normalizeIndianPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return '';
}

export async function sendWhatsAppOrderAlert({
  toPhone,
  orderNumber,
  statusLabel,
  templateName = process.env.WHATSAPP_ORDER_TEMPLATE || 'tasty_order_update',
  env = process.env,
  fetchImpl = globalThis.fetch,
}) {
  if (!isWhatsAppConfigured(env)) {
    return { sent: false, skipped: true, reason: 'whatsapp_not_configured' };
  }
  const normalized = normalizeIndianPhone(toPhone);
  if (!normalized) {
    return { sent: false, skipped: true, reason: 'invalid_phone' };
  }
  const endpoint = `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const res = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: normalized,
      type: 'template',
      template: {
        name: templateName,
        language: { code: env.WHATSAPP_TEMPLATE_LANG || 'en' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: String(orderNumber || 'Order').slice(0, 60) },
              { type: 'text', text: String(statusLabel || 'Updated').slice(0, 80) },
            ],
          },
        ],
      },
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    return { sent: false, skipped: false, status: res.status };
  }
  return { sent: true, to: normalized };
}

export async function sendWhatsAppOtp({
  toPhone,
  otp,
  templateName = process.env.WHATSAPP_OTP_TEMPLATE || 'tasty_login_otp',
  env = process.env,
  fetchImpl = globalThis.fetch,
}) {
  if (!isWhatsAppConfigured(env)) {
    return { sent: false, skipped: true, reason: 'whatsapp_not_configured' };
  }
  const normalized = normalizeIndianPhone(toPhone);
  if (!normalized) {
    return { sent: false, skipped: true, reason: 'invalid_phone' };
  }
  const cleanOtp = String(otp || '').replace(/\D/g, '').slice(0, 6);
  if (cleanOtp.length !== 6) {
    return { sent: false, skipped: true, reason: 'invalid_otp' };
  }
  const endpoint = `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const res = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: normalized,
      type: 'template',
      template: {
        name: templateName,
        language: { code: env.WHATSAPP_TEMPLATE_LANG || 'en_US' },
        components: [
          {
            type: 'body',
            parameters: [{ type: 'text', text: cleanOtp }],
          },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [{ type: 'text', text: cleanOtp }],
          },
        ],
      },
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    return { sent: false, skipped: false, status: res.status };
  }
  return { sent: true, to: normalized };
}

export async function sendPushNotification({
  messaging,
  tokens = [],
  title,
  body,
  data = {},
  channelId = 'tasty_orders',
}) {
  const validTokens = [...new Set(tokens.map((t) => String(t || '').trim()).filter((t) => t.length >= 20))];
  if (!messaging || validTokens.length === 0) {
    return { sent: 0, skipped: true, reason: 'no_tokens_or_messaging' };
  }
  const stringData = Object.fromEntries(
    Object.entries(data).map(([k, v]) => [String(k), String(v ?? '')])
  );
  const res = await messaging.sendEachForMulticast({
    tokens: validTokens.slice(0, 500),
    notification: {
      title: String(title || 'Tasty Update').slice(0, 120),
      body: String(body || '').slice(0, 240),
    },
    data: stringData,
    android: {
      priority: 'high',
      notification: {
        channelId,
        sound: channelId === 'tasty_vendor_alarm' ? 'default' : 'default',
      },
    },
  });
  return {
    sent: res.successCount || 0,
    failed: res.failureCount || 0,
    skipped: false,
  };
}
