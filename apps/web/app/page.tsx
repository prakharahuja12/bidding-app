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
  const [showLostHelp, setShowLostHelp] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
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
    <main
      className="ta-page"
      style={{
        maxWidth: "420px",
        justifyContent: "space-between",
        padding: "14px 16px",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "12px", paddingTop: "10px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontWeight: 600,
          }}
        >
          <span style={{ fontSize: "12px", letterSpacing: "0.84px", color: "var(--color-text-1)" }}>
            TEAM AUCTION
          </span>
          <span style={{ fontSize: "11px", letterSpacing: "0.77px", color: "var(--color-team-5)" }}>
            DRAFT / 01
          </span>
        </div>

        <section
          className="ta-card"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "10px",
            borderRadius: "10px",
          }}
        >
          <span style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.77px", color: "var(--color-team-5)" }}>
            EVENT ROOM
          </span>
          <h1
            style={{
              margin: 0,
              fontFamily: "var(--font-display)",
              fontSize: "48px",
              lineHeight: "48px",
              fontWeight: 700,
            }}
          >
            Hackathon
            <br />
            Draft
          </h1>
          <div style={{ display: "flex", gap: "3px", alignItems: "center", width: "100%" }} aria-hidden="true">
            {Array.from({ length: 16 }).map((_, idx) => (
              <div
                key={idx}
                style={{
                  height: "2px",
                  flex: 1,
                  background: idx < 4 ? "var(--color-team-5)" : "var(--color-border)",
                }}
              />
            ))}
          </div>
          <p style={{ margin: 0, fontSize: "14px", color: "var(--color-text-2)" }}>
            Build your team, one seat at a time.
          </p>
        </section>
      </div>

      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", gap: "10px", width: "100%" }}
      >
        <h2
          style={{
            margin: 0,
            fontFamily: "var(--font-display)",
            fontSize: "25px",
            lineHeight: "29px",
          }}
        >
          Enter the auction
        </h2>
        <p style={{ margin: 0, fontSize: "14px", color: "var(--color-text-2)" }}>
          Use the 10-character code from your admin.
        </p>

        <label
          htmlFor="login-code"
          style={{
            fontSize: "11px",
            fontWeight: 600,
            letterSpacing: "0.77px",
            color: "var(--color-text-1)",
          }}
        >
          ACCESS CODE
        </label>
        <input
          id="login-code"
          type="text"
          autoComplete="one-time-code"
          autoCapitalize="characters"
          placeholder="_____ – _____"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          style={{
            height: "52px",
            padding: "0 12px",
            borderRadius: "var(--radius-chip)",
            border: "1px solid var(--color-border)",
            background: "var(--color-surface)",
            color: "var(--color-text-1)",
            fontSize: "19px",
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

        <button type="submit" className="ta-btn-primary" style={{ height: "52px" }} disabled={loading}>
          {loading ? "Signing in..." : "Enter auction"}
        </button>

        <button
          type="button"
          onClick={() => setShowLostHelp((s) => !s)}
          style={{
            background: "transparent",
            border: "none",
            padding: 0,
            minHeight: "44px",
            textAlign: "left",
            fontSize: "14px",
            fontWeight: 600,
            color: "var(--color-text-2)",
            cursor: "pointer",
          }}
        >
          I lost my code ›
        </button>

        {showLostHelp && (
          <div className="ta-card" style={{ fontSize: "13px", color: "var(--color-text-2)" }}>
            Ask your event organizer to open <strong>Setup Hub → Login Codes</strong> and reissue a
            fresh 10-character code for your name.
          </div>
        )}
      </form>

      <div style={{ display: "flex", flexDirection: "column", gap: "4px", width: "100%" }}>
        <span style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.77px", color: "var(--color-team-5)" }}>
          POINTS-ONLY EVENT
        </span>
        <PointsOnlyFooter />
      </div>
    </main>
  );
}
