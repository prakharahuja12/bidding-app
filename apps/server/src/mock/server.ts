import cors from "@fastify/cors";
import { RoleSchema, SERVER_EVENTS } from "@team-auction/shared";
import Fastify from "fastify";
import { Server as SocketIOServer } from "socket.io";
import { buildMockSnapshot } from "./fixtures.js";

const PORT = Number(process.env["MOCK_PORT"] ?? 4001);
const WEB_ORIGIN = process.env["WEB_ORIGIN"] ?? "http://localhost:3000";

export async function buildMockServer() {
  const app = Fastify({ logger: false });
  await app.register(cors, { origin: WEB_ORIGIN, credentials: true });

  app.get("/health", async () => ({ ok: true, mock: true, serverNow: new Date().toISOString() }));

  app.get<{ Querystring: { role?: string } }>("/mock/snapshot", async (req, reply) => {
    const parsedRole = RoleSchema.safeParse(req.query.role ?? "junior");
    if (!parsedRole.success) {
      return reply.code(400).send({ code: "INVALID_ROLE", message: "Invalid role query." });
    }
    return buildMockSnapshot(parsedRole.data);
  });

  const io = new SocketIOServer(app.server, {
    cors: { origin: WEB_ORIGIN, credentials: true },
  });

  io.on("connection", (socket) => {
    const parsedRole = RoleSchema.safeParse(socket.handshake.auth["role"] ?? "junior");
    const role = parsedRole.success ? parsedRole.data : "junior";
    socket.emit(SERVER_EVENTS.STATE_SNAPSHOT, buildMockSnapshot(role));
  });

  app.addHook("onClose", async () => {
    io.close();
  });

  return { app, io };
}

const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1] !== undefined &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop() ?? "");

if (isDirectRun) {
  const { app } = await buildMockServer();
  await app.listen({ port: PORT, host: "0.0.0.0" });
  console.log(`Mock server listening on http://localhost:${PORT}`);
}
