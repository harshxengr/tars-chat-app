import type { MutationCtx } from "../_generated/server";
import { ConvexError } from "convex/values";

type RateLimitOptions = {
  key: string;
  maxCount: number;
  windowMs: number;
};

export function getWindowStart(now: number, windowMs: number): number {
  return Math.floor(now / windowMs) * windowMs;
}

export function shouldThrottle(count: number, maxCount: number): boolean {
  return count >= maxCount;
}

export async function enforceRateLimit(ctx: MutationCtx, options: RateLimitOptions): Promise<void> {
  const now = Date.now();
  const windowStart = getWindowStart(now, options.windowMs);
  const current = await ctx.db
    .query("rateLimits")
    .withIndex("by_key_window", (q) => q.eq("key", options.key).eq("windowStart", windowStart))
    .unique();

  if (!current) {
    await ctx.db.insert("rateLimits", {
      key: options.key,
      windowStart,
      count: 1,
      updatedAt: now,
    });
    return;
  }

  if (shouldThrottle(current.count, options.maxCount)) {
    throw new ConvexError({
      code: "TOO_MANY_REQUESTS",
      message: "Rate limit exceeded. Please retry shortly.",
    });
  }

  await ctx.db.patch(current._id, {
    count: current.count + 1,
    updatedAt: now,
  });
}
