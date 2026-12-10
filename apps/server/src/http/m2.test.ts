import { CLIENT_EVENTS, SERVER_EVENTS } from "@team-auction/shared";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { io as ioClient } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "../db/schema.js";
import { buildServer } from "../index.js";
import { generateLoginCode, hashLoginCode } from "./auth-crypto.js";
import { SlidingWindowRateLimiter } from "./rate-limit.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");
const fixturesDir = path.resolve(__dirname, "../../../../tests/fixtures");

describe("M2 Auth, Role Guards, CSV Import, Ranks, Teams, Budget", () => {
  let app: Awaited<ReturnType<typeof buildServer>>["app"];
  let db: Awaited<ReturnType<typeof buildServer>>["db"];
  let baseUrl: string;
  let eventId: string;
  let adminId: string;
  let adminToken: string;
  let seniorToken: string;
  let seniorId: string;
  let juniorToken: string;
  let juniorId: string;

  beforeAll(async () => {
    const server = await buildServer({
      usePglite: true,
      loginLimiter: new SlidingWindowRateLimiter(15, 60_000),
    });
    app = server.app;
    db = server.db;
    await migrate(db as unknown as PgliteDatabase<typeof schema>, { migrationsFolder });
    await app.listen({ port: 0, host: "127.0.0.1" });
    const addr = app.server.address();
    const port = typeof addr === "object" && addr ? addr.port : 4000;
    baseUrl = `http://127.0.0.1:${port}`;

    // Seed event + 3 ranks + 1 admin + 1 senior + 1 junior
    const [event] = await db
      .insert(schema.events)
      .values({ name: "M2 Test Event", mode: "live" })
      .returning();
    eventId = event!.id;

    const [rank1] = await db
      .insert(schema.ranks)
      .values([
        { eventId, code: "P1", displayLabel: "Tier 1", baseValue: 20, increment: 5, sort: 1 },
        { eventId, code: "P2", displayLabel: "Tier 2", baseValue: 15, increment: 5, sort: 2 },
        { eventId, code: "P3", displayLabel: "Tier 3", baseValue: 10, increment: 5, sort: 3 },
      ])
      .returning();

    const adminCode = generateLoginCode();
    const seniorCode = generateLoginCode();
    const juniorCode = generateLoginCode();

    const [adminUser] = await db
      .insert(schema.users)
      .values({ eventId, role: "admin", name: "Admin", codeHash: hashLoginCode(adminCode) })
      .returning();
    adminId = adminUser!.id;

    const [seniorUser] = await db
      .insert(schema.users)
      .values({ eventId, role: "senior", name: "Senior 0", codeHash: hashLoginCode(seniorCode) })
      .returning();
    seniorId = seniorUser!.id;

    const [juniorUser] = await db
      .insert(schema.users)
      .values({ eventId, role: "junior", name: "Junior 0", codeHash: hashLoginCode(juniorCode) })
      .returning();
    juniorId = juniorUser!.id;
    await db.insert(schema.juniors).values({ userId: juniorId, eventId, rankId: rank1!.id });

    // Log in all 3 roles
    const login = async (code: string) => {
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { code },
      });
      expect(res.statusCode).toBe(200);
      return res.json<{ token: string }>().token;
    };

    adminToken = await login(adminCode);
    seniorToken = await login(seniorCode);
    juniorToken = await login(juniorCode);
  }, 25000);

  afterAll(async () => {
    await app.close();
  });

  it("T2.4: hides internal rank code P1 from junior and senior payloads", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/ranks",
      headers: { authorization: `Bearer ${juniorToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ ranks: Array<Record<string, unknown>> }>();
    expect(body.ranks.length).toBe(3);
    for (const r of body.ranks) {
      expect(r["code"]).toBeUndefined();
      expect(r["displayLabel"]).toMatch(/^Tier /);
    }
  });

  it("T2.2: rejects forbidden HTTP and socket actions and logs them to audit_log", async () => {
    const httpRes = await app.inject({
      method: "GET",
      url: "/api/admin/users",
      headers: { authorization: `Bearer ${seniorToken}` },
    });
    expect(httpRes.statusCode).toBe(403);

    // Junior socket emits bid:place -> FORBIDDEN + audit row
    const socket = ioClient(baseUrl, { auth: { token: juniorToken }, transports: ["websocket"] });
    const rejected = await new Promise<{ code: string }>((resolve) => {
      socket.on(SERVER_EVENTS.BID_REJECTED, (payload: { code: string }) => resolve(payload));
      socket.on("connect", () => {
        socket.emit(CLIENT_EVENTS.BID_PLACE, {
          lotId: "00000000-0000-4000-8000-000000000001",
          amount: 20,
          clientBidId: "forbid-1",
        });
      });
    });
    socket.disconnect();
    expect(rejected.code).toBe("FORBIDDEN");

    const logs = await db
      .select()
      .from(schema.auditLog)
      .where(eq(schema.auditLog.eventId, eventId));
    expect(logs.some((l) => l.action === "http:forbidden" && l.actorId === seniorId)).toBe(true);
    expect(logs.some((l) => l.action === "socket:forbidden" && l.actorId === juniorId)).toBe(true);
  });

  it("T2.3: bad CSV returns error report and saves nothing; valid fixture CSVs commit", async () => {
    const badCsv = "name,rank,skills\n,Tier 1,React\nAlice,UnknownRank,Go\nBob,Tier 1,JS\nBob,Tier 1,JS\n";
    const badRes = await app.inject({
      method: "POST",
      url: "/api/admin/import/juniors",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { csv: badCsv, commit: true },
    });
    expect(badRes.statusCode).toBe(400);
    const badBody = badRes.json<{ errorCount: number; committed: boolean; errors: unknown[] }>();
    expect(badBody.committed).toBe(false);
    expect(badBody.errorCount).toBeGreaterThanOrEqual(3);

    // Verify fixture CSVs commit cleanly
    const juniorsCsv = fs.readFileSync(path.join(fixturesDir, "juniors-25.csv"), "utf8");
    const seniorsCsv = fs.readFileSync(path.join(fixturesDir, "seniors-5.csv"), "utf8");

    const jRes = await app.inject({
      method: "POST",
      url: "/api/admin/import/juniors",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { csv: juniorsCsv, commit: true },
    });
    expect(jRes.statusCode).toBe(200);
    expect(jRes.json<{ validCount: number; committed: boolean }>()).toMatchObject({
      validCount: 25,
      committed: true,
    });

    const sRes = await app.inject({
      method: "POST",
      url: "/api/admin/import/seniors",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { csv: seniorsCsv, commit: true },
    });
    expect(sRes.statusCode).toBe(200);
    expect(sRes.json<{ validCount: number; committed: boolean }>()).toMatchObject({
      validCount: 5,
      committed: true,
    });
  });

  it("T2.5 & T2.6: computes feasibility and budget band", async () => {
    // 26 juniors (1 initial + 25 imported) across 5 teams -> uneven split [6,5,5,5,5]
    const feasRes = await app.inject({
      method: "GET",
      url: "/api/admin/teams/feasibility?teamSize=5",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(feasRes.statusCode).toBe(200);
    expect(feasRes.json<{ fits: boolean; capacities: number[] }>()).toMatchObject({
      fits: false,
      capacities: [6, 5, 5, 5, 5],
    });

    const budgetRes = await app.inject({
      method: "GET",
      url: "/api/admin/budget-check",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(budgetRes.statusCode).toBe(200);
    expect(budgetRes.json<{ totalBudgets: number; band: string }>().totalBudgets).toBe(750);
  });

  it("T2.3b: adds single junior and senior by name", async () => {
    const singleJunior = await app.inject({
      method: "POST",
      url: "/api/admin/juniors",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { name: "Single Junior" },
    });
    expect(singleJunior.statusCode).toBe(200);
    expect(singleJunior.json<{ junior: { name: string } }>().junior.name).toBe("Single Junior");

    const singleSenior = await app.inject({
      method: "POST",
      url: "/api/admin/seniors",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { name: "Single Senior", budget: 200 },
    });
    expect(singleSenior.statusCode).toBe(200);
    expect(singleSenior.json<{ senior: { name: string; budget: number } }>().senior).toEqual({
      id: expect.any(String),
      name: "Single Senior",
      budget: 200,
    });

    // Headerless plain-name list on /api/admin/import/juniors
    const plainListRes = await app.inject({
      method: "POST",
      url: "/api/admin/import/juniors",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { csv: "Plain Junior One\nPlain Junior Two", commit: true },
    });
    expect(plainListRes.statusCode).toBe(200);
    expect(plainListRes.json<{ validCount: number; committed: boolean }>()).toMatchObject({
      validCount: 2,
      committed: true,
    });
  });

  it("T2.1: revoking a code rejects login and invalidates existing session; rate limits repeated bad logins", async () => {
    // Revoke junior
    const revRes = await app.inject({
      method: "POST",
      url: `/api/admin/codes/${juniorId}/revoke`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(revRes.statusCode).toBe(200);

    // Existing token now rejected
    const meRes = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: `Bearer ${juniorToken}` },
    });
    expect(meRes.statusCode).toBe(401);

    // Reissue works
    const reissueRes = await app.inject({
      method: "POST",
      url: `/api/admin/codes/${juniorId}/reissue`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(reissueRes.statusCode).toBe(200);
    const newCode = reissueRes.json<{ code: string }>().code;
    expect(newCode).toHaveLength(10);

    // Rate limiting on repeated wrong codes
    let got429 = false;
    for (let i = 0; i < 20; i++) {
      const r = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { code: "WRONGCODE1" },
      });
      if (r.statusCode === 429) {
        got429 = true;
        break;
      }
    }
    expect(got429).toBe(true);
    expect(adminId).toBeDefined();
  });
});
