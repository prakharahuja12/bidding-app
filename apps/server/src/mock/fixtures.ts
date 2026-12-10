import {
  DEFAULT_EVENT_SETTINGS,
  maxBid,
  StateSnapshotSchema,
  type Role,
  type StateSnapshot,
} from "@team-auction/shared";

const EVENT_ID = "00000000-0000-4000-8000-000000000001";
const RANK_IDS = {
  tier1: "00000000-0000-4000-8000-000000000011",
  tier2: "00000000-0000-4000-8000-000000000012",
  tier3: "00000000-0000-4000-8000-000000000013",
};

const SENIOR_TEAMS = [
  {
    id: "00000000-0000-4000-8000-000000000101",
    seniorId: "00000000-0000-4000-8000-000000000201",
    seniorName: "Team Alpha (Vikram)",
    capacity: 5,
    budgetRemaining: 150,
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    seniorId: "00000000-0000-4000-8000-000000000202",
    seniorName: "Team Beta (Priya)",
    capacity: 5,
    budgetRemaining: 150,
  },
  {
    id: "00000000-0000-4000-8000-000000000103",
    seniorId: "00000000-0000-4000-8000-000000000203",
    seniorName: "Team Gamma (Rahul)",
    capacity: 5,
    budgetRemaining: 150,
  },
  {
    id: "00000000-0000-4000-8000-000000000104",
    seniorId: "00000000-0000-4000-8000-000000000204",
    seniorName: "Team Delta (Anjali)",
    capacity: 5,
    budgetRemaining: 150,
  },
  {
    id: "00000000-0000-4000-8000-000000000105",
    seniorId: "00000000-0000-4000-8000-000000000205",
    seniorName: "Team Epsilon (Kunal)",
    capacity: 5,
    budgetRemaining: 150,
  },
];

const LIVE_JUNIOR = {
  id: "00000000-0000-4000-8000-000000000301",
  name: "Aarav Sharma",
  rankId: RANK_IDS.tier1,
  rankLabel: "Tier 1",
  skills: ["React", "TypeScript"],
  branch: "CSE",
  bio: "Full-stack builder",
};

const QUEUED_JUNIOR = {
  id: "00000000-0000-4000-8000-000000000302",
  name: "Ananya Verma",
  rankId: RANK_IDS.tier1,
  rankLabel: "Tier 1",
  skills: ["Python", "ML"],
  branch: "AI",
  bio: "Kaggle finalist",
};

export function buildMockSnapshot(role: Role): StateSnapshot {
  const now = new Date();
  const endsAt = new Date(now.getTime() + 25_000).toISOString();
  const serverNow = now.toISOString();
  const budgetsVisible = DEFAULT_EVENT_SETTINGS.budgetsVisible;
  const queueVisible = DEFAULT_EVENT_SETTINGS.queueVisible;

  const teams = SENIOR_TEAMS.map((t) => ({
    id: t.id,
    seniorId: t.seniorId,
    seniorName: t.seniorName,
    capacity: t.capacity,
    roster: [],
    ...(role === "admin" || budgetsVisible ? { budgetRemaining: t.budgetRemaining } : {}),
  }));

  const snapshot: StateSnapshot = {
    version: 1,
    serverNow,
    role,
    eventId: EVENT_ID,
    eventName: "Team Auction Mock Event",
    mode: "practice",
    auctionState: "PLAYER_LIVE",
    pauseReason: null,
    settings: DEFAULT_EVENT_SETTINGS,
    lowestBaseForRound: 10,
    liveLot: {
      lotId: "00000000-0000-4000-8000-000000000401",
      junior: LIVE_JUNIOR,
      round: 1,
      status: "BIDDING",
      baseEffective: 20,
      increment: 5,
      quickBids: [5, 10, 20],
      currentBid: 25,
      leadingTeamId: SENIOR_TEAMS[0]!.id,
      leadingTeamName: SENIOR_TEAMS[0]!.seniorName,
      endsAt,
      pausedRemainingMs: null,
      extensionsUsed: 0,
      maxExtensions: 5,
    },
    teams,
    recentSales: [],
    ...(role === "admin" || queueVisible
      ? {
          queue: [
            {
              lotId: "00000000-0000-4000-8000-000000000402",
              position: 2,
              round: 1,
              status: "QUEUED" as const,
              junior: QUEUED_JUNIOR,
              baseEffective: 20,
            },
          ],
        }
      : {}),
    ...(role === "senior"
      ? {
          selfBudget: {
            budgetRemaining: 150,
            maxBid: maxBid({
              budgetRemaining: 150,
              teamCapacity: 5,
              rosterCount: 0,
              lowestBase: 10,
            }),
            slotsLeft: 5,
            lockedToBase: false,
            serverNow,
          },
        }
      : {}),
  };

  return StateSnapshotSchema.parse(snapshot);
}
