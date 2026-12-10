import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { createDb, ensurePgliteMigrated } from "./client.js";
import { events, ranks, users } from "./schema.js";
import { generateLoginCode, hashLoginCode } from "../http/auth-crypto.js";

const rootEnv = path.resolve(process.cwd(), "../../.env");
if (fs.existsSync(rootEnv) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(rootEnv);
}

async function seedAdmin() {
  const { db, isPglite, close } = createDb();
  try {
    await ensurePgliteMigrated(db, isPglite);

    const existing = await db.select().from(events).where(eq(events.mode, "live")).limit(1);
    let eventId = existing[0]?.id;

    if (!eventId) {
      const [created] = await db
        .insert(events)
        .values({ name: "Team Auction 2026", mode: "live" })
        .returning();
      eventId = created!.id;

      await db.insert(ranks).values([
        {
          eventId,
          code: "P1",
          displayLabel: "Tier 1",
          baseValue: 100,
          increment: 10,
          quickBids: [10, 20, 50],
          sort: 1,
        },
        {
          eventId,
          code: "P2",
          displayLabel: "Tier 2",
          baseValue: 80,
          increment: 10,
          quickBids: [10, 20, 50],
          sort: 2,
        },
        {
          eventId,
          code: "P3",
          displayLabel: "Tier 3",
          baseValue: 60,
          increment: 5,
          quickBids: [5, 10, 20],
          sort: 3,
        },
      ]);
    }

    const code = generateLoginCode();
    await db.insert(users).values({
      eventId,
      role: "admin",
      name: "Event Admin",
      codeHash: hashLoginCode(code),
    });

    console.log(`Admin ready for event ${eventId}`);
    console.log(`Login code: ${code}`);
  } finally {
    await close();
  }
}

void seedAdmin();
