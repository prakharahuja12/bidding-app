import type { Role } from "@team-auction/shared";

export interface StoredSession {
  token: string;
  user: {
    id: string;
    eventId: string;
    role: Role;
    name: string;
  };
}

const STORAGE_KEY = "ta_session_v1";

export function saveSession(session: StoredSession): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(session);
  window.localStorage.setItem(STORAGE_KEY, serialized);
  window.sessionStorage.setItem(STORAGE_KEY, serialized);
}

export function loadSession(): StoredSession | null {
  if (typeof window === "undefined") return null;
  const raw =
    window.localStorage.getItem(STORAGE_KEY) ?? window.sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
  window.sessionStorage.removeItem(STORAGE_KEY);
}

export function routeForRole(role: Role): string {
  if (role === "admin") return "/admin/console";
  if (role === "senior") return "/bid";
  return "/live";
}
