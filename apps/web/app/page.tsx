"use client";

import { HelloStatusSchema, POINTS_ONLY_NOTICE } from "@team-auction/shared";
import { useEffect, useState } from "react";
import { io } from "socket.io-client";

export default function HomePage() {
  const [statusText, setStatusText] = useState("Connecting...");

  useEffect(() => {
    const serverUrl = process.env["NEXT_PUBLIC_SERVER_URL"] ?? "http://localhost:4000";
    const socket = io(serverUrl, { transports: ["websocket", "polling"] });

    socket.on("hello:status", (raw: unknown) => {
      const parsed = HelloStatusSchema.safeParse(raw);
      if (parsed.success) {
        setStatusText(`${parsed.data.status} · server time ${parsed.data.serverTime}`);
      }
    });

    socket.on("connect_error", () => {
      setStatusText("Reconnecting...");
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  return (
    <main>
      <h1>Team Auction</h1>
      <p data-testid="hello-status">{statusText}</p>
      <p>{POINTS_ONLY_NOTICE}</p>
    </main>
  );
}
