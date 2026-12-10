import type { AuctionState, LotStatus, RejectCode } from "../contracts/enums.js";
import { maxBid } from "./maxBid.js";
import { minNextBid } from "./minNextBid.js";

export interface ValidateBidInput {
  auctionState: AuctionState;
  lotStatus: LotStatus;
  liveLotId: string | null;
  lotId: string;
  nowMs: number;
  endsAtMs: number | null;
  bidderTeamId: string;
  leadingTeamId: string | null;
  teamCapacity: number;
  rosterCount: number;
  budgetRemaining: number;
  lowestBase: number;
  baseEffective: number;
  currentBid: number | null;
  rankIncrement: number;
  amount: number;
}

export type ValidateBidResult =
  | { ok: true }
  | { ok: false; code: RejectCode; message: string };

export function validateBid(input: ValidateBidInput): ValidateBidResult {
  if (input.auctionState !== "PLAYER_LIVE") {
    return { ok: false, code: "NOT_LIVE", message: "Auction is not currently live." };
  }
  if (input.lotStatus === "PAUSED") {
    return { ok: false, code: "PAUSED", message: "Auction is paused." };
  }
  if (input.lotStatus === "SOLD") {
    return { ok: false, code: "ALREADY_SOLD", message: "This player has already been sold." };
  }
  if (input.lotStatus !== "BIDDING") {
    return { ok: false, code: "NOT_LIVE", message: "Bidding is not open for this lot." };
  }
  if (input.liveLotId !== input.lotId) {
    return { ok: false, code: "LOT_MISMATCH", message: "This lot is no longer active." };
  }
  if (input.endsAtMs !== null && input.nowMs > input.endsAtMs) {
    return { ok: false, code: "TIMER_ENDED", message: "The timer has already ended." };
  }
  if (input.leadingTeamId !== null && input.bidderTeamId === input.leadingTeamId) {
    return { ok: false, code: "ALREADY_LEADING", message: "Your team is already leading." };
  }
  if (input.rosterCount >= input.teamCapacity) {
    return { ok: false, code: "TEAM_FULL", message: "Your team has no open slots." };
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    return {
      ok: false,
      code: "BELOW_MIN_INCREMENT",
      message: "Bid must be a positive whole number.",
    };
  }

  const minimum = minNextBid({
    baseEffective: input.baseEffective,
    currentBid: input.currentBid,
    rankIncrement: input.rankIncrement,
  });

  if (input.amount < minimum) {
    return {
      ok: false,
      code: "BELOW_MIN_INCREMENT",
      message: `Minimum bid is ${minimum} points.`,
    };
  }
  if (input.amount > input.budgetRemaining) {
    return {
      ok: false,
      code: "INSUFFICIENT_BUDGET",
      message: "You do not have enough points remaining.",
    };
  }

  const maximum = maxBid({
    budgetRemaining: input.budgetRemaining,
    teamCapacity: input.teamCapacity,
    rosterCount: input.rosterCount,
    lowestBase: input.lowestBase,
  });

  if (input.amount > maximum) {
    return {
      ok: false,
      code: "ABOVE_MAX_BID",
      message: `Max you can bid is ${maximum} points (reserve rule for remaining slots).`,
    };
  }

  return { ok: true };
}
