import { EventSettingsSchema } from "@team-auction/shared";
import { and, asc, eq, isNull } from "drizzle-orm";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { events, juniors, lots, ranks, sales, teams } from "../db/schema.js";
import { globalEventQueue, type EventSerialQueue } from "./serial-queue.js";

export interface UnsoldResult {
  policy: string;
  requeuedCount: number;
  assignedCount: number;
  remainingJuniorIds: string[];
}

export async function processUnsoldPool(
  db: AppDb,
  eventId: string,
  actor: { id: string; role: string },
  queue: EventSerialQueue = globalEventQueue,
): Promise<UnsoldResult> {
  return queue.enqueue(eventId, async () => {
    return db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(events)
        .where(eq(events.id, eventId))
        .for("update");
      if (!event) throw new Error(`Event ${eventId} not found`);

      const settings = EventSettingsSchema.parse(event.settings ?? {});

      // Find all juniors without an active sale
      const activeSales = await tx
        .select({ juniorId: sales.juniorId, teamId: sales.teamId })
        .from(sales)
        .where(and(eq(sales.eventId, eventId), isNull(sales.voidedAt)));
      const soldSet = new Set(activeSales.map((s) => s.juniorId));

      const unsoldLots = await tx
        .select()
        .from(lots)
        .where(and(eq(lots.eventId, eventId), eq(lots.status, "UNSOLD")))
        .orderBy(asc(lots.position));

      const unsoldJuniorIds = [...new Set(unsoldLots.map((l) => l.juniorId))].filter(
        (id) => !soldSet.has(id),
      );

      if (unsoldJuniorIds.length === 0) {
        return {
          policy: settings.unsoldPolicy,
          requeuedCount: 0,
          assignedCount: 0,
          remainingJuniorIds: [],
        };
      }

      if (settings.unsoldPolicy === "SECOND_ROUND_HALF") {
        // Check if round 2 lots already exist for these juniors; if so, fall back to manual
        const existingRound2 = await tx
          .select({ juniorId: lots.juniorId })
          .from(lots)
          .where(and(eq(lots.eventId, eventId), eq(lots.round, 2)));
        const round2Set = new Set(existingRound2.map((l) => l.juniorId));
        const toRequeue = unsoldJuniorIds.filter((id) => !round2Set.has(id));

        if (toRequeue.length === 0) {
          return {
            policy: "MANUAL_ASSIGN",
            requeuedCount: 0,
            assignedCount: 0,
            remainingJuniorIds: unsoldJuniorIds,
          };
        }

        const juniorRanks = await tx
          .select({ userId: juniors.userId, baseValue: ranks.baseValue })
          .from(juniors)
          .innerJoin(ranks, eq(juniors.rankId, ranks.id))
          .where(eq(juniors.eventId, eventId));
        const baseMap = new Map(juniorRanks.map((j) => [j.userId, j.baseValue]));

        const allLots = await tx
          .select({ position: lots.position })
          .from(lots)
          .where(eq(lots.eventId, eventId));
        let pos = allLots.reduce((m, l) => Math.max(m, l.position), 0);

        for (const juniorId of toRequeue) {
          pos += 1;
          const base = baseMap.get(juniorId) ?? 10;
          await tx.insert(lots).values({
            eventId,
            juniorId,
            round: 2,
            position: pos,
            status: "QUEUED",
            baseEffective: Math.max(1, Math.floor(base * 0.5)),
          });
        }

        await writeAuditLog(tx as unknown as AppDb, {
          eventId,
          actorId: actor.id,
          actorRole: actor.role,
          action: "admin:unsold_second_round",
          payload: { count: toRequeue.length },
        });

        return {
          policy: "SECOND_ROUND_HALF",
          requeuedCount: toRequeue.length,
          assignedCount: 0,
          remainingJuniorIds: [],
        };
      }

      if (settings.unsoldPolicy === "RANDOM_DRAW") {
        const eventTeams = await tx
          .select()
          .from(teams)
          .where(eq(teams.eventId, eventId));

        const countByTeam = new Map<string, number>();
        for (const s of activeSales) {
          countByTeam.set(s.teamId, (countByTeam.get(s.teamId) ?? 0) + 1);
        }

        let assignedCount = 0;
        const remaining: string[] = [];

        for (const juniorId of unsoldJuniorIds) {
          const openTeam = eventTeams.find((t) => (countByTeam.get(t.id) ?? 0) < t.capacity);
          if (!openTeam) {
            remaining.push(juniorId);
            continue;
          }
          const lot = unsoldLots.find((l) => l.juniorId === juniorId)!;
          await tx.update(lots).set({ status: "SOLD" }).where(eq(lots.id, lot.id));
          await tx.insert(sales).values({
            eventId,
            lotId: lot.id,
            juniorId,
            teamId: openTeam.id,
            price: 0,
          });
          countByTeam.set(openTeam.id, (countByTeam.get(openTeam.id) ?? 0) + 1);
          assignedCount += 1;
        }

        await writeAuditLog(tx as unknown as AppDb, {
          eventId,
          actorId: actor.id,
          actorRole: actor.role,
          action: "admin:unsold_random_draw",
          payload: { assignedCount, remainingCount: remaining.length },
        });

        return {
          policy: "RANDOM_DRAW",
          requeuedCount: 0,
          assignedCount,
          remainingJuniorIds: remaining,
        };
      }

      return {
        policy: "MANUAL_ASSIGN",
        requeuedCount: 0,
        assignedCount: 0,
        remainingJuniorIds: unsoldJuniorIds,
      };
    });
  });
}
