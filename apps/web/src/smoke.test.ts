import { POINTS_ONLY_NOTICE } from "@team-auction/shared";
import { describe, expect, it } from "vitest";

describe("web smoke", () => {
  it("imports shared notice constant", () => {
    expect(POINTS_ONLY_NOTICE).toContain("Points only");
  });
});
