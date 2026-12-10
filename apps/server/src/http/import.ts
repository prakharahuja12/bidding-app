import { JuniorCsvRowSchema, SeniorCsvRowSchema } from "@team-auction/shared";
import { parse } from "csv-parse/sync";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { writeAuditLog } from "../audit/log.js";
import type { AppDb } from "../db/client.js";
import { juniors, ranks, teams, users } from "../db/schema.js";
import { requireRole } from "./auth-guard.js";

export interface CsvRowError {
  row: number;
  column: string;
  problem: string;
  howToFix: string;
}

const ImportJuniorsBodySchema = z.object({
  csv: z.string().min(1),
  commit: z.boolean().default(false),
});

const ImportSeniorsBodySchema = z.object({
  csv: z.string().min(1),
  commit: z.boolean().default(false),
  defaultBudget: z.number().int().nonnegative().default(150),
});

const AddJuniorBodySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  rankId: z.string().uuid().optional(),
  skills: z.array(z.string().trim().min(1)).optional().default([]),
  branch: z.string().trim().max(80).nullable().optional().default(null),
  bio: z.string().trim().max(500).nullable().optional().default(null),
});

const AddSeniorBodySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  budget: z.number().int().nonnegative().default(150),
});

function parseCsvRecords(
  csvText: string,
  fallbackHeader: string,
  defaultSecondCol?: string,
): Array<Record<string, string>> {
  const trimmed = csvText.trim();
  if (!trimmed) return [];
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const firstCells = (lines[0] ?? "").split(",").map((c) => c.trim().toLowerCase());
  let normalized = trimmed;
  if (!firstCells.includes("name")) {
    normalized = [
      fallbackHeader,
      ...lines.map((line) =>
        line.includes(",") || !defaultSecondCol ? line : `${line},${defaultSecondCol}`,
      ),
    ].join("\n");
  }
  return parse(normalized, {
    columns: (headers: string[]) => headers.map((h) => h.trim().toLowerCase()),
    bom: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  }) as Array<Record<string, string>>;
}

