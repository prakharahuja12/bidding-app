import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { Role } from "@team-auction/shared";

// 31-character unambiguous alphabet (excludes 0, 1, I, L, O)
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_LENGTH = 10;

export function getSessionSecret(): string {
  return process.env["SESSION_SECRET"] ?? "dev-insecure-session-secret-change-me-32";
}

export function generateLoginCode(): string {
  let out = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    out += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return out;
}

export function hashLoginCode(code: string, secret = getSessionSecret()): string {
  const normalized = code.trim().toUpperCase();
  return createHmac("sha256", secret).update(normalized).digest("hex");
}

export interface SessionPayload {
  userId: string;
  eventId: string;
  role: Role;
  codeVersion: string;
  iat: number;
}

export function signSessionToken(payload: SessionPayload, secret = getSessionSecret()): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(
  token: string,
  secret = getSessionSecret(),
): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.userId || !parsed.eventId || !parsed.role || !parsed.codeVersion) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
