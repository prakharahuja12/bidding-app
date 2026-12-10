"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PointsOnlyFooter } from "../../src/components/AuctionPrimitives";
import { loadSession, type StoredSession } from "../../src/net/session";

interface ResultsPayload {
  eventName: string;
  totalSpent: number;
  totalSales: number;
  teams: Array<{
    teamId: string;
    seniorName: string;
    capacity: number;
    spent: number;
    budgetRemaining: number;
    roster: Array<{ juniorId: string; name: string; rankLabel: string; price: number }>;
  }>;
}

export default function ResultsPage() {
  const router = useRouter();
  const [session] = useState<StoredSession | null>(() => loadSession());
  const [results, setResults] = useState<ResultsPayload | null>(null);
  const [shareToken, setShareToken] = useState<string | null>(null);

  const serverUrl = process.env["NEXT_PUBLIC_SERVER_URL"] ?? "http://localhost:4000";

  useEffect(() => {
    if (!session || session.user.role !== "admin") {
      router.replace("/");
      return;
    }
    void fetch(`${serverUrl}/api/admin/results`, {
      headers: { authorization: `Bearer ${session.token}` },
    })
      .then((r) => r.json())
      .then((data: ResultsPayload) => setResults(data));
  }, [router, serverUrl, session]);

  async function createShareLink() {
    const res = await fetch(`${serverUrl}/api/admin/share`, {
      method: "POST",
      headers: { authorization: `Bearer ${session?.token ?? ""}` },
    });
    const data = (await res.json()) as { token?: string };
    setShareToken(data.token ?? null);
  }

  async function revokeShareLinks() {
    await fetch(`${serverUrl}/api/admin/share/revoke`, {
      method: "POST",
      headers: { authorization: `Bearer ${session?.token ?? ""}` },
    });
    setShareToken(null);
  }

  return (
    <div data-theme="light" style={{ minHeight: "100dvh", background: "var(--color-bg)", color: "var(--color-text-1)" }}>
      <main className="ta-page">
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)" }}>
          <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "28px" }}>
            {results?.eventName ?? "Final Results"}
          </h1>
          <div style={{ display: "flex", gap: "var(--space-2)" }}>
            <button type="button" className="ta-btn-primary" onClick={createShareLink}>
              Create Share Link
            </button>
            <button type="button" className="ta-btn-secondary" onClick={revokeShareLinks}>
              Revoke Share Links
            </button>
            <Link href="/admin/console" className="ta-btn-secondary" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
              Console
            </Link>
          </div>
        </header>

        {shareToken && (
          <div className="ta-card">
            Public results link:{" "}
            <Link href={`/share/${shareToken}`}>{`/share/${shareToken}`}</Link>
          </div>
        )}

        {results && (
          <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "var(--space-3)" }}>
            {results.teams.map((t) => (
              <div key={t.teamId} className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                  <span>{t.seniorName}</span>
                  <span className="tabular-nums">
                    Spent {t.spent} · Left {t.budgetRemaining}
                  </span>
                </div>
                {t.roster.map((m) => (
                  <div key={m.juniorId} style={{ display: "flex", justifyContent: "space-between", fontSize: "14px" }}>
                    <span>
                      {m.name} ({m.rankLabel})
                    </span>
                    <span className="tabular-nums">{m.price}</span>
                  </div>
                ))}
              </div>
            ))}
          </section>
        )}

        <PointsOnlyFooter />
      </main>
    </div>
  );
}
