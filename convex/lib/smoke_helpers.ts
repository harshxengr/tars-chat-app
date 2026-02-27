import { ConvexError } from "convex/values";

export type IdentityLike = {
  subject: string;
  name?: string | null;
  email?: string | null;
  pictureUrl?: string | null;
  givenName?: string | null;
  familyName?: string | null;
};

export type ConversationSummary = {
  conversationId: string;
  latestMessageAt: number;
};

export const MAX_MESSAGE_LENGTH = 2000;

export function ensureIdentity(identity: IdentityLike | null | undefined): IdentityLike {
  if (!identity) {
    throw new ConvexError({
      code: "UNAUTHENTICATED",
      message: "You must be signed in to access this resource.",
    });
  }
  return identity;
}

export function normalizeUserPayload(identity: IdentityLike, now: number) {
  const fallbackName = `${identity.givenName ?? ""} ${identity.familyName ?? ""}`.trim();
  return {
    clerkId: identity.subject,
    name: identity.name?.trim() || fallbackName || "Unknown User",
    email: identity.email?.trim() || undefined,
    avatarUrl: identity.pictureUrl?.trim() || undefined,
    status: "online" as const,
    updatedAt: now,
    lastSeenAt: now,
  };
}

export function resolveUpsertOperation(hasExistingUser: boolean): "insert" | "patch" {
  return hasExistingUser ? "patch" : "insert";
}

export function buildVisibleConversationIds(
  memberConversationIds: string[],
  conversations: ConversationSummary[],
) {
  const visibleIds = new Set(memberConversationIds);
  return conversations
    .filter((conversation) => visibleIds.has(conversation.conversationId))
    .sort((a, b) => {
      if (b.latestMessageAt !== a.latestMessageAt) {
        return b.latestMessageAt - a.latestMessageAt;
      }
      return a.conversationId.localeCompare(b.conversationId);
    })
    .map((conversation) => conversation.conversationId);
}

export function validateMessageContent(content: string): string {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error("Message content cannot be empty.");
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    throw new Error(`Message content must be ${MAX_MESSAGE_LENGTH} characters or less.`);
  }
  return trimmed;
}

export function canManageMessage(authorId: string, currentUserId: string): boolean {
  return authorId === currentUserId;
}
