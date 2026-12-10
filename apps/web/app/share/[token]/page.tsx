"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PointsOnlyFooter } from "../../../src/components/AuctionPrimitives";

interface PublicResults {
  eventName: string;
  teams: Array<{
    seniorName: string;
    roster: Array<{ name: string; price: number }>;
  }>;
}

export default function PublicShareResultsPage() {
  const params = useParams<{ token: string }>();
  const [data, setData] = useState<PublicResults | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    const serverUrl = process.env["NEXT_PUBLIC_SERVER_URL"] ?? "http://localhost:4000";
    void fetch(`${serverUrl}/api/public/results/${params.token}`)
      .then(async (res) => {
        if (!res.ok) {
          setNotFound(true);
          return;
        }
        setData((await res.json()) as PublicResults);
      })
      .catch(() => setNotFound(true));
  }, [params.token]);

  return (
    <main className="ta-page">
      <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "28px" }}>
        {data?.eventName ?? "Auction Results"}
      </h1>

      {notFound && (
        <div className="ta-card">This results link is invalid or has been revoked.</div>
      )}

      {data && (
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "var(--space-3)" }}>
          {data.teams.map((t, i) => (
            <div key={i} className="ta-card" style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              <h2 style={{ margin: 0, fontSize: "18px" }}>{t.seniorName}</h2>
              {t.roster.map((m, j) => (
                <div key={j} style={{ display: "flex", justifyContent: "space-between", fontSize: "14px" }}>
                  <span>{m.name}</span>
                  <span className="tabular-nums">{m.price}</span>
                </div>
              ))}
            </div>
          ))}
        </section>
      )}

      <PointsOnlyFooter />
    </main>
  );
}
