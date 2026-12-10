import type { Role } from "@team-auction/shared";
import { and, eq, isNull } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { users } from "../db/schema.js";
import { verifySessionToken, type SessionPayload } from "./auth-crypto.js";

export interface AuthenticatedUser {
  id: string;
  eventId: string;
  role: Role;
  name: string;
}

export function extractSessionToken(req: FastifyRequest): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === "ta_session") {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

export async function resolveSessionUser(
  db: AppDb,
  token: string | null,
): Promise<{ user: AuthenticatedUser; payload: SessionPayload } | null> {
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const [row] = await db
    .select({
      id: users.id,
      eventId: users.eventId,
      role: users.role,
      name: users.name,
      codeHash: users.codeHash,
    })
    .from(users)
    .where(
      and(
        eq(users.id, payload.userId),
        eq(users.eventId, payload.eventId),
        isNull(users.codeRevokedAt),
      ),
    )
    .limit(1);

  if (!row || !row.codeHash) return null;
  if (row.codeHash.slice(0, 12) !== payload.codeVersion) return null;

  return {
    user: { id: row.id, eventId: row.eventId, role: row.role, name: row.name },
    payload,
  };
}

export async function requireRole(
  db: AppDb,
  req: FastifyRequest,
  reply: FastifyReply,
  allowedRoles: Role[],
  actionName: string,
): Promise<AuthenticatedUser | null> {
  const token = extractSessionToken(req);
  const resolved = await resolveSessionUser(db, token);
  if (!resolved) {
    void reply.code(401).send({ code: "UNAUTHORIZED", message: "Authentication required." });
    return null;
  }

  if (!allowedRoles.includes(resolved.user.role)) {
    await writeAuditLog(db, {
      eventId: resolved.user.eventId,
      actorId: resolved.user.id,
      actorRole: resolved.user.role,
      action: "http:forbidden",
      payload: { path: req.url, actionName },
    });
    void reply.code(403).send({
      code: "FORBIDDEN",
      message: "You do not have permission for this action.",
    });
    return null;
  }

  return resolved.user;
}
