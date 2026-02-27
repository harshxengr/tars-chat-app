import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { normalizeError, requireConversationMembership } from "./lib/auth";
import { enforceRateLimit } from "./lib/rate_limit";

export const toggle = mutation({
  args: {
    messageId: v.id("messages"),
    emoji: v.union(v.literal("👍"), v.literal("❤️"), v.literal("😂"), v.literal("😮"), v.literal("😢")),
  },
  returns: v.object({
    messageId: v.id("messages"),
    active: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message) {
      return normalizeError("NOT_FOUND", "Message not found.");
    }

    const { currentUser } = await requireConversationMembership(ctx, message.conversationId);
    await enforceRateLimit(ctx, {
      key: `toggle-reaction:${currentUser._id}:${message._id}`,
      maxCount: 60,
      windowMs: 60_000,
    });

    const existing = await ctx.db
      .query("messageReactions")
      .withIndex("by_user_message_emoji", (q) =>
        q.eq("userId", currentUser._id).eq("messageId", args.messageId).eq("emoji", args.emoji),
      )
      .unique();

    if (existing) {
      await ctx.db.delete(existing._id);
      return { messageId: args.messageId, active: false };
    }

    await ctx.db.insert("messageReactions", {
      messageId: args.messageId,
      userId: currentUser._id,
      emoji: args.emoji,
      createdAt: Date.now(),
    });
    return { messageId: args.messageId, active: true };
  },
});
