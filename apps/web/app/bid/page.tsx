"use client";

import { minNextBid } from "@team-auction/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  ConnectionPill,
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
  const myTeamIndex = snapshot?.teams.findIndex((t) => t.seniorId === session?.user.id) ?? 0;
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
    <main className="ta-page" style={{ maxWidth: "560px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--space-2)" }}>
        <div style={{ display: "flex", gap: "var(--space-2)" }}>
          <button
            type="button"
            className={tab === "bid" ? "ta-btn-primary" : "ta-btn-secondary"}
            style={{ minHeight: "44px", padding: "var(--space-2) var(--space-3)" }}
            onClick={() => setTab("bid")}
          >
            Stage
          </button>
          <button
            type="button"
            className={tab === "team" ? "ta-btn-primary" : "ta-btn-secondary"}
            style={{ minHeight: "44px", padding: "var(--space-2) var(--space-3)" }}
            onClick={() => setTab("team")}
          >
            My Team ({myTeam?.roster.length ?? 0}/{myTeam?.capacity ?? 0})
          </button>
        </div>
        <ConnectionPill state={connectionState} />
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
        <TeamSeatCard team={myTeam} index={Math.max(0, myTeamIndex)} isMine />
      ) : (
        <>
          <LotStage
            lot={lot}
            remainingSeconds={remainingSeconds}
            totalSeconds={snapshot?.settings.timerSeconds ?? 30}
            justExtended={justExtended}
            myTeamId={myTeam?.id}
          />

          {selfBudget && (
            <section
              className="ta-card"
              aria-label="Your budget"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "var(--space-2)",
              }}
            >
              <div>
                <div style={{ fontSize: "12px", color: "var(--color-text-3)", textTransform: "uppercase" }}>
                  Max you can bid
                </div>
                <div
                  className="tabular-nums"
                  data-testid="max-bid-value"
                  style={{ fontFamily: "var(--font-display)", fontSize: "24px", fontWeight: 700 }}
                >
                  {selfBudget.maxBid} pts
                </div>
                {selfBudget.lockedToBase && (
                  <div style={{ fontSize: "12px", color: "var(--color-warning)", fontWeight: 600 }}>
                    Locked to base price
                  </div>
                )}
              </div>
              <div style={{ textAlign: "right", fontSize: "14px", color: "var(--color-text-2)" }}>
                <div className="tabular-nums">Budget: {selfBudget.budgetRemaining}</div>
                <div className="tabular-nums">Seats left: {selfBudget.slotsLeft}</div>
              </div>
            </section>
          )}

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
                color: "var(--color-text-1)",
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

          {lot && (
            <section aria-label="Quick bid controls" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "var(--space-2)" }}>
                {lot.quickBids.slice(0, 3).map((step) => {
                  const targetAmount =
                    lot.currentBid === null ? lot.baseEffective + (step === lot.quickBids[0] ? 0 : step) : lot.currentBid + step;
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
                        minHeight: "56px",
                        opacity: aboveMax ? 0.45 : undefined,
                      }}
                      onClick={() => submitBidAmount(effectiveTarget)}
                    >
                      {pendingClientBidId ? "Sending..." : `+${step} → ${effectiveTarget}`}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleCustomSubmit} style={{ display: "flex", gap: "var(--space-2)" }}>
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
                    padding: "var(--space-2) var(--space-3)",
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
            </section>
          )}
        </>
      )}

      <PointsOnlyFooter />
    </main>
  );
}
