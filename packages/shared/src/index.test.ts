import { describe, expect, it } from "vitest";
import { HelloStatusSchema, POINTS_ONLY_NOTICE } from "./index.js";

describe("shared smoke", () => {
  it("validates HelloStatus payload", () => {
    const parsed = HelloStatusSchema.parse({
      status: "Live",
      serverTime: new Date().toISOString(),
    });
    expect(parsed.status).toBe("Live");
    expect(POINTS_ONLY_NOTICE).toBe("Points only. Never real money.");
  });
});
