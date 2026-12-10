"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ConnectionPill,
  LotStage,
  PointsOnlyFooter,
  TeamSeatCard,
} from "../../../src/components/AuctionPrimitives";
import { loadSession, type StoredSession } from "../../../src/net/session";
import { useAuctionClient } from "../../../src/net/useAuctionClient";

export default function AdminConsolePage() {
  const router = useRouter();
  const [session] = useState<StoredSession | null>(() => loadSession());
  const [pauseReason, setPauseReason] = useState("Short break");
  const [undoReason, setUndoReason] = useState("Admin correction");
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!session || session.user.role !== "admin") {
      router.replace("/");
    }
  }, [router, session]);

  const { connectionState, snapshot, remainingSeconds, justExtended } = useAuctionClient(
    session?.token ?? null,
  );

  const serverUrl = process.env["NEXT_PUBLIC_SERVER_URL"] ?? "http://localhost:4000";

  async function callAdmin(path: string, body?: unknown) {
    setActionMsg(null);
    const res = await fetch(`${serverUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${session?.token ?? ""}`,
      },
      body: body ? JSON.stringify(body) : "{}",
    });
    const data = (await res.json()) as { message?: string };
    if (!res.ok) {
      setActionMsg(data.message ?? "Action failed.");
    } else {
      setActionMsg(`Completed: ${path}`);
    }
  }

  return (
    <div data-theme="light" style={{ minHeight: "100dvh", background: "var(--color-bg)", color: "var(--color-text-1)" }}>
      <main className="ta-page">
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)" }}>
          <div>
            <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "28px" }}>
              Admin Console
            </h1>
            <p style={{ margin: 0, fontSize: "14px", color: "var(--color-text-2)" }}>
              State: <strong>{snapshot?.auctionState ?? "LOADING"}</strong>
            </p>
          </div>
          <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
            <Link href="/admin/setup" className="ta-btn-secondary" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
              Setup Hub
            </Link>
            <Link href="/live" className="ta-btn-secondary" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
              Live View
            </Link>
            <ConnectionPill state={connectionState} />
          </div>
        </header>

        {actionMsg && (
          <div className="ta-card" role="status">
            {actionMsg}
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "var(--space-4)" }}>
          <section className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <h2 style={{ margin: 0, fontSize: "20px" }}>Live Controls</h2>
            <button type="button" className="ta-btn-primary" onClick={() => callAdmin("/api/admin/auction/start")}>
              Start / Next Player
            </button>
            <div style={{ display: "flex", gap: "var(--space-2)" }}>
              <input
                type="text"
                value={pauseReason}
                onChange={(e) => setPauseReason(e.target.value)}
                aria-label="Pause reason"
                style={{ flex: 1, padding: "var(--space-2)", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
              <button type="button" className="ta-btn-secondary" onClick={() => callAdmin("/api/admin/auction/pause", { reason: pauseReason })}>
                Pause
              </button>
              <button type="button" className="ta-btn-secondary" onClick={() => callAdmin("/api/admin/auction/resume")}>
                Resume
              </button>
            </div>
            <div style={{ display: "flex", gap: "var(--space-2)" }}>
              <input
                type="text"
                value={undoReason}
                onChange={(e) => setUndoReason(e.target.value)}
                aria-label="Undo reason"
                style={{ flex: 1, padding: "var(--space-2)", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
              <button type="button" className="ta-btn-secondary" onClick={() => callAdmin("/api/admin/auction/undo", { reason: undoReason })}>
                Undo Last Sale
              </button>
            </div>
            <button type="button" className="ta-btn-secondary" onClick={() => callAdmin("/api/admin/auction/unsold")}>
              Process Unsold Pool
            </button>
            <button type="button" className="ta-btn-secondary" onClick={() => callAdmin("/api/admin/auction/end")}>
              End Auction
            </button>
          </section>

          <section style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <LotStage
              lot={snapshot?.liveLot ?? null}
              remainingSeconds={remainingSeconds}
              totalSeconds={snapshot?.settings.timerSeconds ?? 30}
              justExtended={justExtended}
            />
            {snapshot?.queue && (
              <div className="ta-card">
                <h2 style={{ margin: "0 0 var(--space-2)", fontSize: "18px" }}>
                  Queue ({snapshot.queue.length})
                </h2>
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
                  {snapshot.queue.slice(0, 6).map((q) => (
                    <div key={q.lotId} style={{ fontSize: "14px" }}>
                      #{q.position} {q.junior.name} ({q.junior.rankLabel}) · Base {q.baseEffective}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <h2 style={{ margin: 0, fontSize: "20px" }}>Real-Time Monitor</h2>
            {snapshot?.teams.map((t, i) => (
              <TeamSeatCard key={t.id} team={t} index={i} />
            ))}
          </section>
        </div>

        <PointsOnlyFooter />
      </main>
    </div>
  );
}
