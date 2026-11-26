export function calculateSquadPlan(playerCount, teamCount) {
  if (!Number.isInteger(playerCount) || playerCount < 1) throw new Error('Select at least one player');
  if (!Number.isInteger(teamCount) || teamCount < 2) throw new Error('At least two teams are required');
  if (playerCount < teamCount) throw new Error('There must be at least one auction slot per team');

  const squadLimit = Math.floor(playerCount / teamCount);
  const sharedCount = playerCount % teamCount;
  return { squadLimit, sharedCount };
}

export function calculateMaximumBid({ purse, remainingSlots, basePrice }) {
  if (remainingSlots < 1) throw new Error('No remaining squad slots');
  if (purse < 0 || basePrice < 1) throw new Error('Invalid purse or base price');
  return purse - ((remainingSlots - 1) * basePrice);
}

export function validateBid({ amount, currentBid, purse, remainingSlots, basePrice, increment = 20 }) {
  if (!Number.isInteger(amount)) return { valid: false, reason: 'Bid must be a whole number' };
  if (remainingSlots < 1) return { valid: false, reason: 'Team squad is full' };
  const minimum = currentBid == null ? basePrice : currentBid + increment;
  const maximum = calculateMaximumBid({ purse, remainingSlots, basePrice });
  if (maximum < basePrice) return { valid: false, reason: 'Team cannot afford the base price while reserving remaining slots' };
  if (amount < minimum) return { valid: false, reason: `Minimum allowed bid is ₹${minimum}` };
  if (amount > maximum) return { valid: false, reason: `Maximum allowed bid is ₹${maximum}; remaining slots must be reserved` };
  return { valid: true, minimum, maximum };
}

export function getNextRoundPlayers(entries) {
  return entries.filter(entry => entry.status === 'unsold');
}
