"use client";

import { useState } from "react";
import {
  ConnectionPill,
  HammerLine,
  PointsOnlyFooter,
  TierBadge,
} from "../../src/components/AuctionPrimitives";
import { loadSession, type StoredSession } from "../../src/net/session";
import { useAuctionClient } from "../../src/net/useAuctionClient";

export default function BigScreenPage() {
  const [session] = useState<StoredSession | null>(() => loadSession());
  const { connectionState, snapshot, remainingSeconds, justExtended } = useAuctionClient(
    session?.token ?? null,
  );
  const lot = snapshot?.liveLot ?? null;

  return (
    <main
      style={{
        minHeight: "100dvh",
        padding: "5vh 5vw",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: "var(--space-6)",
      }}
    >
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "36px" }}>
          {snapshot?.eventName ?? "Team Auction"}
        </h1>
        <ConnectionPill state={connectionState} />
      </header>

      {lot ? (
        <section
          className="ta-card"
          style={{
            padding: "var(--space-8)",
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <TierBadge label={lot.junior.rankLabel} />
              <h2
                style={{
                  margin: "var(--space-3) 0 0",
                  fontFamily: "var(--font-display)",
                  fontSize: "72px",
                  lineHeight: "78px",
                }}
              >
                {lot.junior.name}
              </h2>
              <p style={{ margin: "var(--space-2) 0 0", fontSize: "24px", color: "var(--color-text-2)" }}>
                {lot.junior.skills.join(" · ")}
              </p>
            </div>

            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: "20px", color: "var(--color-text-3)" }}>
                {lot.currentBid === null ? "BASE" : "CURRENT BID"}
              </div>
              <div
                className="tabular-nums"
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: "120px",
                  lineHeight: "124px",
                  fontWeight: 700,
                }}
              >
                {lot.currentBid ?? lot.baseEffective}
              </div>
              <div style={{ fontSize: "28px", color: "var(--color-primary-text)" }}>
                {lot.leadingTeamName ?? "Waiting for opening bid"}
              </div>
            </div>
          </div>

          <HammerLine
            remainingSeconds={remainingSeconds}
            totalSeconds={snapshot?.settings.timerSeconds ?? 30}
            paused={lot.status === "PAUSED"}
            extended={justExtended}
          />
        </section>
      ) : (
        <section className="ta-card" style={{ padding: "var(--space-8)" }}>
          <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "48px" }}>
            {snapshot?.auctionState === "COMPLETED" ? "Auction Complete" : "Next player coming up"}
          </h2>
        </section>
      )}

      <PointsOnlyFooter />
    </main>
  );
}
