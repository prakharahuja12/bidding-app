import cors from "@fastify/cors";
import { CLIENT_EVENTS, HelloStatusSchema } from "@team-auction/shared";
import Fastify from "fastify";
import { Server as SocketIOServer } from "socket.io";
import { createDb, queryServerTime } from "./db/client.js";
import { registerAuthRoutes } from "./http/auth.js";
import { registerBudgetRoutes } from "./http/budget.js";
import { registerImportRoutes } from "./http/import.js";
import { SlidingWindowRateLimiter } from "./http/rate-limit.js";
import { registerSettingsRoutes } from "./http/settings.js";
import { registerTeamRoutes } from "./http/teams.js";
import {
  authenticateSocket,
  authorizeSocketEvent,
  type SocketWithSession,
} from "./socket/guard.js";

const PORT = Number(process.env["PORT"] ?? 4000);
const WEB_ORIGIN = process.env["WEB_ORIGIN"] ?? "http://localhost:3000";

export async function buildServer(options?: {
  usePglite?: boolean | undefined;
  loginLimiter?: SlidingWindowRateLimiter | undefined;
}) {
  const app = Fastify({ logger: false });
  await app.register(cors, { origin: WEB_ORIGIN, credentials: true });

  const { db, close } = createDb({ usePglite: options?.usePglite });

  app.get("/health", async () => {
    const serverTime = await queryServerTime(db);
    return { ok: true, serverTime };
  });

  const io = new SocketIOServer(app.server, {
    cors: { origin: WEB_ORIGIN, credentials: true },
  });

  registerAuthRoutes(app, db, io, options?.loginLimiter);
  registerImportRoutes(app, db);
  registerSettingsRoutes(app, db);
  registerTeamRoutes(app, db);
  registerBudgetRoutes(app, db);

  io.on("connection", async (rawSocket) => {
    const socket = rawSocket as SocketWithSession;
    await authenticateSocket(db, socket);

    try {
      const serverTime = await queryServerTime(db);
      const payload = HelloStatusSchema.parse({ status: "Live", serverTime });
      socket.emit("hello:status", payload);
    } catch (err) {
      app.log.error(err, "Failed to query DB time on socket connect");
    }

    socket.on(CLIENT_EVENTS.BID_PLACE, async (payload: { clientBidId?: string } | undefined) => {
      const user = await authorizeSocketEvent(
        db,
        socket,
        ["senior"],
        CLIENT_EVENTS.BID_PLACE,
        payload?.clientBidId,
      );
      if (!user) return;
      // Full bid pipeline wired in M3
    });
  });

  app.addHook("onClose", async () => {
    io.close();
    await close();
  });

  return { app, io, db };
}

const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1] !== undefined &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop() ?? "");

if (isDirectRun) {
  const { app } = await buildServer();
  await app.listen({ port: PORT, host: "0.0.0.0" });
}
