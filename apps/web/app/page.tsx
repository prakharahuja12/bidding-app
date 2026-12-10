"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PointsOnlyFooter } from "../src/components/AuctionPrimitives";
import { routeForRole, saveSession, type StoredSession } from "../src/net/session";

export default function LoginPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (trimmed.length < 4) {
      setError("Please enter your 10-character login code.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const serverUrl = process.env["NEXT_PUBLIC_SERVER_URL"] ?? "http://localhost:4000";
      const res = await fetch(`${serverUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code: trimmed }),
      });

      const body = (await res.json()) as {
        token?: string;
        user?: StoredSession["user"];
        message?: string;
      };

      if (!res.ok || !body.token || !body.user) {
        setError(body.message ?? "Invalid or revoked login code.");
        return;
      }

      saveSession({ token: body.token, user: body.user });
      router.push(routeForRole(body.user.role));
    } catch {
      setError("Unable to reach the auction server. Please check your connection.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="ta-page" style={{ justifyContent: "center", maxWidth: "440px" }}>
      <div className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div>
          <h1
            style={{
              margin: 0,
              fontFamily: "var(--font-display)",
              fontSize: "28px",
              lineHeight: "34px",
            }}
          >
            Team Auction
          </h1>
          <p style={{ margin: "var(--space-1) 0 0", color: "var(--color-text-2)" }}>
            Enter the 10-character code from your organizer to join.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}
        >
          <label
            htmlFor="login-code"
            style={{ fontSize: "13px", fontWeight: 600, color: "var(--color-text-2)" }}
          >
            LOGIN CODE
          </label>
          <input
            id="login-code"
            type="text"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            placeholder="ABCDE23456"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            style={{
              minHeight: "48px",
              padding: "var(--space-3)",
              borderRadius: "var(--radius-chip)",
              border: "1px solid var(--color-border)",
              background: "var(--color-raised)",
              color: "var(--color-text-1)",
              fontSize: "18px",
              letterSpacing: "0.08em",
              fontWeight: 600,
            }}
          />

          {error && (
            <p
              role="alert"
              style={{
                margin: 0,
                padding: "var(--space-2) var(--space-3)",
                borderRadius: "var(--radius-chip)",
                background: "var(--color-raised)",
                border: "1px solid var(--color-error)",
                color: "var(--color-error)",
                fontSize: "14px",
              }}
            >
              {error}
            </p>
          )}

          <button type="submit" className="ta-btn-primary" disabled={loading}>
            {loading ? "Signing in..." : "Join Auction"}
          </button>
        </form>
      </div>

      <PointsOnlyFooter />
    </main>
  );
}
