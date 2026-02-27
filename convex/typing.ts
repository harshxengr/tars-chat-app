import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireConversationMembership } from "./lib/auth";
import { isTypingActive, TYPING_TTL_MS } from "./lib/collaboration";
import { enforceRateLimit } from "./lib/rate_limit";

export const set = mutation({
  args: {
    conversationId: v.id("conversations"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { currentUser } = await requireConversationMembership(ctx, args.conversationId);
    await enforceRateLimit(ctx, {
      key: `typing:${currentUser._id}:${args.conversationId}`,
      maxCount: 60,
      windowMs: 60_000,
    });
    const now = Date.now();
    const existing = await ctx.db
      .query("typingStates")
      .withIndex("by_conversation_user", (q) =>
        q.eq("conversationId", args.conversationId).eq("userId", currentUser._id),
      )
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        expiresAt: now + TYPING_TTL_MS,
        updatedAt: now,
      });
      return null;
    }

    await ctx.db.insert("typingStates", {
      conversationId: args.conversationId,
      userId: currentUser._id,
      expiresAt: now + TYPING_TTL_MS,
      updatedAt: now,
    });
    return null;
  },
});

export const clear = mutation({
  args: {
    conversationId: v.id("conversations"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { currentUser } = await requireConversationMembership(ctx, args.conversationId);
    const existing = await ctx.db
      .query("typingStates")
      .withIndex("by_conversation_user", (q) =>
        q.eq("conversationId", args.conversationId).eq("userId", currentUser._id),
      )
      .unique();

    if (existing) {
      await ctx.db.delete(existing._id);
    }
    return null;
  },
});

export const get = query({
  args: {
    conversationId: v.id("conversations"),
  },
  returns: v.array(
    v.object({
      userId: v.id("users"),
      name: v.string(),
    }),
  ),
  handler: async (ctx, args) => {
    const { currentUser } = await requireConversationMembership(ctx, args.conversationId);
    const now = Date.now();
    const states = await ctx.db
      .query("typingStates")
      .withIndex("by_conversation", (q) => q.eq("conversationId", args.conversationId))
      .collect();

    const active = states.filter(
      (state) => state.userId !== currentUser._id && isTypingActive(state.expiresAt, now),
    );

    const users = await Promise.all(active.map((state) => ctx.db.get(state.userId)));
    return users
      .filter((user): user is NonNullable<typeof user> => Boolean(user))
      .map((user) => ({
        userId: user._id,
        name: user.name,
      }));
  },
});
