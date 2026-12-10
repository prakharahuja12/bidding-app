"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ConnectionPill,
  LotStage,
  PointsOnlyFooter,
  TeamSeatCard,
} from "../../src/components/AuctionPrimitives";
import { loadSession, type StoredSession } from "../../src/net/session";
import { useAuctionClient } from "../../src/net/useAuctionClient";

export default function LiveViewPage() {
  const router = useRouter();
  const [session] = useState<StoredSession | null>(() => loadSession());
  const [muted, setMuted] = useState(true);
  const [tab, setTab] = useState<"stage" | "teams" | "queue">("stage");

  useEffect(() => {
    if (!session) {
      router.replace("/");
    }
  }, [router, session]);

  const { connectionState, snapshot, remainingSeconds, justExtended, lastToast } = useAuctionClient(
    session?.token ?? null,
  );

  return (
    <main className="ta-page">
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "24px" }}>
            {snapshot?.eventName ?? "Live Auction"}
          </h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
          <button
            type="button"
            className="ta-btn-secondary"
            aria-pressed={!muted}
            onClick={() => setMuted((m) => !m)}
          >
            {muted ? "Sound: Off" : "Sound: On"}
          </button>
          <ConnectionPill state={connectionState} />
        </div>
      </header>

      <nav style={{ display: "flex", gap: "var(--space-2)" }} aria-label="Spectator views">
        <button
          type="button"
          className={tab === "stage" ? "ta-btn-primary" : "ta-btn-secondary"}
          style={{ minHeight: "44px", padding: "var(--space-2) var(--space-3)" }}
          onClick={() => setTab("stage")}
        >
          Live Stage
        </button>
        <button
          type="button"
          className={tab === "teams" ? "ta-btn-primary" : "ta-btn-secondary"}
          style={{ minHeight: "44px", padding: "var(--space-2) var(--space-3)" }}
          onClick={() => setTab("teams")}
        >
          Teams ({snapshot?.teams.length ?? 0})
        </button>
        {snapshot?.queue && (
          <button
            type="button"
            className={tab === "queue" ? "ta-btn-primary" : "ta-btn-secondary"}
            style={{ minHeight: "44px", padding: "var(--space-2) var(--space-3)" }}
            onClick={() => setTab("queue")}
          >
            Upcoming ({snapshot.queue.length})
          </button>
        )}
      </nav>

      {snapshot?.pauseReason && (
        <div
          role="status"
          style={{
            padding: "var(--space-3)",
            borderRadius: "var(--radius-chip)",
            background: "var(--color-raised)",
            border: "1px solid var(--color-warning)",
            color: "var(--color-warning)",
            fontWeight: 600,
          }}
        >
          Auction paused: {snapshot.pauseReason}
        </div>
      )}

      {lastToast && (
        <div
          aria-live="polite"
          style={{
            padding: "var(--space-2) var(--space-3)",
            borderRadius: "var(--radius-chip)",
            background: "var(--color-raised)",
            border: "1px solid var(--color-border)",
          }}
        >
          {lastToast}
        </div>
      )}

      {tab === "stage" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "var(--space-4)" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <LotStage
              lot={snapshot?.liveLot ?? null}
              remainingSeconds={remainingSeconds}
              totalSeconds={snapshot?.settings.timerSeconds ?? 30}
              justExtended={justExtended}
            />

            <section className="ta-card" aria-label="Recent sales">
              <h2 style={{ margin: "0 0 var(--space-2)", fontSize: "18px" }}>Recent Sales</h2>
              {snapshot && snapshot.recentSales.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                  {snapshot.recentSales.map((s) => (
                    <div
                      key={s.lotId}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        padding: "var(--space-2) var(--space-3)",
                        borderRadius: "var(--radius-chip)",
                        background: "var(--color-raised)",
                      }}
                    >
                      <span>
                        {s.juniorName} → <strong>{s.seniorName}</strong>
                      </span>
                      <span className="tabular-nums" style={{ fontWeight: 600 }}>
                        {s.price}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, color: "var(--color-text-3)" }}>
                  No sales yet. Completed lots will appear here.
                </p>
              )}
            </section>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            {snapshot?.teams.map((team, idx) => (
              <TeamSeatCard key={team.id} team={team} index={idx} />
            ))}
          </div>
        </div>
      )}

      {tab === "teams" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "var(--space-3)" }}>
          {snapshot?.teams.map((team, idx) => (
            <TeamSeatCard key={team.id} team={team} index={idx} />
          ))}
        </div>
      )}

      {tab === "queue" && snapshot?.queue && (
        <section className="ta-card" aria-label="Upcoming queue">
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            {snapshot.queue.map((item) => (
              <div
                key={item.lotId}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "var(--space-2) var(--space-3)",
                  borderRadius: "var(--radius-chip)",
                  background: "var(--color-raised)",
                }}
              >
                <span>
                  #{item.position} · {item.junior.name} ({item.junior.rankLabel})
                </span>
                <span className="tabular-nums">Base {item.baseEffective}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <PointsOnlyFooter />
    </main>
  );
}
