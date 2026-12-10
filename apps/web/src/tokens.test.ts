import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, "..");

function walkFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

describe("M7 design token hygiene & bidder notice", () => {
  it("has no hard-coded hex colors outside tokens.css and layout themeColor", () => {
    const files = [
      ...walkFiles(path.join(webRoot, "app"), [".ts", ".tsx", ".css"]),
      ...walkFiles(path.join(webRoot, "src/components"), [".ts", ".tsx", ".css"]),
    ];

    const hexRegex = /#[0-9A-Fa-f]{3,8}\b/g;
    for (const file of files) {
      if (file.endsWith("layout.tsx")) continue; // viewport.themeColor metadata
      const content = fs.readFileSync(file, "utf8");
      const matches = content.match(hexRegex);
      expect(matches, `Unexpected hex color in ${file}`).toBeNull();
    }
  });

  it("includes PointsOnlyFooter on bidder and spectator pages", () => {
    for (const rel of ["app/page.tsx", "app/bid/page.tsx", "app/live/page.tsx"]) {
      const content = fs.readFileSync(path.join(webRoot, rel), "utf8");
      expect(content).toContain("PointsOnlyFooter");
    }
  });
});
