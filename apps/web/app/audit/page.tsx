"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminShell } from "../../src/components/AdminShell";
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
  const [roleFilter, setRoleFilter] = useState("all");
  const [reasonQuery, setReasonQuery] = useState("");

  const serverUrl = process.env["NEXT_PUBLIC_SERVER_URL"] ?? "http://localhost:4000";

  useEffect(() => {
    if (!session || session.user.role !== "admin") {
      router.replace("/");
      return;
    }
    void fetch(`${serverUrl}/api/admin/audit`, {
      headers: { authorization: `Bearer ${session.token}` },
    })
      .then((r) => r.json())
      .then((data: { entries?: AuditEntry[] }) => setEntries(data.entries ?? []));
  }, [router, serverUrl, session]);

  const filtered = entries.filter((e) => {
    if (roleFilter !== "all" && e.actorRole !== roleFilter) return false;
    if (
      reasonQuery.trim() &&
      !(e.reason ?? "").toLowerCase().includes(reasonQuery.trim().toLowerCase()) &&
      !e.action.toLowerCase().includes(reasonQuery.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  async function downloadCsv() {
    const res = await fetch(`${serverUrl}/api/admin/audit/export`, {
      headers: { authorization: `Bearer ${session?.token ?? ""}` },
    });
    const text = await res.text();
    const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "audit-log.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AdminShell
      active="audit"
      eyebrow="EVENT OPERATIONS  /  ACCOUNTABILITY"
      badge="EVENT RECORD"
      title="Audit Log"
      subtitle="A readable record of bids, decisions and corrections."
      actions={
        <button type="button" className="ta-btn-primary" onClick={downloadCsv}>
          Export CSV
        </button>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "10px" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "13px", fontWeight: 600 }}>
          Who
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            style={{ height: "44px", padding: "0 12px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)", background: "var(--color-surface)" }}
          >
            <option value="all">Everyone</option>
            <option value="admin">Admin</option>
            <option value="senior">Senior</option>
            <option value="junior">Junior</option>
            <option value="system">System</option>
          </select>
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "13px", fontWeight: 600 }}>
          Search reasons or actions
          <input
            type="text"
            placeholder="Search reasons"
            value={reasonQuery}
            onChange={(e) => setReasonQuery(e.target.value)}
            style={{ height: "44px", padding: "0 12px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)", background: "var(--color-surface)" }}
          />
        </label>
      </div>

      <section className="ta-card" style={{ overflowX: "auto", display: "flex", flexDirection: "column", gap: "11px" }}>
        <div>
          <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "19px" }}>
            Event activity
          </h2>
          <p style={{ margin: "3px 0 0", fontSize: "13px", color: "var(--color-text-2)" }}>
            Latest first · {filtered.length} records shown
          </p>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
          <thead>
            <tr style={{ background: "var(--color-raised)", fontSize: "10px", letterSpacing: "0.7px", color: "var(--color-text-3)" }}>
              <th style={{ padding: "8px 10px" }}>TIME</th>
              <th style={{ padding: "8px 10px" }}>WHO</th>
              <th style={{ padding: "8px 10px" }}>ACTION</th>
              <th style={{ padding: "8px 10px" }}>REASON</th>
              <th style={{ padding: "8px 10px" }}>DETAILS</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((e) => (
              <tr key={e.id} style={{ borderBottom: "1px solid var(--color-border)", fontSize: "13px" }}>
                <td className="tabular-nums" style={{ padding: "8px 10px" }}>
                  {new Date(e.ts).toLocaleTimeString()}
                </td>
                <td style={{ padding: "8px 10px" }}>{e.actorRole}</td>
                <td style={{ padding: "8px 10px", fontWeight: 600 }}>{e.action}</td>
                <td style={{ padding: "8px 10px" }}>{e.reason ?? "—"}</td>
                <td style={{ padding: "8px 10px", fontFamily: "monospace", fontSize: "12px" }}>
                  {JSON.stringify(e.payload)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </AdminShell>
  );
}
