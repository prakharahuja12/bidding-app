import {
  AdminAssignPayloadSchema,
  AdminOverridePayloadSchema,
  AdminReasonPayloadSchema,
  SERVER_EVENTS,
} from "@team-auction/shared";
import type { FastifyInstance } from "fastify";
import type { Server as SocketIOServer } from "socket.io";
import { endAuction, startOrAdvanceAuction } from "../auction/admin.js";
import { buildStateSnapshot } from "../auction/projections.js";
import type { AuctionTimerManager } from "../auction/timer.js";
import { ManualAssignError, adminManualAssign, adminOverrideBid } from "../auction/override.js";
import { UndoNotAllowedError, undoLastSale } from "../auction/undo.js";
import { processUnsoldPool } from "../auction/unsold.js";
import type { AppDb } from "../db/client.js";
import { publicRoom, adminRoom, seniorsRoom, userRoom } from "../socket/rooms.js";
import { requireRole } from "./auth-guard.js";

export async function broadcastSnapshotsToEvent(
  io: SocketIOServer,
  db: AppDb,
  eventId: string,
): Promise<void> {
  const adminSnap = await buildStateSnapshot(db, eventId, "admin");
  io.to(adminRoom(eventId)).emit(SERVER_EVENTS.STATE_SNAPSHOT, adminSnap);

  const juniorSnap = await buildStateSnapshot(db, eventId, "junior");
  // Emit to public room minus seniors/admin? Safer: iterate connected sockets in event
  for (const [, rawSocket] of io.sockets.sockets) {
    const user = (rawSocket as { data?: { user?: { id: string; eventId: string; role: "admin" | "senior" | "junior" } } }).data?.user;
    if (!user || user.eventId !== eventId) continue;
    if (user.role === "admin") continue; // already emitted to adminRoom
    if (user.role === "junior") {
      rawSocket.emit(SERVER_EVENTS.STATE_SNAPSHOT, juniorSnap);
    } else if (user.role === "senior") {
      const seniorSnap = await buildStateSnapshot(db, eventId, "senior", user.id);
      rawSocket.emit(SERVER_EVENTS.STATE_SNAPSHOT, seniorSnap);
    }
  }
  void seniorsRoom;
  void userRoom;
}

export function registerAdminLiveRoutes(
  app: FastifyInstance,
  db: AppDb,
  io: SocketIOServer,
  timerManager: AuctionTimerManager,
): void {
  app.get("/api/admin/monitor", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:monitor");
    if (!admin) return;
    const snapshot = await buildStateSnapshot(db, admin.eventId, "admin", admin.id);
    const connectedUserIds = new Set<string>();
    for (const [, rawSocket] of io.sockets.sockets) {
      const user = (rawSocket as { data?: { user?: { id: string; eventId: string } } }).data?.user;
      if (user && user.eventId === admin.eventId) {
        connectedUserIds.add(user.id);
      }
    }
    return reply.send({ snapshot, connectedUserIds: [...connectedUserIds] });
  });

  app.post("/api/admin/auction/start", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:start");
    if (!admin) return;
    const opened = await startOrAdvanceAuction(db, admin.eventId, admin, timerManager);
    await broadcastSnapshotsToEvent(io, db, admin.eventId);
    return reply.send({ opened });
  });

  app.post("/api/admin/auction/next", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:next");
    if (!admin) return;
    const opened = await startOrAdvanceAuction(db, admin.eventId, admin, timerManager);
    await broadcastSnapshotsToEvent(io, db, admin.eventId);
    return reply.send({ opened });
  });

  app.post("/api/admin/auction/pause", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:pause");
    if (!admin) return;
    const parsed = AdminReasonPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ code: "INVALID_INPUT", message: "Pause reason is required." });
    }
    const res = await timerManager.pauseAuction(db, admin.eventId, admin, parsed.data.reason);
    io.to(publicRoom(admin.eventId)).emit(SERVER_EVENTS.AUCTION_PAUSED, {
      version: res.version,
      serverNow: new Date().toISOString(),
      reason: parsed.data.reason,
      pausedRemainingMs: res.pausedRemainingMs,
    });
    return reply.send(res);
  });

  app.post("/api/admin/auction/resume", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:resume");
    if (!admin) return;
    const res = await timerManager.resumeAuction(db, admin.eventId, admin);
    io.to(publicRoom(admin.eventId)).emit(SERVER_EVENTS.AUCTION_RESUMED, {
      version: res.version,
      serverNow: new Date().toISOString(),
      endsAt: res.endsAt,
    });
    return reply.send(res);
  });

  app.post("/api/admin/auction/end", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:end");
    if (!admin) return;
    const res = await endAuction(db, admin.eventId, admin, timerManager);
    await broadcastSnapshotsToEvent(io, db, admin.eventId);
    return reply.send(res);
  });

  app.post("/api/admin/auction/undo", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:undoLastSale");
    if (!admin) return;
    const parsed = AdminReasonPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ code: "INVALID_INPUT", message: "Undo reason is required." });
    }
    try {
      const res = await undoLastSale(db, admin.eventId, admin, parsed.data.reason);
      await broadcastSnapshotsToEvent(io, db, admin.eventId);
      return reply.send(res);
    } catch (err) {
      if (err instanceof UndoNotAllowedError) {
        return reply.code(409).send({ code: "UNDO_NOT_ALLOWED", message: err.message });
      }
      throw err;
    }
  });

  app.post("/api/admin/auction/override", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:override");
    if (!admin) return;
    const parsed = AdminOverridePayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ code: "INVALID_INPUT", message: "Invalid override payload." });
    }
    const res = await adminOverrideBid(db, admin.eventId, admin, parsed.data);
    if (!res.accepted) {
      return reply.code(400).send({ code: res.reasonCode ?? "REJECTED", message: res.message });
    }
    await broadcastSnapshotsToEvent(io, db, admin.eventId);
    return reply.send(res);
  });

  app.post("/api/admin/auction/assign", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:assign");
    if (!admin) return;
    const parsed = AdminAssignPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ code: "INVALID_INPUT", message: "Invalid assign payload." });
    }
    try {
      const res = await adminManualAssign(db, admin.eventId, admin, parsed.data);
      await broadcastSnapshotsToEvent(io, db, admin.eventId);
      return reply.send(res);
    } catch (err) {
      if (err instanceof ManualAssignError) {
        return reply.code(400).send({ code: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post("/api/admin/auction/unsold", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:unsold");
    if (!admin) return;
    const res = await processUnsoldPool(db, admin.eventId, admin);
    await broadcastSnapshotsToEvent(io, db, admin.eventId);
    return reply.send(res);
  });
}
