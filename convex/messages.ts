import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { normalizeError, requireConversationMembership } from "./lib/auth";
import { validateAttachmentInput } from "./lib/hardening";
import { logError, logOperation } from "./lib/observability";
import { enforceRateLimit } from "./lib/rate_limit";

const MAX_MESSAGE_LENGTH = 2000;

function sanitizeMessageContent(content: string): string {
  const trimmed = content.trim();
  if (!trimmed) {
    return normalizeError("BAD_REQUEST", "Message content cannot be empty.");
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return normalizeError(
      "BAD_REQUEST",
      `Message content must be ${MAX_MESSAGE_LENGTH} characters or less.`,
    );
  }
  return trimmed;
}

function toTimelineMessage(
  message: Doc<"messages">,
  sender: Doc<"users"> | null,
  currentUserId: Id<"users">,
  attachments: Array<{
    attachmentId: Id<"messageAttachments">;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    url: string | null;
  }>,
  reactions: Array<{
    emoji: "👍" | "❤️" | "😂" | "😮" | "😢";
    count: number;
    reacted: boolean;
  }>,
) {
  return {
    _id: message._id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    senderName: sender?.name ?? "Unknown User",
    senderAvatarUrl: sender?.avatarUrl ?? null,
    content: message.deletedAt ? null : message.content,
    kind: message.kind,
    createdAt: message.createdAt,
    updatedAt: message.updatedAt,
    editedAt: message.editedAt ?? null,
    deletedAt: message.deletedAt ?? null,
    isOwn: message.senderId === currentUserId,
    attachments,
    reactions,
  };
}

export const listByConversation = query({
  args: {
    conversationId: v.id("conversations"),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const { currentUser } = await requireConversationMembership(ctx, args.conversationId);
    const paginated = await ctx.db
      .query("messages")
      .withIndex("by_conversation_created_at", (q) => q.eq("conversationId", args.conversationId))
      .order("desc")
      .paginate(args.paginationOpts);

    const page = await Promise.all(
      paginated.page.map(async (message) => {
        const sender = await ctx.db.get(message.senderId);
        const messageAttachments = await ctx.db
          .query("messageAttachments")
          .withIndex("by_message", (q) => q.eq("messageId", message._id))
          .collect();
        const attachments = await Promise.all(
          messageAttachments.map(async (attachment) => ({
            attachmentId: attachment._id,
            fileName: attachment.fileName,
            mimeType: attachment.mimeType,
            sizeBytes: attachment.sizeBytes,
            url: await ctx.storage.getUrl(attachment.storageId),
          })),
        );
        const reactionDocs = await ctx.db
          .query("messageReactions")
          .withIndex("by_message", (q) => q.eq("messageId", message._id))
          .collect();
        const reactionsMap = new Map<
          "👍" | "❤️" | "😂" | "😮" | "😢",
          { emoji: "👍" | "❤️" | "😂" | "😮" | "😢"; count: number; reacted: boolean }
        >();
        for (const reaction of reactionDocs) {
          const existing = reactionsMap.get(reaction.emoji);
          if (!existing) {
            reactionsMap.set(reaction.emoji, {
              emoji: reaction.emoji,
              count: 1,
              reacted: reaction.userId === currentUser._id,
            });
          } else {
            existing.count += 1;
            if (reaction.userId === currentUser._id) {
              existing.reacted = true;
            }
          }
        }

        return toTimelineMessage(
          message,
          sender,
          currentUser._id,
          attachments,
          Array.from(reactionsMap.values()),
        );
      }),
    );

    return {
      ...paginated,
      page,
    };
  },
});

export const send = mutation({
  args: {
    conversationId: v.id("conversations"),
    content: v.string(),
  },
  returns: v.object({
    messageId: v.id("messages"),
  }),
  handler: async (ctx, args) => {
    const { currentUser, conversation, membership } = await requireConversationMembership(
      ctx,
      args.conversationId,
    );
    await enforceRateLimit(ctx, {
      key: `send-message:${currentUser._id}:${args.conversationId}`,
      maxCount: 30,
      windowMs: 60_000,
    });
    try {
      const now = Date.now();
      const content = sanitizeMessageContent(args.content);

      const messageId = await ctx.db.insert("messages", {
        conversationId: args.conversationId,
        senderId: currentUser._id,
        content,
        kind: "text",
        createdAt: now,
        updatedAt: now,
      });

      await ctx.db.patch(conversation._id, {
        latestMessageAt: now,
        updatedAt: now,
      });
      await ctx.db.patch(membership._id, {
        lastReadAt: now,
        lastReadMessageId: messageId,
      });
      logOperation("messages.send", currentUser._id, { conversationId: args.conversationId });

      return { messageId };
    } catch (error) {
      logError(
        "messages.send",
        currentUser._id,
        "SEND_FAILED",
        error instanceof Error ? error.message : "Unknown send error",
        { conversationId: args.conversationId },
      );
      throw error;
    }
  },
});

export const edit = mutation({
  args: {
    messageId: v.id("messages"),
    content: v.string(),
  },
  returns: v.object({
    messageId: v.id("messages"),
  }),
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message) {
      return normalizeError("NOT_FOUND", "Message not found.");
    }

    const { currentUser } = await requireConversationMembership(ctx, message.conversationId);
    if (message.senderId !== currentUser._id) {
      return normalizeError("FORBIDDEN", "You can only edit your own message.");
    }
    if (message.deletedAt) {
      return normalizeError("BAD_REQUEST", "Deleted messages cannot be edited.");
    }

    const now = Date.now();
    const content = sanitizeMessageContent(args.content);
    await ctx.db.patch(args.messageId, {
      content,
      updatedAt: now,
      editedAt: now,
    });

    return { messageId: args.messageId };
  },
});

