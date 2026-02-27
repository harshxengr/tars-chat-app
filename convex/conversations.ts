import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { normalizeError, requireConversationMembership, requireCurrentUser } from "./lib/auth";
import { ConversationListItem } from "../lib/conversation-list";
import { buildDmKey, dedupeGroupMemberIds, normalizeGroupTitle } from "./lib/collaboration";
import { enforceRateLimit } from "./lib/rate_limit";

type MembershipLite = {
  conversationId: Id<"conversations">;
};

export function sortConversationList(items: ConversationListItem[]): ConversationListItem[] {
  return [...items].sort((a, b) => {
    if (b.latestMessageAt !== a.latestMessageAt) {
      return b.latestMessageAt - a.latestMessageAt;
    }
    return a.conversationId.localeCompare(b.conversationId);
  });
}

export function buildConversationListFromMemberships(
  memberships: MembershipLite[],
  conversations: Doc<"conversations">[],
  memberCountByConversation: Map<Id<"conversations">, number>,
  previewByConversation: Map<Id<"conversations">, string | null> = new Map(),
): ConversationListItem[] {
  const memberConversationIds = new Set(memberships.map((membership) => membership.conversationId));
  const visibleConversations = conversations.filter((conversation) =>
    memberConversationIds.has(conversation._id),
  );

  const listItems = visibleConversations.map((conversation) =>
    toConversationListItem(
      conversation,
      memberCountByConversation.get(conversation._id) ?? 0,
      previewByConversation.get(conversation._id) ?? null,
    ),
  );
  return sortConversationList(listItems);
}

function toConversationListItem(
  conversation: Doc<"conversations">,
  memberCount: number,
  latestMessagePreview: string | null,
): ConversationListItem {
  return {
    conversationId: conversation._id,
    type: conversation.type,
    title: conversation.title,
    avatarUrl: conversation.avatarUrl ?? null,
    latestMessageAt: conversation.latestMessageAt,
    memberCount,
    latestMessagePreview,
  };
}

