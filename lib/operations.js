/**
 * Zero-dependency backend operations helpers:
 * - CSV formula-injection-safe export builders (orders, GST, 0% vendor payouts, rider COD)
 * - Nearest online KYC-approved rider selector
 */

export function escapeCsvCell(value) {
  let str = String(value ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildOrdersCsv(orders = []) {
  const header = [
    'orderNumber',
    'createdAt',
    'orderStatus',
    'paymentMethod',
    'paymentStatus',
    'restaurantName',
    'distanceKm',
    'subtotal',
    'discountAmount',
    'cashbackRedeemed',
    'cashbackEarned',
    'deliveryFee',
    'platformFee',
    'gstAmount',
    'totalAmount',
    'riderName',
  ];
  const rows = [header.join(',')];
  for (const o of orders) {
    rows.push(
      header
        .map((k) => escapeCsvCell(o?.[k] ?? ''))
        .join(',')
    );
  }
  return rows.join('\n');
}

export function buildSettlementsCsv({ orders = [], riders = [] } = {}) {
  const vendorMap = new Map();
  for (const o of orders) {
    if (o.orderStatus !== 'delivered') continue;
    const key = o.restaurantId || o.restaurantName || 'unknown';
    const cur = vendorMap.get(key) || {
      type: 'restaurant',
      id: key,
      name: o.restaurantName || 'Restaurant',
      ordersCount: 0,
      grossFoodSales: 0,
      commissionPct: 0,
      netPayable: 0,
      codCashInHand: 0,
    };
    const foodNet = Math.max(0, Number(o.subtotal || 0) - Number(o.discountAmount || 0));
    cur.ordersCount += 1;
    cur.grossFoodSales = Math.round((cur.grossFoodSales + foodNet) * 100) / 100;
    cur.netPayable = cur.grossFoodSales; // 0% restaurant commission
    vendorMap.set(key, cur);
  }

  const rowsData = [...vendorMap.values()];
  for (const r of riders) {
    rowsData.push({
      type: 'rider',
      id: r.uid || r.id || '',
      name: r.name || 'Rider',
      ordersCount: Number(r.completedDeliveries || 0),
      grossFoodSales: 0,
      commissionPct: 0,
      netPayable: Math.round(Number(r.totalEarnings || 0) * 100) / 100,
      codCashInHand: Math.round(Number(r.codCashInHand || 0) * 100) / 100,
    });
  }

  const header = [
    'type',
    'id',
    'name',
    'ordersCount',
    'grossFoodSales',
    'commissionPct',
    'netPayable',
    'codCashInHand',
  ];
  const rows = [header.join(',')];
  for (const row of rowsData) {
    rows.push(header.map((k) => escapeCsvCell(row[k] ?? '')).join(','));
  }
  return rows.join('\n');
}

export function pickNearestOnlineRider({
  riders = [],
  locations = new Map(),
  targetLat = 23.08,
  targetLng = 88.52,
  distanceFn,
}) {
  const eligible = riders.filter(
    (r) => r && r.isOnline === true && r.kycStatus === 'approved'
  );
  if (eligible.length === 0) return null;

  let best = null;
  for (const rider of eligible) {
    const uid = rider.uid || rider.id;
    const loc = locations.get(uid);
    const hasCoords =
      loc &&
      Number.isFinite(Number(loc.lat)) &&
      Number.isFinite(Number(loc.lng)) &&
      !(Number(loc.lat) === 0 && Number(loc.lng) === 0);
    const distKm =
      hasCoords && typeof distanceFn === 'function'
        ? distanceFn(Number(loc.lat), Number(loc.lng), targetLat, targetLng)
        : 9999;
    const candidate = { rider, uid, distanceKm: hasCoords ? distKm : null };
    if (!best || distKm < best.sortKey) {
      best = { ...candidate, sortKey: distKm };
    }
  }
  if (!best) return null;
  return { rider: best.rider, uid: best.uid, distanceKm: best.distanceKm };
}
