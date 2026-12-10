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

function parseCsvRecords(csvText: string): Array<Record<string, string>> {
  return parse(csvText, {
    columns: (headers: string[]) => headers.map((h) => h.trim().toLowerCase()),
    bom: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  }) as Array<Record<string, string>>;
}

export function registerImportRoutes(app: FastifyInstance, db: AppDb): void {
  app.post("/api/admin/import/juniors", async (req, reply) => {
    const admin = await requireRole(db, req, reply, ["admin"], "admin:importJuniors");
    if (!admin) return;

    const parsedBody = ImportJuniorsBodySchema.safeParse(req.body);
    if (!parsedBody.success) {
      return reply.code(400).send({ code: "INVALID_INPUT", message: "CSV content is required." });
    }

    let records: Array<Record<string, string>>;
    try {
      records = parseCsvRecords(parsedBody.data.csv);
    } catch (err) {
      return reply.code(400).send({
        code: "CSV_PARSE_ERROR",
        message: err instanceof Error ? err.message : "Could not parse CSV.",
      });
    }

    const eventRanks = await db
      .select()
      .from(ranks)
      .where(eq(ranks.eventId, admin.eventId));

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
      records = parseCsvRecords(parsedBody.data.csv);
    } catch (err) {
      return reply.code(400).send({
        code: "CSV_PARSE_ERROR",
        message: err instanceof Error ? err.message : "Could not parse CSV.",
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
