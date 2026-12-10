import { z } from "zod";
import {
  AuctionStateSchema,
  EventModeSchema,
  LotStatusSchema,
  RejectCodeSchema,
  RoleSchema,
} from "./enums.js";
import { EventSettingsSchema } from "./settings.js";

export const CLIENT_EVENTS = {
  BID_PLACE: "bid:place",
  STATE_REQUEST: "state:request",
  ADMIN_START: "admin:start",
  ADMIN_PAUSE: "admin:pause",
  ADMIN_RESUME: "admin:resume",
  ADMIN_NEXT: "admin:next",
  ADMIN_UNDO_LAST_SALE: "admin:undoLastSale",
  ADMIN_OVERRIDE: "admin:override",
  ADMIN_ASSIGN: "admin:assign",
  ADMIN_SKIP: "admin:skip",
  ADMIN_REORDER: "admin:reorder",
  ADMIN_END: "admin:end",
} as const;

export const SERVER_EVENTS = {
  HELLO_STATUS: "hello:status",
  STATE_SNAPSHOT: "state:snapshot",
  LOT_OPENED: "lot:opened",
  BID_ACCEPTED: "bid:accepted",
  TIMER_EXTENDED: "timer:extended",
  LOT_SOLD: "lot:sold",
  LOT_UNSOLD: "lot:unsold",
  AUCTION_PAUSED: "auction:paused",
  AUCTION_RESUMED: "auction:resumed",
  TEAM_UPDATED: "team:updated",
  QUEUE_UPDATED: "queue:updated",
  BID_REJECTED: "bid:rejected",
  YOU_OUTBID: "you:outbid",
  YOU_BUDGET: "you:budget",
} as const;

export const BidPlacePayloadSchema = z.object({
  lotId: z.string().uuid(),
  amount: z.number().int().positive(),
  clientBidId: z.string().min(1).max(128),
});
export type BidPlacePayload = z.infer<typeof BidPlacePayloadSchema>;

export const StateRequestPayloadSchema = z.object({
  sinceVersion: z.number().int().nonnegative().optional(),
});
export type StateRequestPayload = z.infer<typeof StateRequestPayloadSchema>;

export const AdminReasonPayloadSchema = z.object({
  reason: z.string().trim().min(1).max(300),
});
export type AdminReasonPayload = z.infer<typeof AdminReasonPayloadSchema>;

export const AdminOverridePayloadSchema = z.object({
  lotId: z.string().uuid(),
  seniorId: z.string().uuid(),
  amount: z.number().int().positive(),
  reason: z.string().trim().min(1).max(300),
});
export type AdminOverridePayload = z.infer<typeof AdminOverridePayloadSchema>;

export const AdminAssignPayloadSchema = z.object({
  juniorId: z.string().uuid(),
  teamId: z.string().uuid(),
  reason: z.string().trim().min(1).max(300),
});
export type AdminAssignPayload = z.infer<typeof AdminAssignPayloadSchema>;

export const AdminSkipPayloadSchema = z.object({
  lotId: z.string().uuid(),
  defer: z.boolean().default(false),
});
export type AdminSkipPayload = z.infer<typeof AdminSkipPayloadSchema>;

export const AdminReorderPayloadSchema = z.object({
  lotIds: z.array(z.string().uuid()).min(1),
});
export type AdminReorderPayload = z.infer<typeof AdminReorderPayloadSchema>;

// Public-safe projection schemas (never expose P1/P2 internal codes or hidden budgets/queue)
export const PublicRankSchema = z.object({
  id: z.string().uuid(),
  displayLabel: z.string(),
  baseValue: z.number().int().nonnegative(),
  increment: z.number().int().positive(),
  quickBids: z.array(z.number().int().positive()),
  sort: z.number().int().nonnegative(),
});
export type PublicRank = z.infer<typeof PublicRankSchema>;

export const JuniorSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  rankId: z.string().uuid(),
  rankLabel: z.string(),
  skills: z.array(z.string()),
  branch: z.string().nullable(),
  bio: z.string().nullable(),
});
export type JuniorSummary = z.infer<typeof JuniorSummarySchema>;

export const RosterEntrySchema = z.object({
  juniorId: z.string().uuid(),
  name: z.string(),
  rankLabel: z.string(),
  skills: z.array(z.string()),
  price: z.number().int().nonnegative(),
});
export type RosterEntry = z.infer<typeof RosterEntrySchema>;

export const TeamProjectionSchema = z.object({
  id: z.string().uuid(),
  seniorId: z.string().uuid(),
  seniorName: z.string(),
  capacity: z.number().int().positive(),
  roster: z.array(RosterEntrySchema),
  budgetRemaining: z.number().int().nonnegative().optional(),
});
export type TeamProjection = z.infer<typeof TeamProjectionSchema>;

export const LiveLotProjectionSchema = z.object({
  lotId: z.string().uuid(),
  junior: JuniorSummarySchema,
  round: z.number().int().positive(),
  status: LotStatusSchema,
  baseEffective: z.number().int().nonnegative(),
  increment: z.number().int().positive(),
  quickBids: z.array(z.number().int().positive()),
  currentBid: z.number().int().nonnegative().nullable(),
  leadingTeamId: z.string().uuid().nullable(),
  leadingTeamName: z.string().nullable(),
  endsAt: z.string().nullable(),
  pausedRemainingMs: z.number().int().nonnegative().nullable(),
  extensionsUsed: z.number().int().nonnegative(),
  maxExtensions: z.number().int().nonnegative(),
});
export type LiveLotProjection = z.infer<typeof LiveLotProjectionSchema>;

