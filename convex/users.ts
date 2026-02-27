import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  IdentityLike,
  normalizeError,
  requireCurrentUser,
  requireIdentity,
  UserDoc,
} from "./lib/auth";

const ONLINE_WINDOW_MS = 45_000;

export type UpsertPayload = {
  clerkId: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  status: "online" | "offline" | "away";
  updatedAt: number;
  lastSeenAt: number;
};

function computeIsOnline(lastSeenAt: number): boolean {
  return Date.now() - lastSeenAt <= ONLINE_WINDOW_MS;
}

export type UpsertWrite =
  | {
      operation: "insert";
      value: Omit<UserDoc, "_id" | "_creationTime">;
    }
  | {
      operation: "patch";
      value: Pick<UserDoc, "name" | "email" | "avatarUrl" | "status" | "updatedAt" | "lastSeenAt">;
    };

export function buildUserUpsertPayload(identity: IdentityLike, now: number): UpsertPayload {
  const fallbackName = `${identity.givenName ?? ""} ${identity.familyName ?? ""}`.trim();
  const resolvedName = identity.name?.trim() || fallbackName || "Unknown User";
  const payload: UpsertPayload = {
    clerkId: identity.subject,
    name: resolvedName,
    status: "online",
    updatedAt: now,
    lastSeenAt: now,
  };

  if (identity.email?.trim()) {
    payload.email = identity.email.trim();
  }
  if (identity.pictureUrl?.trim()) {
    payload.avatarUrl = identity.pictureUrl.trim();
  }

  return payload;
}

export function buildUpsertWrite(
  existingUser: UserDoc | null,
  payload: UpsertPayload,
  now: number,
): UpsertWrite {
  if (existingUser) {
    return {
      operation: "patch",
      value: {
        name: payload.name,
        email: payload.email,
        avatarUrl: payload.avatarUrl,
        status: payload.status,
        updatedAt: payload.updatedAt,
        lastSeenAt: payload.lastSeenAt,
      },
    };
  }

  return {
    operation: "insert",
    value: {
      clerkId: payload.clerkId,
      name: payload.name,
      email: payload.email,
      avatarUrl: payload.avatarUrl,
      status: payload.status,
      createdAt: now,
      updatedAt: payload.updatedAt,
      lastSeenAt: payload.lastSeenAt,
    },
  };
}

function toUserResponse(user: UserDoc) {
  return {
    _id: user._id,
    clerkId: user.clerkId,
    name: user.name,
    email: user.email ?? null,
    avatarUrl: user.avatarUrl ?? null,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    lastSeenAt: user.lastSeenAt,
    isOnline: computeIsOnline(user.lastSeenAt),
  };
}

export const upsertCurrentUser = mutation({
  args: {},
  returns: v.object({
    _id: v.id("users"),
    clerkId: v.string(),
    name: v.string(),
    email: v.union(v.string(), v.null()),
    avatarUrl: v.union(v.string(), v.null()),
    status: v.union(v.literal("online"), v.literal("offline"), v.literal("away")),
    createdAt: v.number(),
    updatedAt: v.number(),
    lastSeenAt: v.number(),
    isOnline: v.boolean(),
  }),
  handler: async (ctx) => {
    const identity = await requireIdentity(ctx);
    const now = Date.now();
    const payload = buildUserUpsertPayload(identity, now);

    if (!payload.clerkId) {
      return normalizeError("BAD_REQUEST", "Identity subject is required.");
    }

    const existingUser = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", payload.clerkId))
      .unique();
    const write = buildUpsertWrite(existingUser, payload, now);

    if (write.operation === "patch" && existingUser) {
      await ctx.db.patch(existingUser._id, write.value);

      const updated = await ctx.db.get(existingUser._id);
      if (!updated) {
        return normalizeError("BAD_REQUEST", "Failed to update current user.");
      }
      return toUserResponse(updated);
    }

    if (write.operation !== "insert") {
      return normalizeError("BAD_REQUEST", "Invalid upsert state.");
    }

    const createdId = await ctx.db.insert("users", write.value);

    const created = await ctx.db.get(createdId);
    if (!created) {
      return normalizeError("BAD_REQUEST", "Failed to create current user.");
    }

    return toUserResponse(created);
  },
});

