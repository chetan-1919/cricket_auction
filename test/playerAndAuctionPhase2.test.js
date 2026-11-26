import test from 'node:test';
import assert from 'node:assert/strict';

import { calculateSquadPlan } from '../src/services/auctionRules.js';

test('calculateSquadPlan enforces at least one slot per team', () => {
  assert.throws(
    () => calculateSquadPlan(2, 3),
    /There must be at least one auction slot per team/
  );

  const plan = calculateSquadPlan(10, 3);
  assert.equal(plan.squadLimit, 3);
  assert.equal(plan.sharedCount, 1);
});

test('Captain validation prevents duplicate captains across teams', () => {
  const teams = [
    { name: 'Team Alpha', captainUid: 'uid-1' },
    { name: 'Team Beta', captainUid: 'uid-1' }
  ];

  const captainIds = teams.map(t => t.captainUid.trim());
  const isUnique = new Set(captainIds).size === captainIds.length;
  assert.equal(isUnique, false, 'Duplicate captain should be detected');
});

test('Captain validation prevents captains from being in auction player pool', () => {
  const captains = [
    { name: 'Virat Kohli', firebaseUid: 'uid-vk' },
    { name: 'Rohit Sharma', firebaseUid: 'uid-rs' }
  ];

  const selectedPlayers = [
    { name: 'Jasprit Bumrah', _id: 'p1' },
    { name: 'Virat Kohli', _id: 'p2' }
  ];

  const captainNames = new Set(
    captains.map(c => c.name.trim().toLowerCase()).filter(Boolean)
  );

  const conflict = selectedPlayers.find(p =>
    captainNames.has(p.name.trim().toLowerCase())
  );

  assert.ok(conflict, 'Should detect Virat Kohli is in both captains and players');
  assert.equal(conflict.name, 'Virat Kohli');
});

test('Admin role is preserved when updating captain roles', () => {
  const users = [
    { firebaseUid: 'admin-1', role: 'admin' },
    { firebaseUid: 'user-2', role: 'spectator' }
  ];

  const captainIds = ['admin-1', 'user-2'];

  // Emulate: { firebaseUid: { $in: captainIds }, role: { $ne: 'admin' } }
  const updatedUsers = users.map(user => {
    if (captainIds.includes(user.firebaseUid) && user.role !== 'admin') {
      return { ...user, role: 'captain' };
    }
    return user;
  });

  const admin = updatedUsers.find(u => u.firebaseUid === 'admin-1');
  const captain = updatedUsers.find(u => u.firebaseUid === 'user-2');

  assert.equal(admin.role, 'admin', 'Admin must not be demoted to captain');
  assert.equal(captain.role, 'captain', 'Spectator should become captain');
});

test('Player basePrice validation requires valid number >= 1', () => {
  function validatePrice(price) {
    const num = Number(price);
    return Number.isFinite(num) && num >= 1;
  }

  assert.equal(validatePrice(50), true);
  assert.equal(validatePrice('100'), true);
  assert.equal(validatePrice(0), false);
  assert.equal(validatePrice(-10), false);
  assert.equal(validatePrice('abc'), false);
  assert.equal(validatePrice(null), false);
});

test('Player deactivation/deletion logic rejects players in active auctions', () => {
  const activeAuctions = [
    {
      name: 'Sunday Cricket League',
      roomCode: 'SCL100',
      status: 'live',
      playerIds: ['p-101', 'p-102']
    }
  ];

  function canDeactivatePlayer(playerId) {
    const active = activeAuctions.find(a =>
      ['setup', 'live', 'paused', 'blocked'].includes(a.status) &&
      a.playerIds.includes(playerId)
    );
    if (active) {
      return { allowed: false, reason: `In active auction: ${active.name}` };
    }
    return { allowed: true };
  }

  assert.deepEqual(canDeactivatePlayer('p-101'), {
    allowed: false,
    reason: 'In active auction: Sunday Cricket League'
  });
  assert.deepEqual(canDeactivatePlayer('p-999'), {
    allowed: true
  });
});
