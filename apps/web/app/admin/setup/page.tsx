"use client";

import type { EventSettings, OrderMode, UnsoldPolicy } from "@team-auction/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { AdminShell, type AdminNavKey } from "../../../src/components/AdminShell";
import { clearSession, loadSession, type StoredSession } from "../../../src/net/session";

interface CsvError {
  row: number;
  column: string;
  problem: string;
  howToFix: string;
}

interface RankRow {
  id: string;
  code: string;
  displayLabel: string;
  baseValue: number;
  increment: number;
  quickBids: number[];
  sort: number;
}

interface TeamRow {
  id: string;
  seniorId: string;
  seniorName: string;
  capacity: number;
  budgetInitial: number;
  budgetRemaining: number;
}

interface UserRow {
  id: string;
  role: string;
  name: string;
  hasCode: boolean;
  revokedAt: string | null;
}

function SetupHubInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = (searchParams.get("tab") ?? "participants") as AdminNavKey;
  const activeTab: AdminNavKey = [
    "participants",
    "ranks",
    "teams",
    "budget",
    "settings",
    "codes",
  ].includes(tabParam)
    ? tabParam
    : "participants";

  const [session] = useState<StoredSession | null>(() => loadSession());
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 01 Participants
  const [newJuniorName, setNewJuniorName] = useState("");
  const [newJuniorRankId, setNewJuniorRankId] = useState("");
  const [newJuniorSkills, setNewJuniorSkills] = useState("");
  const [newJuniorBranch, setNewJuniorBranch] = useState("");
  const [newSeniorName, setNewSeniorName] = useState("");
  const [newSeniorBudget, setNewSeniorBudget] = useState("150");
  const [juniorsCsv, setJuniorsCsv] = useState("");
  const [seniorsCsv, setSeniorsCsv] = useState("");
  const [csvErrors, setCsvErrors] = useState<CsvError[]>([]);

  // 02 Ranks
  const [ranksList, setRanksList] = useState<RankRow[]>([]);

  // 03 Teams & 04 Budget
  const [teamsList, setTeamsList] = useState<TeamRow[]>([]);
  const [teamSizeInput, setTeamSizeInput] = useState("");
  const [feasibility, setFeasibility] = useState<{
    fits: boolean;
    message: string;
    capacities: number[];
  } | null>(null);
  const [budgetCheck, setBudgetCheck] = useState<{
    totalBudgets: number;
    totalBaseValue: number;
    avgBudgetPerSlot: number;
    avgBasePerSlot: number;
    band: string;
    ratio: number;
  } | null>(null);

  // 05 Settings
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [resetConfirm, setResetConfirm] = useState("");

  // 06 Login Codes
  const [usersList, setUsersList] = useState<UserRow[]>([]);
  const [generatedCodes, setGeneratedCodes] = useState<
    Array<{ name: string; role: string; code: string }>
  >([]);

  const serverUrl = process.env["NEXT_PUBLIC_SERVER_URL"] ?? "http://localhost:4000";

  const apiCall = useCallback(
    async <T,>(method: string, path: string, body?: unknown): Promise<T | null> => {
      setErrorMsg(null);
      try {
        const res = await fetch(`${serverUrl}${path}`, {
          method,
          credentials: "include",
          headers: {
            ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
            ...(session?.token ? { authorization: `Bearer ${session.token}` } : {}),
          },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        });
        if (res.status === 401) {
          clearSession();
          router.replace("/");
          return null;
        }
        const data = (await res.json()) as T & { message?: string };
        if (!res.ok) {
          setErrorMsg(data.message ?? `Request failed (${res.status})`);
          return null;
        }
        return data;
      } catch {
        setErrorMsg("Unable to reach the auction server.");
        return null;
      }
    },
    [router, serverUrl, session?.token],
  );

  useEffect(() => {
    if (!session || session.user.role !== "admin") {
      router.replace("/");
    }
  }, [router, session]);

  useEffect(() => {
    if (!session || session.user.role !== "admin") return;
    setStatusMsg(null);
    setErrorMsg(null);

    if (activeTab === "participants") {
      void apiCall<{ ranks: RankRow[] }>("GET", "/api/admin/ranks").then((d) => {
        if (d) {
          setRanksList(d.ranks);
          if (d.ranks[0] && !newJuniorRankId) {
            setNewJuniorRankId(d.ranks[0].id);
          }
        }
      });
      void apiCall<{ users: UserRow[] }>("GET", "/api/admin/users").then((d) => {
        if (d) setUsersList(d.users);
      });
    } else if (activeTab === "ranks") {
      void apiCall<{ ranks: RankRow[] }>("GET", "/api/admin/ranks").then((d) => {
        if (d) setRanksList(d.ranks);
      });
    } else if (activeTab === "teams") {
      void apiCall<{ teams: TeamRow[] }>("GET", "/api/admin/teams").then((d) => {
        if (d) setTeamsList(d.teams);
      });
      void apiCall<{ fits: boolean; message: string; capacities: number[] }>(
        "GET",
        "/api/admin/teams/feasibility",
      ).then((d) => {
        if (d) setFeasibility(d);
      });
    } else if (activeTab === "budget") {
      void apiCall<{
        totalBudgets: number;
        totalBaseValue: number;
        avgBudgetPerSlot: number;
        avgBasePerSlot: number;
        band: string;
        ratio: number;
      }>("GET", "/api/admin/budget-check").then((d) => {
        if (d) setBudgetCheck(d);
      });
    } else if (activeTab === "settings") {
      void apiCall<{ settings: EventSettings }>("GET", "/api/admin/settings").then((d) => {
        if (d) setSettings(d.settings);
      });
    } else if (activeTab === "codes") {
      void apiCall<{ users: UserRow[] }>("GET", "/api/admin/users").then((d) => {
        if (d) setUsersList(d.users);
      });
    }
  }, [activeTab, apiCall, session]);

  async function handleAddSingleJunior() {
    if (!newJuniorName.trim()) {
      setErrorMsg("Please enter the junior's name.");
      return;
    }
    const skills = newJuniorSkills
      .split(/[,;|]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await apiCall<{ junior: { id: string; name: string; rank: string } }>(
      "POST",
      "/api/admin/juniors",
      {
        name: newJuniorName.trim(),
        ...(newJuniorRankId ? { rankId: newJuniorRankId } : {}),
        skills,
        branch: newJuniorBranch.trim() || null,
      },
    );
    if (res) {
      setNewJuniorName("");
      setNewJuniorSkills("");
      setNewJuniorBranch("");
      setStatusMsg(`Added junior: ${res.junior.name} (${res.junior.rank}).`);
      const refreshed = await apiCall<{ users: UserRow[] }>("GET", "/api/admin/users");
      if (refreshed) setUsersList(refreshed.users);
    }
  }

  async function handleAddSingleSenior() {
    if (!newSeniorName.trim()) {
      setErrorMsg("Please enter the senior's name.");
      return;
    }
    const budget = Number(newSeniorBudget.trim() || "150");
    const res = await apiCall<{ senior: { id: string; name: string; budget: number } }>(
      "POST",
      "/api/admin/seniors",
      {
        name: newSeniorName.trim(),
        budget: Number.isInteger(budget) && budget >= 0 ? budget : 150,
      },
    );
    if (res) {
      setNewSeniorName("");
      setStatusMsg(`Added senior: ${res.senior.name} (${res.senior.budget} pts).`);
      const refreshed = await apiCall<{ users: UserRow[] }>("GET", "/api/admin/users");
      if (refreshed) setUsersList(refreshed.users);
    }
  }

  function normalizeBulkCsv(raw: string, kind: "juniors" | "seniors"): string {
    const trimmed = raw.trim();
    if (!trimmed) return "";
    const firstLine = trimmed.split(/\r?\n/)[0]?.toLowerCase() ?? "";
    if (firstLine.includes("name")) {
      return trimmed;
    }
    // Support typing plain names (one per line) without CSV headers
    const defaultTier = ranksList[0]?.displayLabel ?? "Tier 1";
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (kind === "juniors") {
      return [
        "name,rank",
        ...lines.map((l) => (l.includes(",") ? l : `${l},${defaultTier}`)),
      ].join("\n");
    }
    return ["name,budget", ...lines.map((l) => (l.includes(",") ? l : `${l},150`))].join("\n");
  }

  async function handleImport(kind: "juniors" | "seniors", commit: boolean) {
    setCsvErrors([]);
    setStatusMsg(null);
    setErrorMsg(null);
    const rawCsv = kind === "juniors" ? juniorsCsv : seniorsCsv;
    const csv = normalizeBulkCsv(rawCsv, kind);
    const res = await fetch(`${serverUrl}/api/admin/import/${kind}`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(session?.token ? { authorization: `Bearer ${session.token}` } : {}),
      },
      body: JSON.stringify({ csv, commit }),
    });
    if (res.status === 401) {
      clearSession();
      router.replace("/");
      return;
    }
    const data = (await res.json()) as {
      validCount?: number;
      errorCount?: number;
      errors?: CsvError[];
      committed?: boolean;
      message?: string;
    };

    if (data.errors && data.errors.length > 0) {
      setCsvErrors(data.errors);
      setStatusMsg(`Found ${data.errorCount} error(s). Nothing was saved.`);
    } else if (!res.ok) {
      setErrorMsg(data.message ?? "Could not add list.");
    } else if (data.committed) {
      setStatusMsg(`Added ${data.validCount} ${kind}.`);
      if (kind === "juniors") setJuniorsCsv("");
      else setSeniorsCsv("");
      const refreshed = await apiCall<{ users: UserRow[] }>("GET", "/api/admin/users");
      if (refreshed) setUsersList(refreshed.users);
    } else {
      setStatusMsg(`Validated ${data.validCount} ${kind} rows (ready to add).`);
    }
  }

  async function saveRanks() {
    const res = await apiCall<{ ranks: RankRow[] }>("PUT", "/api/admin/ranks", {
      ranks: ranksList,
    });
    if (res) {
      setRanksList(res.ranks);
      setStatusMsg("Ranks saved.");
    }
  }

  async function checkTeamsFeasibility() {
    const query = teamSizeInput.trim() ? `?teamSize=${encodeURIComponent(teamSizeInput.trim())}` : "";
    const d = await apiCall<{ fits: boolean; message: string; capacities: number[] }>(
      "GET",
      `/api/admin/teams/feasibility${query}`,
    );
    if (d) setFeasibility(d);
  }

  async function applySuggestedCapacities() {
    if (!feasibility || teamsList.length === 0) return;
    const capacities = teamsList.map((t, i) => ({
      teamId: t.id,
      capacity: feasibility.capacities[i] ?? feasibility.capacities[0] ?? 1,
    }));
    const res = await apiCall<{ ok: boolean }>("PUT", "/api/admin/teams/capacities", {
      capacities,
    });
    if (res) {
      setStatusMsg("Team capacities updated.");
      const refreshed = await apiCall<{ teams: TeamRow[] }>("GET", "/api/admin/teams");
      if (refreshed) setTeamsList(refreshed.teams);
    }
  }

  async function updateTeamBudget(teamId: string, budget: number) {
    const res = await apiCall<{ team: TeamRow }>("PATCH", `/api/admin/teams/${teamId}/budget`, {
      budget,
    });
    if (res) {
      setStatusMsg("Team budget updated.");
      setTeamsList((prev) =>
        prev.map((t) =>
          t.id === teamId
            ? { ...t, budgetInitial: res.team.budgetInitial, budgetRemaining: res.team.budgetRemaining }
            : t,
        ),
      );
    }
  }

  async function saveSettings() {
    if (!settings) return;
    const res = await apiCall<{ settings: EventSettings }>("PATCH", "/api/admin/settings", settings);
    if (res) {
      setSettings(res.settings);
      setStatusMsg("Rules and settings saved.");
    }
  }

  async function createPractice() {
    const res = await apiCall<{ practiceEventId: string; adminCode: string }>(
      "POST",
      "/api/admin/practice/create",
      {},
    );
    if (res) {
      setStatusMsg(`Practice event created. Practice admin code: ${res.adminCode}`);
    }
  }

  async function resetEvent() {
    const res = await apiCall<{ ok: boolean }>("POST", "/api/admin/event/reset", {
      confirmName: resetConfirm,
    });
    if (res) {
      setResetConfirm("");
      setStatusMsg("Event reset complete.");
    }
  }

  async function handleGenerateCodes() {
    const res = await apiCall<{ generated: Array<{ name: string; role: string; code: string }> }>(
      "POST",
      "/api/admin/codes/generate",
      { onlyMissing: true },
    );
    if (res) {
      setGeneratedCodes(res.generated);
      setStatusMsg(`Generated ${res.generated.length} new code(s).`);
      const refreshed = await apiCall<{ users: UserRow[] }>("GET", "/api/admin/users");
      if (refreshed) setUsersList(refreshed.users);
    }
  }

  async function handleRevoke(userId: string) {
    const res = await apiCall<{ ok: boolean }>("POST", `/api/admin/codes/${userId}/revoke`, {});
    if (res) {
      setStatusMsg("Login code revoked.");
      const refreshed = await apiCall<{ users: UserRow[] }>("GET", "/api/admin/users");
      if (refreshed) setUsersList(refreshed.users);
    }
  }

  async function handleReissue(userId: string) {
    const res = await apiCall<{ userId: string; name: string; role: string; code: string }>(
      "POST",
      `/api/admin/codes/${userId}/reissue`,
      {},
    );
    if (res) {
      setGeneratedCodes((prev) => [{ name: res.name, role: res.role, code: res.code }, ...prev]);
      setStatusMsg(`Reissued code for ${res.name}.`);
      const refreshed = await apiCall<{ users: UserRow[] }>("GET", "/api/admin/users");
      if (refreshed) setUsersList(refreshed.users);
    }
  }

  return (
    <AdminShell
      active={activeTab}
      eyebrow="SETUP HUB  /  PRE-EVENT CONFIGURATION"
      badge={activeTab.toUpperCase()}
      title="Admin Setup Hub"
      subtitle="Add participants, configure ranks & teams, verify budgets, and issue login codes."
      actions={
        <Link
          href="/admin/console"
          className="ta-btn-primary"
          style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
        >
          Open Live Console
        </Link>
      }
    >
      {statusMsg && (
        <div className="ta-card" role="status" style={{ borderColor: "var(--color-success)" }}>
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="ta-card" role="alert" style={{ borderColor: "var(--color-error)", color: "var(--color-error)" }}>
          {errorMsg}
        </div>
      )}

      {activeTab === "participants" && (
        <>
          <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "16px" }}>
            <div className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "19px" }}>
                Add Junior
              </h2>
              <input
                type="text"
                placeholder="Junior full name"
                value={newJuniorName}
                onChange={(e) => setNewJuniorName(e.target.value)}
                style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
              <select
                value={newJuniorRankId}
                onChange={(e) => setNewJuniorRankId(e.target.value)}
                aria-label="Junior tier"
                style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)", background: "var(--color-surface)" }}
              >
                {ranksList.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.displayLabel} (Base {r.baseValue})
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Skills (optional, e.g. React, Python)"
                value={newJuniorSkills}
                onChange={(e) => setNewJuniorSkills(e.target.value)}
                style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
              <input
                type="text"
                placeholder="Branch (optional, e.g. CSE)"
                value={newJuniorBranch}
                onChange={(e) => setNewJuniorBranch(e.target.value)}
                style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
              <button type="button" className="ta-btn-primary" onClick={handleAddSingleJunior}>
                Add Junior
              </button>
            </div>

            <div className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "19px" }}>
                Add Senior
              </h2>
              <input
                type="text"
                placeholder="Senior / Team name"
                value={newSeniorName}
                onChange={(e) => setNewSeniorName(e.target.value)}
                style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
              <input
                type="number"
                placeholder="Starting budget (points)"
                value={newSeniorBudget}
                onChange={(e) => setNewSeniorBudget(e.target.value)}
                style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
              <button type="button" className="ta-btn-primary" onClick={handleAddSingleSenior}>
                Add Senior
              </button>
            </div>
          </section>

          <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "16px" }}>
            <div className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "19px" }}>
                Bulk Add Juniors
              </h2>
              <textarea
                rows={5}
                placeholder="Type names (one per line) or paste CSV: name,rank,skills,branch,bio"
                value={juniorsCsv}
                onChange={(e) => setJuniorsCsv(e.target.value)}
                style={{ width: "100%", padding: "8px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
              <div style={{ display: "flex", gap: "8px" }}>
                <button type="button" className="ta-btn-secondary" onClick={() => handleImport("juniors", false)}>
                  Check List
                </button>
                <button type="button" className="ta-btn-primary" onClick={() => handleImport("juniors", true)}>
                  Add All Juniors
                </button>
              </div>
            </div>

            <div className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "19px" }}>
                Bulk Add Seniors
              </h2>
              <textarea
                rows={5}
                placeholder="Type names (one per line) or paste CSV: name,budget"
                value={seniorsCsv}
                onChange={(e) => setSeniorsCsv(e.target.value)}
                style={{ width: "100%", padding: "8px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
              <div style={{ display: "flex", gap: "8px" }}>
                <button type="button" className="ta-btn-secondary" onClick={() => handleImport("seniors", false)}>
                  Check List
                </button>
                <button type="button" className="ta-btn-primary" onClick={() => handleImport("seniors", true)}>
                  Add All Seniors
                </button>
              </div>
            </div>
          </section>

          {usersList.length > 0 && (
            <section className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "18px" }}>
                Added Participants ({usersList.filter((u) => u.role !== "admin").length})
              </h2>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {usersList
                  .filter((u) => u.role !== "admin")
                  .map((u) => (
                    <span
                      key={u.id}
                      style={{
                        padding: "4px 10px",
                        borderRadius: "var(--radius-chip)",
                        background: "var(--color-raised)",
                        fontSize: "13px",
                      }}
                    >
                      {u.name} ({u.role})
                    </span>
                  ))}
              </div>
            </section>
          )}

          {csvErrors.length > 0 && (
            <section className="ta-card">
              <h2 style={{ margin: "0 0 8px", fontSize: "18px", color: "var(--color-error)" }}>
                List Validation Errors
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
        </>
      )}

      {activeTab === "ranks" && (
        <section className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "19px" }}>
              Ranks & Tiers
            </h2>
            <button type="button" className="ta-btn-primary" onClick={saveRanks}>
              Save Ranks
            </button>
          </div>
          {ranksList.map((r, idx) => (
            <div key={r.id} style={{ display: "grid", gridTemplateColumns: "80px 1fr 120px 120px", gap: "8px", alignItems: "center" }}>
              <span style={{ fontWeight: 600 }}>{r.code}</span>
              <input
                type="text"
                value={r.displayLabel}
                aria-label={`${r.code} label`}
                onChange={(e) => {
                  const val = e.target.value;
                  setRanksList((prev) => prev.map((x, i) => (i === idx ? { ...x, displayLabel: val } : x)));
                }}
                style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
              <input
                type="number"
                value={r.baseValue}
                aria-label={`${r.code} base value`}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setRanksList((prev) => prev.map((x, i) => (i === idx ? { ...x, baseValue: val } : x)));
                }}
                style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
              <input
                type="number"
                value={r.increment}
                aria-label={`${r.code} increment`}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setRanksList((prev) => prev.map((x, i) => (i === idx ? { ...x, increment: val } : x)));
                }}
                style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
            </div>
          ))}
        </section>
      )}

      {activeTab === "teams" && (
        <section className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
            <input
              type="number"
              placeholder="Target team size (optional)"
              value={teamSizeInput}
              onChange={(e) => setTeamSizeInput(e.target.value)}
              style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
            />
            <button type="button" className="ta-btn-secondary" onClick={checkTeamsFeasibility}>
              Check Feasibility
            </button>
            <button type="button" className="ta-btn-primary" onClick={applySuggestedCapacities}>
              Apply Suggested Capacities
            </button>
          </div>
          {feasibility && <p style={{ margin: 0 }}>{feasibility.message}</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {teamsList.map((t) => (
              <div key={t.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: "var(--radius-chip)", background: "var(--color-raised)" }}>
                <span>
                  <strong>{t.seniorName}</strong> · Capacity: {t.capacity}
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span>Budget: {t.budgetRemaining}</span>
                  <button
                    type="button"
                    className="ta-btn-secondary"
                    onClick={() => updateTeamBudget(t.id, t.budgetInitial + 50)}
                  >
                    +50 pts
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === "budget" && (
        <section className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "19px" }}>
            Budget Calculator
          </h2>
          {budgetCheck ? (
            <>
              <p style={{ margin: 0 }}>
                Total budgets: <strong>{budgetCheck.totalBudgets}</strong> · Total base value:{" "}
                <strong>{budgetCheck.totalBaseValue}</strong>
              </p>
              <p style={{ margin: 0 }}>
                Avg budget/slot: <strong>{budgetCheck.avgBudgetPerSlot}</strong> · Avg base/slot:{" "}
                <strong>{budgetCheck.avgBasePerSlot}</strong>
              </p>
              <p style={{ margin: 0 }}>
                Ratio: <strong>{budgetCheck.ratio}x</strong> · Band: <strong>{budgetCheck.band}</strong>
              </p>
            </>
          ) : (
            <p style={{ margin: 0 }}>Loading budget check...</p>
          )}
        </section>
      )}

      {activeTab === "settings" && settings && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <section className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "19px" }}>
                Rules & Settings
              </h2>
              <button type="button" className="ta-btn-primary" onClick={saveSettings}>
                Save Settings
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "13px", fontWeight: 600 }}>
                Timer (seconds)
                <input
                  type="number"
                  value={settings.timerSeconds}
                  onChange={(e) => setSettings({ ...settings, timerSeconds: Number(e.target.value) })}
                  style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
                />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "13px", fontWeight: 600 }}>
                Presentation Order
                <select
                  value={settings.orderMode}
                  onChange={(e) => setSettings({ ...settings, orderMode: e.target.value as OrderMode })}
                  style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
                >
                  <option value="SHUFFLED_WITHIN_RANK">Shuffled within rank</option>
                  <option value="RANK_TOP_DOWN">Rank top-down</option>
                  <option value="RANDOM">Fully random</option>
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "13px", fontWeight: 600 }}>
                Unsold Policy
                <select
                  value={settings.unsoldPolicy}
                  onChange={(e) => setSettings({ ...settings, unsoldPolicy: e.target.value as UnsoldPolicy })}
                  style={{ minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
                >
                  <option value="SECOND_ROUND_HALF">Second round at 50% base</option>
                  <option value="MANUAL_ASSIGN">Manual assignment</option>
                  <option value="RANDOM_DRAW">Random draw</option>
                </select>
              </label>
            </div>
            <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", minHeight: "44px" }}>
                <input
                  type="checkbox"
                  checked={settings.budgetsVisible}
                  onChange={(e) => setSettings({ ...settings, budgetsVisible: e.target.checked })}
                />
                Show other teams&apos; budgets
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", minHeight: "44px" }}>
                <input
                  type="checkbox"
                  checked={settings.queueVisible}
                  onChange={(e) => setSettings({ ...settings, queueVisible: e.target.checked })}
                />
                Show upcoming queue to bidders/spectators
              </label>
            </div>
          </section>

          <section className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "19px" }}>
              Practice & Reset
            </h2>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" className="ta-btn-secondary" onClick={createPractice}>
                Create Isolated Practice Event
              </button>
            </div>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <input
                type="text"
                placeholder="Type exact event name to reset"
                value={resetConfirm}
                onChange={(e) => setResetConfirm(e.target.value)}
                style={{ flex: 1, minHeight: "44px", padding: "0 10px", borderRadius: "var(--radius-chip)", border: "1px solid var(--color-border)" }}
              />
              <button type="button" className="ta-btn-secondary" onClick={resetEvent}>
                Reset Event
              </button>
            </div>
          </section>
        </div>
      )}

      {activeTab === "codes" && (
        <section className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
            <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "19px" }}>
              Login Codes
            </h2>
            <button type="button" className="ta-btn-primary" onClick={handleGenerateCodes}>
              Generate Missing Codes
            </button>
          </div>

          {generatedCodes.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "8px" }}>
              {generatedCodes.map((g, i) => (
                <div key={i} className="ta-card" style={{ padding: "8px" }}>
                  <div style={{ fontWeight: 600 }}>
                    {g.name} ({g.role})
                  </div>
                  <div className="tabular-nums" style={{ fontFamily: "monospace", fontSize: "16px" }}>
                    {g.code}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            {usersList.map((u) => (
              <div key={u.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: "var(--radius-chip)", background: "var(--color-raised)" }}>
                <span>
                  <strong>{u.name}</strong> ({u.role}) ·{" "}
                  {u.revokedAt ? "Revoked" : u.hasCode ? "Active code" : "No code"}
                </span>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button type="button" className="ta-btn-secondary" onClick={() => handleReissue(u.id)}>
                    Reissue
                  </button>
                  <button type="button" className="ta-btn-secondary" onClick={() => handleRevoke(u.id)}>
                    Revoke
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </AdminShell>
  );
}

export default function AdminSetupPage() {
  return (
    <Suspense fallback={null}>
      <SetupHubInner />
    </Suspense>
  );
}
