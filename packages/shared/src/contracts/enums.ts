import { z } from "zod";

export const RoleSchema = z.enum(["admin", "senior", "junior"]);
export type Role = z.infer<typeof RoleSchema>;

export const EventModeSchema = z.enum(["live", "practice"]);
export type EventMode = z.infer<typeof EventModeSchema>;

export const AuctionStateSchema = z.enum([
  "NOT_STARTED",
  "PLAYER_LIVE",
  "BETWEEN_LOTS",
  "COMPLETED",
]);
export type AuctionState = z.infer<typeof AuctionStateSchema>;

export const LotStatusSchema = z.enum([
  "QUEUED",
  "BIDDING",
  "PAUSED",
  "SOLD",
  "UNSOLD",
  "SKIPPED",
  "DEFERRED",
]);
export type LotStatus = z.infer<typeof LotStatusSchema>;

export const OrderModeSchema = z.enum([
  "RANK_TOP_DOWN",
  "SHUFFLED_WITHIN_RANK",
  "RANDOM",
]);
export type OrderMode = z.infer<typeof OrderModeSchema>;

export const UnsoldPolicySchema = z.enum([
  "SECOND_ROUND_HALF",
  "MANUAL_ASSIGN",
  "RANDOM_DRAW",
]);
export type UnsoldPolicy = z.infer<typeof UnsoldPolicySchema>;

export const RejectCodeSchema = z.enum([
  "NOT_LIVE",
  "PAUSED",
  "TIMER_ENDED",
  "LOT_MISMATCH",
  "BELOW_MIN_INCREMENT",
  "ABOVE_MAX_BID",
  "INSUFFICIENT_BUDGET",
  "TEAM_FULL",
  "ALREADY_LEADING",
  "TOO_LATE",
  "ALREADY_SOLD",
  "RATE_LIMITED",
  "FORBIDDEN",
]);
export type RejectCode = z.infer<typeof RejectCodeSchema>;

export const BudgetBandSchema = z.enum(["TOO_LOW", "HEALTHY", "TOO_HIGH"]);
export type BudgetBand = z.infer<typeof BudgetBandSchema>;
