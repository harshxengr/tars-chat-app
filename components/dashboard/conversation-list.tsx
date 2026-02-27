import Link from "next/link";
import { MessageSquare, Users } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ConversationListItem } from "@/lib/conversation-list";
import { formatMessageTimestamp } from "@/lib/time";

type ConversationListProps = {
  conversations: ConversationListItem[];
  unreadByConversation?: Record<string, number>;
  className?: string;
};

function getInitials(title: string) {
  const words = title.trim().split(/\s+/).slice(0, 2);
  return words.map((word) => word[0]?.toUpperCase() ?? "").join("") || "C";
}

export function ConversationList({ conversations, unreadByConversation = {}, className }: ConversationListProps) {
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

        return (
          <li key={conversation.conversationId}>
            <Card className="py-0 transition-colors hover:bg-accent/50">
              <Link
                className="flex items-center gap-3 px-4 py-3"
                href={`/dashboard/chat/${conversation.conversationId}`}
                prefetch
              >
                <Avatar size="lg" className="ring-1 ring-border">
                  <AvatarImage alt={conversation.title} src={conversation.avatarUrl ?? undefined} />
                  <AvatarFallback>{getInitials(conversation.title)}</AvatarFallback>
                </Avatar>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{conversation.title}</p>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatMessageTimestamp(conversation.latestMessageAt)}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center gap-2">
                    <Badge variant="outline" className="rounded-md px-1.5 py-0 text-[10px] uppercase tracking-wide">
                      {conversation.type === "group" ? <Users className="size-3" /> : <MessageSquare className="size-3" />}
                      {conversation.type}
                    </Badge>
                    <p className="line-clamp-1 text-xs text-muted-foreground">
                      {conversation.latestMessagePreview ?? `${conversation.memberCount} members`}
                    </p>
                  </div>
                </div>

                {unreadCount > 0 ? <Badge className="ml-1 min-w-6 justify-center">{unreadCount}</Badge> : null}
              </Link>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
