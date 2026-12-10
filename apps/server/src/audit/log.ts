import type { AppDb } from "../db/client.js";
import { auditLog } from "../db/schema.js";

export interface AuditEntryInput {
  eventId: string;
  actorId?: string | null;
  actorRole: string;
  action: string;
  payload?: Record<string, unknown>;
  reason?: string | null;
}

export async function writeAuditLog(db: AppDb, entry: AuditEntryInput): Promise<void> {
  await db.insert(auditLog).values({
    eventId: entry.eventId,
    actorId: entry.actorId ?? null,
    actorRole: entry.actorRole,
    action: entry.action,
    payload: entry.payload ?? {},
    reason: entry.reason ?? null,
  });
}
