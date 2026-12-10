"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ConnectionPill, PointsOnlyFooter } from "../../src/components/AuctionPrimitives";
import { loadSession, routeForRole, type StoredSession } from "../../src/net/session";
import { useAuctionClient } from "../../src/net/useAuctionClient";

export default function WaitingRoomPage() {
  const router = useRouter();
  const [session] = useState<StoredSession | null>(() => loadSession());

  useEffect(() => {
    if (!session) {
      router.replace("/");
    }
  }, [router, session]);

  const { connectionState, snapshot } = useAuctionClient(session?.token ?? null);

  useEffect(() => {
    if (snapshot && snapshot.auctionState === "PLAYER_LIVE" && session) {
      router.replace(routeForRole(session.user.role));
    }
  }, [router, session, snapshot]);

  return (
    <main className="ta-page" style={{ maxWidth: "560px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "24px" }}>
          {snapshot?.eventName ?? "Waiting Room"}
        </h1>
        <ConnectionPill state={connectionState} />
      </header>

      <section className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        <h2 style={{ margin: 0, fontSize: "22px" }}>Starting soon</h2>
        <p style={{ margin: 0, color: "var(--color-text-2)" }}>
          {snapshot
            ? `${snapshot.teams.length} teams in the room. Stay on this screen—the auction will open automatically.`
            : "Connecting to the auction room..."}
        </p>
        {session && (
          <p style={{ margin: 0, fontSize: "14px", color: "var(--color-text-3)" }}>
            Signed in as <strong>{session.user.name}</strong> ({session.user.role})
          </p>
        )}
      </section>

      <PointsOnlyFooter />
    </main>
  );
}
