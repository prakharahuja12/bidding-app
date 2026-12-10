import { computeBudgetBand, EventSettingsSchema } from "@team-auction/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { AppDb } from "../db/client.js";
import { events, juniors, ranks, teams } from "../db/schema.js";
import { requireRole } from "./auth-guard.js";

export function registerBudgetRoutes(app: FastifyInstance, db: AppDb): void {
  app.get("/api/admin/budget-check", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:budgetCheck");
    if (!admin) return;

    const [event] = await db
      .select({ settings: events.settings })
      .from(events)
      .where(eq(events.id, admin.eventId))
      .limit(1);

    const settings = EventSettingsSchema.parse(event?.settings ?? {});

    const teamRows = await db
      .select({ budgetInitial: teams.budgetInitial, capacity: teams.capacity })
      .from(teams)
      .where(eq(teams.eventId, admin.eventId));

    const juniorRows = await db
      .select({ baseValue: ranks.baseValue })
      .from(juniors)
      .innerJoin(ranks, eq(juniors.rankId, ranks.id))
      .where(eq(juniors.eventId, admin.eventId));

    const totalBudgets = teamRows.reduce((sum, t) => sum + t.budgetInitial, 0);
    const totalSlots = teamRows.reduce((sum, t) => sum + t.capacity, 0);
    const totalBaseValue = juniorRows.reduce((sum, j) => sum + j.baseValue, 0);

    const bandResult = computeBudgetBand({
      totalBudgets,
      totalBaseValue,
      totalSlots,
      healthyMin: settings.healthyBandMin,
      healthyMax: settings.healthyBandMax,
    });

    return reply.send({
      totalBudgets,
      totalBaseValue,
      totalSlots,
      juniorsCount: juniorRows.length,
      ...bandResult,
    });
  });
}
