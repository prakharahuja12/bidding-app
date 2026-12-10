---
name: auction-rules-engine
description: Use whenever you touch bid validation, budgets, the reserve rule, bid increments, team capacity, feasibility checks, budget bands, or unsold policies, or write tests for them. The reserve rule must exist in exactly one function (packages/shared/src/rules/maxBid). Never re-implement it elsewhere.
---
# Auction rules engine
Source of truth: Part A5 (R4, R5, R9, R10, R17) of 01-antigravity-pack.md. Versions of tools: verify at setup.

## Definitions (points are integers)
- slotsAfter = teamCapacity - rosterCount - 1 (must be >= 0, else TEAM_FULL)
- maxBid = budget - slotsAfter * lowestBase  (lowestBase = lowest base across all ranks for the current round; round 2 uses the discounted base; decision Q2, change only with approval)
- minNextBid = base if no bids, else currentBid + rankIncrement
- Valid bid: minNextBid <= amount <= maxBid, bidder is not the current leader, lot is live and unexpired
- Locked to base: maxBid < minNextBid + one increment for remaining slots; show "locked to base price"
- Feasibility: juniors / teams; if uneven, suggestSplit gives sizes differing by at most 1 (23/5 -> 5,5,5,4,4)
- Budget band: total budgets / total base value; default healthy 1.3 to 1.8 (admin tunable)

## Worked examples
- budget 100, 2 slots after this, lowestBase 10 -> maxBid 80
- budget 30, 2 slots after this, lowestBase 10 -> maxBid 10 (locked to base)
- team full -> reject TEAM_FULL regardless of budget

## Required tests
- Unit tests for every example above.
- fast-check property: after ANY sequence of accepted bids and sales, every senior can still fill all remaining slots at lowestBase.
- `pnpm test:sim`: 10,000 randomized concurrent-bid runs, zero double sales, zero negative budgets, zero over-capacity teams.

## Do not
- Copy the formula into the web app; import it from packages/shared.
- Use floats for points.
