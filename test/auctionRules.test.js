import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSquadPlan, calculateMaximumBid, validateBid } from '../src/services/auctionRules.js';

test('equal squad size and shared remainder are calculated', () => {
  assert.deepEqual(calculateSquadPlan(21, 2), { squadLimit: 10, sharedCount: 1 });
  assert.deepEqual(calculateSquadPlan(20, 3), { squadLimit: 6, sharedCount: 2 });
});

test('maximum bid reserves base price for remaining slots', () => {
  assert.equal(calculateMaximumBid({ purse: 500, remainingSlots: 5, basePrice: 50 }), 300);
});

test('valid bid respects minimum increment and reserve', () => {
  assert.equal(validateBid({ amount: 150, currentBid: 130, purse: 500, remainingSlots: 5, basePrice: 50, increment: 20 }).valid, true);
  assert.equal(validateBid({ amount: 310, currentBid: 290, purse: 500, remainingSlots: 5, basePrice: 50, increment: 20 }).valid, false);
});
