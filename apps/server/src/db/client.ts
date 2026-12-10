import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePostgres, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import * as schema from "./schema.js";

export type AppDb = PostgresJsDatabase<typeof schema> | PgliteDatabase<typeof schema>;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

export function createDb(options?: {
  databaseUrl?: string | undefined;
  usePglite?: boolean | undefined;
  pgliteDir?: string | undefined;
}): {
  db: AppDb;
  isPglite: boolean;
  close: () => Promise<void>;
} {
  const usePglite = options?.usePglite ?? process.env["USE_PGLITE"] === "true";
  if (usePglite) {
    const dir = options?.pgliteDir ?? process.env["PGLITE_DATA_DIR"];
    if (dir) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const client = dir ? new PGlite(dir) : new PGlite();
    const db = drizzlePglite(client, { schema });
    return {
      db,
      isPglite: true,
      close: async () => {
        await client.close();
      },
    };
  }

  const url =
    options?.databaseUrl ??
    process.env["DATABASE_URL"] ??
    "postgres://postgres:postgres@localhost:5432/team_auction";
  const client = postgres(url);
  const db = drizzlePostgres(client, { schema });
  return {
    db,
    isPglite: false,
    close: async () => {
      await client.end();
    },
  };
}

export async function ensurePgliteMigrated(db: AppDb, isPglite: boolean): Promise<void> {
  if (!isPglite) return;
  await migratePglite(db as PgliteDatabase<typeof schema>, { migrationsFolder });
}

export async function queryServerTime(db: AppDb): Promise<string> {
  const result = await db.execute(sql`SELECT now()::text AS now`);
  const rows = Array.isArray(result) ? result : result.rows;
  const row = rows[0] as { now?: string } | undefined;
  return row?.now ?? new Date().toISOString();
}
