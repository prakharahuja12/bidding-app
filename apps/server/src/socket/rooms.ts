import type { AuthenticatedUser } from "../http/auth-guard.js";
import type { SocketWithSession } from "./guard.js";

export function publicRoom(eventId: string): string {
  return `event:${eventId}:public`;
}

export function seniorsRoom(eventId: string): string {
  return `event:${eventId}:seniors`;
}

export function adminRoom(eventId: string): string {
  return `event:${eventId}:admin`;
}

export function userRoom(userId: string): string {
  return `user:${userId}`;
}

export function joinEventRooms(socket: SocketWithSession, user: AuthenticatedUser): void {
  void socket.join(publicRoom(user.eventId));
  void socket.join(userRoom(user.id));
  if (user.role === "senior") {
    void socket.join(seniorsRoom(user.eventId));
  } else if (user.role === "admin") {
    void socket.join(adminRoom(user.eventId));
  }
}
