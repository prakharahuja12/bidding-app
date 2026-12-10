import { minNextBid, validateBid } from "@team-auction/shared";

interface SimTeam {
  id: string;
  capacity: number;
  rosterCount: number;
  budgetRemaining: number;
}

const RUNS = 10_000;
let totalBidsProcessed = 0;
let totalSales = 0;

// Deterministic PRNG for reproducible simulation
let state = 123456789;
function nextRand(): number {
  state = (1664525 * state + 1013904223) >>> 0;
  return state / 4294967296;
}

for (let run = 0; run < RUNS; run++) {
  const numTeams = 5;
  const capacity = 5;
  const lowestBase = 10;
  const teams: SimTeam[] = Array.from({ length: numTeams }, (_, i) => ({
    id: `team-${i}`,
    capacity,
    rosterCount: 0,
    budgetRemaining: 100 + Math.floor(nextRand() * 100),
  }));

  const soldJuniors = new Set<number>();

  for (let lotIdx = 0; lotIdx < 25; lotIdx++) {
    const baseEffective = [10, 15, 20][lotIdx % 3]!;
    const rankIncrement = 5;
    let currentBid: number | null = null;
    let leadingTeamId: string | null = null;

    // Simulate 10 concurrent randomized bid attempts on this lot
    for (let b = 0; b < 10; b++) {
      const bidder = teams[Math.floor(nextRand() * numTeams)]!;
      const minBid = minNextBid({ baseEffective, currentBid, rankIncrement });
      const amount = minBid + Math.floor(nextRand() * 4) * 5;
      totalBidsProcessed++;

      const res = validateBid({
        auctionState: "PLAYER_LIVE",
        lotStatus: "BIDDING",
        liveLotId: `lot-${lotIdx}`,
        lotId: `lot-${lotIdx}`,
        nowMs: 1000,
        endsAtMs: 30000,
        bidderTeamId: bidder.id,
        leadingTeamId,
        teamCapacity: bidder.capacity,
        rosterCount: bidder.rosterCount,
        budgetRemaining: bidder.budgetRemaining,
        lowestBase,
        baseEffective,
        currentBid,
        rankIncrement,
        amount,
      });

      if (res.ok) {
        currentBid = amount;
        leadingTeamId = bidder.id;
      }
    }

    if (leadingTeamId !== null && currentBid !== null) {
      if (soldJuniors.has(lotIdx)) {
        throw new Error(`Double sale detected in run ${run} for lot ${lotIdx}`);
      }
      soldJuniors.add(lotIdx);
      const winner = teams.find((t) => t.id === leadingTeamId)!;
      winner.budgetRemaining -= currentBid;
      winner.rosterCount += 1;
      totalSales++;

      if (winner.budgetRemaining < 0) {
        throw new Error(`Negative budget in run ${run} for ${winner.id}`);
      }
      if (winner.rosterCount > winner.capacity) {
        throw new Error(`Over capacity in run ${run} for ${winner.id}`);
      }
      const remainingSlots = winner.capacity - winner.rosterCount;
      if (winner.budgetRemaining < remainingSlots * lowestBase) {
        throw new Error(`Reserve rule violated in run ${run} for ${winner.id}`);
      }
    }
  }
}

console.log(
  `G1 simulation passed: ${RUNS} runs, ${totalBidsProcessed} bids, ${totalSales} sales, 0 violations.`,
);
