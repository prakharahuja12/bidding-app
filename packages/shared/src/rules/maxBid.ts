export interface MaxBidInput {
  budgetRemaining: number;
  teamCapacity: number;
  rosterCount: number;
  lowestBase: number;
}

/**
 * Single source of truth for the reserve rule (R10).
 * Ensures a senior always keeps enough points to fill remaining slots at `lowestBase`.
 */
export function maxBid(input: MaxBidInput): number {
  const { budgetRemaining, teamCapacity, rosterCount, lowestBase } = input;
  const slotsAfter = teamCapacity - rosterCount - 1;
  if (slotsAfter < 0) {
    return 0;
  }
  const reserve = slotsAfter * lowestBase;
  return Math.max(0, Math.trunc(budgetRemaining) - Math.trunc(reserve));
}

export interface LockedToBaseInput extends MaxBidInput {
  minNextBid: number;
  rankIncrement: number;
}

export function isLockedToBase(input: LockedToBaseInput): boolean {
  const max = maxBid(input);
  return max >= input.minNextBid && max < input.minNextBid + input.rankIncrement;
}
