/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as attachments from "../attachments.js";
import type * as conversations from "../conversations.js";
import type * as groups from "../groups.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_collaboration from "../lib/collaboration.js";
import type * as lib_hardening from "../lib/hardening.js";
import type * as lib_observability from "../lib/observability.js";
import type * as lib_rate_limit from "../lib/rate_limit.js";
import type * as lib_smoke_helpers from "../lib/smoke_helpers.js";
import type * as messages from "../messages.js";
import type * as reactions from "../reactions.js";
import type * as search from "../search.js";
import type * as typing from "../typing.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  attachments: typeof attachments;
  conversations: typeof conversations;
  groups: typeof groups;
  "lib/auth": typeof lib_auth;
  "lib/collaboration": typeof lib_collaboration;
  "lib/hardening": typeof lib_hardening;
  "lib/observability": typeof lib_observability;
  "lib/rate_limit": typeof lib_rate_limit;
  "lib/smoke_helpers": typeof lib_smoke_helpers;
  messages: typeof messages;
  reactions: typeof reactions;
  search: typeof search;
  typing: typeof typing;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
