import { describe, expect, it } from "vitest";
import { createDb, queryServerTime } from "./db/client.js";
import { buildServer } from "./index.js";

describe("server db smoke", () => {
  it("queries database time via PGlite", async () => {
    const { db, close } = createDb({ usePglite: true });
    try {
      const now = await queryServerTime(db);
      expect(typeof now).toBe("string");
      expect(now.length).toBeGreaterThan(0);
    } finally {
      await close();
    }
  });

  it("serves /health with serverTime", async () => {
    const { app } = await buildServer({ usePglite: true });
    try {
      const res = await app.inject({ method: "GET", url: "/health" });
      expect(res.statusCode).toBe(200);
      const body = res.json<{ ok: boolean; serverTime: string }>();
      expect(body.ok).toBe(true);
      expect(body.serverTime.length).toBeGreaterThan(0);
    } finally {
      await app.close();
    }
  });
});
