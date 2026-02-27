import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { normalizeError, requireConversationMembership } from "./lib/auth";
import { canManageGroup, canRemoveMember, normalizeGroupTitle } from "./lib/collaboration";
import { enforceRateLimit } from "./lib/rate_limit";

function assertGroupConversation(type: "dm" | "group") {
  if (type !== "group") {
    return normalizeError("BAD_REQUEST", "This operation is only allowed for group conversations.");
  }
}

function computeIsOnline(lastSeenAt: number): boolean {
  return Date.now() - lastSeenAt <= 45_000;
}

export const listMembers = query({
  args: {
    conversationId: v.id("conversations"),
  },
  returns: v.array(
    v.object({
      userId: v.id("users"),
      name: v.string(),
      email: v.union(v.string(), v.null()),
      role: v.union(v.literal("owner"), v.literal("admin"), v.literal("member")),
      isOnline: v.boolean(),
    }),
  ),
  handler: async (ctx, args) => {
    const { conversation } = await requireConversationMembership(ctx, args.conversationId);
    assertGroupConversation(conversation.type);

    const members = await ctx.db
      .query("conversationMembers")
      .withIndex("by_conversation", (q) => q.eq("conversationId", args.conversationId))
      .collect();

    const users = await Promise.all(members.map((member) => ctx.db.get(member.userId)));
    return members
      .map((member, index) => ({
        userId: member.userId,
        name: users[index]?.name ?? "Unknown User",
        email: users[index]?.email ?? null,
        role: member.role,
        isOnline: users[index] ? computeIsOnline(users[index].lastSeenAt) : false,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const addMember = mutation({
  args: {
    conversationId: v.id("conversations"),
    userId: v.id("users"),
  },
  returns: v.object({
    memberId: v.id("conversationMembers"),
  }),
  handler: async (ctx, args) => {
    const { conversation, membership } = await requireConversationMembership(ctx, args.conversationId);
    assertGroupConversation(conversation.type);
    await enforceRateLimit(ctx, {
      key: `group-add-member:${membership.userId}:${args.conversationId}`,
      maxCount: 20,
      windowMs: 60_000,
    });

    if (!canManageGroup(membership.role)) {
      return normalizeError("FORBIDDEN", "Only group admins or owners can add members.");
    }

    const targetUser = await ctx.db.get(args.userId);
    if (!targetUser) {
      return normalizeError("BAD_REQUEST", "Target user does not exist.");
    }

    const existingMember = await ctx.db
      .query("conversationMembers")
      .withIndex("by_user_conversation", (q) =>
        q.eq("userId", args.userId).eq("conversationId", args.conversationId),
      )
      .unique();
    if (existingMember) {
      return normalizeError("BAD_REQUEST", "User is already a member of this group.");
    }

    const memberId = await ctx.db.insert("conversationMembers", {
      conversationId: args.conversationId,
      userId: args.userId,
      role: "member",
      joinedAt: Date.now(),
    });

    return { memberId };
  },
});

export const removeMember = mutation({
  args: {
    conversationId: v.id("conversations"),
    userId: v.id("users"),
  },
  returns: v.object({
    removedUserId: v.id("users"),
  }),
  handler: async (ctx, args) => {
    const { currentUser, conversation, membership } = await requireConversationMembership(
      ctx,
      args.conversationId,
    );
    assertGroupConversation(conversation.type);
    await enforceRateLimit(ctx, {
      key: `group-remove-member:${membership.userId}:${args.conversationId}`,
      maxCount: 20,
      windowMs: 60_000,
    });

    const targetMembership = await ctx.db
      .query("conversationMembers")
      .withIndex("by_user_conversation", (q) =>
        q.eq("userId", args.userId).eq("conversationId", args.conversationId),
      )
      .unique();
    if (!targetMembership) {
      return normalizeError("BAD_REQUEST", "User is not a member of this group.");
    }

    if (args.userId === currentUser._id && membership.role !== "owner") {
      await ctx.db.delete(targetMembership._id);
      return { removedUserId: args.userId };
    }

    if (!canRemoveMember(membership.role, targetMembership.role)) {
      return normalizeError("FORBIDDEN", "You cannot remove this member.");
    }

    await ctx.db.delete(targetMembership._id);
    return { removedUserId: args.userId };
  },
});

export const updateMetadata = mutation({
  args: {
    conversationId: v.id("conversations"),
    title: v.string(),
    avatarUrl: v.optional(v.string()),
  },
  returns: v.object({
    conversationId: v.id("conversations"),
  }),
  handler: async (ctx, args) => {
    const { conversation, membership } = await requireConversationMembership(ctx, args.conversationId);
    assertGroupConversation(conversation.type);
    if (!canManageGroup(membership.role)) {
      return normalizeError("FORBIDDEN", "Only group admins or owners can edit group metadata.");
    }
    await enforceRateLimit(ctx, {
      key: `group-update-meta:${membership.userId}:${args.conversationId}`,
      maxCount: 10,
      windowMs: 60_000,
    });

    const title = normalizeGroupTitle(args.title);
    await ctx.db.patch(conversation._id, {
      title,
      avatarUrl: args.avatarUrl?.trim() || undefined,
      updatedAt: Date.now(),
    });
    return { conversationId: conversation._id };
  },
});

export const setAvatarFromStorage = mutation({
  args: {
    conversationId: v.id("conversations"),
    storageId: v.id("_storage"),
  },
  returns: v.object({
    conversationId: v.id("conversations"),
    avatarUrl: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    const { conversation, membership } = await requireConversationMembership(ctx, args.conversationId);
    assertGroupConversation(conversation.type);
    if (!canManageGroup(membership.role)) {
      return normalizeError("FORBIDDEN", "Only group admins or owners can update group avatar.");
    }
    await enforceRateLimit(ctx, {
      key: `group-avatar-upload:${membership.userId}:${args.conversationId}`,
      maxCount: 10,
      windowMs: 60_000,
    });

    const uploadUrl = await ctx.storage.getUrl(args.storageId);
    if (!uploadUrl) {
      return normalizeError("BAD_REQUEST", "Uploaded image could not be resolved.");
    }

    await ctx.db.patch(conversation._id, {
      avatarUrl: uploadUrl,
      updatedAt: Date.now(),
    });

    return {
      conversationId: conversation._id,
      avatarUrl: uploadUrl,
    };
  },
});
