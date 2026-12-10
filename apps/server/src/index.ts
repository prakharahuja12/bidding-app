import cors from "@fastify/cors";
import { HelloStatusSchema, SERVER_EVENTS } from "@team-auction/shared";
import Fastify from "fastify";
import { Server as SocketIOServer } from "socket.io";
import { AuctionTimerManager } from "./auction/timer.js";
import { ensureBootstrapAdmin } from "./db/bootstrap.js";
import { createDb, ensurePgliteMigrated, queryServerTime } from "./db/client.js";
import { registerAdminLiveRoutes } from "./http/admin-live.js";
import { registerAuditRoutes } from "./http/audit.js";
import { registerAuthRoutes } from "./http/auth.js";
import { registerBudgetRoutes } from "./http/budget.js";
import { registerImportRoutes } from "./http/import.js";
import { registerPracticeRoutes } from "./http/practice.js";
import { SlidingWindowRateLimiter } from "./http/rate-limit.js";
import { registerResultsRoutes } from "./http/results.js";
import { registerSettingsRoutes } from "./http/settings.js";
import { registerTeamRoutes } from "./http/teams.js";
import { registerAuctionSocketHandlers } from "./socket/auction-handlers.js";
import { authenticateSocket, type SocketWithSession } from "./socket/guard.js";
import { joinEventRooms, publicRoom } from "./socket/rooms.js";

const PORT = Number(process.env["PORT"] ?? 4000);
const WEB_ORIGIN = process.env["WEB_ORIGIN"] ?? "http://localhost:3000";
const CORS_ORIGINS = WEB_ORIGIN.split(",").map((o) => o.trim());

export async function buildServer(options?: {
  usePglite?: boolean | undefined;
  loginLimiter?: SlidingWindowRateLimiter | undefined;
  bidLimiter?: SlidingWindowRateLimiter | undefined;
  nowMs?: (() => number) | undefined;
}) {
  const app = Fastify({ logger: false });
  await app.register(cors, {
    origin: CORS_ORIGINS,
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });

  app.addHook("onSend", async (_req, reply, payload) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    return payload;
  });

  const { db, isPglite, close } = createDb({ usePglite: options?.usePglite });
  if (isDirectRun) {
    await ensurePgliteMigrated(db, isPglite);
    await ensureBootstrapAdmin(db);
  }

  app.get("/health", async () => {
    const serverTime = await queryServerTime(db);
    return { ok: true, serverTime };
  });

  const io = new SocketIOServer(app.server, {
    cors: { origin: CORS_ORIGINS, credentials: true },
  });

  const timerManager = new AuctionTimerManager({
    ...(options?.nowMs ? { nowMs: options.nowMs } : {}),
    onFinalize: (eventId, result) => {
      const serverNow = new Date().toISOString();
      if (result.status === "SOLD" && result.sale) {
        io.to(publicRoom(eventId)).emit(SERVER_EVENTS.LOT_SOLD, {
          version: result.version,
          serverNow,
          lotId: result.lotId,
          sale: {
            lotId: result.lotId,
            juniorId: result.juniorId,
            juniorName: "",
            rankLabel: "",
            teamId: result.sale.teamId,
            seniorName: result.sale.seniorName,
            price: result.sale.price,
            soldAt: result.sale.soldAt,
          },
        });
      } else {
        io.to(publicRoom(eventId)).emit(SERVER_EVENTS.LOT_UNSOLD, {
          version: result.version,
          serverNow,
          lotId: result.lotId,
          juniorId: result.juniorId,
        });
      }
    },
  });

  registerAuthRoutes(app, db, io, options?.loginLimiter);
  registerImportRoutes(app, db);
  registerSettingsRoutes(app, db);
  registerTeamRoutes(app, db);
  registerBudgetRoutes(app, db);
  registerAdminLiveRoutes(app, db, io, timerManager);
  registerAuditRoutes(app, db);
  registerResultsRoutes(app, db);
  registerPracticeRoutes(app, db);

  io.on("connection", async (rawSocket) => {
    const socket = rawSocket as SocketWithSession;
    const user = await authenticateSocket(db, socket);
    if (user) {
      joinEventRooms(socket, user);
    }

    try {
      const serverTime = await queryServerTime(db);
      const payload = HelloStatusSchema.parse({ status: "Live", serverTime });
      socket.emit(SERVER_EVENTS.HELLO_STATUS, payload);
    } catch (err) {
      app.log.error(err, "Failed to query DB time on socket connect");
    }

    registerAuctionSocketHandlers(io, db, socket, timerManager, options?.bidLimiter);
  });

  app.addHook("onClose", async () => {
    timerManager.clearAll();
    io.close();
    await close();
  });

  return { app, io, db, timerManager };
}

const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1] !== undefined &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop() ?? "");

if (isDirectRun) {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const rootEnv = path.resolve(process.cwd(), "../../.env");
  if (fs.existsSync(rootEnv) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(rootEnv);
  }
  const { app } = await buildServer();
  await app.listen({ port: PORT, host: "0.0.0.0" });
}
