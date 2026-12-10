import { checkFeasibility } from "@team-auction/shared";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { juniors, teams, users } from "../db/schema.js";
import { requireRole } from "./auth-guard.js";

const SetCapacitiesBodySchema = z.object({
  capacities: z
    .array(
      z.object({
        teamId: z.string().uuid(),
        capacity: z.number().int().positive(),
      }),
    )
    .min(1),
});

const SetTeamBudgetBodySchema = z.object({
  budget: z.number().int().nonnegative(),
});

export function registerTeamRoutes(app: FastifyInstance, db: AppDb): void {
  app.get("/api/admin/teams", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:teamsList");
    if (!admin) return;

    const rows = await db
      .select({
        id: teams.id,
        seniorId: teams.seniorId,
        seniorName: users.name,
        capacity: teams.capacity,
        budgetInitial: teams.budgetInitial,
        budgetRemaining: teams.budgetRemaining,
      })
      .from(teams)
      .innerJoin(users, eq(teams.seniorId, users.id))
      .where(eq(teams.eventId, admin.eventId));

    return reply.send({ teams: rows });
  });

  app.get<{ Querystring: { teamSize?: string } }>(
    "/api/admin/teams/feasibility",
    async (req, reply) => {
      const admin = await requireRole(db, req, reply, ["admin"], "admin:teamsFeasibility");
      if (!admin) return;

      const juniorRows = await db
        .select({ userId: juniors.userId })
        .from(juniors)
        .where(eq(juniors.eventId, admin.eventId));

      const teamRows = await db
        .select({ id: teams.id })
        .from(teams)
        .where(eq(teams.eventId, admin.eventId));

      const fixedTeamSize =
        req.query.teamSize !== undefined ? Number(req.query.teamSize) : undefined;
      const result = checkFeasibility(
        juniorRows.length,
        teamRows.length,
        fixedTeamSize !== undefined && Number.isInteger(fixedTeamSize) && fixedTeamSize > 0
          ? fixedTeamSize
          : undefined,
      );

      return reply.send({
        juniorsCount: juniorRows.length,
        teamsCount: teamRows.length,
        ...result,
      });
    },
  );

  app.put("/api/admin/teams/capacities", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:teamsCapacities");
    if (!admin) return;

    const parsed = SetCapacitiesBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ code: "INVALID_INPUT", message: "Invalid capacities." });
    }

    await db.transaction(async (tx) => {
      for (const item of parsed.data.capacities) {
        await tx
          .update(teams)
          .set({ capacity: item.capacity })
          .where(and(eq(teams.id, item.teamId), eq(teams.eventId, admin.eventId)));
      }

      await writeAuditLog(tx as unknown as AppDb, {
        eventId: admin.eventId,
        actorId: admin.id,
        actorRole: admin.role,
        action: "admin:teams_capacities_updated",
        payload: { count: parsed.data.capacities.length },
      });
    });

    return reply.send({ ok: true });
  });

  app.patch<{ Params: { teamId: string } }>(
    "/api/admin/teams/:teamId/budget",
    async (req, reply) => {
      const admin = await requireRole(db, req, reply, ["admin"], "admin:teamBudgetUpdate");
      if (!admin) return;

      const teamIdParsed = z.string().uuid().safeParse(req.params.teamId);
      const bodyParsed = SetTeamBudgetBodySchema.safeParse(req.body);
      if (!teamIdParsed.success || !bodyParsed.success) {
        return reply.code(400).send({ code: "INVALID_INPUT", message: "Invalid budget input." });
      }

      const [updated] = await db
        .update(teams)
        .set({
          budgetInitial: bodyParsed.data.budget,
          budgetRemaining: bodyParsed.data.budget,
        })
        .where(and(eq(teams.id, teamIdParsed.data), eq(teams.eventId, admin.eventId)))
        .returning();

      if (!updated) {
        return reply.code(404).send({ code: "NOT_FOUND", message: "Team not found." });
      }

      await writeAuditLog(db, {
        eventId: admin.eventId,
        actorId: admin.id,
        actorRole: admin.role,
        action: "admin:team_budget_updated",
        payload: { teamId: updated.id, budget: bodyParsed.data.budget },
      });

      return reply.send({ team: updated });
    },
  );
}
