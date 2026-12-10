import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "drizzle-kit";

const rootEnv = path.resolve(process.cwd(), "../../.env");
if (fs.existsSync(rootEnv) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(rootEnv);
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env["DATABASE_URL"] ?? "postgres://postgres:postgres@localhost:5432/team_auction",
  },
});