export const QueueItemProjectionSchema = z.object({
  lotId: z.string().uuid(),
  position: z.number().int().nonnegative(),
  round: z.number().int().positive(),
  status: LotStatusSchema,
  junior: JuniorSummarySchema,
  baseEffective: z.number().int().nonnegative(),
});
export type QueueItemProjection = z.infer<typeof QueueItemProjectionSchema>;

export const RecentSaleSchema = z.object({
  lotId: z.string().uuid(),
  juniorId: z.string().uuid(),
  juniorName: z.string(),
  rankLabel: z.string(),
  teamId: z.string().uuid(),
  seniorName: z.string(),
  price: z.number().int().nonnegative(),
  soldAt: z.string(),
});
export type RecentSale = z.infer<typeof RecentSaleSchema>;

export const YouBudgetPayloadSchema = z.object({
  budgetRemaining: z.number().int().nonnegative(),
  maxBid: z.number().int().nonnegative(),
  slotsLeft: z.number().int().nonnegative(),
  lockedToBase: z.boolean(),
  serverNow: z.string(),
});
export type YouBudgetPayload = z.infer<typeof YouBudgetPayloadSchema>;

export const StateSnapshotSchema = z.object({
  version: z.number().int().nonnegative(),
  serverNow: z.string(),
  role: RoleSchema,
  eventId: z.string().uuid(),
  eventName: z.string(),
  mode: EventModeSchema,
  auctionState: AuctionStateSchema,
  pauseReason: z.string().nullable(),
  settings: EventSettingsSchema,
  lowestBaseForRound: z.number().int().nonnegative(),
  liveLot: LiveLotProjectionSchema.nullable(),
  teams: z.array(TeamProjectionSchema),
  recentSales: z.array(RecentSaleSchema),
  queue: z.array(QueueItemProjectionSchema).optional(),
  selfBudget: YouBudgetPayloadSchema.optional(),
});
export type StateSnapshot = z.infer<typeof StateSnapshotSchema>;

export const LotOpenedPayloadSchema = z.object({
  version: z.number().int().nonnegative(),
  serverNow: z.string(),
  lot: LiveLotProjectionSchema,
});
export type LotOpenedPayload = z.infer<typeof LotOpenedPayloadSchema>;

export const BidAcceptedPayloadSchema = z.object({
  version: z.number().int().nonnegative(),
  serverNow: z.string(),
  lotId: z.string().uuid(),
  amount: z.number().int().positive(),
  leadingTeamId: z.string().uuid(),
  leadingTeamName: z.string(),
  seq: z.number().int().positive(),
});
export type BidAcceptedPayload = z.infer<typeof BidAcceptedPayloadSchema>;

export const TimerExtendedPayloadSchema = z.object({
  version: z.number().int().nonnegative(),
  serverNow: z.string(),
  lotId: z.string().uuid(),
  endsAt: z.string(),
  extensionsUsed: z.number().int().nonnegative(),
});
export type TimerExtendedPayload = z.infer<typeof TimerExtendedPayloadSchema>;

export const LotSoldPayloadSchema = z.object({
  version: z.number().int().nonnegative(),
  serverNow: z.string(),
  lotId: z.string().uuid(),
  sale: RecentSaleSchema,
});
export type LotSoldPayload = z.infer<typeof LotSoldPayloadSchema>;

export const LotUnsoldPayloadSchema = z.object({
  version: z.number().int().nonnegative(),
  serverNow: z.string(),
  lotId: z.string().uuid(),
  juniorId: z.string().uuid(),
});
export type LotUnsoldPayload = z.infer<typeof LotUnsoldPayloadSchema>;

export const AuctionPausedPayloadSchema = z.object({
  version: z.number().int().nonnegative(),
  serverNow: z.string(),
  reason: z.string(),
  pausedRemainingMs: z.number().int().nonnegative().nullable(),
});
export type AuctionPausedPayload = z.infer<typeof AuctionPausedPayloadSchema>;

export const AuctionResumedPayloadSchema = z.object({
  version: z.number().int().nonnegative(),
  serverNow: z.string(),
  endsAt: z.string().nullable(),
});
export type AuctionResumedPayload = z.infer<typeof AuctionResumedPayloadSchema>;

export const TeamUpdatedPayloadSchema = z.object({
  version: z.number().int().nonnegative(),
  serverNow: z.string(),
  team: TeamProjectionSchema,
});
export type TeamUpdatedPayload = z.infer<typeof TeamUpdatedPayloadSchema>;

export const QueueUpdatedPayloadSchema = z.object({
  version: z.number().int().nonnegative(),
  serverNow: z.string(),
  queue: z.array(QueueItemProjectionSchema),
});
export type QueueUpdatedPayload = z.infer<typeof QueueUpdatedPayloadSchema>;

export const BidRejectedPayloadSchema = z.object({
  clientBidId: z.string(),
  code: RejectCodeSchema,
  message: z.string(),
  serverNow: z.string(),
});
export type BidRejectedPayload = z.infer<typeof BidRejectedPayloadSchema>;

export const YouOutbidPayloadSchema = z.object({
  lotId: z.string().uuid(),
  newAmount: z.number().int().positive(),
  leadingTeamName: z.string(),
  serverNow: z.string(),
});
export type YouOutbidPayload = z.infer<typeof YouOutbidPayloadSchema>;
