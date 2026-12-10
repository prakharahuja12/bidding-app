import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "../db/schema.js";
import { generateLoginCode, hashLoginCode } from "../http/auth-crypto.js";
import { buildServer } from "../index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

describe("M7 Practice Isolation, Typed Reset, Security Matrix & Headers", () => {
  let app: Awaited<ReturnType<typeof buildServer>>["app"];
  let db: Awaited<ReturnType<typeof buildServer>>["db"];
  let eventId: string;
  let adminToken: string;
  let seniorToken: string;
  let juniorToken: string;

  beforeAll(async () => {
    const server = await buildServer({ usePglite: true });
    app = server.app;
    db = server.db;
    await migrate(db as unknown as PgliteDatabase<typeof schema>, { migrationsFolder });

    const [event] = await db
      .insert(schema.events)
      .values({ name: "Live Hackathon Auction", mode: "live" })
      .returning();
    eventId = event!.id;

    const adminCode = generateLoginCode();
    const seniorCode = generateLoginCode();
    const juniorCode = generateLoginCode();

    await db.insert(schema.users).values([
      { eventId, role: "admin", name: "Admin", codeHash: hashLoginCode(adminCode) },
      { eventId, role: "senior", name: "Senior", codeHash: hashLoginCode(seniorCode) },
      { eventId, role: "junior", name: "Junior", codeHash: hashLoginCode(juniorCode) },
    ]);

    const login = async (code: string) => {
      const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { code } });
      return res.json<{ token: string }>().token;
    };
    adminToken = await login(adminCode);
    seniorToken = await login(seniorCode);
    juniorToken = await login(juniorCode);
  }, 25000);

  afterAll(async () => {
    await app.close();
  });

  it("T7.1: practice mode never leaks into live exports and reset requires exact typed confirmation", async () => {
    const practiceRes = await app.inject({
      method: "POST",
      url: "/api/admin/practice/create",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {},
    });
    expect(practiceRes.statusCode).toBe(200);
    const { practiceEventId } = practiceRes.json<{ practiceEventId: string }>();
    expect(practiceEventId).not.toBe(eventId);

    const liveResultsRes = await app.inject({
      method: "GET",
      url: "/api/admin/results/export.csv",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(liveResultsRes.statusCode).toBe(200);
    expect(liveResultsRes.body).not.toContain("Practice Senior");
    expect(liveResultsRes.body).not.toContain("Practice Junior");

    // Wrong typed confirmation refused
    const badReset = await app.inject({
      method: "POST",
      url: "/api/admin/event/reset",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { confirmName: "wrong name" },
    });
    expect(badReset.statusCode).toBe(400);

    // Exact typed confirmation succeeds
    const goodReset = await app.inject({
      method: "POST",
      url: "/api/admin/event/reset",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { confirmName: "Live Hackathon Auction" },
    });
    expect(goodReset.statusCode).toBe(200);
  });

  it("T7.2: enforces security headers and full role x route authorization matrix", async () => {
    const health = await app.inject({ method: "GET", url: "/health" });
    expect(health.headers["x-content-type-options"]).toBe("nosniff");
    expect(health.headers["x-frame-options"]).toBe("DENY");

    const adminRoutes: Array<{ method: "GET" | "POST"; url: string }> = [
      { method: "GET", url: "/api/admin/users" },
      { method: "GET", url: "/api/admin/audit/export" },
      { method: "GET", url: "/api/admin/results" },
      { method: "POST", url: "/api/admin/auction/start" },
      { method: "POST", url: "/api/admin/event/reset" },
    ];

    for (const route of adminRoutes) {
      const unauth = await app.inject({ method: route.method, url: route.url });
      expect(unauth.statusCode).toBe(401);

      const asJunior = await app.inject({
        method: route.method,
        url: route.url,
        headers: { authorization: `Bearer ${juniorToken}` },
      });
      expect(asJunior.statusCode).toBe(403);

      const asSenior = await app.inject({
        method: route.method,
        url: route.url,
        headers: { authorization: `Bearer ${seniorToken}` },
      });
      expect(asSenior.statusCode).toBe(403);
    }

    const forbiddenLogs = await db
      .select()
      .from(schema.auditLog)
      .where(eq(schema.auditLog.eventId, eventId));
    expect(forbiddenLogs.filter((l) => l.action === "http:forbidden").length).toBeGreaterThanOrEqual(
      adminRoutes.length * 2,
    );
  });
});
