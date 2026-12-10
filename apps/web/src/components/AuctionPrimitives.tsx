"use client";

import { POINTS_ONLY_NOTICE, type LiveLotProjection, type TeamProjection } from "@team-auction/shared";

export type ConnectionState = "live" | "reconnecting" | "offline";

const TEAM_COLORS = [
  "var(--color-team-1)",
  "var(--color-team-2)",
  "var(--color-team-3)",
  "var(--color-team-4)",
  "var(--color-team-5)",
  "var(--color-team-6)",
  "var(--color-team-7)",
  "var(--color-team-8)",
  "var(--color-team-9)",
  "var(--color-team-10)",
  "var(--color-team-11)",
  "var(--color-team-12)",
];

const TEAM_SHAPES = ["●", "■", "▲", "◆", "⬡", "★"] as const;

export function getTeamIdentity(index: number, name: string) {
  const color = TEAM_COLORS[index % TEAM_COLORS.length] ?? "var(--color-team-1)";
  const shape = TEAM_SHAPES[index % TEAM_SHAPES.length] ?? "●";
  const monogram = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return { color, shape, monogram };
}

export function ConnectionPill({ state }: { state: ConnectionState }) {
  const label = state === "live" ? "Live" : state === "reconnecting" ? "Reconnecting" : "Offline";
  const color =
    state === "live"
      ? "var(--color-success)"
      : state === "reconnecting"
        ? "var(--color-warning)"
        : "var(--color-error)";

  return (
    <span
      data-testid="connection-pill"
      className={state === "reconnecting" ? "ta-reconnecting-pulse" : undefined}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "var(--space-2)",
        padding: "var(--space-1) var(--space-3)",
        borderRadius: "var(--radius-full)",
        border: "1px solid var(--color-border)",
        background: "var(--color-raised)",
        fontSize: "13px",
        fontWeight: 600,
        color,
      }}
    >
      <span aria-hidden="true">{state === "live" ? "●" : state === "reconnecting" ? "◐" : "○"}</span>
      {label}
    </span>
  );
}

export function TierBadge({ label }: { label: string }) {
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px var(--space-2)",
        borderRadius: "var(--radius-tag)",
        background: "var(--color-raised)",
        border: "1px solid var(--color-border)",
        color: "var(--color-primary-text)",
        fontSize: "13px",
        fontWeight: 600,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
      }}
    >
      {label}
    </span>
  );
}

export function HammerLine({
  remainingSeconds,
  totalSeconds,
  paused,
  extended,
}: {
  remainingSeconds: number;
  totalSeconds: number;
  paused: boolean;
  extended: boolean;
}) {
  const pct = totalSeconds > 0 ? Math.max(0, Math.min(100, (remainingSeconds / totalSeconds) * 100)) : 0;
  const urgent = !paused && remainingSeconds <= 5 && remainingSeconds > 0;
  const barColor = paused
    ? "var(--color-warning)"
    : urgent
      ? "var(--color-urgent)"
      : "var(--color-primary-500)";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span
          className="tabular-nums"
          data-testid="timer-seconds"
          style={{
            fontWeight: 700,
            fontSize: "18px",
            color: urgent ? "var(--color-urgent)" : "var(--color-text-1)",
          }}
        >
          {paused ? `Paused · ${remainingSeconds}s` : `${remainingSeconds}s`}
        </span>
        {extended && (
          <span
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color: "var(--color-primary-text)",
            }}
          >
            +3 s
          </span>
        )}
      </div>
      <div
        style={{
          height: "6px",
          width: "100%",
          borderRadius: "var(--radius-full)",
          background: "var(--color-raised)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${pct}%`,
            background: barColor,
            transition: "width var(--dur-transition) linear",
          }}
        />
      </div>
    </div>
  );
}

