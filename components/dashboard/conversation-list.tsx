import Link from "next/link";
import { MessageSquare, Star, Users } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ConversationListItem } from "@/lib/conversation-list";
import { resolveConversationTitle } from "@/lib/conversation-title";
import { formatMessageTimestamp } from "@/lib/time";

type ConversationListProps = {
  conversations: ConversationListItem[];
  unreadByConversation?: Record<string, number>;
  className?: string;
  activeConversationId?: string;
  currentUserName?: string;
  favoriteConversationIds?: string[];
  onToggleFavorite?: (conversationId: string) => void;
};

function getInitials(title: string) {
  const words = title.trim().split(/\s+/).slice(0, 2);
  return words.map((word) => word[0]?.toUpperCase() ?? "").join("") || "C";
}

export function ConversationList({
  conversations,
  unreadByConversation = {},
  className,
  activeConversationId,
  currentUserName,
  favoriteConversationIds = [],
  onToggleFavorite,
}: ConversationListProps) {
  if (conversations.length === 0) {
    return (
      <Card className="border-dashed py-8 text-center text-sm text-muted-foreground">
        No conversations yet.
      </Card>
    );
  }

  return (
    <ul className={cn("space-y-2", className)}>
      {conversations.map((conversation) => {
        const unreadCount = unreadByConversation[conversation.conversationId] ?? 0;
        const resolvedTitle = resolveConversationTitle(conversation, currentUserName);
        const isFavorite = favoriteConversationIds.includes(conversation.conversationId);

        return (
          <li key={conversation.conversationId}>
            <Card
              className={cn(
                "py-0 transition-all duration-200 ease-in-out hover:bg-accent/50 hover:shadow-md",
                activeConversationId === conversation.conversationId
                  ? "border-primary/30 bg-primary/5 shadow-sm shadow-primary/10"
                  : "",
              )}
            >
              <div className="flex items-center gap-2 px-3 py-3">
                <Link
                  className="flex min-w-0 flex-1 items-center gap-3"
                  href={`/dashboard/chat/${conversation.conversationId}`}
                  prefetch
                >
                  <Avatar size="lg" className="ring-1 ring-border">
                    <AvatarImage alt={resolvedTitle} src={conversation.avatarUrl ?? undefined} />
                    <AvatarFallback>{getInitials(resolvedTitle)}</AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold">{resolvedTitle}</p>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatMessageTimestamp(conversation.latestMessageAt)}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center gap-2">
                      <Badge variant="outline" className="rounded-md px-1.5 py-0 text-[10px] uppercase tracking-wide">
                        {conversation.type === "group" ? <Users className="size-3" /> : <MessageSquare className="size-3" />}
                        {conversation.type}
                      </Badge>
                      {conversation.type === "group" ? (
                        <span className="shrink-0 text-xs text-muted-foreground">{conversation.memberCount} members</span>
                      ) : null}
                      <p className="line-clamp-1 text-xs text-muted-foreground">
                        {conversation.latestMessagePreview ?? "No messages yet"}
                      </p>
                    </div>
                  </div>
                </Link>

                <div className="flex items-center gap-1">
                  {unreadCount > 0 ? <Badge className="min-w-6 justify-center">{unreadCount}</Badge> : null}
                  {onToggleFavorite ? (
                    <button
                      aria-label={isFavorite ? "Remove favourite" : "Add favourite"}
                      className={cn(
                        "rounded-full p-1 transition-colors",
                        isFavorite ? "text-amber-400" : "text-muted-foreground hover:text-amber-400",
                      )}
                      onClick={() => onToggleFavorite(conversation.conversationId)}
                      type="button"
                    >
                      <Star className={cn("size-4", isFavorite ? "fill-amber-400" : "")} />
                    </button>
                  ) : null}
                </div>
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
