import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  checkFeasibility,
  computeBudgetBand,
  isLockedToBase,
  maxBid,
  minNextBid,
  suggestSplit,
  validateBid,
  type ValidateBidInput,
} from "./index.js";

function baseBidInput(overrides: Partial<ValidateBidInput> = {}): ValidateBidInput {
  return {
    auctionState: "PLAYER_LIVE",
    lotStatus: "BIDDING",
    liveLotId: "11111111-1111-4111-8111-111111111111",
    lotId: "11111111-1111-4111-8111-111111111111",
    nowMs: 1000,
    endsAtMs: 30000,
    bidderTeamId: "22222222-2222-4222-8222-222222222222",
    leadingTeamId: null,
    teamCapacity: 5,
    rosterCount: 2,
    budgetRemaining: 100,
    lowestBase: 10,
    baseEffective: 20,
    currentBid: null,
    rankIncrement: 5,
    amount: 20,
    ...overrides,
  };
}

describe("rules engine unit tests", () => {
  it("computes maxBid for worked examples", () => {
    // budget 100, 2 slots after this (capacity 5, roster 2 -> 5-2-1 = 2), lowestBase 10 -> 80
    expect(
      maxBid({ budgetRemaining: 100, teamCapacity: 5, rosterCount: 2, lowestBase: 10 }),
    ).toBe(80);

    // budget 30, 2 slots after this, lowestBase 10 -> 10 (locked to base)
    expect(
      maxBid({ budgetRemaining: 30, teamCapacity: 5, rosterCount: 2, lowestBase: 10 }),
    ).toBe(10);
    expect(
      isLockedToBase({
        budgetRemaining: 30,
        teamCapacity: 5,
        rosterCount: 2,
        lowestBase: 10,
        minNextBid: 10,
        rankIncrement: 5,
      }),
    ).toBe(true);

    // team full -> 0
    expect(
      maxBid({ budgetRemaining: 100, teamCapacity: 5, rosterCount: 5, lowestBase: 10 }),
    ).toBe(0);
  });

  it("computes minNextBid", () => {
    expect(minNextBid({ baseEffective: 20, currentBid: null, rankIncrement: 5 })).toBe(20);
    expect(minNextBid({ baseEffective: 20, currentBid: 25, rankIncrement: 5 })).toBe(30);
  });

  it("validates feasibility and suggestSplit", () => {
    expect(suggestSplit(23, 5)).toEqual([5, 5, 5, 4, 4]);
    expect(checkFeasibility(25, 5, 5).fits).toBe(true);
    expect(checkFeasibility(23, 5).fits).toBe(false);
    expect(checkFeasibility(23, 5).capacities).toEqual([5, 5, 5, 4, 4]);
  });

  it("computes budget bands", () => {
    expect(
      computeBudgetBand({ totalBudgets: 200, totalBaseValue: 200, totalSlots: 20 }).band,
    ).toBe("TOO_LOW");
    expect(
      computeBudgetBand({ totalBudgets: 300, totalBaseValue: 200, totalSlots: 20 }).band,
    ).toBe("HEALTHY");
    expect(
      computeBudgetBand({ totalBudgets: 500, totalBaseValue: 200, totalSlots: 20 }).band,
    ).toBe("TOO_HIGH");
  });

  it("rejects with exact reason codes", () => {
    expect(validateBid(baseBidInput({ auctionState: "NOT_STARTED" }))).toMatchObject({
      ok: false,
      code: "NOT_LIVE",
    });
    expect(validateBid(baseBidInput({ lotStatus: "PAUSED" }))).toMatchObject({
      ok: false,
      code: "PAUSED",
    });
    expect(validateBid(baseBidInput({ lotStatus: "SOLD" }))).toMatchObject({
      ok: false,
      code: "ALREADY_SOLD",
    });
    expect(
      validateBid(baseBidInput({ lotId: "33333333-3333-4333-8333-333333333333" })),
    ).toMatchObject({ ok: false, code: "LOT_MISMATCH" });
    expect(validateBid(baseBidInput({ nowMs: 31000, endsAtMs: 30000 }))).toMatchObject({
      ok: false,
      code: "TIMER_ENDED",
    });
    expect(
      validateBid(
        baseBidInput({ leadingTeamId: "22222222-2222-4222-8222-222222222222" }),
      ),
    ).toMatchObject({ ok: false, code: "ALREADY_LEADING" });
    expect(validateBid(baseBidInput({ rosterCount: 5, teamCapacity: 5 }))).toMatchObject({
      ok: false,
      code: "TEAM_FULL",
    });
    expect(validateBid(baseBidInput({ amount: 15 }))).toMatchObject({
      ok: false,
      code: "BELOW_MIN_INCREMENT",
    });
    expect(validateBid(baseBidInput({ budgetRemaining: 15, amount: 20 }))).toMatchObject({
      ok: false,
      code: "INSUFFICIENT_BUDGET",
    });
    expect(
      validateBid(baseBidInput({ budgetRemaining: 100, amount: 85 })),
    ).toMatchObject({ ok: false, code: "ABOVE_MAX_BID" });
    expect(validateBid(baseBidInput({ amount: 80 }))).toEqual({ ok: true });
  });
});

describe("reserve rule property tests", () => {
  it("preserves enough budget to fill remaining slots at lowestBase after any accepted bid sequence", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10 }), // capacity
        fc.integer({ min: 5, max: 50 }), // lowestBase
        fc.array(fc.integer({ min: 1, max: 200 }), { minLength: 1, maxLength: 30 }), // candidate bids
        (capacity, lowestBase, bids) => {
          let budgetRemaining = capacity * lowestBase + 200;
          let rosterCount = 0;

          for (const bidAmount of bids) {
            const check = validateBid({
              auctionState: "PLAYER_LIVE",
              lotStatus: "BIDDING",
              liveLotId: "11111111-1111-4111-8111-111111111111",
              lotId: "11111111-1111-4111-8111-111111111111",
              nowMs: 1000,
              endsAtMs: 30000,
              bidderTeamId: "22222222-2222-4222-8222-222222222222",
              leadingTeamId: null,
              teamCapacity: capacity,
              rosterCount,
              budgetRemaining,
              lowestBase,
              baseEffective: lowestBase,
              currentBid: null,
              rankIncrement: 5,
              amount: bidAmount,
            });

            if (check.ok) {
              // Simulate winning the lot at bidAmount
              budgetRemaining -= bidAmount;
              rosterCount += 1;
            }

            const remainingSlots = capacity - rosterCount;
            expect(budgetRemaining).toBeGreaterThanOrEqual(remainingSlots * lowestBase);
            expect(rosterCount).toBeLessThanOrEqual(capacity);
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
