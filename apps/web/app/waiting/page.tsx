"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PointsOnlyFooter } from "../../src/components/AuctionPrimitives";
import { loadSession, routeForRole, type StoredSession } from "../../src/net/session";
import { useAuctionClient } from "../../src/net/useAuctionClient";

export default function WaitingRoomPage() {
  const router = useRouter();
  const [session] = useState<StoredSession | null>(() => loadSession());

  useEffect(() => {
    if (!session) {
      router.replace("/");
    }
  }, [router, session]);

  const { connectionState, snapshot } = useAuctionClient(session?.token ?? null);

  useEffect(() => {
    if (snapshot && snapshot.auctionState === "PLAYER_LIVE" && session) {
      router.replace(routeForRole(session.user.role));
    }
  }, [router, session, snapshot]);

  const myTeam = snapshot?.teams.find((t) => t.seniorId === session?.user.id);
  const seatCount = myTeam?.capacity ?? 5;

  return (
    <main className="ta-page" style={{ maxWidth: "460px", justifyContent: "space-between", padding: "20px 16px 16px" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <header style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.66px" }}>
              TEAM AUCTION
            </span>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "10px",
                fontWeight: 600,
                letterSpacing: "0.6px",
                color: connectionState === "live" ? "var(--color-you)" : "var(--color-warning)",
              }}
            >
              <span>●</span>
              {connectionState === "live" ? "CONNECTED" : connectionState.toUpperCase()}
            </span>
          </div>
          <div style={{ height: "1px", background: "var(--color-border)" }} />
        </header>

        <section style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
          <span style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.66px", color: "var(--color-team-5)" }}>
            {snapshot?.eventName?.toUpperCase() ?? "HACKATHON DRAFT"} / 01
          </span>
          <h1
            style={{
              margin: 0,
              fontFamily: "var(--font-display)",
              fontSize: "45px",
              lineHeight: "48px",
              fontWeight: 700,
            }}
          >
            Starting soon.
          </h1>
          <p style={{ margin: 0, fontSize: "14px", color: "var(--color-text-2)" }}>
            The auctioneer will open the first lot.
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", fontWeight: 600, color: "var(--color-text-2)" }}>
            <span style={{ color: "var(--color-team-5)" }}>●</span>
            <span>{snapshot ? `${snapshot.teams.length} teams in the room` : "Connecting to room..."}</span>
          </div>
        </section>

        {session && (
          <section className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "12px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div
                style={{
                  width: "44px",
                  height: "44px",
                  borderRadius: "10px",
                  background: "var(--color-mint-tint)",
                  border: "1px solid var(--color-team-5)",
                  color: "var(--color-team-5)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: "var(--font-display)",
                  fontWeight: 700,
                  fontSize: "17px",
                }}
              >
                ⬢
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: "18px" }}>
                  {session.user.name}
                </div>
                <div style={{ fontSize: "10px", fontWeight: 600, letterSpacing: "0.6px", color: "var(--color-text-3)" }}>
                  {session.user.role.toUpperCase()} / ACCESS
                </div>
              </div>
              <span
                style={{
                  padding: "5px 8px",
                  borderRadius: "4px",
                  background: "var(--color-mint-tint)",
                  color: "var(--color-you)",
                  fontSize: "10px",
                  fontWeight: 600,
                  letterSpacing: "0.6px",
                }}
              >
                YOU
              </span>
            </div>

            {myTeam && (
              <>
                <div style={{ display: "flex", gap: "6px" }}>
                  {Array.from({ length: seatCount }).map((_, idx) => (
                    <div
                      key={idx}
                      style={{
                        flex: 1,
                        height: "48px",
                        borderRadius: "5px",
                        border: "1px dashed var(--color-border)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "var(--color-text-3)",
                      }}
                    >
                      {String(idx + 1).padStart(2, "0")}
                    </div>
                  ))}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.66px", color: "var(--color-text-3)" }}>
                    STARTING BUDGET
                  </span>
                  <span className="tabular-nums" style={{ fontFamily: "var(--font-display)", fontSize: "20px", fontWeight: 700 }}>
                    {snapshot?.selfBudget?.budgetRemaining ?? 0} pts
                  </span>
                </div>
              </>
            )}
          </section>
        )}

        <section className="ta-card" style={{ padding: "12px", display: "flex", flexDirection: "column", gap: "5px" }}>
          <span style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.66px", color: "var(--color-text-3)" }}>
            ROUND ONE
          </span>
          <p style={{ margin: 0, fontSize: "14px", color: "var(--color-text-2)" }}>
            Keep enough points for your open seats.
          </p>
        </section>
      </div>

      <footer style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <div style={{ height: "1px", background: "var(--color-border)" }} />
        <Link
          href={session ? routeForRole(session.user.role) : "/live"}
          className="ta-btn-secondary"
          style={{ textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "center" }}
        >
          Open live stage ↗
        </Link>
        <PointsOnlyFooter />
      </footer>
    </main>
  );
}
