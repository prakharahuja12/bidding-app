"use client";

import {
  CLIENT_EVENTS,
  SERVER_EVENTS,
  StateSnapshotSchema,
  type AuctionPausedPayload,
  type AuctionResumedPayload,
  type BidAcceptedPayload,
  type BidRejectedPayload,
  type LotOpenedPayload,
  type LotSoldPayload,
  type LotUnsoldPayload,
  type StateSnapshot,
  type TimerExtendedPayload,
  type YouBudgetPayload,
  type YouOutbidPayload,
} from "@team-auction/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { ConnectionState } from "../components/AuctionPrimitives";
import { computeClockOffsetMs, computeRemainingSeconds } from "./clock";

export interface AuctionClientState {
  connectionState: ConnectionState;
  snapshot: StateSnapshot | null;
  remainingSeconds: number;
  justExtended: boolean;
  pendingClientBidId: string | null;
  lastError: string | null;
  lastToast: string | null;
  placeBid: (lotId: string, amount: number) => boolean;
  clearMessages: () => void;
}

export function useAuctionClient(token: string | null): AuctionClientState {
  const [connectionState, setConnectionState] = useState<ConnectionState>("reconnecting");
  const [snapshot, setSnapshot] = useState<StateSnapshot | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [justExtended, setJustExtended] = useState(false);
  const [pendingClientBidId, setPendingClientBidId] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastToast, setLastToast] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const versionRef = useRef<number>(0);
  const clockOffsetRef = useRef<number>(0);

  useEffect(() => {
    if (!token) return;
    const serverUrl = process.env["NEXT_PUBLIC_SERVER_URL"] ?? "http://localhost:4000";
    const socket = io(serverUrl, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 4000,
      randomizationFactor: 0.5,
    });
    socketRef.current = socket;

    const requestSnapshot = () => {
      socket.emit(CLIENT_EVENTS.STATE_REQUEST, {});
    };

    const handleVersion = (incomingVersion: number) => {
      if (incomingVersion > versionRef.current + 1) {
        requestSnapshot();
        return false;
      }
      versionRef.current = Math.max(versionRef.current, incomingVersion);
      return true;
    };

    socket.on("connect", () => {
      setConnectionState("live");
      requestSnapshot();
    });

    socket.on("disconnect", () => {
      setConnectionState(typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "reconnecting");
    });

    socket.on("connect_error", () => {
      setConnectionState(typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "reconnecting");
    });

    socket.on(SERVER_EVENTS.STATE_SNAPSHOT, (raw: unknown) => {
      const parsed = StateSnapshotSchema.safeParse(raw);
      if (!parsed.success) return;
      versionRef.current = parsed.data.version;
      clockOffsetRef.current = computeClockOffsetMs(parsed.data.serverNow);
      setSnapshot(parsed.data);
    });

    socket.on(SERVER_EVENTS.LOT_OPENED, (raw: LotOpenedPayload) => {
      clockOffsetRef.current = computeClockOffsetMs(raw.serverNow);
      if (!handleVersion(raw.version)) return;
      setSnapshot((prev) =>
        prev ? { ...prev, version: raw.version, auctionState: "PLAYER_LIVE", liveLot: raw.lot } : prev,
      );
    });

    socket.on(SERVER_EVENTS.BID_ACCEPTED, (raw: BidAcceptedPayload) => {
      clockOffsetRef.current = computeClockOffsetMs(raw.serverNow);
      if (!handleVersion(raw.version)) return;
      setPendingClientBidId(null);
      setLastError(null);
      setSnapshot((prev) => {
        if (!prev || !prev.liveLot || prev.liveLot.lotId !== raw.lotId) return prev;
        return {
          ...prev,
          version: raw.version,
          liveLot: {
            ...prev.liveLot,
            currentBid: raw.amount,
            leadingTeamId: raw.leadingTeamId,
            leadingTeamName: raw.leadingTeamName,
          },
        };
      });
    });

    socket.on(SERVER_EVENTS.TIMER_EXTENDED, (raw: TimerExtendedPayload) => {
      clockOffsetRef.current = computeClockOffsetMs(raw.serverNow);
      setJustExtended(true);
      setTimeout(() => setJustExtended(false), 850);
      setSnapshot((prev) => {
        if (!prev || !prev.liveLot || prev.liveLot.lotId !== raw.lotId) return prev;
        return {
          ...prev,
          liveLot: {
            ...prev.liveLot,
            endsAt: raw.endsAt,
            extensionsUsed: raw.extensionsUsed,
          },
        };
      });
    });

    socket.on(SERVER_EVENTS.LOT_SOLD, (raw: LotSoldPayload) => {
      clockOffsetRef.current = computeClockOffsetMs(raw.serverNow);
      setLastToast(`SOLD to ${raw.sale.seniorName} for ${raw.sale.price}.`);
      requestSnapshot();
    });

    socket.on(SERVER_EVENTS.LOT_UNSOLD, (raw: LotUnsoldPayload) => {
      clockOffsetRef.current = computeClockOffsetMs(raw.serverNow);
      setLastToast("Player went unsold.");
      requestSnapshot();
    });

    socket.on(SERVER_EVENTS.AUCTION_PAUSED, (raw: AuctionPausedPayload) => {
      clockOffsetRef.current = computeClockOffsetMs(raw.serverNow);
      if (!handleVersion(raw.version)) return;
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              pauseReason: raw.reason,
              liveLot: prev.liveLot
                ? { ...prev.liveLot, status: "PAUSED", pausedRemainingMs: raw.pausedRemainingMs }
                : null,
            }
          : prev,
      );
    });

    socket.on(SERVER_EVENTS.AUCTION_RESUMED, (raw: AuctionResumedPayload) => {
      clockOffsetRef.current = computeClockOffsetMs(raw.serverNow);
      if (!handleVersion(raw.version)) return;
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              pauseReason: null,
              liveLot: prev.liveLot
                ? { ...prev.liveLot, status: "BIDDING", endsAt: raw.endsAt, pausedRemainingMs: null }
                : null,
            }
          : prev,
      );
    });

    socket.on(SERVER_EVENTS.YOU_OUTBID, (raw: YouOutbidPayload) => {
      clockOffsetRef.current = computeClockOffsetMs(raw.serverNow);
      setLastToast(`You're outbid by ${raw.leadingTeamName} (${raw.newAmount}).`);
    });

    socket.on(SERVER_EVENTS.YOU_BUDGET, (raw: YouBudgetPayload) => {
      clockOffsetRef.current = computeClockOffsetMs(raw.serverNow);
      setSnapshot((prev) => (prev ? { ...prev, selfBudget: raw } : prev));
    });

    socket.on(SERVER_EVENTS.BID_REJECTED, (raw: BidRejectedPayload) => {
      clockOffsetRef.current = computeClockOffsetMs(raw.serverNow);
      setPendingClientBidId(null);
      setLastError(raw.message);
    });

    const onOnline = () => {
      if (socket.connected) requestSnapshot();
      else socket.connect();
    };
    const onOffline = () => setConnectionState("offline");

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    const updateTimer = () => {
      const lot = snapshot?.liveLot ?? null;
      if (!lot) {
        setRemainingSeconds(0);
        return;
      }
      setRemainingSeconds(
        computeRemainingSeconds(
          lot.endsAt,
          lot.pausedRemainingMs,
          lot.status === "PAUSED",
          clockOffsetRef.current,
        ),
      );
    };
    updateTimer();
    const id = setInterval(updateTimer, 250);
    return () => clearInterval(id);
  }, [snapshot]);

  const placeBid = useCallback(
    (lotId: string, amount: number) => {
      const socket = socketRef.current;
      if (connectionState !== "live" || !socket || !socket.connected) {
        // Offline bids are rejected immediately, never queued (R16)
        setLastError("Connection lost. Bids are paused until you're back.");
        return false;
      }
      const clientBidId =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setPendingClientBidId(clientBidId);
      setLastError(null);
      socket.emit(CLIENT_EVENTS.BID_PLACE, { lotId, amount, clientBidId });
      return true;
    },
    [connectionState],
  );

  const clearMessages = useCallback(() => {
    setLastError(null);
    setLastToast(null);
  }, []);

  return {
    connectionState,
    snapshot,
    remainingSeconds,
    justExtended,
    pendingClientBidId,
    lastError,
    lastToast,
    placeBid,
    clearMessages,
  };
}
