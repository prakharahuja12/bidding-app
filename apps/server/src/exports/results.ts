import { POINTS_ONLY_NOTICE } from "@team-auction/shared";
import { and, asc, eq, isNull } from "drizzle-orm";
import PDFDocument from "pdfkit";
import type { AppDb } from "../db/client.js";
import { events, juniors, ranks, sales, teams, users } from "../db/schema.js";
import { toCsv } from "./csv.js";

export interface TeamResult {
  teamId: string;
  seniorName: string;
  capacity: number;
  budgetInitial: number;
  budgetRemaining: number;
  spent: number;
  roster: Array<{
    juniorId: string;
    name: string;
    rankLabel: string;
    price: number;
  }>;
}

export interface EventResults {
  eventId: string;
  eventName: string;
  mode: "live" | "practice";
  totalSpent: number;
  totalSales: number;
  teams: TeamResult[];
}

export async function computeEventResults(db: AppDb, eventId: string): Promise<EventResults> {
  const [event] = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
  if (!event) throw new Error(`Event ${eventId} not found`);

  const eventUsers = await db.select().from(users).where(eq(users.eventId, eventId));
  const userById = new Map(eventUsers.map((u) => [u.id, u]));

  const eventRanks = await db.select().from(ranks).where(eq(ranks.eventId, eventId));
  const rankById = new Map(eventRanks.map((r) => [r.id, r]));

  const eventJuniors = await db.select().from(juniors).where(eq(juniors.eventId, eventId));
  const juniorRankById = new Map(eventJuniors.map((j) => [j.userId, j.rankId]));

  const eventTeams = await db
    .select()
    .from(teams)
    .where(eq(teams.eventId, eventId))
    .orderBy(asc(teams.id));

  const activeSales = await db
    .select()
    .from(sales)
    .where(and(eq(sales.eventId, eventId), isNull(sales.voidedAt)))
    .orderBy(asc(sales.soldAt));

  const resultTeams: TeamResult[] = eventTeams.map((t) => {
    const teamSales = activeSales.filter((s) => s.teamId === t.id);
    const spent = teamSales.reduce((sum, s) => sum + s.price, 0);
    return {
      teamId: t.id,
      seniorName: userById.get(t.seniorId)?.name ?? "Senior",
      capacity: t.capacity,
      budgetInitial: t.budgetInitial,
      budgetRemaining: t.budgetRemaining,
      spent,
      roster: teamSales.map((s) => {
        const jUser = userById.get(s.juniorId);
        const rId = juniorRankById.get(s.juniorId);
        const rank = rId ? rankById.get(rId) : undefined;
        return {
          juniorId: s.juniorId,
          name: jUser?.name ?? "Junior",
          rankLabel: rank?.displayLabel ?? "Tier",
          price: s.price,
        };
      }),
    };
  });

  const totalSpent = resultTeams.reduce((sum, t) => sum + t.spent, 0);
  const totalSales = resultTeams.reduce((sum, t) => sum + t.roster.length, 0);

  return {
    eventId: event.id,
    eventName: event.name,
    mode: event.mode,
    totalSpent,
    totalSales,
    teams: resultTeams,
  };
}

export function buildResultsCsv(results: EventResults): string {
  const rows: Array<Array<string | number>> = [];
  for (const t of results.teams) {
    if (t.roster.length === 0) {
      rows.push([t.seniorName, "", "", 0, t.spent, t.budgetRemaining]);
    } else {
      for (const m of t.roster) {
        rows.push([t.seniorName, m.name, m.rankLabel, m.price, t.spent, t.budgetRemaining]);
      }
    }
  }
  rows.push(["TOTAL", "", "", results.totalSpent, results.totalSpent, ""]);
  return toCsv(
    ["Team / Senior", "Junior", "Tier", "Price", "Team Spent", "Team Remaining"],
    rows,
  );
}

export function buildResultsPdf(results: EventResults): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(20).text(`${results.eventName} — Final Results`);
    doc.fontSize(10).text(POINTS_ONLY_NOTICE);
    doc.moveDown();
    doc.fontSize(12).text(`Total Sales: ${results.totalSales} | Total Points Spent: ${results.totalSpent}`);
    doc.moveDown();

    for (const team of results.teams) {
      doc
        .fontSize(14)
        .text(
          `${team.seniorName} (${team.roster.length}/${team.capacity}) — Spent: ${team.spent}, Remaining: ${team.budgetRemaining}`,
        );
      for (const member of team.roster) {
        doc.fontSize(11).text(`  • ${member.name} (${member.rankLabel}) — ${member.price} pts`);
      }
      doc.moveDown(0.5);
    }

    doc.end();
  });
}