export const getCurrent = query({
  args: {},
  returns: v.object({
    _id: v.id("users"),
    clerkId: v.string(),
    name: v.string(),
    email: v.union(v.string(), v.null()),
    avatarUrl: v.union(v.string(), v.null()),
    status: v.union(v.literal("online"), v.literal("offline"), v.literal("away")),
    createdAt: v.number(),
    updatedAt: v.number(),
    lastSeenAt: v.number(),
    isOnline: v.boolean(),
  }),
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx);
    return toUserResponse(user);
  },
});

export const updateProfile = mutation({
  args: {
    name: v.string(),
    avatarUrl: v.optional(v.string()),
    status: v.union(v.literal("online"), v.literal("offline"), v.literal("away")),
  },
  returns: v.object({
    _id: v.id("users"),
    clerkId: v.string(),
    name: v.string(),
    email: v.union(v.string(), v.null()),
    avatarUrl: v.union(v.string(), v.null()),
    status: v.union(v.literal("online"), v.literal("offline"), v.literal("away")),
    createdAt: v.number(),
    updatedAt: v.number(),
    lastSeenAt: v.number(),
    isOnline: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);
    const normalizedName = args.name.trim();
    if (!normalizedName) {
      return normalizeError("BAD_REQUEST", "Profile name cannot be empty.");
    }

    const updatedAt = Date.now();
    await ctx.db.patch(user._id, {
      name: normalizedName,
      avatarUrl: args.avatarUrl?.trim() || undefined,
      status: args.status,
      updatedAt,
    });
    const updatedUser = await ctx.db.get(user._id);
    if (!updatedUser) {
      return normalizeError("BAD_REQUEST", "Failed to update profile.");
    }
    return toUserResponse(updatedUser);
  },
});

export const setAvatarFromStorage = mutation({
  args: {
    storageId: v.id("_storage"),
  },
  returns: v.object({
    _id: v.id("users"),
    clerkId: v.string(),
    name: v.string(),
    email: v.union(v.string(), v.null()),
    avatarUrl: v.union(v.string(), v.null()),
    status: v.union(v.literal("online"), v.literal("offline"), v.literal("away")),
    createdAt: v.number(),
    updatedAt: v.number(),
    lastSeenAt: v.number(),
    isOnline: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);
    const uploadUrl = await ctx.storage.getUrl(args.storageId);
    if (!uploadUrl) {
      return normalizeError("BAD_REQUEST", "Uploaded image could not be resolved.");
    }

    const updatedAt = Date.now();
    await ctx.db.patch(user._id, {
      avatarUrl: uploadUrl,
      updatedAt,
    });

    const updatedUser = await ctx.db.get(user._id);
    if (!updatedUser) {
      return normalizeError("BAD_REQUEST", "Failed to update profile image.");
    }
    return toUserResponse(updatedUser);
  },
});

export const listDirectory = query({
  args: {
    search: v.optional(v.string()),
  },
  returns: v.array(
    v.object({
      _id: v.id("users"),
      name: v.string(),
      email: v.union(v.string(), v.null()),
      avatarUrl: v.union(v.string(), v.null()),
      isOnline: v.boolean(),
    }),
  ),
  handler: async (ctx, args) => {
    const currentUser = await requireCurrentUser(ctx);
    const search = args.search?.trim().toLowerCase() ?? "";
    const users = await ctx.db.query("users").collect();
    const filtered = search
      ? users.filter((user) => {
          const haystack = `${user.name} ${user.email ?? ""}`.toLowerCase();
          return haystack.includes(search) && user._id !== currentUser._id;
        })
      : users.filter((user) => user._id !== currentUser._id);

    return filtered
      .slice(0, 50)
      .map((user) => ({
        _id: user._id,
        name: user.name,
        email: user.email ?? null,
        avatarUrl: user.avatarUrl ?? null,
        isOnline: computeIsOnline(user.lastSeenAt),
      }));
  },
});

export const setPresence = mutation({
  args: {
    online: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);
    const now = Date.now();
    await ctx.db.patch(user._id, {
      status: args.online ? "online" : "offline",
      lastSeenAt: now,
      updatedAt: now,
    });
    return null;
  },
});
