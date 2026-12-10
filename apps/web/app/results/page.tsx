"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminShell } from "../../src/components/AdminShell";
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

  async function downloadFile(endpoint: string, filename: string) {
    const res = await fetch(`${serverUrl}${endpoint}`, {
      headers: { authorization: `Bearer ${session?.token ?? ""}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AdminShell
      active="results"
      eyebrow="EVENT OPERATIONS  /  WRAP-UP"
      badge="FINAL RESULTS"
      title={results?.eventName ?? "Final Results"}
      subtitle="Verified team rosters, points spent, and revocable public share links."
      actions={
        <>
          <button
            type="button"
            className="ta-btn-secondary"
            onClick={() => downloadFile("/api/admin/results/export.csv", "auction-results.csv")}
          >
            Export CSV
          </button>
          <button
            type="button"
            className="ta-btn-secondary"
            onClick={() => downloadFile("/api/admin/results/export.pdf", "auction-results.pdf")}
          >
            Export PDF
          </button>
          <button type="button" className="ta-btn-primary" onClick={createShareLink}>
            Create Share Link
          </button>
          <button type="button" className="ta-btn-secondary" onClick={revokeShareLinks}>
            Revoke Share Links
          </button>
        </>
      }
    >
      {shareToken && (
        <div className="ta-card">
          Public results link:{" "}
          <Link href={`/share/${shareToken}`}>{`/share/${shareToken}`}</Link>
        </div>
      )}

      {results && (
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" }}>
          {results.teams.map((t) => (
            <div key={t.teamId} className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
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
    </AdminShell>
  );
}
