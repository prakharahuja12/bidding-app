import { migrate } from "drizzle-orm/pglite/migrator";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "../db/schema.js";
import { escapeCsvCell } from "../exports/csv.js";
import { buildServer } from "../index.js";
import { generateLoginCode, hashLoginCode } from "./auth-crypto.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

describe("M6 Audit Log, Exports (G5), and Public Share", () => {
  let app: Awaited<ReturnType<typeof buildServer>>["app"];
  let db: Awaited<ReturnType<typeof buildServer>>["db"];
  let eventId: string;
  let adminToken: string;

  beforeAll(async () => {
    const server = await buildServer({ usePglite: true });
    app = server.app;
    db = server.db;
    await migrate(db as unknown as PgliteDatabase<typeof schema>, { migrationsFolder });

    const [event] = await db
      .insert(schema.events)
      .values({ name: "M6 Event", mode: "live" })
      .returning();
    eventId = event!.id;

    const [rank] = await db
      .insert(schema.ranks)
      .values({ eventId, code: "P1", displayLabel: "Tier 1", baseValue: 20, increment: 5, sort: 1 })
      .returning();

    const adminCode = generateLoginCode();
    await db
      .insert(schema.users)
      .values({ eventId, role: "admin", name: "Admin", codeHash: hashLoginCode(adminCode) });

    const [senior] = await db
      .insert(schema.users)
      .values({ eventId, role: "senior", name: "Team Vikram" })
      .returning();

    const [team] = await db
      .insert(schema.teams)
      .values({
        eventId,
        seniorId: senior!.id,
        capacity: 5,
        budgetInitial: 150,
        budgetRemaining: 105,
      })
      .returning();

    const [junior] = await db
      .insert(schema.users)
      .values({
        eventId,
        role: "junior",
        name: "Meera Nair",
        branch: "CSE",
        bio: "Secret bio",
      })
      .returning();

    await db.insert(schema.juniors).values({ userId: junior!.id, eventId, rankId: rank!.id });

    const [lot] = await db
      .insert(schema.lots)
      .values({
        eventId,
        juniorId: junior!.id,
        round: 1,
        position: 1,
        status: "SOLD",
        baseEffective: 20,
      })
      .returning();

    await db.insert(schema.sales).values({
      eventId,
      lotId: lot!.id,
      juniorId: junior!.id,
      teamId: team!.id,
      price: 45,
    });

    await db.insert(schema.auditLog).values({
      eventId,
      actorRole: "admin",
      action: "test:hostile",
      reason: "=HYPERLINK(\"http://evil\")",
      payload: { note: "+cmd" },
    });

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { code: adminCode },
    });
    adminToken = loginRes.json<{ token: string }>().token;
  }, 25000);

  afterAll(async () => {
    await app.close();
  });

  it("T6.1: escapes hostile CSV formula prefixes and exports audit log", async () => {
    expect(escapeCsvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(escapeCsvCell("+cmd")).toBe("'+cmd");
    expect(escapeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(escapeCsvCell("-10")).toBe("'-10");

    const res = await app.inject({
      method: "GET",
      url: "/api/admin/audit/export",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain("'=HYPERLINK");
  });

  it("T6.2 (G5): results CSV and PDF match DB totals and public share hides PII and revokes", async () => {
    const csvRes = await app.inject({
      method: "GET",
      url: "/api/admin/results/export.csv",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.body).toContain("TOTAL,,,45,45,");

    const pdfRes = await app.inject({
      method: "GET",
      url: "/api/admin/results/export.pdf",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.rawPayload.subarray(0, 5).toString("utf8")).toBe("%PDF-");

    // Share link
    const shareRes = await app.inject({
      method: "POST",
      url: "/api/admin/share",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const shareToken = shareRes.json<{ token: string }>().token;

    const pubRes = await app.inject({
      method: "GET",
      url: `/api/public/results/${shareToken}`,
    });
    expect(pubRes.statusCode).toBe(200);
    expect(pubRes.headers["x-robots-tag"]).toContain("noindex");
    const pubJson = pubRes.json<{
      eventName: string;
      teams: Array<{ seniorName: string; roster: Array<Record<string, unknown>> }>;
    }>();
    expect(pubJson.teams[0]?.roster[0]).toEqual({ name: "Meera Nair", price: 45 });

    // Revoke -> 404
    await app.inject({
      method: "POST",
      url: "/api/admin/share/revoke",
      headers: { authorization: `Bearer ${adminToken}` },
    });

    const afterRevoke = await app.inject({
      method: "GET",
      url: `/api/public/results/${shareToken}`,
    });
    expect(afterRevoke.statusCode).toBe(404);
  });
});
