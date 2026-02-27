import { ConversationListItem } from "@/lib/conversation-list";

export function resolveConversationTitle(
  conversation: Pick<ConversationListItem, "type" | "title">,
  currentUserName?: string,
): string {
  if (conversation.type !== "dm") {
    return conversation.title;
  }

  const me = currentUserName?.trim().toLowerCase();
  if (!me) {
    return conversation.title;
  }

  const parts = conversation.title
    .split("&")
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length !== 2) {
    return conversation.title;
  }

  const other = parts.find((name) => name.toLowerCase() !== me);
  return other ?? conversation.title;
}
