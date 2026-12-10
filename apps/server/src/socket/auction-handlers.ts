import {
  BidPlacePayloadSchema,
  CLIENT_EVENTS,
  SERVER_EVENTS,
  StateRequestPayloadSchema,
} from "@team-auction/shared";
import type { Server as SocketIOServer } from "socket.io";
import { placeBid } from "../auction/bids.js";
import { buildStateSnapshot } from "../auction/projections.js";
import type { AuctionTimerManager } from "../auction/timer.js";
import type { AppDb } from "../db/client.js";
import { SlidingWindowRateLimiter } from "../http/rate-limit.js";
import { authorizeSocketEvent, type SocketWithSession } from "./guard.js";
import { publicRoom, userRoom } from "./rooms.js";

export function registerAuctionSocketHandlers(
  io: SocketIOServer,
  db: AppDb,
  socket: SocketWithSession,
  timerManager: AuctionTimerManager,
  bidLimiter = new SlidingWindowRateLimiter(10, 1000),
): void {
  socket.on(CLIENT_EVENTS.STATE_REQUEST, async (raw: unknown) => {
    const user = await authorizeSocketEvent(db, socket, ["admin", "senior", "junior"], CLIENT_EVENTS.STATE_REQUEST);
    if (!user) return;
    StateRequestPayloadSchema.safeParse(raw ?? {});
    const snapshot = await buildStateSnapshot(db, user.eventId, user.role, user.id);
    socket.emit(SERVER_EVENTS.STATE_SNAPSHOT, snapshot);
  });

  socket.on(CLIENT_EVENTS.BID_PLACE, async (raw: unknown) => {
    const parsedRaw = BidPlacePayloadSchema.safeParse(raw);
    const clientBidId = parsedRaw.success
      ? parsedRaw.data.clientBidId
      : typeof (raw as { clientBidId?: unknown } | null)?.clientBidId === "string"
        ? ((raw as { clientBidId: string }).clientBidId)
        : "";

    const user = await authorizeSocketEvent(
      db,
      socket,
      ["senior"],
      CLIENT_EVENTS.BID_PLACE,
      clientBidId,
    );
    if (!user) return;

    if (!parsedRaw.success) {
      socket.emit(SERVER_EVENTS.BID_REJECTED, {
        clientBidId,
        code: "BELOW_MIN_INCREMENT",
        message: "Invalid bid payload.",
        serverNow: new Date().toISOString(),
      });
      return;
    }

    if (!bidLimiter.consume(user.id)) {
      socket.emit(SERVER_EVENTS.BID_REJECTED, {
        clientBidId: parsedRaw.data.clientBidId,
        code: "RATE_LIMITED",
        message: "You are bidding too fast. Please wait a moment.",
        serverNow: new Date().toISOString(),
      });
      return;
    }

    const res = await placeBid(db, user.eventId, user.id, parsedRaw.data);
    const serverNow = new Date().toISOString();

    if (!res.accepted) {
      if (!res.duplicate) {
        socket.emit(SERVER_EVENTS.BID_REJECTED, {
          clientBidId: res.clientBidId,
          code: res.reasonCode ?? "NOT_LIVE",
          message: res.message ?? "Bid rejected.",
          serverNow,
        });
      }
      return;
    }

    if (res.duplicate) {
      return;
    }

    io.to(publicRoom(user.eventId)).emit(SERVER_EVENTS.BID_ACCEPTED, {
      version: res.version,
      serverNow,
      lotId: res.lotId,
      amount: res.amount,
      leadingTeamId: res.leadingTeamId,
      leadingTeamName: res.leadingTeamName,
      seq: res.seq,
    });

    if (res.timerExtended && res.newEndsAt) {
      timerManager.armLotTimer(
        db,
        user.eventId,
        res.lotId,
        new Date(res.newEndsAt).getTime(),
      );
      io.to(publicRoom(user.eventId)).emit(SERVER_EVENTS.TIMER_EXTENDED, {
        version: res.version,
        serverNow,
        lotId: res.lotId,
        endsAt: res.newEndsAt,
        extensionsUsed: res.extensionsUsed ?? 0,
      });
    }

    if (res.previousLeadingSeniorId && res.previousLeadingSeniorId !== user.id) {
      io.to(userRoom(res.previousLeadingSeniorId)).emit(SERVER_EVENTS.YOU_OUTBID, {
        lotId: res.lotId,
        newAmount: res.amount,
        leadingTeamName: res.leadingTeamName,
        serverNow,
      });
    }

    if (res.bidderBudget) {
      io.to(userRoom(user.id)).emit(SERVER_EVENTS.YOU_BUDGET, {
        ...res.bidderBudget,
        serverNow,
      });
    }
  });
}
