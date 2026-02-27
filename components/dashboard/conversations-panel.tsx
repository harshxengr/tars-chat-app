"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { ConversationList } from "@/components/dashboard/conversation-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ConversationListItem } from "@/lib/conversation-list";
import { resolveConversationTitle } from "@/lib/conversation-title";

type ConversationCategory = "all" | "unread" | "favorites" | "groups";

const FAVORITES_KEY = "tars_chat_favorite_conversations";

type ConversationsPanelProps = {
  conversations: ConversationListItem[];
  unreadByConversation?: Record<string, number>;
  activeConversationId?: string;
  currentUserName?: string;
  title?: string;
};

export function ConversationsPanel({
  conversations,
  unreadByConversation = {},
  activeConversationId,
  currentUserName,
  title = "Conversations",
}: ConversationsPanelProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<ConversationCategory>("all");
  const [favoriteConversationIds, setFavoriteConversationIds] = useState<string[]>(() => {
    if (typeof window === "undefined") {
      return [];
    }
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) {
      return [];
    }
    try {
      return JSON.parse(raw) as string[];
    } catch {
      return [];
    }
  });

  function toggleFavorite(conversationId: string) {
    setFavoriteConversationIds((prev) => {
      const next = prev.includes(conversationId)
        ? prev.filter((id) => id !== conversationId)
        : [...prev, conversationId];
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      return next;
    });
  }

  const filteredConversations = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return conversations.filter((conversation) => {
      const resolvedTitle = resolveConversationTitle(conversation, currentUserName).toLowerCase();
      const preview = (conversation.latestMessagePreview ?? "").toLowerCase();
      const matchesSearch =
        !normalizedSearch || resolvedTitle.includes(normalizedSearch) || preview.includes(normalizedSearch);
      if (!matchesSearch) {
        return false;
      }

      if (category === "unread") {
        return (unreadByConversation[conversation.conversationId] ?? 0) > 0;
      }
      if (category === "favorites") {
        return favoriteConversationIds.includes(conversation.conversationId);
      }
      if (category === "groups") {
        return conversation.type === "group";
      }
      return true;
    });
  }, [category, conversations, currentUserName, favoriteConversationIds, search, unreadByConversation]);

  return (
    <Card className="py-0">
      <CardHeader className="space-y-3 px-4 pt-4 pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
        <div className="relative">
          <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
          <Input
            className="rounded-full pl-9"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search or start a new chat"
            value={search}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setCategory("all")} size="sm" type="button" variant={category === "all" ? "default" : "outline"}>
            All
          </Button>
          <Button
            onClick={() => setCategory("unread")}
            size="sm"
            type="button"
            variant={category === "unread" ? "default" : "outline"}
          >
            Unread
          </Button>
          <Button
            onClick={() => setCategory("favorites")}
            size="sm"
            type="button"
            variant={category === "favorites" ? "default" : "outline"}
          >
            Favourites
          </Button>
          <Button
            onClick={() => setCategory("groups")}
            size="sm"
            type="button"
            variant={category === "groups" ? "default" : "outline"}
          >
            Groups
          </Button>
        </div>
      </CardHeader>
      <CardContent className="px-3 pb-3">
        <ConversationList
          activeConversationId={activeConversationId}
          conversations={filteredConversations}
          currentUserName={currentUserName}
          favoriteConversationIds={favoriteConversationIds}
          onToggleFavorite={toggleFavorite}
          unreadByConversation={unreadByConversation}
        />
      </CardContent>
    </Card>
  );
}
