import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireCurrentUser } from "./lib/auth";
import { isSearchQueryUsable, normalizeSearchQuery } from "./lib/hardening";
import { logOperation } from "./lib/observability";

export const users = query({
  args: {
    query: v.string(),
  },
  returns: v.array(
    v.object({
      userId: v.id("users"),
      name: v.string(),
      email: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx, args) => {
    const currentUser = await requireCurrentUser(ctx);
    const normalized = normalizeSearchQuery(args.query);
    if (!isSearchQueryUsable(normalized)) {
      return [];
    }

    const allUsers = await ctx.db.query("users").collect();
    const results = allUsers
      .filter((user) => user._id !== currentUser._id)
      .filter((user) => `${user.name} ${user.email ?? ""}`.toLowerCase().includes(normalized))
      .slice(0, 20)
      .map((user) => ({
        userId: user._id,
        name: user.name,
        email: user.email ?? null,
      }));

    logOperation("search.users", currentUser._id, { query: normalized, resultCount: results.length });
    return results;
  },
});

export const conversations = query({
  args: {
    query: v.string(),
  },
  returns: v.array(
    v.object({
      conversationId: v.id("conversations"),
      title: v.string(),
      type: v.union(v.literal("dm"), v.literal("group")),
    }),
  ),
  handler: async (ctx, args) => {
    const currentUser = await requireCurrentUser(ctx);
    const normalized = normalizeSearchQuery(args.query);
    if (!isSearchQueryUsable(normalized)) {
      return [];
    }

    const memberships = await ctx.db
      .query("conversationMembers")
      .withIndex("by_user", (q) => q.eq("userId", currentUser._id))
      .collect();

    const conversations = await Promise.all(
      memberships.map((membership) => ctx.db.get(membership.conversationId)),
    );
    const results = conversations
      .filter((conversation): conversation is NonNullable<typeof conversation> => Boolean(conversation))
      .filter((conversation) => conversation.title.toLowerCase().includes(normalized))
      .slice(0, 20)
      .map((conversation) => ({
        conversationId: conversation._id,
        title: conversation.title,
        type: conversation.type,
      }));

    logOperation("search.conversations", currentUser._id, {
      query: normalized,
      resultCount: results.length,
    });
    return results;
  },
});
