import { EventSettingsSchema } from "@team-auction/shared";
import { and, asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { events, ranks } from "../db/schema.js";
import { requireRole } from "./auth-guard.js";

const RankInputSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(1).max(20),
  displayLabel: z.string().trim().min(1).max(60),
  baseValue: z.number().int().nonnegative(),
  increment: z.number().int().positive(),
  quickBids: z.array(z.number().int().positive()).min(1).max(5).default([5, 10, 20]),
  sort: z.number().int().nonnegative().default(0),
});

const UpsertRanksBodySchema = z.object({
  ranks: z.array(RankInputSchema).min(1),
});

export function registerSettingsRoutes(app: FastifyInstance, db: AppDb): void {
  // Public-safe rank listing: never exposes internal P1/P2 codes to non-admins
  app.get("/api/ranks", async (req, reply) => {
    const user = await requireRole(db, req, reply, ["admin", "senior", "junior"], "ranks:list");
    if (!user) return;

    const rows = await db
      .select({
        id: ranks.id,
        displayLabel: ranks.displayLabel,
        baseValue: ranks.baseValue,
        increment: ranks.increment,
        quickBids: ranks.quickBids,
        sort: ranks.sort,
      })
      .from(ranks)
      .where(eq(ranks.eventId, user.eventId))
      .orderBy(asc(ranks.sort));

    return reply.send({ ranks: rows });
  });

  app.get("/api/admin/ranks", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:ranksList");
    if (!admin) return;

    const rows = await db
      .select()
      .from(ranks)
      .where(eq(ranks.eventId, admin.eventId))
      .orderBy(asc(ranks.sort));

    return reply.send({ ranks: rows });
  });

  app.put("/api/admin/ranks", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:ranksUpsert");
    if (!admin) return;

    const parsed = UpsertRanksBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ code: "INVALID_INPUT", message: "Invalid ranks payload." });
    }

    const updated = await db.transaction(async (tx) => {
      const results = [];
      for (const r of parsed.data.ranks) {
        if (r.id) {
          const [row] = await tx
            .update(ranks)
            .set({
              code: r.code,
              displayLabel: r.displayLabel,
              baseValue: r.baseValue,
              increment: r.increment,
              quickBids: r.quickBids,
              sort: r.sort,
            })
            .where(and(eq(ranks.id, r.id), eq(ranks.eventId, admin.eventId)))
            .returning();
          if (row) results.push(row);
        } else {
          const [row] = await tx
            .insert(ranks)
            .values({
              eventId: admin.eventId,
              code: r.code,
              displayLabel: r.displayLabel,
              baseValue: r.baseValue,
              increment: r.increment,
              quickBids: r.quickBids,
              sort: r.sort,
            })
            .returning();
          if (row) results.push(row);
        }
      }

      await writeAuditLog(tx as unknown as AppDb, {
        eventId: admin.eventId,
        actorId: admin.id,
        actorRole: admin.role,
        action: "admin:ranks_updated",
        payload: { count: results.length },
      });

      return results;
    });

    return reply.send({ ranks: updated });
  });

  app.get("/api/admin/settings", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:settingsGet");
    if (!admin) return;

    const [event] = await db
      .select({ settings: events.settings })
      .from(events)
      .where(eq(events.id, admin.eventId))
      .limit(1);

    return reply.send({ settings: EventSettingsSchema.parse(event?.settings ?? {}) });
  });

  app.patch("/api/admin/settings", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:settingsUpdate");
    if (!admin) return;

    const patchParsed = EventSettingsSchema.partial().safeParse(req.body);
    if (!patchParsed.success) {
      return reply.code(400).send({ code: "INVALID_INPUT", message: "Invalid settings." });
    }

    const [event] = await db
      .select({ settings: events.settings })
      .from(events)
      .where(eq(events.id, admin.eventId))
      .limit(1);

    const merged = EventSettingsSchema.parse({
      ...(event?.settings ?? {}),
      ...patchParsed.data,
    });

    await db.update(events).set({ settings: merged }).where(eq(events.id, admin.eventId));

    await writeAuditLog(db, {
      eventId: admin.eventId,
      actorId: admin.id,
      actorRole: admin.role,
      action: "admin:settings_updated",
      payload: patchParsed.data as Record<string, unknown>,
    });

    return reply.send({ settings: merged });
  });
}
