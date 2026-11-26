import test from 'node:test';
import assert from 'node:assert/strict';

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
  return res;
}

test('Player update validation rejects empty name, invalid role, and invalid price', () => {
  function validatePlayerUpdate({ name, role, basePrice }) {
    const validRoles = ['Batter', 'Bowler', 'All-rounder', 'Wicketkeeper', 'Unspecified'];

    if (name !== undefined) {
      if (!name || !name.trim()) return { error: 'Player name cannot be empty' };
    }
    if (role !== undefined) {
      if (!validRoles.includes(role)) return { error: 'Invalid playing role' };
    }
    if (basePrice !== undefined) {
      const p = Number(basePrice);
      if (!Number.isFinite(p) || p < 1) return { error: 'Base price must be at least ₹1' };
    }
    return { success: true };
  }

  assert.equal(validatePlayerUpdate({ name: '' }).error, 'Player name cannot be empty');
  assert.equal(validatePlayerUpdate({ name: '   ' }).error, 'Player name cannot be empty');
  assert.equal(validatePlayerUpdate({ role: 'Goalkeeper' }).error, 'Invalid playing role');
  assert.equal(validatePlayerUpdate({ basePrice: 0 }).error, 'Base price must be at least ₹1');
  assert.equal(validatePlayerUpdate({ basePrice: -50 }).error, 'Base price must be at least ₹1');
  assert.equal(validatePlayerUpdate({ basePrice: 'invalid' }).error, 'Base price must be at least ₹1');
  assert.equal(validatePlayerUpdate({ name: 'MS Dhoni', role: 'Wicketkeeper', basePrice: 100 }).success, true);
});

test('Auction creation validation rejects teams without captain or player shortage', () => {
  function validateAuctionPayload({ name, teamCount, teams, playerIds }) {
    if (!name?.trim()) return { error: 'Auction name is required' };
    if (!Number.isInteger(teamCount) || teamCount < 2) return { error: 'At least two teams are required' };
    if (!Array.isArray(teams) || teams.length !== teamCount) return { error: 'Provide exactly one team and captain per team' };
    if (!Array.isArray(playerIds) || playerIds.length === 0) return { error: 'Select unique player IDs' };
    if (playerIds.length < teamCount) return { error: `At least one auction slot per team is required. Select at least ${teamCount} players.` };

    if (teams.some(t => !t.name?.trim() || !t.captainUid?.trim())) {
      return { error: 'Every team must have a name and captain' };
    }

    const captainIds = teams.map(t => t.captainUid.trim());
    if (new Set(captainIds).size !== captainIds.length) {
      return { error: 'Each team must have a different captain' };
    }

    return { valid: true };
  }

  // Missing name
  assert.equal(validateAuctionPayload({ name: '', teamCount: 2, teams: [], playerIds: [] }).error, 'Auction name is required');

  // Single team
  assert.equal(validateAuctionPayload({ name: 'Cup', teamCount: 1, teams: [], playerIds: [] }).error, 'At least two teams are required');

  // Player count less than team count
  assert.equal(validateAuctionPayload({
    name: 'Cup',
    teamCount: 3,
    teams: [{ name: 'A', captainUid: 'u1' }, { name: 'B', captainUid: 'u2' }, { name: 'C', captainUid: 'u3' }],
    playerIds: ['p1', 'p2']
  }).error, 'At least one auction slot per team is required. Select at least 3 players.');

  // Duplicate captain
  assert.equal(validateAuctionPayload({
    name: 'Cup',
    teamCount: 2,
    teams: [{ name: 'A', captainUid: 'u1' }, { name: 'B', captainUid: 'u1' }],
    playerIds: ['p1', 'p2']
  }).error, 'Each team must have a different captain');

  // Valid payload
  assert.equal(validateAuctionPayload({
    name: 'Cup',
    teamCount: 2,
    teams: [{ name: 'A', captainUid: 'u1' }, { name: 'B', captainUid: 'u2' }],
    playerIds: ['p1', 'p2', 'p3']
  }).valid, true);
});

test('Auction room code format is uppercase alphanumeric', () => {
  function isValidRoomCode(code) {
    return typeof code === 'string' && /^[A-Z0-9]{6,8}$/.test(code);
  }

  assert.equal(isValidRoomCode('A1B2C3'), true);
  assert.equal(isValidRoomCode('3F8E9D'), true);
  assert.equal(isValidRoomCode('short'), false);
  assert.equal(isValidRoomCode('lowercase'), false);
  assert.equal(isValidRoomCode(''), false);
});
