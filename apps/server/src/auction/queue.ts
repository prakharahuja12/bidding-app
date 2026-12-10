import type { OrderMode } from "@team-auction/shared";
import { and, asc, eq } from "drizzle-orm";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { juniors, lots, ranks } from "../db/schema.js";

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  const copy = [...items];
  const rand = mulberry32(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export interface JuniorForQueue {
  juniorId: string;
  rankSort: number;
  baseValue: number;
}

export function orderJuniorsForQueue(
  items: JuniorForQueue[],
  mode: OrderMode,
  seed = 42,
): JuniorForQueue[] {
  if (mode === "RANDOM") {
    return shuffleWithSeed(items, seed);
  }

  const byRank = new Map<number, JuniorForQueue[]>();
  for (const item of items) {
    const list = byRank.get(item.rankSort) ?? [];
    list.push(item);
    byRank.set(item.rankSort, list);
  }

  const sortedRanks = [...byRank.keys()].sort((a, b) => a - b);
  const result: JuniorForQueue[] = [];
  for (const rankSort of sortedRanks) {
    const group = byRank.get(rankSort) ?? [];
    if (mode === "SHUFFLED_WITHIN_RANK") {
      result.push(...shuffleWithSeed(group, seed + rankSort));
    } else {
      result.push(...group);
    }
  }
  return result;
}

export async function buildLotQueue(
  db: AppDb,
  eventId: string,
  options: { mode: OrderMode; seed?: number; round?: number; baseMultiplier?: number },
): Promise<Array<{ id: string; juniorId: string; position: number; baseEffective: number }>> {
  const round = options.round ?? 1;
  const seed = options.seed ?? 42;
  const baseMultiplier = options.baseMultiplier ?? 1;

  const rows = await db
    .select({
      juniorId: juniors.userId,
      rankSort: ranks.sort,
      baseValue: ranks.baseValue,
    })
    .from(juniors)
    .innerJoin(ranks, eq(juniors.rankId, ranks.id))
    .where(eq(juniors.eventId, eventId))
    .orderBy(asc(ranks.sort), asc(juniors.userId));

  const ordered = orderJuniorsForQueue(rows, options.mode, seed);

  const inserted = await db.transaction(async (tx) => {
    const out = [];
    for (let i = 0; i < ordered.length; i++) {
      const item = ordered[i]!;
      const baseEffective = Math.max(1, Math.floor(item.baseValue * baseMultiplier));
      const [lot] = await tx
        .insert(lots)
        .values({
          eventId,
          juniorId: item.juniorId,
          round,
          position: i + 1,
          status: "QUEUED",
          baseEffective,
        })
        .returning();
      if (lot) {
        out.push({
          id: lot.id,
          juniorId: lot.juniorId,
          position: lot.position,
          baseEffective: lot.baseEffective,
        });
      }
    }
    return out;
  });

  return inserted;
}

export async function skipOrDeferLot(
  db: AppDb,
  eventId: string,
  lotId: string,
  defer: boolean,
  actor: { id: string; role: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    const existingLots = await tx
      .select()
      .from(lots)
      .where(eq(lots.eventId, eventId))
      .orderBy(asc(lots.position));

    const maxPos = existingLots.reduce((m, l) => Math.max(m, l.position), 0);

    await tx
      .update(lots)
      .set({
        status: defer ? "DEFERRED" : "SKIPPED",
        position: defer ? maxPos + 1 : undefined,
      })
      .where(and(eq(lots.id, lotId), eq(lots.eventId, eventId)));

    await writeAuditLog(tx as unknown as AppDb, {
      eventId,
      actorId: actor.id,
      actorRole: actor.role,
      action: defer ? "admin:lot_deferred" : "admin:lot_skipped",
      payload: { lotId },
    });
  });
}

export async function reorderQueuedLots(
  db: AppDb,
  eventId: string,
  lotIds: string[],
  actor: { id: string; role: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    for (let i = 0; i < lotIds.length; i++) {
      await tx
        .update(lots)
        .set({ position: i + 1 })
        .where(and(eq(lots.id, lotIds[i]!), eq(lots.eventId, eventId)));
    }
    await writeAuditLog(tx as unknown as AppDb, {
      eventId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "admin:queue_reordered",
      payload: { lotIds },
    });
  });
}
