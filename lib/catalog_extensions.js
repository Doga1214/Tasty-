/**
 * Zero-dependency helpers for Tasty 3.0 backend modules:
 * - Active banner window filtering (startDate / expiryDate)
 * - Multi-restaurant cart grouping (strictly separate kitchen orders)
 * - Safe category & address normalization
 */

export function isBannerActiveNow(banner, nowMs = Date.now()) {
  if (!banner || banner.isActive === false) return false;
  if (banner.startsAt) {
    const startMs = Date.parse(banner.startsAt);
    if (Number.isFinite(startMs) && nowMs < startMs) return false;
  }
  if (banner.expiresAt) {
    const endMs = Date.parse(banner.expiresAt);
    if (Number.isFinite(endMs) && nowMs > endMs) return false;
  }
  return true;
}

export function groupItemsByRestaurant(cartGroups = []) {
  if (!Array.isArray(cartGroups) || cartGroups.length === 0) return [];
  const merged = new Map();
  for (const group of cartGroups) {
    const restaurantId = String(group?.restaurantId || '').trim();
    const items = Array.isArray(group?.items) ? group.items : [];
    if (!restaurantId || items.length === 0) continue;
    const cur = merged.get(restaurantId) || new Map();
    for (const item of items) {
      const itemId = String(item?.itemId || '').trim();
      const qty = Math.floor(Number(item?.quantity || 0));
      if (!itemId || !Number.isFinite(qty) || qty < 1 || qty > 50) continue;
      cur.set(itemId, Math.min(50, (cur.get(itemId) || 0) + qty));
    }
    if (cur.size > 0) merged.set(restaurantId, cur);
  }
  return [...merged.entries()].map(([restaurantId, itemMap]) => ({
    restaurantId,
    items: [...itemMap.entries()].map(([itemId, quantity]) => ({ itemId, quantity })),
  }));
}

export function isValidIndianPincode(pin) {
  const clean = String(pin || '').replace(/\D/g, '');
  return /^[1-9]\d{5}$/.test(clean);
}