export function registerImportRoutes(app: FastifyInstance, db: AppDb): void {
  app.post("/api/admin/juniors", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:addJunior");
    if (!admin) return;

    const parsed = AddJuniorBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "INVALID_INPUT",
        message: parsed.error.issues[0]?.message ?? "Please enter a valid junior name.",
      });
    }

    const existing = await db
      .select({ name: users.name })
      .from(users)
      .where(and(eq(users.eventId, admin.eventId), eq(users.role, "junior")));
    if (existing.some((u) => u.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
      return reply.code(400).send({
        code: "DUPLICATE_NAME",
        message: `Junior "${parsed.data.name}" already exists.`,
      });
    }

    const eventRanks = await db
      .select()
      .from(ranks)
      .where(eq(ranks.eventId, admin.eventId));
    const targetRank = parsed.data.rankId
      ? eventRanks.find((r) => r.id === parsed.data.rankId)
      : eventRanks[0];

    if (!targetRank) {
      return reply.code(400).send({
        code: "NO_RANK",
        message: "Please configure at least one rank first.",
      });
    }

    const created = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          eventId: admin.eventId,
          role: "junior",
          name: parsed.data.name,
          skills: parsed.data.skills,
          branch: parsed.data.branch,
          bio: parsed.data.bio,
        })
        .returning();

      await tx.insert(juniors).values({
        userId: user!.id,
        eventId: admin.eventId,
        rankId: targetRank.id,
      });

      await writeAuditLog(tx as unknown as AppDb, {
        eventId: admin.eventId,
        actorId: admin.id,
        actorRole: admin.role,
        action: "admin:add_junior",
        payload: { juniorId: user!.id, name: parsed.data.name, rank: targetRank.displayLabel },
      });

      return user!;
    });

    return reply.send({ junior: { id: created.id, name: created.name, rank: targetRank.displayLabel } });
  });

  app.post("/api/admin/seniors", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:addSenior");
    if (!admin) return;

    const parsed = AddSeniorBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "INVALID_INPUT",
        message: parsed.error.issues[0]?.message ?? "Please enter a valid senior name.",
      });
    }

    const existing = await db
      .select({ name: users.name })
      .from(users)
      .where(and(eq(users.eventId, admin.eventId), eq(users.role, "senior")));
    if (existing.some((u) => u.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
      return reply.code(400).send({
        code: "DUPLICATE_NAME",
        message: `Senior "${parsed.data.name}" already exists.`,
      });
    }

    const created = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          eventId: admin.eventId,
          role: "senior",
          name: parsed.data.name,
        })
        .returning();

      await tx.insert(teams).values({
        eventId: admin.eventId,
        seniorId: user!.id,
        capacity: 1,
        budgetInitial: parsed.data.budget,
        budgetRemaining: parsed.data.budget,
      });

      await writeAuditLog(tx as unknown as AppDb, {
        eventId: admin.eventId,
        actorId: admin.id,
        actorRole: admin.role,
        action: "admin:add_senior",
        payload: { seniorId: user!.id, name: parsed.data.name, budget: parsed.data.budget },
      });

      return user!;
    });

    return reply.send({ senior: { id: created.id, name: created.name, budget: parsed.data.budget } });
  });

  app.post("/api/admin/import/juniors", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:importJuniors");
    if (!admin) return;

    const parsedBody = ImportJuniorsBodySchema.safeParse(req.body);
    if (!parsedBody.success) {
      return reply.code(400).send({ code: "INVALID_INPUT", message: "CSV content is required." });
    }

    const eventRanks = await db
      .select()
      .from(ranks)
      .where(eq(ranks.eventId, admin.eventId));

    let records: Array<Record<string, string>>;
    try {
      records = parseCsvRecords(
        parsedBody.data.csv,
        "name,rank",
        eventRanks[0]?.displayLabel ?? "Tier 1",
      );
    } catch (err) {
      return reply.code(400).send({
        code: "CSV_PARSE_ERROR",
        message: err instanceof Error ? err.message : "Could not parse list.",
      });
    }

    if (records.length === 0) {
      return reply.code(400).send({
        code: "EMPTY_LIST",
        message: "Please enter at least one junior name.",
      });
    }

    const rankLookup = new Map<string, { id: string; displayLabel: string }>();
    for (const r of eventRanks) {
      rankLookup.set(r.code.trim().toLowerCase(), { id: r.id, displayLabel: r.displayLabel });
      rankLookup.set(r.displayLabel.trim().toLowerCase(), {
        id: r.id,
        displayLabel: r.displayLabel,
      });
    }

    const existingJuniors = await db
      .select({ name: users.name })
      .from(users)
      .where(and(eq(users.eventId, admin.eventId), eq(users.role, "junior")));
    const existingNames = new Set(existingJuniors.map((u) => u.name.trim().toLowerCase()));
    const seenNames = new Set<string>();

    const errors: CsvRowError[] = [];
    const validRows: Array<{
      name: string;
      rankId: string;
      rankLabel: string;
      skills: string[];
      branch: string | null;
      bio: string | null;
    }> = [];

    records.forEach((raw, idx) => {
      const rowNum = idx + 2; // 1-indexed + header row
      const parsedRow = JuniorCsvRowSchema.safeParse(raw);
      if (!parsedRow.success) {
        for (const issue of parsedRow.error.issues) {
          const col = String(issue.path[0] ?? "row");
          errors.push({
            row: rowNum,
            column: col,
            problem: issue.message,
            howToFix: `Provide a valid ${col} value.`,
          });
        }
        return;
      }

      const data = parsedRow.data;
      const normName = data.name.toLowerCase();
      if (seenNames.has(normName)) {
        errors.push({
          row: rowNum,
          column: "name",
          problem: `Duplicate junior "${data.name}" in CSV.`,
          howToFix: "Remove or rename the duplicate row.",
        });
        return;
      }
      if (existingNames.has(normName)) {
        errors.push({
          row: rowNum,
          column: "name",
          problem: `Junior "${data.name}" already exists in this event.`,
          howToFix: "Remove this row or use a unique name.",
        });
        return;
      }
      seenNames.add(normName);

      const matchedRank = rankLookup.get(data.rank.toLowerCase());
      if (!matchedRank) {
        errors.push({
          row: rowNum,
          column: "rank",
          problem: `Unknown rank "${data.rank}".`,
          howToFix: `Use one of the configured ranks: ${eventRanks.map((r) => r.displayLabel).join(", ") || "none configured"}.`,
        });
        return;
      }

      validRows.push({
        name: data.name,
        rankId: matchedRank.id,
        rankLabel: matchedRank.displayLabel,
        skills: data.skills,
        branch: data.branch,
        bio: data.bio,
      });
    });

    if (errors.length > 0) {
      return reply.code(parsedBody.data.commit ? 400 : 200).send({
        validCount: validRows.length,
        errorCount: errors.length,
        errors,
        preview: validRows,
        committed: false,
      });
    }

    if (!parsedBody.data.commit) {
      return reply.send({
        validCount: validRows.length,
        errorCount: 0,
        errors: [],
        preview: validRows,
        committed: false,
      });
    }

    await db.transaction(async (tx) => {
      for (const row of validRows) {
        const [insertedUser] = await tx
          .insert(users)
          .values({
            eventId: admin.eventId,
            role: "junior",
            name: row.name,
            skills: row.skills,
            branch: row.branch,
            bio: row.bio,
          })
          .returning();

        await tx.insert(juniors).values({
          userId: insertedUser!.id,
          eventId: admin.eventId,
          rankId: row.rankId,
        });
      }

      await writeAuditLog(tx as unknown as AppDb, {
        eventId: admin.eventId,
        actorId: admin.id,
        actorRole: admin.role,
        action: "admin:import_juniors",
        payload: { count: validRows.length },
      });
    });

    return reply.send({
      validCount: validRows.length,
      errorCount: 0,
      errors: [],
      preview: validRows,
      committed: true,
    });
  });

  app.post("/api/admin/import/seniors", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:importSeniors");
    if (!admin) return;

    const parsedBody = ImportSeniorsBodySchema.safeParse(req.body);
    if (!parsedBody.success) {
      return reply.code(400).send({ code: "INVALID_INPUT", message: "CSV content is required." });
    }

    let records: Array<Record<string, string>>;
    try {
      records = parseCsvRecords(
        parsedBody.data.csv,
        "name,budget",
        String(parsedBody.data.defaultBudget),
      );
    } catch (err) {
      return reply.code(400).send({
        code: "CSV_PARSE_ERROR",
        message: err instanceof Error ? err.message : "Could not parse list.",
      });
    }

    if (records.length === 0) {
      return reply.code(400).send({
        code: "EMPTY_LIST",
        message: "Please enter at least one senior name.",
      });
    }

    const existingSeniors = await db
      .select({ name: users.name })
      .from(users)
      .where(and(eq(users.eventId, admin.eventId), eq(users.role, "senior")));
    const existingNames = new Set(existingSeniors.map((u) => u.name.trim().toLowerCase()));
    const seenNames = new Set<string>();

    const errors: CsvRowError[] = [];
    const validRows: Array<{ name: string; budget: number }> = [];

    records.forEach((raw, idx) => {
      const rowNum = idx + 2;
      const parsedRow = SeniorCsvRowSchema.safeParse(raw);
      if (!parsedRow.success) {
        for (const issue of parsedRow.error.issues) {
          const col = String(issue.path[0] ?? "row");
          errors.push({
            row: rowNum,
            column: col,
            problem: issue.message,
            howToFix: `Provide a valid ${col} value.`,
          });
        }
        return;
      }

      const data = parsedRow.data;
      const normName = data.name.toLowerCase();
      if (seenNames.has(normName)) {
        errors.push({
          row: rowNum,
          column: "name",
          problem: `Duplicate senior "${data.name}" in CSV.`,
          howToFix: "Remove or rename the duplicate row.",
        });
        return;
      }
      if (existingNames.has(normName)) {
        errors.push({
          row: rowNum,
          column: "name",
          problem: `Senior "${data.name}" already exists in this event.`,
          howToFix: "Remove this row or use a unique name.",
        });
        return;
      }
      seenNames.add(normName);

      validRows.push({
        name: data.name,
        budget: data.budget ?? parsedBody.data.defaultBudget,
      });
    });

    if (errors.length > 0) {
      return reply.code(parsedBody.data.commit ? 400 : 200).send({
        validCount: validRows.length,
        errorCount: errors.length,
        errors,
        preview: validRows,
        committed: false,
      });
    }

    if (!parsedBody.data.commit) {
      return reply.send({
        validCount: validRows.length,
        errorCount: 0,
        errors: [],
        preview: validRows,
        committed: false,
      });
    }

    await db.transaction(async (tx) => {
      for (const row of validRows) {
        const [insertedUser] = await tx
          .insert(users)
          .values({
            eventId: admin.eventId,
            role: "senior",
            name: row.name,
          })
          .returning();

        await tx.insert(teams).values({
          eventId: admin.eventId,
          seniorId: insertedUser!.id,
          capacity: 1,
          budgetInitial: row.budget,
          budgetRemaining: row.budget,
        });
      }

      await writeAuditLog(tx as unknown as AppDb, {
        eventId: admin.eventId,
        actorId: admin.id,
        actorRole: admin.role,
        action: "admin:import_seniors",
        payload: { count: validRows.length },
      });
    });

    return reply.send({
      validCount: validRows.length,
      errorCount: 0,
      errors: [],
      preview: validRows,
      committed: true,
    });
  });
}
