import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { normalizeError, requireCurrentUser } from "./lib/auth";
import { logError, logOperation } from "./lib/observability";
import { enforceRateLimit } from "./lib/rate_limit";

export const getUploadUrl = mutation({
  args: {},
  returns: v.object({
    uploadUrl: v.string(),
  }),
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx);
    await enforceRateLimit(ctx, {
      key: `attachment-upload-url:${user._id}`,
      maxCount: 30,
      windowMs: 60_000,
    });
    try {
      const uploadUrl = await ctx.storage.generateUploadUrl();
      logOperation("attachments.getUploadUrl", user._id, {});
      return { uploadUrl };
    } catch (error) {
      logError(
        "attachments.getUploadUrl",
        user._id,
        "UPLOAD_URL_FAILED",
        error instanceof Error ? error.message : "Unknown upload URL error",
      );
      return normalizeError("BAD_REQUEST", "Could not generate attachment upload URL.");
    }
  },
});
