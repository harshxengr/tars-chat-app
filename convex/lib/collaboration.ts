export const TYPING_TTL_MS = 5000;

export function normalizeGroupTitle(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) {
    throw new Error("Group title cannot be empty.");
  }
  return trimmed;
}

export function buildDmKey<T extends string>(userA: T, userB: T): string {
  return [userA, userB].sort().join(":");
}

export function dedupeGroupMemberIds<T extends string>(memberIds: T[], currentUserId: T): T[] {
  return [...new Set([currentUserId, ...memberIds])] as T[];
}

export function canManageGroup(role: "owner" | "admin" | "member"): boolean {
  return role === "owner" || role === "admin";
}

export function canRemoveMember(
  actorRole: "owner" | "admin" | "member",
  targetRole: "owner" | "admin" | "member",
): boolean {
  if (actorRole === "owner") {
    return targetRole !== "owner";
  }
  if (actorRole === "admin") {
    return targetRole === "member";
  }
  return false;
}

export function isTypingActive(expiresAt: number, now: number): boolean {
  return expiresAt > now;
}
