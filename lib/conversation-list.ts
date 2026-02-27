import { Id } from "../convex/_generated/dataModel";

export type ConversationListItem = {
  conversationId: Id<"conversations">;
  type: "dm" | "group";
  title: string;
  avatarUrl: string | null;
  latestMessageAt: number;
  memberCount: number;
  latestMessagePreview: string | null;
  myRole?: "owner" | "admin" | "member";
};
