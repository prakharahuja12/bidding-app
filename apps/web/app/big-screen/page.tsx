"use client";

import { useState } from "react";
import {
  getTeamIdentity,
  PointsOnlyFooter,
  TierBadge,
} from "../../src/components/AuctionPrimitives";
import { loadSession, type StoredSession } from "../../src/net/session";
import { useAuctionClient } from "../../src/net/useAuctionClient";

export default function BigScreenPage() {
  const [session] = useState<StoredSession | null>(() => loadSession());
  const { connectionState, snapshot, remainingSeconds } = useAuctionClient(
    session?.token ?? null,
  );
  const lot = snapshot?.liveLot ?? null;
  const totalSeconds = snapshot?.settings.timerSeconds ?? 30;
  const pct = totalSeconds > 0 ? Math.max(0, Math.min(100, (remainingSeconds / totalSeconds) * 100)) : 0;

  const totalSeats = snapshot?.teams.reduce((sum, t) => sum + t.capacity, 0) ?? 0;
  const filledSeats = snapshot?.teams.reduce((sum, t) => sum + t.roster.length, 0) ?? 0;

  return (
    <main
      style={{
        minHeight: "100dvh",
        padding: "5vh 5vw",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: "24px",
      }}
    >
      <header style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }} aria-hidden="true">
              <div style={{ height: "4px", width: "30px", background: "var(--color-team-5)" }} />
              <div style={{ height: "4px", width: "22px", background: "var(--color-team-5)" }} />
              <div style={{ height: "4px", width: "14px", background: "var(--color-team-5)" }} />
            </div>
            <span style={{ fontFamily: "var(--font-display)", fontSize: "25px", fontWeight: 700, letterSpacing: "1.75px" }}>
              TEAM AUCTION
            </span>
            <span style={{ fontSize: "19px", fontWeight: 600, letterSpacing: "1.33px", color: "var(--color-text-2)" }}>
              / {(snapshot?.eventName ?? "HACKATHON DRAFT").toUpperCase()}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "12px", fontSize: "19px", fontWeight: 600, letterSpacing: "1.33px" }}>
            <span style={{ color: connectionState === "live" ? "var(--color-success)" : "var(--color-warning)" }}>
              ● {connectionState === "live" ? "LIVE" : connectionState.toUpperCase()}
            </span>
            <span style={{ color: "var(--color-text-2)" }}>
              · ROUND {String(lot?.round ?? 1).padStart(2, "0")}
            </span>
          </div>
        </div>
        <div style={{ height: "1px", background: "var(--color-border)" }} />
      </header>

      {lot ? (
        <section
          className="ta-card"
          style={{
            padding: "26px 32px",
            borderRadius: "14px",
            display: "flex",
            flexDirection: "column",
            gap: "24px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "22px", fontWeight: 600, letterSpacing: "1.54px", color: "var(--color-team-5)" }}>
              ROUND {String(lot.round).padStart(2, "0")}
            </span>
            <TierBadge label={lot.junior.rankLabel} />
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "24px", flexWrap: "wrap" }}>
            <div>
              <h2
                style={{
                  margin: 0,
                  fontFamily: "var(--font-display)",
                  fontSize: "96px",
                  lineHeight: "101px",
                  fontWeight: 700,
                }}
              >
                {lot.junior.name}
              </h2>
              <p style={{ margin: "13px 0 0", fontSize: "26px", color: "var(--color-text-2)" }}>
                {[...lot.junior.skills, lot.junior.branch, `Base ${lot.baseEffective}`]
                  .filter(Boolean)
                  .join("   ·   ")}
              </p>
            </div>

            <div>
              <div style={{ fontSize: "21px", fontWeight: 600, letterSpacing: "1.47px", color: "var(--color-text-2)" }}>
                {lot.currentBid === null ? "BASE" : "CURRENT BID"}
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: "13px" }}>
                <span
                  className="tabular-nums"
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: "160px",
                    lineHeight: "168px",
                    fontWeight: 700,
                  }}
                >
                  {lot.currentBid ?? lot.baseEffective}
                </span>
                <span style={{ fontSize: "37px", fontWeight: 600, color: "var(--color-text-2)" }}>
                  pts
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "25px", fontWeight: 600 }}>
                {lot.leadingTeamName ? `${lot.leadingTeamName} leads` : "Waiting for opening bid"}
              </span>
              <span className="tabular-nums" style={{ fontSize: "24px", fontWeight: 600, letterSpacing: "1.68px" }}>
                {lot.status === "PAUSED" ? `PAUSED · ${remainingSeconds} SECONDS` : `${remainingSeconds} SECONDS`}
              </span>
            </div>
            <div style={{ height: "6px", width: "100%", background: "var(--color-border)", overflow: "hidden" }}>
              <div
                style={{
                  height: "100%",
                  width: `${pct}%`,
                  background: remainingSeconds <= 5 ? "var(--color-urgent)" : "var(--color-team-5)",
                  transition: "width var(--dur-transition) linear",
                }}
              />
            </div>
          </div>
        </section>
      ) : (
        <section className="ta-card" style={{ padding: "32px" }}>
          <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "48px" }}>
            {snapshot?.auctionState === "COMPLETED" ? "Auction Complete" : "Next player coming up"}
          </h2>
        </section>
      )}

      {snapshot && snapshot.teams.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontFamily: "var(--font-display)", fontSize: "29px", fontWeight: 700, letterSpacing: "2.03px" }}>
              THE TEAM BOARD
            </span>
            <span className="tabular-nums" style={{ fontSize: "18px", fontWeight: 600, letterSpacing: "1.26px", color: "var(--color-text-2)" }}>
              {filledSeats} OF {totalSeats} SEATS FILLED
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "16px" }}>
            {snapshot.teams.slice(0, 6).map((team, idx) => {
              const { color } = getTeamIdentity(idx, team.seniorName);
              return (
                <div key={team.id} className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div
                      style={{
                        width: "44px",
                        height: "36px",
                        borderRadius: "10px",
                        background: color,
                        color: "var(--color-on-primary)",
                        fontFamily: "var(--font-display)",
                        fontWeight: 700,
                        fontSize: "20px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {String(idx + 1).padStart(2, "0")}
                    </div>
                    <span style={{ fontFamily: "var(--font-display)", fontSize: "22px", fontWeight: 700 }}>
                      {team.seniorName}
                    </span>
                  </div>

                  <div style={{ display: "flex", gap: "8px" }}>
                    {Array.from({ length: team.capacity }).map((_, sIdx) => {
                      const member = team.roster[sIdx];
                      if (member) {
                        const initials = member.name
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((w) => w[0]?.toUpperCase() ?? "")
                          .join("");
                        return (
                          <div
                            key={member.juniorId}
                            style={{
                              flex: 1,
                              height: "63px",
                              borderRadius: "5px",
                              background: "var(--color-raised)",
                              border: `1px solid ${color}`,
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <span style={{ fontSize: "19px", fontWeight: 600, color }}>{initials}</span>
                            <span className="tabular-nums" style={{ fontSize: "13px", color: "var(--color-text-2)" }}>
                              {member.price} pts
                            </span>
                          </div>
                        );
                      }
                      return (
                        <div
                          key={`empty-${sIdx}`}
                          style={{
                            flex: 1,
                            height: "63px",
                            borderRadius: "5px",
                            background: "var(--color-bg)",
                            border: "1px dashed var(--color-border)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "19px",
                            fontWeight: 600,
                            color: "var(--color-text-2)",
                          }}
                        >
                          {String(sIdx + 1).padStart(2, "0")}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <PointsOnlyFooter />
    </main>
  );
}
