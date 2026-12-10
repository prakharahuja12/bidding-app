import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { shareTokens } from "../db/schema.js";
import { buildResultsCsv, buildResultsPdf, computeEventResults } from "../exports/results.js";
import { requireRole } from "./auth-guard.js";

function hashShareToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function registerResultsRoutes(app: FastifyInstance, db: AppDb): void {
  app.get("/api/admin/results", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:results");
    if (!admin) return;
    const results = await computeEventResults(db, admin.eventId);
    return reply.send(results);
  });

  app.get("/api/admin/results/export.csv", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:resultsCsv");
    if (!admin) return;
    const results = await computeEventResults(db, admin.eventId);
    const csv = buildResultsCsv(results);
    reply.header("Content-Type", "text/csv; charset=utf-8");
    reply.header("Content-Disposition", 'attachment; filename="auction-results.csv"');
    return reply.send(csv);
  });

  app.get("/api/admin/results/export.pdf", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:resultsPdf");
    if (!admin) return;
    const results = await computeEventResults(db, admin.eventId);
    const pdfBuffer = await buildResultsPdf(results);
    reply.header("Content-Type", "application/pdf");
    reply.header("Content-Disposition", 'attachment; filename="auction-results.pdf"');
    return reply.send(pdfBuffer);
  });

  app.post("/api/admin/share", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:shareCreate");
    if (!admin) return;

    const token = randomBytes(24).toString("base64url");
    const tokenHash = hashShareToken(token);

    const [created] = await db
      .insert(shareTokens)
      .values({ eventId: admin.eventId, tokenHash })
      .returning();

    await writeAuditLog(db, {
      eventId: admin.eventId,
      actorId: admin.id,
      actorRole: admin.role,
      action: "admin:share_created",
      payload: { shareId: created!.id },
    });

    return reply.send({ id: created!.id, token });
  });

  app.post("/api/admin/share/revoke", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:shareRevoke");
    if (!admin) return;

    await db
      .update(shareTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(shareTokens.eventId, admin.eventId), isNull(shareTokens.revokedAt)));

    await writeAuditLog(db, {
      eventId: admin.eventId,
      actorId: admin.id,
      actorRole: admin.role,
      action: "admin:share_revoked",
      payload: {},
    });

    return reply.send({ ok: true });
  });

  // Unauthenticated public results endpoint: allow-list ONLY name, team, price
  app.get<{ Params: { token: string } }>("/api/public/results/:token", async (req, reply) => {
    reply.header("X-Robots-Tag", "noindex, nofollow");

    const tokenHash = hashShareToken(req.params.token);
    const [share] = await db
      .select()
      .from(shareTokens)
      .where(and(eq(shareTokens.tokenHash, tokenHash), isNull(shareTokens.revokedAt)))
      .limit(1);

    if (!share) {
      return reply.code(404).send({ code: "NOT_FOUND", message: "Results link not found or revoked." });
    }

    const full = await computeEventResults(db, share.eventId);
    return reply.send({
      eventName: full.eventName,
      teams: full.teams.map((t) => ({
        seniorName: t.seniorName,
        roster: t.roster.map((m) => ({
          name: m.name,
          price: m.price,
        })),
      })),
    });
  });
}
