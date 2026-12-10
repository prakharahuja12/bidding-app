import { sql } from "drizzle-orm";
import {
  check,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { DEFAULT_EVENT_SETTINGS, type EventSettings } from "@team-auction/shared";

export const events = pgTable("events", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  mode: text("mode", { enum: ["live", "practice"] })
    .notNull()
    .default("live"),
  status: text("status", {
    enum: ["NOT_STARTED", "PLAYER_LIVE", "BETWEEN_LOTS", "COMPLETED"],
  })
    .notNull()
    .default("NOT_STARTED"),
  pauseReason: text("pause_reason"),
  version: integer("version").notNull().default(0),
  bidSeq: integer("bid_seq").notNull().default(0),
  settings: jsonb("settings").$type<EventSettings>().notNull().default(DEFAULT_EVENT_SETTINGS),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const ranks = pgTable("ranks", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  code: text("code").notNull(),
  displayLabel: text("display_label").notNull(),
  baseValue: integer("base_value").notNull(),
  increment: integer("increment").notNull(),
  quickBids: integer("quick_bids").array().notNull().default([5, 10, 20]),
  sort: integer("sort").notNull().default(0),
});

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  role: text("role", { enum: ["admin", "senior", "junior"] }).notNull(),
  name: text("name").notNull(),
  email: text("email"),
  codeHash: text("code_hash"),
  codeRevokedAt: timestamp("code_revoked_at", { withTimezone: true }),
  branch: text("branch"),
  bio: text("bio"),
  skills: text("skills").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const teams = pgTable(
  "teams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    seniorId: uuid("senior_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    capacity: integer("capacity").notNull(),
    budgetInitial: integer("budget_initial").notNull(),
    budgetRemaining: integer("budget_remaining").notNull(),
  },
  (table) => [
    uniqueIndex("teams_event_senior_uidx").on(table.eventId, table.seniorId),
    check("teams_budget_non_negative", sql`${table.budgetRemaining} >= 0`),
    check("teams_capacity_positive", sql`${table.capacity} > 0`),
  ],
);

export const juniors = pgTable("juniors", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  eventId: uuid("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  rankId: uuid("rank_id")
    .notNull()
    .references(() => ranks.id, { onDelete: "restrict" }),
});

export const lots = pgTable("lots", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  juniorId: uuid("junior_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  round: integer("round").notNull().default(1),
  position: integer("position").notNull(),
  status: text("status", {
    enum: ["QUEUED", "BIDDING", "PAUSED", "SOLD", "UNSOLD", "SKIPPED", "DEFERRED"],
  })
    .notNull()
    .default("QUEUED"),
  baseEffective: integer("base_effective").notNull(),
  openedAt: timestamp("opened_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  pausedRemainingMs: integer("paused_remaining_ms"),
  extensionsUsed: integer("extensions_used").notNull().default(0),
  leadingBidId: uuid("leading_bid_id"),
});

export const bids = pgTable(
  "bids",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    lotId: uuid("lot_id")
      .notNull()
      .references(() => lots.id, { onDelete: "cascade" }),
    seniorId: uuid("senior_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(),
    seq: integer("seq").notNull(),
    serverTs: timestamp("server_ts", { withTimezone: true }).defaultNow().notNull(),
    clientBidId: text("client_bid_id").notNull(),
    status: text("status", { enum: ["ACCEPTED", "REJECTED"] }).notNull(),
    reasonCode: text("reason_code"),
  },
  (table) => [
    uniqueIndex("bids_idempotency_uidx").on(table.eventId, table.seniorId, table.clientBidId),
  ],
);

export const sales = pgTable(
  "sales",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    lotId: uuid("lot_id")
      .notNull()
      .references(() => lots.id, { onDelete: "cascade" }),
    juniorId: uuid("junior_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    price: integer("price").notNull(),
    soldAt: timestamp("sold_at", { withTimezone: true }).defaultNow().notNull(),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidReason: text("void_reason"),
  },
  (table) => [
    uniqueIndex("sales_active_junior_uidx")
      .on(table.juniorId)
      .where(sql`${table.voidedAt} IS NULL`),
  ],
);

export const auditLog = pgTable("audit_log", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  ts: timestamp("ts", { withTimezone: true }).defaultNow().notNull(),
  actorId: uuid("actor_id"),
  actorRole: text("actor_role").notNull(),
  action: text("action").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
  reason: text("reason"),
});

export const shareTokens = pgTable("share_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
