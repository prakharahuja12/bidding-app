import { timingSafeEqual } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Server as SocketIOServer } from "socket.io";
import { z } from "zod";
import { writeAuditLog } from "../audit/log.js";
import { ensureBootstrapAdmin } from "../db/bootstrap.js";
import type { AppDb } from "../db/client.js";
import { users } from "../db/schema.js";
import { toCsv } from "../exports/csv.js";
import { disconnectUserSockets } from "../socket/guard.js";
import {
  generateLoginCode,
  hashLoginCode,
  signSessionToken,
} from "./auth-crypto.js";
import { requireRole } from "./auth-guard.js";
import { SlidingWindowRateLimiter } from "./rate-limit.js";

const LoginBodySchema = z.object({
  code: z.string().trim().min(4).max(32),
  eventId: z.string().uuid().optional(),
});

const GenerateCodesBodySchema = z.object({
  userIds: z.array(z.string().uuid()).optional(),
  onlyMissing: z.boolean().default(true),
  format: z.enum(["json", "csv"]).default("json"),
});

export function registerAuthRoutes(
  app: FastifyInstance,
  db: AppDb,
  io?: SocketIOServer,
  loginLimiter = new SlidingWindowRateLimiter(10, 60_000),
): void {
  app.post("/api/auth/login", async (req, reply) => {
    const ipKey = req.ip ?? "unknown";
    if (!loginLimiter.consume(ipKey)) {
      return reply.code(429).send({
        code: "RATE_LIMITED",
        message: "Too many login attempts. Please wait a minute and try again.",
      });
    }

    const parsed = LoginBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "INVALID_INPUT",
        message: "Please enter a valid login code.",
      });
    }

    const codeHash = hashLoginCode(parsed.data.code);
    const conditions = [eq(users.codeHash, codeHash), isNull(users.codeRevokedAt)];
    if (parsed.data.eventId) {
      conditions.push(eq(users.eventId, parsed.data.eventId));
    }

    let [user] = await db
      .select({
        id: users.id,
        eventId: users.eventId,
        role: users.role,
        name: users.name,
        codeHash: users.codeHash,
      })
      .from(users)
      .where(and(...conditions))
      .limit(1);

    if (!user) {
      const bootstrapCode = process.env["ADMIN_BOOTSTRAP_CODE"]?.trim();
      if (bootstrapCode && bootstrapCode.length >= 4) {
        const expectedBuf = Buffer.from(bootstrapCode.toUpperCase(), "utf8");
        const providedBuf = Buffer.from(parsed.data.code.trim().toUpperCase(), "utf8");
        if (
          expectedBuf.length === providedBuf.length &&
          timingSafeEqual(expectedBuf, providedBuf)
        ) {
          await ensureBootstrapAdmin(db);
          [user] = await db
            .select({
              id: users.id,
              eventId: users.eventId,
              role: users.role,
              name: users.name,
              codeHash: users.codeHash,
            })
            .from(users)
            .where(and(...conditions))
            .limit(1);
        }
      }
    }

    if (!user || !user.codeHash) {
      return reply.code(401).send({
        code: "INVALID_CODE",
        message: "Invalid or revoked login code.",
      });
    }

    const token = signSessionToken({
      userId: user.id,
      eventId: user.eventId,
      role: user.role,
      codeVersion: user.codeHash.slice(0, 12),
      iat: Date.now(),
    });

    await writeAuditLog(db, {
      eventId: user.eventId,
      actorId: user.id,
      actorRole: user.role,
      action: "auth:login",
      payload: {},
    });

    const isProd = process.env["NODE_ENV"] === "production";
    reply.header(
      "Set-Cookie",
      isProd
        ? `ta_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=None; Secure`
        : `ta_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax`,
    );

    return reply.send({
      token,
      user: {
        id: user.id,
        eventId: user.eventId,
        role: user.role,
        name: user.name,
      },
    });
  });

  app.post("/api/auth/logout", async (_req, reply) => {
    reply.header("Set-Cookie", "ta_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax");
    return reply.send({ ok: true });
  });

  app.get("/api/auth/me", async (req, reply) => {
    const user = await requireRole(db, req, reply, ["admin", "senior", "junior"], "auth:me");
    if (!user) return;
    return reply.send({ user });
  });

  app.get("/api/admin/users", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:listUsers");
    if (!admin) return;

    const rows = await db
      .select({
        id: users.id,
        role: users.role,
        name: users.name,
        branch: users.branch,
        skills: users.skills,
        codeHash: users.codeHash,
        codeRevokedAt: users.codeRevokedAt,
      })
      .from(users)
      .where(eq(users.eventId, admin.eventId));

    return reply.send({
      users: rows.map((u) => ({
        id: u.id,
        role: u.role,
        name: u.name,
        branch: u.branch,
        skills: u.skills,
        hasCode: u.codeHash !== null,
        revokedAt: u.codeRevokedAt?.toISOString() ?? null,
      })),
    });
  });

  app.post("/api/admin/codes/generate", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:generateCodes");
    if (!admin) return;

    const parsed = GenerateCodesBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ code: "INVALID_INPUT", message: "Invalid request." });
    }

    const allUsers = await db
      .select({
        id: users.id,
        name: users.name,
        role: users.role,
        codeHash: users.codeHash,
        codeRevokedAt: users.codeRevokedAt,
      })
      .from(users)
      .where(eq(users.eventId, admin.eventId));

    const targets = allUsers.filter((u) => {
      if (parsed.data.userIds && !parsed.data.userIds.includes(u.id)) return false;
      if (parsed.data.onlyMissing && u.codeHash !== null && u.codeRevokedAt === null) return false;
      return true;
    });

    const generated: Array<{ userId: string; name: string; role: string; code: string }> = [];

    for (const target of targets) {
      const code = generateLoginCode();
      const codeHash = hashLoginCode(code);
      await db
        .update(users)
        .set({ codeHash, codeRevokedAt: null })
        .where(and(eq(users.id, target.id), eq(users.eventId, admin.eventId)));
      generated.push({ userId: target.id, name: target.name, role: target.role, code });
    }

    await writeAuditLog(db, {
      eventId: admin.eventId,
      actorId: admin.id,
      actorRole: admin.role,
      action: "admin:codes_generated",
      payload: { count: generated.length },
    });

    if (parsed.data.format === "csv") {
      const csv = toCsv(
        ["Name", "Role", "Login Code"],
        generated.map((g) => [g.name, g.role, g.code]),
      );
      reply.header("Content-Type", "text/csv; charset=utf-8");
      return reply.send(csv);
    }

    return reply.send({ generated });
  });

  app.post<{ Params: { userId: string } }>(
    "/api/admin/codes/:userId/revoke",
    async (req, reply) => {
      const admin = await requireRole(db, req, reply, ["admin"], "admin:revokeCode");
      if (!admin) return;

      const userIdParsed = z.string().uuid().safeParse(req.params.userId);
      if (!userIdParsed.success) {
        return reply.code(400).send({ code: "INVALID_INPUT", message: "Invalid userId." });
      }

      const [updated] = await db
        .update(users)
        .set({ codeRevokedAt: new Date() })
        .where(and(eq(users.id, userIdParsed.data), eq(users.eventId, admin.eventId)))
        .returning();

      if (!updated) {
        return reply.code(404).send({ code: "NOT_FOUND", message: "User not found." });
      }

      if (io) {
        disconnectUserSockets(io, updated.id);
      }

      await writeAuditLog(db, {
        eventId: admin.eventId,
        actorId: admin.id,
        actorRole: admin.role,
        action: "admin:code_revoked",
        payload: { targetUserId: updated.id },
      });

      return reply.send({ ok: true, userId: updated.id });
    },
  );

  app.post<{ Params: { userId: string } }>(
    "/api/admin/codes/:userId/reissue",
    async (req, reply) => {
      const admin = await requireRole(db, req, reply, ["admin"], "admin:reissueCode");
      if (!admin) return;

      const userIdParsed = z.string().uuid().safeParse(req.params.userId);
      if (!userIdParsed.success) {
        return reply.code(400).send({ code: "INVALID_INPUT", message: "Invalid userId." });
      }

      const code = generateLoginCode();
      const codeHash = hashLoginCode(code);

      const [updated] = await db
        .update(users)
        .set({ codeHash, codeRevokedAt: null })
        .where(and(eq(users.id, userIdParsed.data), eq(users.eventId, admin.eventId)))
        .returning();

      if (!updated) {
        return reply.code(404).send({ code: "NOT_FOUND", message: "User not found." });
      }

      if (io) {
        disconnectUserSockets(io, updated.id);
      }

      await writeAuditLog(db, {
        eventId: admin.eventId,
        actorId: admin.id,
        actorRole: admin.role,
        action: "admin:code_reissued",
        payload: { targetUserId: updated.id },
      });

      return reply.send({ userId: updated.id, name: updated.name, role: updated.role, code });
    },
  );
}
