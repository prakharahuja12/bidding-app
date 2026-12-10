"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PointsOnlyFooter } from "../../../src/components/AuctionPrimitives";
import { loadSession, type StoredSession } from "../../../src/net/session";

interface CsvError {
  row: number;
  column: string;
  problem: string;
  howToFix: string;
}

export default function AdminSetupPage() {
  const router = useRouter();
  const [session] = useState<StoredSession | null>(() => loadSession());
  const [juniorsCsv, setJuniorsCsv] = useState("");
  const [seniorsCsv, setSeniorsCsv] = useState("");
  const [csvErrors, setCsvErrors] = useState<CsvError[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [feasibility, setFeasibility] = useState<{ message: string; capacities: number[] } | null>(null);
  const [budgetCheck, setBudgetCheck] = useState<{ totalBudgets: number; totalBaseValue: number; band: string; ratio: number } | null>(null);
  const [generatedCodes, setGeneratedCodes] = useState<Array<{ name: string; role: string; code: string }>>([]);

  useEffect(() => {
    if (!session || session.user.role !== "admin") {
      router.replace("/");
    }
  }, [router, session]);

  const serverUrl = process.env["NEXT_PUBLIC_SERVER_URL"] ?? "http://localhost:4000";

  async function postJson<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${serverUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${session?.token ?? ""}`,
      },
      body: JSON.stringify(body),
    });
    return (await res.json()) as T;
  }

  async function getJson<T>(path: string): Promise<T> {
    const res = await fetch(`${serverUrl}${path}`, {
      headers: { authorization: `Bearer ${session?.token ?? ""}` },
    });
    return (await res.json()) as T;
  }

  async function handleImport(kind: "juniors" | "seniors", commit: boolean) {
    setCsvErrors([]);
    setStatusMsg(null);
    const csv = kind === "juniors" ? juniorsCsv : seniorsCsv;
    const data = await postJson<{
      validCount: number;
      errorCount: number;
      errors?: CsvError[];
      committed: boolean;
      message?: string;
    }>(`/api/admin/import/${kind}`, { csv, commit });

    if (data.errors && data.errors.length > 0) {
      setCsvErrors(data.errors);
      setStatusMsg(`Found ${data.errorCount} error(s). Nothing was saved.`);
    } else if (data.committed) {
      setStatusMsg(`Imported ${data.validCount} ${kind}.`);
    } else {
      setStatusMsg(`Validated ${data.validCount} ${kind} rows (ready to commit).`);
    }
  }

  async function loadChecks() {
    const [f, b] = await Promise.all([
      getJson<{ message: string; capacities: number[] }>("/api/admin/teams/feasibility"),
      getJson<{ totalBudgets: number; totalBaseValue: number; band: string; ratio: number }>("/api/admin/budget-check"),
    ]);
    setFeasibility(f);
    setBudgetCheck(b);
  }

  async function handleGenerateCodes() {
    const res = await postJson<{ generated: Array<{ name: string; role: string; code: string }> }>(
      "/api/admin/codes/generate",
      { onlyMissing: true },
    );
    setGeneratedCodes(res.generated ?? []);
  }

  return (
    <div data-theme="light" style={{ minHeight: "100dvh", background: "var(--color-bg)", color: "var(--color-text-1)" }}>
      <main className="ta-page">
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)" }}>
          <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "28px" }}>
            Admin Setup Hub
          </h1>
          <nav style={{ display: "flex", gap: "var(--space-2)" }}>
            <Link href="/admin/console" className="ta-btn-primary" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
              Live Console
            </Link>
          </nav>
        </header>

        {statusMsg && (
          <div className="ta-card" role="status">
            {statusMsg}
          </div>
        )}

        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "var(--space-4)" }}>
          <div className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <h2 style={{ margin: 0, fontSize: "20px" }}>Import Juniors CSV</h2>
            <textarea
              rows={5}
              placeholder="name,rank,skills,branch,bio"
              value={juniorsCsv}
              onChange={(e) => setJuniorsCsv(e.target.value)}
              style={{ width: "100%", padding: "var(--space-2)", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
            />
            <div style={{ display: "flex", gap: "var(--space-2)" }}>
              <button type="button" className="ta-btn-secondary" onClick={() => handleImport("juniors", false)}>
                Validate
              </button>
              <button type="button" className="ta-btn-primary" onClick={() => handleImport("juniors", true)}>
                Commit Juniors
              </button>
            </div>
          </div>

          <div className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <h2 style={{ margin: 0, fontSize: "20px" }}>Import Seniors CSV</h2>
            <textarea
              rows={5}
              placeholder="name,budget"
              value={seniorsCsv}
              onChange={(e) => setSeniorsCsv(e.target.value)}
              style={{ width: "100%", padding: "var(--space-2)", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
            />
            <div style={{ display: "flex", gap: "var(--space-2)" }}>
              <button type="button" className="ta-btn-secondary" onClick={() => handleImport("seniors", false)}>
                Validate
              </button>
              <button type="button" className="ta-btn-primary" onClick={() => handleImport("seniors", true)}>
                Commit Seniors
              </button>
            </div>
          </div>
        </section>

        {csvErrors.length > 0 && (
          <section className="ta-card">
            <h2 style={{ margin: "0 0 var(--space-2)", fontSize: "18px", color: "var(--color-error)" }}>
              CSV Validation Errors
            </h2>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Column</th>
                  <th>Problem</th>
                  <th>How to fix</th>
                </tr>
              </thead>
              <tbody>
                {csvErrors.map((err, i) => (
                  <tr key={i}>
                    <td>{err.row}</td>
                    <td>{err.column}</td>
                    <td>{err.problem}</td>
                    <td>{err.howToFix}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ margin: 0, fontSize: "20px" }}>Feasibility & Budget Check</h2>
            <button type="button" className="ta-btn-secondary" onClick={loadChecks}>
              Refresh Checks
            </button>
          </div>
          {feasibility && <p style={{ margin: 0 }}>{feasibility.message}</p>}
          {budgetCheck && (
            <p style={{ margin: 0 }}>
              Total budgets: <strong>{budgetCheck.totalBudgets}</strong> · Base value:{" "}
              <strong>{budgetCheck.totalBaseValue}</strong> · Ratio: <strong>{budgetCheck.ratio}x</strong> (
              <strong>{budgetCheck.band}</strong>)
            </p>
          )}
        </section>

        <section className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ margin: 0, fontSize: "20px" }}>Login Codes</h2>
            <button type="button" className="ta-btn-primary" onClick={handleGenerateCodes}>
              Generate Missing Codes
            </button>
          </div>
          {generatedCodes.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "var(--space-2)" }}>
              {generatedCodes.map((g, i) => (
                <div key={i} className="ta-card" style={{ padding: "var(--space-2)" }}>
                  <div style={{ fontWeight: 600 }}>{g.name} ({g.role})</div>
                  <div className="tabular-nums" style={{ fontFamily: "monospace", fontSize: "16px" }}>{g.code}</div>
                </div>
              ))}
            </div>
          )}
        </section>

        <PointsOnlyFooter />
      </main>
    </div>
  );
}
