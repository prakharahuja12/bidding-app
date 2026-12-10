"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PointsOnlyFooter } from "../../src/components/AuctionPrimitives";
import { loadSession, type StoredSession } from "../../src/net/session";

interface AuditEntry {
  id: string;
  ts: string;
  actorRole: string;
  action: string;
  reason: string | null;
  payload: Record<string, unknown>;
}

export default function AuditLogPage() {
  const router = useRouter();
  const [session] = useState<StoredSession | null>(() => loadSession());
  const [entries, setEntries] = useState<AuditEntry[]>([]);

  useEffect(() => {
    if (!session || session.user.role !== "admin") {
      router.replace("/");
      return;
    }
    const serverUrl = process.env["NEXT_PUBLIC_SERVER_URL"] ?? "http://localhost:4000";
    void fetch(`${serverUrl}/api/admin/audit`, {
      headers: { authorization: `Bearer ${session.token}` },
    })
      .then((r) => r.json())
      .then((data: { entries?: AuditEntry[] }) => setEntries(data.entries ?? []));
  }, [router, session]);

  return (
    <div data-theme="light" style={{ minHeight: "100dvh", background: "var(--color-bg)", color: "var(--color-text-1)" }}>
      <main className="ta-page">
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "28px" }}>
            Audit Log
          </h1>
          <Link href="/admin/console" className="ta-btn-secondary" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
            Back to Console
          </Link>
        </header>

        <section className="ta-card" style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr>
                <th>Time</th>
                <th>Role</th>
                <th>Action</th>
                <th>Reason</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="tabular-nums">{new Date(e.ts).toLocaleTimeString()}</td>
                  <td>{e.actorRole}</td>
                  <td>{e.action}</td>
                  <td>{e.reason ?? "—"}</td>
                  <td style={{ fontFamily: "monospace", fontSize: "12px" }}>{JSON.stringify(e.payload)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <PointsOnlyFooter />
      </main>
    </div>
  );
}