export function LotStage({
  lot,
  remainingSeconds,
  totalSeconds,
  justExtended,
  myTeamId,
}: {
  lot: LiveLotProjection | null;
  remainingSeconds: number;
  totalSeconds: number;
  justExtended: boolean;
  myTeamId?: string | undefined;
}) {
  if (!lot) {
    return (
      <section className="ta-card" aria-label="Lot stage">
        <p style={{ margin: 0, color: "var(--color-text-2)" }}>
          Waiting for the next player to step onto the stage.
        </p>
      </section>
    );
  }

  const isMyLead = myTeamId !== undefined && lot.leadingTeamId === myTeamId;

  return (
    <section
      className="ta-card"
      aria-label="Lot stage"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-3)",
        borderColor: isMyLead ? "var(--color-you)" : "var(--color-border)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "var(--space-2)" }}>
        <div>
          <TierBadge label={lot.junior.rankLabel} />
          <h2
            style={{
              margin: "var(--space-2) 0 0",
              fontFamily: "var(--font-display)",
              fontSize: "32px",
              lineHeight: "36px",
            }}
          >
            {lot.junior.name}
          </h2>
          {lot.junior.branch && (
            <p style={{ margin: "var(--space-1) 0 0", color: "var(--color-text-2)", fontSize: "14px" }}>
              {lot.junior.branch} {lot.junior.bio ? `· ${lot.junior.bio}` : ""}
            </p>
          )}
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: "12px", color: "var(--color-text-3)", textTransform: "uppercase" }}>
            {lot.currentBid === null ? "Base" : "Current bid"}
          </div>
          <div
            className="tabular-nums"
            data-testid="stage-bid"
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "48px",
              lineHeight: "52px",
              fontWeight: 700,
              color: isMyLead ? "var(--color-you)" : "var(--color-text-1)",
            }}
          >
            {lot.currentBid ?? lot.baseEffective}
          </div>
          <div style={{ fontSize: "13px", color: isMyLead ? "var(--color-you)" : "var(--color-text-2)" }}>
            {lot.leadingTeamName
              ? isMyLead
                ? `You lead (${lot.leadingTeamName})`
                : `Leading: ${lot.leadingTeamName}`
              : `No bids yet · opens at ${lot.baseEffective}`}
          </div>
        </div>
      </div>

      {lot.junior.skills.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
          {lot.junior.skills.map((skill) => (
            <span
              key={skill}
              style={{
                padding: "2px var(--space-2)",
                borderRadius: "var(--radius-tag)",
                background: "var(--color-raised)",
                color: "var(--color-text-2)",
                fontSize: "13px",
              }}
            >
              {skill}
            </span>
          ))}
        </div>
      )}

      <HammerLine
        remainingSeconds={remainingSeconds}
        totalSeconds={totalSeconds}
        paused={lot.status === "PAUSED"}
        extended={justExtended}
      />
    </section>
  );
}

export function TeamSeatCard({
  team,
  index,
  isMine,
}: {
  team: TeamProjection;
  index: number;
  isMine?: boolean;
}) {
  const { color, shape } = getTeamIdentity(index, team.seniorName);
  const emptyCount = Math.max(0, team.capacity - team.roster.length);

  return (
    <div
      className="ta-card"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-2)",
        borderColor: isMine ? "var(--color-you)" : "var(--color-border)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", fontWeight: 600 }}>
          <span style={{ color }} aria-hidden="true">
            {shape}
          </span>
          <span>{team.seniorName}</span>
          {isMine && (
            <span
              style={{
                fontSize: "12px",
                color: "var(--color-you)",
                fontWeight: 700,
              }}
            >
              You
            </span>
          )}
        </div>
        <span className="tabular-nums" style={{ fontSize: "13px", color: "var(--color-text-2)" }}>
          {team.roster.length}/{team.capacity}
          {team.budgetRemaining !== undefined ? ` · ${team.budgetRemaining} pts` : ""}
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
        {team.roster.map((member) => (
          <div
            key={member.juniorId}
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "var(--space-2) var(--space-3)",
              borderRadius: "var(--radius-chip)",
              background: "var(--color-raised)",
              fontSize: "14px",
            }}
          >
            <span>
              {member.name}{" "}
              <span style={{ color: "var(--color-text-3)", fontSize: "12px" }}>
                ({member.rankLabel})
              </span>
            </span>
            <span className="tabular-nums" style={{ fontWeight: 600 }}>
              {member.price}
            </span>
          </div>
        ))}
        {Array.from({ length: emptyCount }).map((_, idx) => (
          <div
            key={`empty-${idx}`}
            style={{
              padding: "var(--space-2) var(--space-3)",
              borderRadius: "var(--radius-chip)",
              border: "1px dashed var(--color-border)",
              color: "var(--color-text-3)",
              fontSize: "13px",
            }}
          >
            Empty seat
          </div>
        ))}
      </div>
    </div>
  );
}

export function PointsOnlyFooter() {
  return (
    <footer
      style={{
        marginTop: "auto",
        paddingTop: "var(--space-3)",
        textAlign: "center",
        fontSize: "12px",
        color: "var(--color-text-3)",
      }}
    >
      {POINTS_ONLY_NOTICE}
    </footer>
  );
}
