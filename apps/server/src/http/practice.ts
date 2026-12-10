import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { writeAuditLog } from "../audit/log.js";
import { buildLotQueue } from "../auction/queue.js";
import type { AppDb } from "../db/client.js";
import { bids, events, juniors, lots, ranks, sales, teams, users } from "../db/schema.js";
import { generateLoginCode, hashLoginCode } from "./auth-crypto.js";
import { requireRole } from "./auth-guard.js";

const ResetBodySchema = z.object({
  confirmName: z.string().min(1),
});

export function registerPracticeRoutes(app: FastifyInstance, db: AppDb): void {
  // Creates an isolated practice event (mode = "practice"); never mixes with live event_id
  app.post("/api/admin/practice/create", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:practiceCreate");
    if (!admin) return;

    const [practiceEvent] = await db
      .insert(events)
      .values({ name: "Practice Event", mode: "practice" })
      .returning();
    const pEventId = practiceEvent!.id;

    const [r1, r2] = await db
      .insert(ranks)
      .values([
        { eventId: pEventId, code: "P1", displayLabel: "Tier 1", baseValue: 20, increment: 5, sort: 1 },
        { eventId: pEventId, code: "P2", displayLabel: "Tier 2", baseValue: 10, increment: 5, sort: 2 },
      ])
      .returning();

    const adminCode = generateLoginCode();
    await db.insert(users).values({
      eventId: pEventId,
      role: "admin",
      name: "Practice Admin",
      codeHash: hashLoginCode(adminCode),
    });

    const seniorCodes: Array<{ name: string; code: string }> = [];
    for (let i = 1; i <= 3; i++) {
      const code = generateLoginCode();
      const [s] = await db
        .insert(users)
        .values({
          eventId: pEventId,
          role: "senior",
          name: `Practice Senior ${i}`,
          codeHash: hashLoginCode(code),
        })
        .returning();
      await db.insert(teams).values({
        eventId: pEventId,
        seniorId: s!.id,
        capacity: 2,
        budgetInitial: 100,
        budgetRemaining: 100,
      });
      seniorCodes.push({ name: s!.name, code });
    }

    for (let i = 1; i <= 6; i++) {
      const [j] = await db
        .insert(users)
        .values({
          eventId: pEventId,
          role: "junior",
          name: `Practice Junior ${i}`,
          skills: ["Practice"],
        })
        .returning();
      await db
        .insert(juniors)
        .values({ userId: j!.id, eventId: pEventId, rankId: i <= 3 ? r1!.id : r2!.id });
    }

    await buildLotQueue(db, pEventId, { mode: "SHUFFLED_WITHIN_RANK", seed: 101 });

    await writeAuditLog(db, {
      eventId: admin.eventId,
      actorId: admin.id,
      actorRole: admin.role,
      action: "admin:practice_created",
      payload: { practiceEventId: pEventId },
    });

    return reply.send({
      practiceEventId: pEventId,
      adminCode,
      seniorCodes,
    });
  });

  // Typed-confirmation event reset (R24)
  app.post("/api/admin/event/reset", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:eventReset");
    if (!admin) return;

    const parsed = ResetBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "CONFIRMATION_REQUIRED",
        message: "Type the exact event name to confirm reset.",
      });
    }

    const [event] = await db
      .select()
      .from(events)
      .where(eq(events.id, admin.eventId))
      .limit(1);

    if (!event || parsed.data.confirmName.trim() !== event.name.trim()) {
      return reply.code(400).send({
        code: "CONFIRMATION_MISMATCH",
        message: "Typed confirmation does not match the event name.",
      });
    }

    await db.transaction(async (tx) => {
      await tx.delete(sales).where(eq(sales.eventId, admin.eventId));
      await tx.delete(bids).where(eq(bids.eventId, admin.eventId));
      await tx.delete(lots).where(eq(lots.eventId, admin.eventId));

      const eventTeams = await tx
        .select()
        .from(teams)
        .where(eq(teams.eventId, admin.eventId));
      for (const t of eventTeams) {
        await tx
          .update(teams)
          .set({ budgetRemaining: t.budgetInitial })
          .where(eq(teams.id, t.id));
      }

      await tx
        .update(events)
        .set({ status: "NOT_STARTED", pauseReason: null, version: 0, bidSeq: 0 })
        .where(eq(events.id, admin.eventId));

      await writeAuditLog(tx as unknown as AppDb, {
        eventId: admin.eventId,
        actorId: admin.id,
        actorRole: admin.role,
        action: "admin:event_reset",
        payload: {},
      });
    });

    return reply.send({ ok: true });
  });
}
