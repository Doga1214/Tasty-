import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeCsvCell,
  buildOrdersCsv,
  buildSettlementsCsv,
  pickNearestOnlineRider,
} from '../lib/operations.js';

test('escapeCsvCell neutralizes formula injection and quotes special chars', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('+919876543210'), "'+919876543210");
  assert.equal(escapeCsvCell('Biriyani, Special'), '"Biriyani, Special"');
  assert.equal(escapeCsvCell('Chakdaha'), 'Chakdaha');
});

test('buildOrdersCsv and buildSettlementsCsv produce valid 0%-commission payout CSVs', () => {
  const orders = [
    {
      orderNumber: 'TST-1',
      createdAt: '2026-12-30T10:00:00Z',
      orderStatus: 'delivered',
      paymentMethod: 'COD',
      paymentStatus: 'paid',
      restaurantId: 'rest_1',
      restaurantName: 'Royal Kitchen',
      distanceKm: 4,
      subtotal: 400,
      discountAmount: 50,
      totalAmount: 375.5,
    },
    {
      orderNumber: 'TST-2',
      orderStatus: 'cancelled',
      restaurantId: 'rest_1',
      restaurantName: 'Royal Kitchen',
      subtotal: 200,
    },
  ];
  const oCsv = buildOrdersCsv(orders);
  assert.ok(oCsv.startsWith('orderNumber,createdAt,'));
  assert.ok(oCsv.includes('TST-1'));
  assert.ok(oCsv.includes('Royal Kitchen'));

  const sCsv = buildSettlementsCsv({
    orders,
    riders: [{ uid: 'rd_1', name: 'Ravi', completedDeliveries: 3, totalEarnings: 90, codCashInHand: 400 }],
  });
  assert.ok(sCsv.includes('restaurant,rest_1,Royal Kitchen,1,350,0,350,0'));
  assert.ok(sCsv.includes('rider,rd_1,Ravi,3,0,0,90,400'));
});

test('pickNearestOnlineRider filters offline/unapproved riders and picks closest', () => {
  const riders = [
    { uid: 'r_pending', isOnline: true, kycStatus: 'pending' },
    { uid: 'r_offline', isOnline: false, kycStatus: 'approved' },
    { uid: 'r_far', isOnline: true, kycStatus: 'approved' },
    { uid: 'r_near', isOnline: true, kycStatus: 'approved' },
  ];
  const locs = new Map([
    ['r_far', { lat: 23.2, lng: 88.6 }],
    ['r_near', { lat: 23.081, lng: 88.521 }],
  ]);
  const dist = (a, b, c, d) => Math.hypot(a - c, b - d);
  const picked = pickNearestOnlineRider({
    riders,
    locations: locs,
    targetLat: 23.08,
    targetLng: 88.52,
    distanceFn: dist,
  });
  assert.equal(picked.uid, 'r_near');
});
