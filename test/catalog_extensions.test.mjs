import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isBannerActiveNow,
  groupItemsByRestaurant,
  isValidIndianPincode,
} from '../lib/catalog_extensions.js';

test('isBannerActiveNow checks isActive, startsAt, and expiresAt windows', () => {
  const now = Date.parse('2026-12-31T12:00:00Z');
  assert.equal(isBannerActiveNow({ isActive: true }, now), true);
  assert.equal(isBannerActiveNow({ isActive: false }, now), false);
  assert.equal(
    isBannerActiveNow({ isActive: true, startsAt: '2027-01-01T00:00:00Z' }, now),
    false
  );
  assert.equal(
    isBannerActiveNow({ isActive: true, expiresAt: '2026-12-30T00:00:00Z' }, now),
    false
  );
  assert.equal(
    isBannerActiveNow(
      {
        isActive: true,
        startsAt: '2026-12-01T00:00:00Z',
        expiresAt: '2027-01-15T00:00:00Z',
      },
      now
    ),
    true
  );
});

test('groupItemsByRestaurant separates different restaurants and merges duplicate itemIds safely', () => {
  const groups = groupItemsByRestaurant([
    { restaurantId: 'r1', items: [{ itemId: 'a', quantity: 1 }, { itemId: 'a', quantity: 2 }] },
    { restaurantId: 'r2', items: [{ itemId: 'b', quantity: 1 }] },
    { restaurantId: 'r1', items: [{ itemId: 'c', quantity: 3 }] },
  ]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0], {
    restaurantId: 'r1',
    items: [{ itemId: 'a', quantity: 3 }, { itemId: 'c', quantity: 3 }],
  });
  assert.deepEqual(groups[1], {
    restaurantId: 'r2',
    items: [{ itemId: 'b', quantity: 1 }],
  });
});

test('isValidIndianPincode validates 6-digit Indian pincodes', () => {
  assert.equal(isValidIndianPincode('741222'), true);
  assert.equal(isValidIndianPincode('041222'), false);
  assert.equal(isValidIndianPincode('74122'), false);
  assert.equal(isValidIndianPincode('abcdef'), false);
});
