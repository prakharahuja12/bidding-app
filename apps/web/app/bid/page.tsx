"use client";

import { minNextBid } from "@team-auction/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  ConnectionPill,
  getTeamIdentity,
  LotStage,
  PointsOnlyFooter,
  TeamSeatCard,
} from "../../src/components/AuctionPrimitives";
import { loadSession, type StoredSession } from "../../src/net/session";
import { useAuctionClient } from "../../src/net/useAuctionClient";

export default function BidScreenPage() {
  const router = useRouter();
  const [session] = useState<StoredSession | null>(() => loadSession());
  const [tab, setTab] = useState<"bid" | "team">("bid");
  const [showCustom, setShowCustom] = useState(false);
  const [customAmount, setCustomAmount] = useState("");
  const [localHint, setLocalHint] = useState<string | null>(null);
  const [confirmAmount, setConfirmAmount] = useState<number | null>(null);

  useEffect(() => {
    if (!session) {
      router.replace("/");
    }
  }, [router, session]);

  const {
    connectionState,
    snapshot,
    remainingSeconds,
    justExtended,
    pendingClientBidId,
    lastError,
    lastToast,
    placeBid,
  } = useAuctionClient(session?.token ?? null);

  const myTeam = snapshot?.teams.find((t) => t.seniorId === session?.user.id);
  const myTeamIndex = Math.max(
    0,
    snapshot?.teams.findIndex((t) => t.seniorId === session?.user.id) ?? 0,
  );
  const paddleNum = String(myTeamIndex + 1).padStart(2, "0");
  const { color: myColor } = getTeamIdentity(myTeamIndex, myTeam?.seniorName ?? "Team");

  const lot = snapshot?.liveLot ?? null;
  const selfBudget = snapshot?.selfBudget;

  const minimumNext = lot
    ? minNextBid({
        baseEffective: lot.baseEffective,
        currentBid: lot.currentBid,
        rankIncrement: lot.increment,
      })
    : 0;

  const maxAllowed = selfBudget?.maxBid ?? 0;
  const isMyLead = lot !== null && myTeam !== undefined && lot.leadingTeamId === myTeam.id;
  const canBidNow =
    lot !== null &&
    lot.status === "BIDDING" &&
    snapshot?.auctionState === "PLAYER_LIVE" &&
    !isMyLead &&
    (selfBudget?.slotsLeft ?? 0) > 0;

  function submitBidAmount(amount: number) {
    if (!lot) return;
    if (connectionState !== "live") {
      placeBid(lot.lotId, amount);
      return;
    }
    if (amount > maxAllowed) {
      setLocalHint(
        `That's above your max of ${maxAllowed}. You need to keep points for your remaining seats.`,
      );
      return;
    }
    const threshold = snapshot?.settings.largeBidConfirmThreshold;
    if (threshold && amount >= threshold && confirmAmount !== amount) {
      setConfirmAmount(amount);
      return;
    }
    setConfirmAmount(null);
    setLocalHint(null);
    placeBid(lot.lotId, amount);
  }

  function handleCustomSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = Number(customAmount.trim());
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setLocalHint("Enter a whole number of points.");
      return;
    }
    submitBidAmount(parsed);
    setCustomAmount("");
  }

  const displayError = lastError ?? localHint;

  return (
    <main className="ta-page" style={{ maxWidth: "460px", padding: "14px 16px", gap: "12px" }}>
      <header style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontWeight: 600,
          }}
        >
          <span style={{ fontSize: "11px", letterSpacing: "0.77px" }}>TEAM AUCTION</span>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "10px", letterSpacing: "0.7px", color: "var(--color-text-3)" }}>
              BIDDER ACCESS
            </span>
            <ConnectionPill state={connectionState} />
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <div
              style={{
                width: "37px",
                height: "34px",
                borderRadius: "7px",
                background: myColor,
                color: "var(--color-on-primary)",
                fontFamily: "var(--font-display)",
                fontWeight: 700,
                fontSize: "20px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {paddleNum}
            </div>
            <div>
              <div style={{ fontSize: "13px", fontWeight: 600, lineHeight: "16px" }}>
                {myTeam?.seniorName ?? session?.user.name ?? "Your Team"}
              </div>
              <div style={{ fontSize: "9px", fontWeight: 600, letterSpacing: "0.63px", color: "var(--color-text-3)" }}>
                YOUR PADDLE
              </div>
            </div>
          </div>

          <div style={{ textAlign: "right" }}>
            <div className="tabular-nums" style={{ fontSize: "15px", fontWeight: 600, lineHeight: "18px" }}>
              {selfBudget ? `${selfBudget.budgetRemaining} pts` : "—"}
            </div>
            <div style={{ fontSize: "9px", fontWeight: 600, letterSpacing: "0.63px", color: "var(--color-text-3)" }}>
              AVAILABLE
            </div>
          </div>
        </div>
      </header>

      {snapshot?.pauseReason && (
        <div
          role="status"
          style={{
            padding: "var(--space-3)",
            borderRadius: "var(--radius-chip)",
            background: "var(--color-raised)",
            border: "1px solid var(--color-warning)",
            color: "var(--color-warning)",
            fontWeight: 600,
          }}
        >
          Auction paused: {snapshot.pauseReason}
        </div>
      )}

      {tab === "team" && myTeam ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <button
            type="button"
            className="ta-btn-secondary"
            onClick={() => setTab("bid")}
          >
            ‹ Back to Bid Stage
          </button>
          <TeamSeatCard team={myTeam} index={myTeamIndex} isMine />
        </div>
      ) : (
        <>
          <LotStage
            lot={lot}
            remainingSeconds={remainingSeconds}
            totalSeconds={snapshot?.settings.timerSeconds ?? 30}
            justExtended={justExtended}
            myTeamId={myTeam?.id}
          />

          {displayError && (
            <div
              role="alert"
              style={{
                padding: "var(--space-3)",
                borderRadius: "var(--radius-chip)",
                background: "var(--color-raised)",
                border: "1px solid var(--color-error)",
                color: "var(--color-error)",
                fontSize: "14px",
              }}
            >
              {displayError}
            </div>
          )}

          {lastToast && (
            <div
              aria-live="polite"
              style={{
                padding: "var(--space-2) var(--space-3)",
                borderRadius: "var(--radius-chip)",
                background: "var(--color-raised)",
                border: "1px solid var(--color-border)",
                fontSize: "14px",
              }}
            >
              {lastToast}
            </div>
          )}

          {confirmAmount !== null && (
            <div className="ta-card" style={{ borderColor: "var(--color-warning)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <p style={{ margin: 0, fontWeight: 600 }}>
                Confirm bid of {confirmAmount} points?
              </p>
              <div style={{ display: "flex", gap: "var(--space-2)" }}>
                <button
                  type="button"
                  className="ta-btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => submitBidAmount(confirmAmount)}
                >
                  Confirm bid
                </button>
                <button
                  type="button"
                  className="ta-btn-secondary"
                  onClick={() => setConfirmAmount(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <section aria-label="Bid controls" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {selfBudget && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <span style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.77px", color: "var(--color-text-2)" }}>
                    MAX YOU CAN BID
                  </span>
                  {selfBudget.lockedToBase && (
                    <span style={{ marginLeft: "8px", fontSize: "11px", color: "var(--color-warning)", fontWeight: 600 }}>
                      Locked to base price
                    </span>
                  )}
                </div>
                <span
                  className="tabular-nums"
                  data-testid="max-bid-value"
                  style={{ fontFamily: "var(--font-display)", fontSize: "17px", fontWeight: 700 }}
                >
                  {selfBudget.maxBid} pts
                </span>
              </div>
            )}

            {lot && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" }}>
                  {lot.quickBids.slice(0, 3).map((step) => {
                    const targetAmount =
                      lot.currentBid === null
                        ? lot.baseEffective + (step === lot.quickBids[0] ? 0 : step)
                        : lot.currentBid + step;
                    const effectiveTarget = Math.max(minimumNext, targetAmount);
                    const aboveMax = effectiveTarget > maxAllowed;
                    const disabled = !canBidNow || pendingClientBidId !== null;

                    return (
                      <button
                        key={step}
                        type="button"
                        className="ta-btn-primary tabular-nums"
                        aria-disabled={disabled || aboveMax}
                        disabled={disabled}
                        style={{
                          height: "56px",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "2px",
                          padding: "4px",
                          opacity: aboveMax ? 0.45 : undefined,
                        }}
                        onClick={() => submitBidAmount(effectiveTarget)}
                      >
                        <span style={{ fontSize: "15px", lineHeight: "18px", fontWeight: 600 }}>
                          {pendingClientBidId ? "Sending..." : `Bid ${effectiveTarget}`}
                        </span>
                        <span style={{ fontSize: "11px", lineHeight: "13px", fontWeight: 600 }}>
                          +{step}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <button
                    type="button"
                    onClick={() => setShowCustom((s) => !s)}
                    style={{
                      background: "transparent",
                      border: "none",
                      padding: 0,
                      minHeight: "44px",
                      fontSize: "13px",
                      fontWeight: 600,
                      color: "var(--color-text-1)",
                      cursor: "pointer",
                    }}
                  >
                    Other amount ›
                  </button>
                  <span style={{ fontSize: "12px", color: "var(--color-text-3)" }}>
                    Points only. Never real money.
                  </span>
                </div>

                {showCustom && (
                  <form onSubmit={handleCustomSubmit} style={{ display: "flex", gap: "8px" }}>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={minimumNext}
                      max={maxAllowed > 0 ? maxAllowed : undefined}
                      placeholder={`Custom (${minimumNext}–${maxAllowed})`}
                      value={customAmount}
                      onChange={(e) => setCustomAmount(e.target.value)}
                      style={{
                        flex: 1,
                        minHeight: "48px",
                        padding: "0 12px",
                        borderRadius: "var(--radius-chip)",
                        border: "1px solid var(--color-border)",
                        background: "var(--color-raised)",
                        color: "var(--color-text-1)",
                        fontSize: "16px",
                      }}
                    />
                    <button
                      type="submit"
                      className="ta-btn-secondary"
                      disabled={!canBidNow || pendingClientBidId !== null}
                    >
                      Bid
                    </button>
                  </form>
                )}
              </>
            )}
          </section>

          {myTeam && (
            <section style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <button
                  type="button"
                  onClick={() => setTab("team")}
                  style={{
                    background: "transparent",
                    border: "none",
                    padding: 0,
                    minHeight: "44px",
                    fontSize: "11px",
                    fontWeight: 600,
                    letterSpacing: "0.77px",
                    color: "var(--color-text-1)",
                    cursor: "pointer",
                  }}
                >
                  MY TEAM SHEET ›
                </button>
                <span className="tabular-nums" style={{ fontSize: "12px", color: "var(--color-text-2)" }}>
                  {myTeam.roster.length} / {myTeam.capacity} filled
                </span>
              </div>

              <div style={{ display: "flex", gap: "6px" }}>
                {Array.from({ length: myTeam.capacity }).map((_, idx) => {
                  const filled = myTeam.roster[idx];
                  if (filled) {
                    const initials = filled.name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w[0]?.toUpperCase() ?? "")
                      .join("");
                    return (
                      <div
                        key={filled.juniorId}
                        style={{
                          flex: 1,
                          height: "39px",
                          borderRadius: "5px",
                          background: "var(--color-mint-surface)",
                          border: "1px solid var(--color-mint-border)",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--color-team-5)" }}>
                          {initials}
                        </span>
                        <span className="tabular-nums" style={{ fontSize: "10px", color: "var(--color-text-2)" }}>
                          {filled.price} pts
                        </span>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={`empty-${idx}`}
                      style={{
                        flex: 1,
                        height: "39px",
                        borderRadius: "5px",
                        border: "1px dashed var(--color-border)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "var(--color-text-3)",
                      }}
                    >
                      {String(idx + 1).padStart(2, "0")}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      <PointsOnlyFooter />
    </main>
  );
}
