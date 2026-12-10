import {
  EventSettingsSchema,
  isLockedToBase,
  maxBid,
  minNextBid,
  validateBid,
  type BidPlacePayload,
  type RejectCode,
} from "@team-auction/shared";
import { and, eq, isNull } from "drizzle-orm";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { bids, events, lots, ranks, sales, teams, users } from "../db/schema.js";
import { globalEventQueue, type EventSerialQueue } from "./serial-queue.js";

export interface PlaceBidResult {
  duplicate: boolean;
  accepted: boolean;
  clientBidId: string;
  lotId: string;
  seq: number;
  version: number;
  amount: number;
  reasonCode?: RejectCode | undefined;
  message?: string | undefined;
  leadingTeamId?: string | undefined;
  leadingTeamName?: string | undefined;
  previousLeadingSeniorId?: string | null | undefined;
  timerExtended?: boolean | undefined;
  newEndsAt?: string | undefined;
  extensionsUsed?: number | undefined;
  bidderBudget?: {
    budgetRemaining: number;
    maxBid: number;
    slotsLeft: number;
    lockedToBase: boolean;
  } | undefined;
}

export async function placeBid(
  db: AppDb,
  eventId: string,
  seniorId: string,
  payload: BidPlacePayload,
  options?: {
    nowMs?: number | undefined;
    queue?: EventSerialQueue | undefined;
  },
): Promise<PlaceBidResult> {
  const queue = options?.queue ?? globalEventQueue;
  return queue.enqueue(eventId, async () => {
    const nowMs = options?.nowMs ?? Date.now();

    return db.transaction(async (tx) => {
      // 1. Idempotency check
      const [existing] = await tx
        .select()
        .from(bids)
        .where(
          and(
            eq(bids.eventId, eventId),
            eq(bids.seniorId, seniorId),
            eq(bids.clientBidId, payload.clientBidId),
          ),
        )
        .limit(1);

      if (existing) {
        return {
          duplicate: true,
          accepted: existing.status === "ACCEPTED",
          clientBidId: payload.clientBidId,
          lotId: existing.lotId,
          seq: existing.seq,
          version: 0,
          amount: existing.amount,
          reasonCode: (existing.reasonCode as RejectCode | null) ?? undefined,
          message: existing.status === "ACCEPTED" ? "Bid already recorded." : "Duplicate rejected bid.",
        };
      }

      // 2. Lock event, live/target lot, and bidder team in fixed order
      const [event] = await tx
        .select()
        .from(events)
        .where(eq(events.id, eventId))
        .for("update");

      if (!event) {
        throw new Error(`Event ${eventId} not found`);
      }

      const settings = EventSettingsSchema.parse(event.settings ?? {});

      const [targetLot] = await tx
        .select()
        .from(lots)
        .where(and(eq(lots.id, payload.lotId), eq(lots.eventId, eventId)))
        .for("update");

      // Also locate the current live lot if different
      const [liveLot] = await tx
        .select()
        .from(lots)
        .where(and(eq(lots.eventId, eventId), eq(lots.status, "BIDDING")))
        .limit(1);

      const [team] = await tx
        .select()
        .from(teams)
        .where(and(eq(teams.eventId, eventId), eq(teams.seniorId, seniorId)))
        .for("update");

      const [seniorUser] = await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, seniorId))
        .limit(1);

      if (!team || !seniorUser) {
        return {
          duplicate: false,
          accepted: false,
          clientBidId: payload.clientBidId,
          lotId: payload.lotId,
          seq: event.bidSeq,
          version: event.version,
          amount: payload.amount,
          reasonCode: "FORBIDDEN",
          message: "No team assigned to this bidder.",
        };
      }

      const activeSales = await tx
        .select({ id: sales.id })
        .from(sales)
        .where(and(eq(sales.teamId, team.id), isNull(sales.voidedAt)));

      const rosterCount = activeSales.length;

      const eventRanks = await tx
        .select()
        .from(ranks)
        .where(eq(ranks.eventId, eventId));

      const rawLowestBase = eventRanks.reduce(
        (m, r) => Math.min(m, r.baseValue),
        eventRanks[0]?.baseValue ?? 0,
      );
      const lotRound = targetLot?.round ?? 1;
      const lowestBase =
        lotRound >= 2 && settings.unsoldPolicy === "SECOND_ROUND_HALF"
          ? Math.max(1, Math.floor(rawLowestBase * 0.5))
          : rawLowestBase;

      // Get junior's rank increment
      let rankIncrement = 5;
      let currentBid: number | null = null;
      let leadingTeamId: string | null = null;
      let previousLeadingSeniorId: string | null = null;

      if (targetLot) {
        const [rankRow] = await tx
          .select({ increment: ranks.increment })
          .from(ranks)
          .innerJoin(
            // join via lots.juniorId -> juniors.userId -> ranks.id
            (await import("../db/schema.js")).juniors,
            eq(ranks.id, (await import("../db/schema.js")).juniors.rankId),
          )
          .where(eq((await import("../db/schema.js")).juniors.userId, targetLot.juniorId))
          .limit(1);
        if (rankRow) {
          rankIncrement = rankRow.increment;
        }

        if (targetLot.leadingBidId) {
          const [leadBid] = await tx
            .select({ amount: bids.amount, seniorId: bids.seniorId })
            .from(bids)
            .where(eq(bids.id, targetLot.leadingBidId))
            .limit(1);

          if (leadBid) {
            currentBid = leadBid.amount;
            previousLeadingSeniorId = leadBid.seniorId;
            const [leadTeam] = await tx
              .select({ id: teams.id })
              .from(teams)
              .where(and(eq(teams.eventId, eventId), eq(teams.seniorId, leadBid.seniorId)))
              .limit(1);
            leadingTeamId = leadTeam?.id ?? null;
          }
        }
      }

      const effectiveLiveLotId = liveLot?.id ?? (targetLot?.status === "PAUSED" ? targetLot.id : null);

      const validation = validateBid({
        auctionState: event.status,
        lotStatus: targetLot?.status ?? "QUEUED",
        liveLotId: effectiveLiveLotId,
        lotId: payload.lotId,
        nowMs,
        endsAtMs: targetLot?.endsAt ? targetLot.endsAt.getTime() : null,
        bidderTeamId: team.id,
        leadingTeamId,
        teamCapacity: team.capacity,
        rosterCount,
        budgetRemaining: team.budgetRemaining,
        lowestBase,
        baseEffective: targetLot?.baseEffective ?? lowestBase,
        currentBid,
        rankIncrement,
        amount: payload.amount,
      });

      const nextSeq = event.bidSeq + 1;
      const nextVersion = validation.ok ? event.version + 1 : event.version;

      await tx
        .update(events)
        .set({ bidSeq: nextSeq, version: nextVersion })
        .where(eq(events.id, eventId));

      if (!validation.ok) {
        if (targetLot) {
          await tx.insert(bids).values({
            eventId,
            lotId: targetLot.id,
            seniorId,
            amount: payload.amount,
            seq: nextSeq,
            serverTs: new Date(nowMs),
            clientBidId: payload.clientBidId,
            status: "REJECTED",
            reasonCode: validation.code,
          });
        }

        await writeAuditLog(tx as unknown as AppDb, {
          eventId,
          actorId: seniorId,
          actorRole: "senior",
          action: "bid:rejected",
          payload: {
            lotId: payload.lotId,
            amount: payload.amount,
            code: validation.code,
            seq: nextSeq,
          },
        });

        return {
          duplicate: false,
          accepted: false,
          clientBidId: payload.clientBidId,
          lotId: payload.lotId,
          seq: nextSeq,
          version: nextVersion,
          amount: payload.amount,
          reasonCode: validation.code,
          message: validation.message,
        };
      }

      // Accepted bid
      const [insertedBid] = await tx
        .insert(bids)
        .values({
          eventId,
          lotId: targetLot!.id,
          seniorId,
          amount: payload.amount,
          seq: nextSeq,
          serverTs: new Date(nowMs),
          clientBidId: payload.clientBidId,
          status: "ACCEPTED",
        })
        .returning();

      let timerExtended = false;
      let newEndsAt = targetLot!.endsAt;
      let extensionsUsed = targetLot!.extensionsUsed;

      if (
        newEndsAt &&
        settings.antiSnipeWindowSeconds > 0 &&
        settings.antiSnipeExtendSeconds > 0 &&
        newEndsAt.getTime() - nowMs <= settings.antiSnipeWindowSeconds * 1000 &&
        extensionsUsed < settings.antiSnipeMaxExtensions
      ) {
        newEndsAt = new Date(newEndsAt.getTime() + settings.antiSnipeExtendSeconds * 1000);
        extensionsUsed += 1;
        timerExtended = true;
      }

      await tx
        .update(lots)
        .set({
          leadingBidId: insertedBid!.id,
          endsAt: newEndsAt,
          extensionsUsed,
        })
        .where(eq(lots.id, targetLot!.id));

      await writeAuditLog(tx as unknown as AppDb, {
        eventId,
        actorId: seniorId,
        actorRole: "senior",
        action: "bid:accepted",
        payload: {
          lotId: targetLot!.id,
          amount: payload.amount,
          seq: nextSeq,
          timerExtended,
          extensionsUsed,
        },
      });

      const bidderMax = maxBid({
        budgetRemaining: team.budgetRemaining,
        teamCapacity: team.capacity,
        rosterCount,
        lowestBase,
      });
      const nextMin = minNextBid({
        baseEffective: targetLot!.baseEffective,
        currentBid: payload.amount,
        rankIncrement,
      });

      return {
        duplicate: false,
        accepted: true,
        clientBidId: payload.clientBidId,
        lotId: targetLot!.id,
        seq: nextSeq,
        version: nextVersion,
        amount: payload.amount,
        leadingTeamId: team.id,
        leadingTeamName: seniorUser.name,
        previousLeadingSeniorId,
        timerExtended,
        newEndsAt: newEndsAt?.toISOString(),
        extensionsUsed,
        bidderBudget: {
          budgetRemaining: team.budgetRemaining,
          maxBid: bidderMax,
          slotsLeft: team.capacity - rosterCount,
          lockedToBase: isLockedToBase({
            budgetRemaining: team.budgetRemaining,
            teamCapacity: team.capacity,
            rosterCount,
            lowestBase,
            minNextBid: nextMin,
            rankIncrement,
          }),
        },
      };
    });
  });
}