export const listMine = query({
  args: {},
  returns: v.array(
    v.object({
      conversationId: v.id("conversations"),
      type: v.union(v.literal("dm"), v.literal("group")),
      title: v.string(),
      avatarUrl: v.union(v.string(), v.null()),
      latestMessageAt: v.number(),
      memberCount: v.number(),
      latestMessagePreview: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const currentUser = await requireCurrentUser(ctx);
    const memberships = await ctx.db
      .query("conversationMembers")
      .withIndex("by_user", (q) => q.eq("userId", currentUser._id))
      .collect();

    const conversations: Doc<"conversations">[] = [];
    const memberCountByConversation = new Map<Id<"conversations">, number>();
    const previewByConversation = new Map<Id<"conversations">, string | null>();

    for (const membership of memberships) {
      const conversation = await ctx.db.get(membership.conversationId);
      if (!conversation) {
        continue;
      }

      const members = await ctx.db
        .query("conversationMembers")
        .withIndex("by_conversation", (q) => q.eq("conversationId", conversation._id))
        .collect();
      const latestMessage = await ctx.db
        .query("messages")
        .withIndex("by_conversation_created_at", (q) => q.eq("conversationId", conversation._id))
        .order("desc")
        .first();
      const latestMessagePreview = latestMessage
        ? latestMessage.deletedAt
          ? "This message was deleted"
          : latestMessage.content
        : null;

      conversations.push(conversation);
      memberCountByConversation.set(conversation._id, members.length);
      previewByConversation.set(conversation._id, latestMessagePreview);
    }

    return buildConversationListFromMemberships(
      memberships,
      conversations,
      memberCountByConversation,
      previewByConversation,
    );
  },
});

export const getMineById = query({
  args: {
    conversationId: v.id("conversations"),
  },
  returns: v.object({
    conversationId: v.id("conversations"),
    type: v.union(v.literal("dm"), v.literal("group")),
    title: v.string(),
    avatarUrl: v.union(v.string(), v.null()),
    latestMessageAt: v.number(),
    memberCount: v.number(),
    latestMessagePreview: v.union(v.string(), v.null()),
    myRole: v.union(v.literal("owner"), v.literal("admin"), v.literal("member")),
  }),
  handler: async (ctx, args) => {
    const { conversation, membership } = await requireConversationMembership(ctx, args.conversationId);
    const members = await ctx.db
      .query("conversationMembers")
      .withIndex("by_conversation", (q) => q.eq("conversationId", conversation._id))
      .collect();
    const latestMessage = await ctx.db
      .query("messages")
      .withIndex("by_conversation_created_at", (q) => q.eq("conversationId", conversation._id))
      .order("desc")
      .first();
    const latestMessagePreview = latestMessage
      ? latestMessage.deletedAt
        ? "This message was deleted"
        : latestMessage.content
      : null;

    return {
      ...toConversationListItem(conversation, members.length, latestMessagePreview),
      myRole: membership.role,
    };
  },
});

export const unreadCounts = query({
  args: {},
  returns: v.array(
    v.object({
      conversationId: v.id("conversations"),
      unreadCount: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const currentUser = await requireCurrentUser(ctx);
    const memberships = await ctx.db
      .query("conversationMembers")
      .withIndex("by_user", (q) => q.eq("userId", currentUser._id))
      .collect();

    const counts = await Promise.all(
      memberships.map(async (membership) => {
        const lastReadAt = membership.lastReadAt ?? 0;
        const messages = await ctx.db
          .query("messages")
          .withIndex("by_conversation_created_at", (q) =>
            q.eq("conversationId", membership.conversationId),
          )
          .collect();
        const unreadCount = messages.filter(
          (message) => message.createdAt > lastReadAt && message.senderId !== currentUser._id,
        ).length;
        return {
          conversationId: membership.conversationId,
          unreadCount,
        };
      }),
    );

    return counts;
  },
});

export const createGroup = mutation({
  args: {
    title: v.string(),
    memberIds: v.array(v.id("users")),
  },
  returns: v.object({
    conversationId: v.id("conversations"),
  }),
  handler: async (ctx, args) => {
    const currentUser = await requireCurrentUser(ctx);
    await enforceRateLimit(ctx, {
      key: `create-group:${currentUser._id}`,
      maxCount: 5,
      windowMs: 60_000,
    });
    const now = Date.now();
    const title = normalizeGroupTitle(args.title);
    const memberIds = dedupeGroupMemberIds(args.memberIds, currentUser._id);

    if (memberIds.length < 2) {
      return normalizeError("BAD_REQUEST", "A group needs at least two members including you.");
    }

    const members = await Promise.all(memberIds.map((memberId) => ctx.db.get(memberId)));
    if (members.some((member) => !member)) {
      return normalizeError("BAD_REQUEST", "One or more member IDs are invalid.");
    }

    const conversationId = await ctx.db.insert("conversations", {
      type: "group",
      title,
      createdBy: currentUser._id,
      latestMessageAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await Promise.all(
      memberIds.map((memberId) =>
        ctx.db.insert("conversationMembers", {
          conversationId,
          userId: memberId as Id<"users">,
          role: memberId === currentUser._id ? "owner" : "member",
          joinedAt: now,
          lastReadAt: now,
        }),
      ),
    );

    return { conversationId };
  },
});

export const createDm = mutation({
  args: {
    targetUserId: v.id("users"),
  },
  returns: v.object({
    conversationId: v.id("conversations"),
    created: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const currentUser = await requireCurrentUser(ctx);
    await enforceRateLimit(ctx, {
      key: `create-dm:${currentUser._id}`,
      maxCount: 10,
      windowMs: 60_000,
    });
    if (args.targetUserId === currentUser._id) {
      return normalizeError("BAD_REQUEST", "You cannot create a DM with yourself.");
    }

    const targetUser = await ctx.db.get(args.targetUserId);
    if (!targetUser) {
      return normalizeError("BAD_REQUEST", "Target user does not exist.");
    }

    const dmKey = buildDmKey(currentUser._id, targetUser._id);
    const existingConversation = await ctx.db
      .query("conversations")
      .withIndex("by_dm_key", (q) => q.eq("dmKey", dmKey))
      .unique();
    if (existingConversation) {
      return {
        conversationId: existingConversation._id,
        created: false,
      };
    }

    const now = Date.now();
    const conversationId = await ctx.db.insert("conversations", {
      type: "dm",
      title: `${currentUser.name} & ${targetUser.name}`,
      dmKey,
      createdBy: currentUser._id,
      latestMessageAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await Promise.all([
      ctx.db.insert("conversationMembers", {
        conversationId,
        userId: currentUser._id,
        role: "member",
        joinedAt: now,
        lastReadAt: now,
      }),
      ctx.db.insert("conversationMembers", {
        conversationId,
        userId: targetUser._id,
        role: "member",
        joinedAt: now,
      }),
    ]);

    return {
      conversationId,
      created: true,
    };
  },
});
