import { describe, expect, it } from "vitest";
import { computeClockOffsetMs, computeRemainingSeconds } from "./clock.js";

describe("clock offset and countdown math", () => {
  it("computes accurate remaining seconds even when client clock is +5 minutes skewed", () => {
    const serverNowMs = 1_700_000_000_000;
    const clientSkewedNowMs = serverNowMs + 5 * 60_000; // +5 min
    const endsAtIso = new Date(serverNowMs + 18_000).toISOString(); // 18s left on server

    const offset = computeClockOffsetMs(new Date(serverNowMs).toISOString(), clientSkewedNowMs);
    expect(offset).toBe(-5 * 60_000);

    const remaining = computeRemainingSeconds(endsAtIso, null, false, offset, clientSkewedNowMs);
    expect(remaining).toBe(18);
  });

  it("uses pausedRemainingMs when paused", () => {
    expect(computeRemainingSeconds(null, 12_000, true, 0, Date.now())).toBe(12);
  });
});
