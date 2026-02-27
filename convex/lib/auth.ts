import { ConvexError } from "convex/values";
import { Doc, Id } from "../_generated/dataModel";
import { MutationCtx, QueryCtx } from "../_generated/server";

type Ctx = QueryCtx | MutationCtx;

export type IdentityLike = {
  subject: string;
  name?: string | null;
  email?: string | null;
  pictureUrl?: string | null;
  givenName?: string | null;
  familyName?: string | null;
};

export type UserDoc = Doc<"users">;
export type ConversationDoc = Doc<"conversations">;
export type ConversationMemberDoc = Doc<"conversationMembers">;

export function normalizeError(
  code:
    | "UNAUTHENTICATED"
    | "BAD_REQUEST"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "TOO_MANY_REQUESTS",
  message: string,
): never {
  throw new ConvexError({ code, message });
}

export async function requireIdentity(ctx: Ctx): Promise<IdentityLike> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    return normalizeError("UNAUTHENTICATED", "You must be signed in to access this resource.");
  }
  return identity as IdentityLike;
}

export async function requireCurrentUser(ctx: Ctx): Promise<UserDoc> {
  const identity = await requireIdentity(ctx);
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
    .unique();

  if (!user) {
    return normalizeError("UNAUTHENTICATED", "No application user found for the current identity.");
  }

  return user;
}

export async function requireConversationMembership(
  ctx: Ctx,
  conversationId: Id<"conversations">,
): Promise<{
  currentUser: UserDoc;
  conversation: ConversationDoc;
  membership: ConversationMemberDoc;
}> {
  const currentUser = await requireCurrentUser(ctx);
  const conversation = await ctx.db.get(conversationId);
  if (!conversation) {
    return normalizeError("NOT_FOUND", "Conversation not found.");
  }

  const membership = await ctx.db
    .query("conversationMembers")
    .withIndex("by_user_conversation", (q) =>
      q.eq("userId", currentUser._id).eq("conversationId", conversationId),
    )
    .unique();

  if (!membership) {
    return normalizeError("FORBIDDEN", "You are not a member of this conversation.");
  }

  return { currentUser, conversation, membership };
}
