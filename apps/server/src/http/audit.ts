import { desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { AppDb } from "../db/client.js";
import { auditLog } from "../db/schema.js";
import { toCsv } from "../exports/csv.js";
import { requireRole } from "./auth-guard.js";

export function registerAuditRoutes(app: FastifyInstance, db: AppDb): void {
  app.get("/api/admin/audit", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:auditList");
    if (!admin) return;

    const rows = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.eventId, admin.eventId))
      .orderBy(desc(auditLog.ts));

    return reply.send({
      entries: rows.map((r) => ({
        id: r.id,
        ts: r.ts.toISOString(),
        actorId: r.actorId,
        actorRole: r.actorRole,
        action: r.action,
        payload: r.payload,
        reason: r.reason,
      })),
    });
  });

  app.get("/api/admin/audit/export", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:auditExport");
    if (!admin) return;

    const rows = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.eventId, admin.eventId))
      .orderBy(desc(auditLog.ts));

    const csv = toCsv(
      ["Timestamp", "Actor Role", "Actor ID", "Action", "Reason", "Payload"],
      rows.map((r) => [
        r.ts.toISOString(),
        r.actorRole,
        r.actorId ?? "",
        r.action,
        r.reason ?? "",
        JSON.stringify(r.payload),
      ]),
    );

    reply.header("Content-Type", "text/csv; charset=utf-8");
    reply.header("Content-Disposition", 'attachment; filename="audit-log.csv"');
    return reply.send(csv);
  });
}
