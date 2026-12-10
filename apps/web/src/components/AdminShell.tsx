"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { PointsOnlyFooter } from "./AuctionPrimitives";

export type AdminNavKey =
  | "console"
  | "audit"
  | "results"
  | "participants"
  | "ranks"
  | "teams"
  | "budget"
  | "settings"
  | "codes";

const LIVE_ITEMS: Array<{ key: AdminNavKey; icon: string; label: string; href: string }> = [
  { key: "console", icon: "▰", label: "Admin Console", href: "/admin/console" },
  { key: "audit", icon: "≡", label: "Audit Log", href: "/audit" },
  { key: "results", icon: "▤", label: "Results", href: "/results" },
];

const SETUP_ITEMS: Array<{ key: AdminNavKey; num: string; label: string; href: string }> = [
  { key: "participants", num: "01", label: "Participants", href: "/admin/setup?tab=participants" },
  { key: "ranks", num: "02", label: "Ranks", href: "/admin/setup?tab=ranks" },
  { key: "teams", num: "03", label: "Teams", href: "/admin/setup?tab=teams" },
  { key: "budget", num: "04", label: "Budget Check", href: "/admin/setup?tab=budget" },
  { key: "settings", num: "05", label: "Rules and Settings", href: "/admin/setup?tab=settings" },
  { key: "codes", num: "06", label: "Login Codes", href: "/admin/setup?tab=codes" },
];

export function AdminShell({
  active,
  eyebrow,
  badge,
  title,
  subtitle,
  actions,
  children,
}: {
  active: AdminNavKey;
  eyebrow: string;
  badge: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      data-theme="light"
      style={{
        minHeight: "100dvh",
        display: "flex",
        background: "var(--color-bg)",
        color: "var(--color-text-1)",
      }}
    >
      <aside
        aria-label="Admin navigation"
        style={{
          width: "220px",
          flexShrink: 0,
          background: "var(--color-sidebar-bg)",
          padding: "23px 17px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: "24px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
            <div
              style={{
                width: "34px",
                height: "34px",
                borderRadius: "5px",
                background: "var(--color-primary-500)",
                color: "var(--color-on-primary)",
                fontFamily: "var(--font-display)",
                fontWeight: 700,
                fontSize: "13px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              TA
            </div>
            <div>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: 700,
                  fontSize: "17px",
                  lineHeight: "22px",
                  color: "var(--color-sidebar-white)",
                }}
              >
                Team Auction
              </div>
              <div
                style={{
                  fontSize: "9px",
                  fontWeight: 600,
                  letterSpacing: "0.9px",
                  color: "var(--color-sidebar-text)",
                }}
              >
                OPERATOR DESK
              </div>
            </div>
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <div
              style={{
                padding: "2px 9px",
                fontSize: "10px",
                fontWeight: 600,
                letterSpacing: "1px",
                color: "var(--color-sidebar-text)",
              }}
            >
              LIVE EVENT
            </div>
            {LIVE_ITEMS.map((item) => {
              const isActive = active === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    height: "34px",
                    padding: "0 9px",
                    borderRadius: "6px",
                    textDecoration: "none",
                    background: isActive ? "var(--color-sidebar-active)" : "transparent",
                    color: isActive ? "var(--color-sidebar-white)" : "var(--color-sidebar-text)",
                    fontWeight: isActive ? 600 : 400,
                    fontSize: "13px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "12px",
                      color: isActive ? "var(--color-primary-500)" : "var(--color-sidebar-text)",
                    }}
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <nav style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <div
              style={{
                padding: "2px 9px",
                fontSize: "10px",
                fontWeight: 600,
                letterSpacing: "1px",
                color: "var(--color-sidebar-text)",
              }}
            >
              SETUP HUB
            </div>
            {SETUP_ITEMS.map((item) => {
              const isActive = active === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    height: "34px",
                    padding: "0 9px",
                    borderRadius: "6px",
                    textDecoration: "none",
                    background: isActive ? "var(--color-sidebar-active)" : "transparent",
                    color: isActive ? "var(--color-sidebar-white)" : "var(--color-sidebar-text)",
                    fontWeight: isActive ? 600 : 400,
                    fontSize: "13px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "12px",
                      fontWeight: 600,
                      color: isActive ? "var(--color-primary-500)" : "var(--color-sidebar-text)",
                    }}
                  >
                    {item.num}
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <div style={{ height: "1px", background: "var(--color-sidebar-divider)" }} />
          <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--color-sidebar-white)" }}>
            Auction operator
          </div>
          <div style={{ fontSize: "10px", color: "var(--color-sidebar-text)" }}>Admin access</div>
        </div>
      </aside>

      <main
        style={{
          flex: 1,
          padding: "23px 28px",
          display: "flex",
          flexDirection: "column",
          gap: "17px",
          minWidth: 0,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span
            style={{
              fontSize: "10px",
              fontWeight: 600,
              letterSpacing: "1px",
              color: "var(--color-text-3)",
            }}
          >
            {eyebrow}
          </span>
          <span
            style={{
              padding: "4px 8px",
              borderRadius: "4px",
              background: "var(--color-raised)",
              color: "var(--color-text-2)",
              fontSize: "11px",
              fontWeight: 600,
              letterSpacing: "0.33px",
            }}
          >
            {badge}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div>
            <h1
              style={{
                margin: 0,
                fontFamily: "var(--font-display)",
                fontSize: "35px",
                lineHeight: "40px",
                fontWeight: 700,
              }}
            >
              {title}
            </h1>
            <p style={{ margin: "4px 0 0", fontSize: "14px", color: "var(--color-text-2)" }}>
              {subtitle}
            </p>
          </div>
          {actions && <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>{actions}</div>}
        </div>

        <div style={{ height: "1px", background: "var(--color-border)" }} />

        {children}

        <PointsOnlyFooter />
      </main>
    </div>
  );
}
