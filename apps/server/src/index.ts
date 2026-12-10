import cors from "@fastify/cors";
import { HelloStatusSchema } from "@team-auction/shared";
import Fastify from "fastify";
import { Server as SocketIOServer } from "socket.io";
import { createDb, queryServerTime } from "./db/client.js";

const PORT = Number(process.env["PORT"] ?? 4000);
const WEB_ORIGIN = process.env["WEB_ORIGIN"] ?? "http://localhost:3000";

export async function buildServer(options?: { usePglite?: boolean }) {
  const app = Fastify({ logger: true });
  await app.register(cors, { origin: WEB_ORIGIN, credentials: true });

  const { db, close } = createDb({ usePglite: options?.usePglite });

  app.get("/health", async () => {
    const serverTime = await queryServerTime(db);
    return { ok: true, serverTime };
  });

  const io = new SocketIOServer(app.server, {
    cors: { origin: WEB_ORIGIN, credentials: true },
  });

  io.on("connection", async (socket) => {
    try {
      const serverTime = await queryServerTime(db);
      const payload = HelloStatusSchema.parse({ status: "Live", serverTime });
      socket.emit("hello:status", payload);
    } catch (err) {
      app.log.error(err, "Failed to query DB time on socket connect");
    }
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