export const remove = mutation({
  args: {
    messageId: v.id("messages"),
  },
  returns: v.object({
    messageId: v.id("messages"),
  }),
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message) {
      return normalizeError("NOT_FOUND", "Message not found.");
    }

    const { currentUser } = await requireConversationMembership(ctx, message.conversationId);
    if (message.senderId !== currentUser._id) {
      return normalizeError("FORBIDDEN", "You can only delete your own message.");
    }

    const now = Date.now();
    await ctx.db.patch(args.messageId, {
      content: "",
      deletedAt: now,
      updatedAt: now,
    });
    const attachments = await ctx.db
      .query("messageAttachments")
      .withIndex("by_message", (q) => q.eq("messageId", args.messageId))
      .collect();
    for (const attachment of attachments) {
      await ctx.db.delete(attachment._id);
    }

    return { messageId: args.messageId };
  },
});

export const markRead = mutation({
  args: {
    conversationId: v.id("conversations"),
  },
  returns: v.object({
    markedAt: v.number(),
    lastReadMessageId: v.union(v.id("messages"), v.null()),
  }),
  handler: async (ctx, args) => {
    const { membership } = await requireConversationMembership(ctx, args.conversationId);
    const latestMessage = await ctx.db
      .query("messages")
      .withIndex("by_conversation_created_at", (q) => q.eq("conversationId", args.conversationId))
      .order("desc")
      .first();

    const markedAt = Date.now();
    await ctx.db.patch(membership._id, {
      lastReadAt: markedAt,
      lastReadMessageId: latestMessage?._id,
    });

    return {
      markedAt,
      lastReadMessageId: latestMessage?._id ?? null,
    };
  },
});

export const sendWithAttachment = mutation({
  args: {
    conversationId: v.id("conversations"),
    content: v.optional(v.string()),
    storageId: v.id("_storage"),
    fileName: v.string(),
    mimeType: v.string(),
    sizeBytes: v.number(),
  },
  returns: v.object({
    messageId: v.id("messages"),
  }),
  handler: async (ctx, args) => {
    const { currentUser, conversation, membership } = await requireConversationMembership(
      ctx,
      args.conversationId,
    );
    await enforceRateLimit(ctx, {
      key: `send-attachment:${currentUser._id}:${args.conversationId}`,
      maxCount: 15,
      windowMs: 60_000,
    });
    validateAttachmentInput(args.mimeType, args.sizeBytes);
    const now = Date.now();

    const messageId = await ctx.db.insert("messages", {
      conversationId: args.conversationId,
      senderId: currentUser._id,
      content: args.content?.trim() || "Attachment",
      kind: "text",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("messageAttachments", {
      messageId,
      conversationId: args.conversationId,
      uploaderId: currentUser._id,
      storageId: args.storageId,
      fileName: args.fileName.trim(),
      mimeType: args.mimeType,
      sizeBytes: args.sizeBytes,
      createdAt: now,
    });

    await ctx.db.patch(conversation._id, {
      latestMessageAt: now,
      updatedAt: now,
    });
    await ctx.db.patch(membership._id, {
      lastReadAt: now,
      lastReadMessageId: messageId,
    });
    logOperation("messages.sendWithAttachment", currentUser._id, {
      conversationId: args.conversationId,
      fileName: args.fileName,
    });

    return { messageId };
  },
});

export const shareToConversations = mutation({
  args: {
    messageId: v.id("messages"),
    targetConversationIds: v.array(v.id("conversations")),
  },
  returns: v.object({
    sharedCount: v.number(),
  }),
  handler: async (ctx, args) => {
    const sourceMessage = await ctx.db.get(args.messageId);
    if (!sourceMessage) {
      return normalizeError("NOT_FOUND", "Message not found.");
    }

    const { currentUser } = await requireConversationMembership(ctx, sourceMessage.conversationId);
    await enforceRateLimit(ctx, {
      key: `share-message:${currentUser._id}`,
      maxCount: 20,
      windowMs: 60_000,
    });

    const uniqueTargets = Array.from(new Set(args.targetConversationIds)).filter(
      (conversationId) => conversationId !== sourceMessage.conversationId,
    );
    if (!uniqueTargets.length) {
      return normalizeError("BAD_REQUEST", "Choose at least one target conversation.");
    }

    const sourceAttachments = await ctx.db
      .query("messageAttachments")
      .withIndex("by_message", (q) => q.eq("messageId", sourceMessage._id))
      .collect();

    let sharedCount = 0;
    for (const targetConversationId of uniqueTargets) {
      const { conversation, membership } = await requireConversationMembership(ctx, targetConversationId);

      const now = Date.now();
      const forwardedContent = sourceMessage.deletedAt
        ? "Forwarded a deleted message"
        : sourceMessage.content
          ? `Forwarded: ${sourceMessage.content}`
          : "Forwarded message";

      const messageId = await ctx.db.insert("messages", {
        conversationId: targetConversationId,
        senderId: currentUser._id,
        content: forwardedContent,
        kind: "text",
        createdAt: now,
        updatedAt: now,
      });

      for (const attachment of sourceAttachments) {
        await ctx.db.insert("messageAttachments", {
          messageId,
          conversationId: targetConversationId,
          uploaderId: currentUser._id,
          storageId: attachment.storageId,
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          sizeBytes: attachment.sizeBytes,
          createdAt: now,
        });
      }

      await ctx.db.patch(conversation._id, {
        latestMessageAt: now,
        updatedAt: now,
      });
      await ctx.db.patch(membership._id, {
        lastReadAt: now,
        lastReadMessageId: messageId,
      });
      sharedCount += 1;
    }

    return { sharedCount };
  },
});

export const shareToGroups = shareToConversations;
