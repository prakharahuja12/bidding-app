import type { AuctionState, LotStatus } from "@team-auction/shared";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";

const AUCTION_TRANSITIONS: Record<AuctionState, ReadonlyArray<AuctionState>> = {
  NOT_STARTED: ["PLAYER_LIVE", "BETWEEN_LOTS", "COMPLETED"],
  BETWEEN_LOTS: ["PLAYER_LIVE", "COMPLETED"],
  PLAYER_LIVE: ["BETWEEN_LOTS", "COMPLETED"],
  COMPLETED: [],
};

const LOT_TRANSITIONS: Record<LotStatus, ReadonlyArray<LotStatus>> = {
  QUEUED: ["BIDDING", "SKIPPED", "DEFERRED"],
  BIDDING: ["PAUSED", "SOLD", "UNSOLD"],
  PAUSED: ["BIDDING", "SOLD", "UNSOLD"],
  DEFERRED: ["BIDDING", "QUEUED", "SKIPPED"],
  SKIPPED: ["QUEUED"],
  SOLD: ["QUEUED"], // Only via undoLastSale
  UNSOLD: ["QUEUED"], // Only via second round
};

export class IllegalTransitionError extends Error {
  constructor(
    public readonly kind: "auction" | "lot",
    public readonly from: string,
    public readonly to: string,
  ) {
    super(`Illegal ${kind} transition: ${from} -> ${to}`);
    this.name = "IllegalTransitionError";
  }
}

export function canTransitionAuction(from: AuctionState, to: AuctionState): boolean {
  return AUCTION_TRANSITIONS[from].includes(to);
}

export function canTransitionLot(from: LotStatus, to: LotStatus): boolean {
  return LOT_TRANSITIONS[from].includes(to);
}

export async function assertAuctionTransition(
  db: AppDb,
  eventId: string,
  from: AuctionState,
  to: AuctionState,
  actor?: { id: string | null; role: string },
): Promise<void> {
  if (!canTransitionAuction(from, to)) {
    await writeAuditLog(db, {
      eventId,
      actorId: actor?.id ?? null,
      actorRole: actor?.role ?? "system",
      action: "auction:illegal_transition",
      payload: { kind: "auction", from, to },
    });
    throw new IllegalTransitionError("auction", from, to);
  }
}

export async function assertLotTransition(
  db: AppDb,
  eventId: string,
  from: LotStatus,
  to: LotStatus,
  actor?: { id: string | null; role: string },
): Promise<void> {
  if (!canTransitionLot(from, to)) {
    await writeAuditLog(db, {
      eventId,
      actorId: actor?.id ?? null,
      actorRole: actor?.role ?? "system",
      action: "auction:illegal_transition",
      payload: { kind: "lot", from, to },
    });
    throw new IllegalTransitionError("lot", from, to);
  }
}
