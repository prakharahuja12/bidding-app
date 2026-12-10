import { describe, expect, it } from "vitest";
import { buildMockSnapshot } from "./fixtures.js";
import { buildMockServer } from "./server.js";

describe("M1 mock server & per-role fixtures", () => {
  it("omits hidden budgets and hidden queue for junior role", () => {
    const juniorSnap = buildMockSnapshot("junior");
    expect(juniorSnap.queue).toBeUndefined();
    expect(juniorSnap.selfBudget).toBeUndefined();
    for (const team of juniorSnap.teams) {
      expect(team.budgetRemaining).toBeUndefined();
    }

    const seniorSnap = buildMockSnapshot("senior");
    expect(seniorSnap.queue).toBeUndefined();
    expect(seniorSnap.selfBudget?.maxBid).toBe(110);
    for (const team of seniorSnap.teams) {
      expect(team.budgetRemaining).toBeUndefined();
    }

    const adminSnap = buildMockSnapshot("admin");
    expect(adminSnap.queue).toBeDefined();
    expect(adminSnap.teams[0]?.budgetRemaining).toBe(150);
  });

  it("serves mock snapshot over HTTP", async () => {
    const { app } = await buildMockServer();
    try {
      const res = await app.inject({ method: "GET", url: "/mock/snapshot?role=senior" });
      expect(res.statusCode).toBe(200);
      const body = res.json<{ role: string; selfBudget?: { maxBid: number } }>();
      expect(body.role).toBe("senior");
      expect(body.selfBudget?.maxBid).toBe(110);
    } finally {
      await app.close();
    }
  });
});
