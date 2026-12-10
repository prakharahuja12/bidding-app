import { SERVER_EVENTS, type Role } from "@team-auction/shared";
import type { Server as SocketIOServer, Socket } from "socket.io";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { resolveSessionUser, type AuthenticatedUser } from "../http/auth-guard.js";

export interface SocketWithSession extends Socket {
  data: {
    user?: AuthenticatedUser;
  };
}

export async function authenticateSocket(
  db: AppDb,
  socket: SocketWithSession,
): Promise<AuthenticatedUser | null> {
  const authToken =
    typeof socket.handshake.auth["token"] === "string"
      ? socket.handshake.auth["token"]
      : null;

  let cookieToken: string | null = null;
  const cookieHeader = socket.handshake.headers.cookie;
  if (!authToken && cookieHeader) {
    for (const part of cookieHeader.split(";")) {
      const [k, ...rest] = part.trim().split("=");
      if (k === "ta_session") {
        cookieToken = decodeURIComponent(rest.join("="));
      }
    }
  }

  const resolved = await resolveSessionUser(db, authToken ?? cookieToken);
  if (!resolved) {
    return null;
  }
  socket.data.user = resolved.user;
  return resolved.user;
}

export async function authorizeSocketEvent(
  db: AppDb,
  socket: SocketWithSession,
  allowedRoles: Role[],
  eventName: string,
  clientBidId?: string,
): Promise<AuthenticatedUser | null> {
  const user = socket.data.user;
  if (!user) {
    socket.emit(SERVER_EVENTS.BID_REJECTED, {
      clientBidId: clientBidId ?? "",
      code: "FORBIDDEN",
      message: "Authentication required.",
      serverNow: new Date().toISOString(),
    });
    return null;
  }

  if (!allowedRoles.includes(user.role)) {
    await writeAuditLog(db, {
      eventId: user.eventId,
      actorId: user.id,
      actorRole: user.role,
      action: "socket:forbidden",
      payload: { eventName },
    });
    socket.emit(SERVER_EVENTS.BID_REJECTED, {
      clientBidId: clientBidId ?? "",
      code: "FORBIDDEN",
      message: "You do not have permission for this action.",
      serverNow: new Date().toISOString(),
    });
    return null;
  }

  return user;
}

export function disconnectUserSockets(io: SocketIOServer, userId: string): void {
  for (const [, socket] of io.sockets.sockets) {
    const s = socket as SocketWithSession;
    if (s.data.user?.id === userId) {
      s.disconnect(true);
    }
  }
}
