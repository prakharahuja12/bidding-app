import { and, eq } from "drizzle-orm";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { events, lots } from "../db/schema.js";
import { finalizeLot, type FinalizeLotResult } from "./sales.js";
import { globalEventQueue, type EventSerialQueue } from "./serial-queue.js";

export interface TimerManagerOptions {
  nowMs?: () => number;
  queue?: EventSerialQueue;
  onFinalize?: (eventId: string, result: FinalizeLotResult) => void;
}

export class AuctionTimerManager {
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly nowMs: () => number;
  private readonly queue: EventSerialQueue;
  private readonly onFinalize?: (eventId: string, result: FinalizeLotResult) => void;

  constructor(options: TimerManagerOptions = {}) {
    this.nowMs = options.nowMs ?? (() => Date.now());
    this.queue = options.queue ?? globalEventQueue;
    if (options.onFinalize) {
      this.onFinalize = options.onFinalize;
    }
  }

  clearTimer(eventId: string): void {
    const existing = this.timers.get(eventId);
    if (existing) {
      clearTimeout(existing);
      this.timers.delete(eventId);
    }
  }

  clearAll(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }

  armLotTimer(db: AppDb, eventId: string, lotId: string, endsAtMs: number): void {
    this.clearTimer(eventId);
    const delayMs = Math.max(0, endsAtMs - this.nowMs());
    const handle = setTimeout(() => {
      this.timers.delete(eventId);
      void finalizeLot(db, eventId, lotId, {
        nowMs: this.nowMs(),
        queue: this.queue,
      }).then((result) => {
        if (result && this.onFinalize) {
          this.onFinalize(eventId, result);
        }
      });
    }, delayMs);
    this.timers.set(eventId, handle);
  }

  async pauseAuction(
    db: AppDb,
    eventId: string,
    actor: { id: string; role: string },
    reason: string,
  ): Promise<{ version: number; pausedRemainingMs: number | null }> {
    return this.queue.enqueue(eventId, async () => {
      this.clearTimer(eventId);
      const currentNow = this.nowMs();

      return db.transaction(async (tx) => {
        const [event] = await tx
          .select()
          .from(events)
          .where(eq(events.id, eventId))
          .for("update");
        if (!event) throw new Error(`Event ${eventId} not found`);

        const [liveLot] = await tx
          .select()
          .from(lots)
          .where(and(eq(lots.eventId, eventId), eq(lots.status, "BIDDING")))
          .limit(1)
          .for("update");

        let pausedRemainingMs: number | null = null;
        if (liveLot) {
          pausedRemainingMs = liveLot.endsAt
            ? Math.max(0, liveLot.endsAt.getTime() - currentNow)
            : 0;
          await tx
            .update(lots)
            .set({ status: "PAUSED", pausedRemainingMs })
            .where(eq(lots.id, liveLot.id));
        }

        const nextVersion = event.version + 1;
        await tx
          .update(events)
          .set({ pauseReason: reason, version: nextVersion })
          .where(eq(events.id, eventId));

        await writeAuditLog(tx as unknown as AppDb, {
          eventId,
          actorId: actor.id,
          actorRole: actor.role,
          action: "auction:paused",
          payload: { pausedRemainingMs },
          reason,
        });

        return { version: nextVersion, pausedRemainingMs };
      });
    });
  }

  async resumeAuction(
    db: AppDb,
    eventId: string,
    actor: { id: string; role: string },
  ): Promise<{ version: number; endsAt: string | null; lotId: string | null }> {
    const res = await this.queue.enqueue(eventId, async () => {
      const currentNow = this.nowMs();

      return db.transaction(async (tx) => {
        const [event] = await tx
          .select()
          .from(events)
          .where(eq(events.id, eventId))
          .for("update");
        if (!event) throw new Error(`Event ${eventId} not found`);

        const [pausedLot] = await tx
          .select()
          .from(lots)
          .where(and(eq(lots.eventId, eventId), eq(lots.status, "PAUSED")))
          .limit(1)
          .for("update");

        let newEndsAt: Date | null = null;
        let lotId: string | null = null;

        if (pausedLot) {
          const remainingMs = pausedLot.pausedRemainingMs ?? 0;
          newEndsAt = new Date(currentNow + remainingMs);
          lotId = pausedLot.id;
          await tx
            .update(lots)
            .set({ status: "BIDDING", endsAt: newEndsAt, pausedRemainingMs: null })
            .where(eq(lots.id, pausedLot.id));
        }

        const nextVersion = event.version + 1;
        await tx
          .update(events)
          .set({ pauseReason: null, version: nextVersion })
          .where(eq(events.id, eventId));

        await writeAuditLog(tx as unknown as AppDb, {
          eventId,
          actorId: actor.id,
          actorRole: actor.role,
          action: "auction:resumed",
          payload: { lotId, endsAt: newEndsAt?.toISOString() ?? null },
        });

        return {
          version: nextVersion,
          endsAt: newEndsAt?.toISOString() ?? null,
          endsAtMs: newEndsAt?.getTime() ?? null,
          lotId,
        };
      });
    });

    if (res.lotId && res.endsAtMs !== null) {
      this.armLotTimer(db, eventId, res.lotId, res.endsAtMs);
    }

    return { version: res.version, endsAt: res.endsAt, lotId: res.lotId };
  }

  async rehydrateOnBoot(
    db: AppDb,
    eventId: string,
  ): Promise<{ action: "finalized" | "armed" | "paused" | "idle"; lotId?: string }> {
    const currentNow = this.nowMs();

    const [biddingLot] = await db
      .select()
      .from(lots)
      .where(and(eq(lots.eventId, eventId), eq(lots.status, "BIDDING")))
      .limit(1);

    if (biddingLot) {
      const endsAtMs = biddingLot.endsAt ? biddingLot.endsAt.getTime() : currentNow;
      if (endsAtMs <= currentNow) {
        const result = await finalizeLot(db, eventId, biddingLot.id, {
          nowMs: currentNow,
          queue: this.queue,
        });
        if (result && this.onFinalize) {
          this.onFinalize(eventId, result);
        }
        return { action: "finalized", lotId: biddingLot.id };
      }
      this.armLotTimer(db, eventId, biddingLot.id, endsAtMs);
      return { action: "armed", lotId: biddingLot.id };
    }

    const [pausedLot] = await db
      .select()
      .from(lots)
      .where(and(eq(lots.eventId, eventId), eq(lots.status, "PAUSED")))
      .limit(1);

    if (pausedLot) {
      return { action: "paused", lotId: pausedLot.id };
    }

    return { action: "idle" };
  }
}
