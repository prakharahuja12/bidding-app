import {
  EventSettingsSchema,
  isLockedToBase,
  maxBid,
  minNextBid,
  StateSnapshotSchema,
  type LiveLotProjection,
  type QueueItemProjection,
  type RecentSale,
  type Role,
  type RosterEntry,
  type StateSnapshot,
  type TeamProjection,
} from "@team-auction/shared";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import type { AppDb } from "../db/client.js";
import { bids, events, juniors, lots, ranks, sales, teams, users } from "../db/schema.js";

export async function buildStateSnapshot(
  db: AppDb,
  eventId: string,
  role: Role,
  userId?: string,
  nowMs = Date.now(),
): Promise<StateSnapshot> {
  const [event] = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
  if (!event) {
    throw new Error(`Event ${eventId} not found`);
  }

  const settings = EventSettingsSchema.parse(event.settings ?? {});
  const serverNow = new Date(nowMs).toISOString();

  const eventRanks = await db.select().from(ranks).where(eq(ranks.eventId, eventId));
  const rankById = new Map(eventRanks.map((r) => [r.id, r]));

  const eventUsers = await db.select().from(users).where(eq(users.eventId, eventId));
  const userById = new Map(eventUsers.map((u) => [u.id, u]));

  const eventJuniors = await db.select().from(juniors).where(eq(juniors.eventId, eventId));
  const juniorRankByUserId = new Map(eventJuniors.map((j) => [j.userId, j.rankId]));

  const eventTeams = await db.select().from(teams).where(eq(teams.eventId, eventId));
  const activeSales = await db
    .select()
    .from(sales)
    .where(and(eq(sales.eventId, eventId), isNull(sales.voidedAt)))
    .orderBy(desc(sales.soldAt));

  const rosterByTeamId = new Map<string, RosterEntry[]>();
  for (const s of activeSales) {
    const jUser = userById.get(s.juniorId);
    const rId = juniorRankByUserId.get(s.juniorId);
    const rank = rId ? rankById.get(rId) : undefined;
    const entry: RosterEntry = {
      juniorId: s.juniorId,
      name: jUser?.name ?? "Junior",
      rankLabel: rank?.displayLabel ?? "Tier",
      skills: jUser?.skills ?? [],
      price: s.price,
    };
    const list = rosterByTeamId.get(s.teamId) ?? [];
    list.push(entry);
    rosterByTeamId.set(s.teamId, list);
  }

  const includeAllBudgets = role === "admin" || settings.budgetsVisible;
  const teamsProjection: TeamProjection[] = eventTeams.map((t) => ({
    id: t.id,
    seniorId: t.seniorId,
    seniorName: userById.get(t.seniorId)?.name ?? "Senior",
    capacity: t.capacity,
    roster: rosterByTeamId.get(t.id) ?? [],
    ...(includeAllBudgets ? { budgetRemaining: t.budgetRemaining } : {}),
  }));

  const teamById = new Map(eventTeams.map((t) => [t.id, t]));
  const recentSales: RecentSale[] = activeSales.slice(0, 15).map((s) => {
    const jUser = userById.get(s.juniorId);
    const rId = juniorRankByUserId.get(s.juniorId);
    const rank = rId ? rankById.get(rId) : undefined;
    const t = teamById.get(s.teamId);
    const seniorUser = t ? userById.get(t.seniorId) : undefined;
    return {
      lotId: s.lotId,
      juniorId: s.juniorId,
      juniorName: jUser?.name ?? "Junior",
      rankLabel: rank?.displayLabel ?? "Tier",
      teamId: s.teamId,
      seniorName: seniorUser?.name ?? "Senior",
      price: s.price,
      soldAt: s.soldAt.toISOString(),
    };
  });

  // Live lot
  const [liveLotRow] = await db
    .select()
    .from(lots)
    .where(and(eq(lots.eventId, eventId), inArray(lots.status, ["BIDDING", "PAUSED"])))
    .limit(1);

  const currentRound = liveLotRow?.round ?? 1;
  const rawLowestBase = eventRanks.reduce(
    (m, r) => Math.min(m, r.baseValue),
    eventRanks[0]?.baseValue ?? 0,
  );
  const lowestBaseForRound =
    currentRound >= 2 && settings.unsoldPolicy === "SECOND_ROUND_HALF"
      ? Math.max(1, Math.floor(rawLowestBase * 0.5))
      : rawLowestBase;

  let liveLot: LiveLotProjection | null = null;
  let liveLotIncrement = 5;

  if (liveLotRow) {
    const jUser = userById.get(liveLotRow.juniorId);
    const rId = juniorRankByUserId.get(liveLotRow.juniorId);
    const rank = rId ? rankById.get(rId) : undefined;
    liveLotIncrement = rank?.increment ?? 5;

    let currentBid: number | null = null;
    let leadingTeamId: string | null = null;
    let leadingTeamName: string | null = null;

    if (liveLotRow.leadingBidId) {
      const [leadBid] = await db
        .select()
        .from(bids)
        .where(eq(bids.id, liveLotRow.leadingBidId))
        .limit(1);
      if (leadBid) {
        currentBid = leadBid.amount;
        const leadTeam = eventTeams.find((t) => t.seniorId === leadBid.seniorId);
        leadingTeamId = leadTeam?.id ?? null;
        leadingTeamName = userById.get(leadBid.seniorId)?.name ?? null;
      }
    }

    liveLot = {
      lotId: liveLotRow.id,
      junior: {
        id: liveLotRow.juniorId,
        name: jUser?.name ?? "Junior",
        rankId: rank?.id ?? rId ?? "",
        rankLabel: rank?.displayLabel ?? "Tier",
        skills: jUser?.skills ?? [],
        branch: jUser?.branch ?? null,
        bio: jUser?.bio ?? null,
      },
      round: liveLotRow.round,
      status: liveLotRow.status,
      baseEffective: liveLotRow.baseEffective,
      increment: liveLotIncrement,
      quickBids: rank?.quickBids ?? [5, 10, 20],
      currentBid,
      leadingTeamId,
      leadingTeamName,
      endsAt: liveLotRow.endsAt ? liveLotRow.endsAt.toISOString() : null,
      pausedRemainingMs: liveLotRow.pausedRemainingMs,
      extensionsUsed: liveLotRow.extensionsUsed,
      maxExtensions: settings.antiSnipeMaxExtensions,
    };
  }

  // Queue projection: omitted unless admin or queueVisible
  let queue: QueueItemProjection[] | undefined;
  if (role === "admin" || settings.queueVisible) {
    const queuedRows = await db
      .select()
      .from(lots)
      .where(and(eq(lots.eventId, eventId), inArray(lots.status, ["QUEUED", "DEFERRED"])))
      .orderBy(asc(lots.position));

    queue = queuedRows.map((l) => {
      const jUser = userById.get(l.juniorId);
      const rId = juniorRankByUserId.get(l.juniorId);
      const rank = rId ? rankById.get(rId) : undefined;
      return {
        lotId: l.id,
        position: l.position,
        round: l.round,
        status: l.status,
        baseEffective: l.baseEffective,
        junior: {
          id: l.juniorId,
          name: jUser?.name ?? "Junior",
          rankId: rank?.id ?? rId ?? "",
          rankLabel: rank?.displayLabel ?? "Tier",
          skills: jUser?.skills ?? [],
          branch: jUser?.branch ?? null,
          bio: jUser?.bio ?? null,
        },
      };
    });
  }

  // Self budget for senior
  let selfBudget: StateSnapshot["selfBudget"];
  if (role === "senior" && userId) {
    const myTeam = eventTeams.find((t) => t.seniorId === userId);
    if (myTeam) {
      const myRosterCount = (rosterByTeamId.get(myTeam.id) ?? []).length;
      const myMaxBid = maxBid({
        budgetRemaining: myTeam.budgetRemaining,
        teamCapacity: myTeam.capacity,
        rosterCount: myRosterCount,
        lowestBase: lowestBaseForRound,
      });
      const minBid = liveLot
        ? minNextBid({
            baseEffective: liveLot.baseEffective,
            currentBid: liveLot.currentBid,
            rankIncrement: liveLotIncrement,
          })
        : lowestBaseForRound;

      selfBudget = {
        budgetRemaining: myTeam.budgetRemaining,
        maxBid: myMaxBid,
        slotsLeft: Math.max(0, myTeam.capacity - myRosterCount),
        lockedToBase: isLockedToBase({
          budgetRemaining: myTeam.budgetRemaining,
          teamCapacity: myTeam.capacity,
          rosterCount: myRosterCount,
          lowestBase: lowestBaseForRound,
          minNextBid: minBid,
          rankIncrement: liveLotIncrement,
        }),
        serverNow,
      };
    }
  }

  return StateSnapshotSchema.parse({
    version: event.version,
    serverNow,
    role,
    eventId: event.id,
    eventName: event.name,
    mode: event.mode,
    auctionState: event.status,
    pauseReason: event.pauseReason,
    settings,
    lowestBaseForRound,
    liveLot,
    teams: teamsProjection,
    recentSales,
    ...(queue !== undefined ? { queue } : {}),
    ...(selfBudget !== undefined ? { selfBudget } : {}),
  });
}
