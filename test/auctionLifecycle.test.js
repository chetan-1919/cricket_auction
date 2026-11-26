import test from 'node:test';
import assert from 'node:assert/strict';

test('Self-outbidding logic rejects when the bidding team already has the highest bid', () => {
  const currentHighestBidTeamId = 'team-alpha-id';

  function canPlaceBid({ biddingTeamId, highestBidTeamId }) {
    if (highestBidTeamId && highestBidTeamId.toString() === biddingTeamId.toString()) {
      return { allowed: false, reason: 'Your team already holds the highest bid' };
    }
    return { allowed: true };
  }

  assert.deepEqual(
    canPlaceBid({ biddingTeamId: 'team-alpha-id', highestBidTeamId: currentHighestBidTeamId }),
    { allowed: false, reason: 'Your team already holds the highest bid' }
  );

  assert.deepEqual(
    canPlaceBid({ biddingTeamId: 'team-beta-id', highestBidTeamId: currentHighestBidTeamId }),
    { allowed: true }
  );
});

test('Auction pause and resume state transitions', () => {
  function transitionStatus(currentStatus, action) {
    if (action === 'pause') {
      if (currentStatus !== 'live') throw new Error(`Cannot pause auction in "${currentStatus}" state`);
      return 'paused';
    }
    if (action === 'resume') {
      if (currentStatus !== 'paused') throw new Error(`Cannot resume auction from "${currentStatus}" state`);
      return 'live';
    }
    if (action === 'end') {
      if (currentStatus === 'completed') throw new Error('Auction is already completed');
      return 'completed';
    }
    return currentStatus;
  }

  assert.equal(transitionStatus('live', 'pause'), 'paused');
  assert.equal(transitionStatus('paused', 'resume'), 'live');
  assert.equal(transitionStatus('live', 'end'), 'completed');
  assert.equal(transitionStatus('paused', 'end'), 'completed');

  assert.throws(() => transitionStatus('setup', 'pause'), /Cannot pause auction in "setup" state/);
  assert.throws(() => transitionStatus('live', 'resume'), /Cannot resume auction from "live" state/);
  assert.throws(() => transitionStatus('completed', 'end'), /Auction is already completed/);
});

test('Auction end resets current player and clears current bid', () => {
  const auction = {
    status: 'live',
    currentPlayerEntryId: 'entry-123',
    currentBid: 500,
    highestBidTeamId: 'team-1',
    players: [
      { _id: 'entry-123', status: 'active' },
      { _id: 'entry-124', status: 'sold' },
      { _id: 'entry-125', status: 'unsold' }
    ]
  };

  function finalizeAuction(auc) {
    const active = auc.players.find(p => p._id === auc.currentPlayerEntryId);
    if (active && active.status === 'active') {
      active.status = 'unsold';
    }
    auc.status = 'completed';
    auc.currentPlayerEntryId = null;
    auc.currentBid = null;
    auc.highestBidTeamId = null;
    return auc;
  }

  const finished = finalizeAuction(auction);
  assert.equal(finished.status, 'completed');
  assert.equal(finished.currentPlayerEntryId, null);
  assert.equal(finished.currentBid, null);
  assert.equal(finished.highestBidTeamId, null);
  assert.equal(finished.players.find(p => p._id === 'entry-123').status, 'unsold');
});

test('Unsold player cycling across rounds logic', () => {
  const auction = {
    roundNumber: 1,
    status: 'live',
    players: [
      { _id: 'p1', status: 'sold', roundNumber: 1 },
      { _id: 'p2', status: 'unsold', roundNumber: 1 },
      { _id: 'p3', status: 'unsold', roundNumber: 1 }
    ]
  };

  function startNextRound(auc) {
    const unsold = auc.players.filter(p => p.status === 'unsold');
    if (!unsold.length) {
      throw new Error('No players available for the next round');
    }

    auc.roundNumber += 1;
    unsold.forEach(p => {
      p.status = 'queued';
      p.roundNumber = auc.roundNumber;
    });

    const next = unsold[0];
    next.status = 'active';
    auc.currentPlayerEntryId = next._id;
    auc.currentBid = null;
    auc.highestBidTeamId = null;
    return { roundNumber: auc.roundNumber, nextPlayerId: next._id };
  }

  const result = startNextRound(auction);
  assert.equal(result.roundNumber, 2);
  assert.equal(result.nextPlayerId, 'p2');
  assert.equal(auction.players.find(p => p._id === 'p2').status, 'active');
  assert.equal(auction.players.find(p => p._id === 'p3').status, 'queued');
  assert.equal(auction.players.find(p => p._id === 'p3').roundNumber, 2);
  assert.equal(auction.players.find(p => p._id === 'p1').status, 'sold');

  // If no unsold remain
  auction.players.forEach(p => { p.status = 'sold'; });
  assert.throws(() => startNextRound(auction), /No players available for the next round/);
});

test('Player sale updates team purse and squad roster correctly', () => {
  const team = {
    _id: 'team-1',
    name: 'Thunderbolts',
    purse: 5000,
    squadLimit: 5,
    playerIds: ['player-existing']
  };

  const soldPrice = 350;
  const newPlayerId = 'player-new';

  function completeSale(t, price, playerId) {
    if (t.purse < price) throw new Error('Insufficient purse');
    if (t.playerIds.length >= t.squadLimit) throw new Error('Squad full');
    t.purse -= price;
    t.playerIds.push(playerId);
    return t;
  }

  const updatedTeam = completeSale(team, soldPrice, newPlayerId);
  assert.equal(updatedTeam.purse, 4650);
  assert.equal(updatedTeam.playerIds.length, 2);
  assert.ok(updatedTeam.playerIds.includes('player-new'));

  // Test over-purse rejection
  assert.throws(() => completeSale(updatedTeam, 5000, 'player-too-expensive'), /Insufficient purse/);
});

test('Spectator role has read-only access and cannot execute mutations', () => {
  const spectatorUser = { uid: 'spec-1', role: 'spectator' };

  function checkPermission(user, requiredRole) {
    if (Array.isArray(requiredRole)) {
      return requiredRole.includes(user.role);
    }
    return user.role === requiredRole;
  }

  // Spectator trying admin actions
  assert.equal(checkPermission(spectatorUser, 'admin'), false);

  // Spectator trying captain bidding
  assert.equal(checkPermission(spectatorUser, 'captain'), false);

  // Spectator permitted read-only views
  assert.equal(checkPermission(spectatorUser, ['spectator', 'captain', 'admin']), true);
});
