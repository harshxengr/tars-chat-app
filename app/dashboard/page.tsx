"use client";

import { FormEvent, useDeferredValue, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReference } from "convex/server";
import { useRouter } from "next/navigation";
import { MessageSquarePlus, Search, UsersRound } from "lucide-react";
import { ConversationsPanel } from "@/components/dashboard/conversations-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { ConversationListItem } from "@/lib/conversation-list";

type DirectoryUser = {
  _id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  isOnline: boolean;
};

function extractReadableError(error: unknown): string {
  if (!(error instanceof Error)) {
    return "Failed to create group.";
  }

  if (error.message.includes("A group needs at least two members including you")) {
    return "Add at least one member to create a group.";
  }

  if (error.message.includes("Uncaught ConvexError")) {
    return "Could not create the group. Please check your inputs and try again.";
  }

  return error.message;
}

export default function DashboardPage() {
  const router = useRouter();
  const [userSearch, setUserSearch] = useState("");
  const deferredUserSearch = useDeferredValue(userSearch);
  const [groupTitle, setGroupTitle] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<"dm" | "group" | null>(null);

  const conversations = useQuery(
    "conversations:listMine" as unknown as FunctionReference<"query">,
  ) as ConversationListItem[] | undefined;
  const currentUser = useQuery("users:getCurrent" as unknown as FunctionReference<"query">) as
    | { name: string }
    | undefined;
  const unreadCounts = useQuery(
    "conversations:unreadCounts" as unknown as FunctionReference<"query">,
  ) as { conversationId: string; unreadCount: number }[] | undefined;
  const users = useQuery("users:listDirectory" as unknown as FunctionReference<"query">, {
    search: deferredUserSearch,
  }) as DirectoryUser[] | undefined;

  const createDm = useMutation("conversations:createDm" as unknown as FunctionReference<"mutation">);
  const createGroup = useMutation("conversations:createGroup" as unknown as FunctionReference<"mutation">);

  const unreadByConversation = useMemo(() => {
    const map: Record<string, number> = {};
    for (const unread of unreadCounts ?? []) {
      map[unread.conversationId] = unread.unreadCount;
    }
    return map;
  }, [unreadCounts]);

  async function handleStartDm(targetUserId: string) {
    setError(null);
    setLoadingAction("dm");
    try {
      const result = await createDm({ targetUserId: targetUserId as never });
      router.push(`/dashboard/chat/${result.conversationId}`);
    } catch (dmError) {
      setError(dmError instanceof Error ? dmError.message : "Failed to start conversation.");
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleCreateGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!groupTitle.trim()) {
      setError("Enter a group name first.");
      return;
    }

    if (selectedMemberIds.length === 0) {
      setError("Add at least one member to create a group.");
      return;
    }

    setLoadingAction("group");
    try {
      const result = await createGroup({
        title: groupTitle,
        memberIds: selectedMemberIds as never,
      });
      setGroupTitle("");
      setSelectedMemberIds([]);
      router.push(`/dashboard/chat/${result.conversationId}`);
    } catch (groupError) {
      setError(extractReadableError(groupError));
    } finally {
      setLoadingAction(null);
    }
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
      {conversations === undefined ? null : (
        <ConversationsPanel
          conversations={conversations}
          currentUserName={currentUser?.name}
          unreadByConversation={unreadByConversation}
        />
      )}

      <div className="space-y-4">
        <Card className="py-0">
          <CardHeader className="px-5 pt-5">
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquarePlus className="size-4" />
              Start New Chat
            </CardTitle>
            <CardDescription>Find teammates and open a direct message.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 px-5 pb-5">
            <div className="relative">
              <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
              <Input
                className="pl-9"
                onChange={(event) => setUserSearch(event.target.value)}
                placeholder="Search people"
                value={userSearch}
              />
            </div>

            {users === undefined ? (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : users.length === 0 ? (
              <p className="text-sm text-muted-foreground">No users found.</p>
            ) : (
              <ScrollArea className="h-56 rounded-md border">
                <ul className="space-y-2 p-2">
                  {users.map((user) => (
                    <li className="flex items-center justify-between rounded-md border p-2" key={user._id}>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 truncate text-sm font-medium">
                          <span
                            className={`size-2 rounded-full ${user.isOnline ? "bg-emerald-500" : "bg-zinc-300"}`}
                          />
                          <span className="truncate">{user.name}</span>
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{user.email ?? "No email"}</p>
                      </div>
                      <Button
                        disabled={loadingAction === "dm"}
                        onClick={() => void handleStartDm(user._id)}
                        size="sm"
                        type="button"
                        variant="secondary"
                      >
                        Message
                      </Button>
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            )}
          </CardContent>
        </Card>

        <Card className="py-0">
          <CardHeader className="px-5 pt-5">
            <CardTitle className="flex items-center gap-2 text-base">
              <UsersRound className="size-4" />
              Create Group
            </CardTitle>
            <CardDescription>Build a new group conversation.</CardDescription>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <form className="space-y-3" onSubmit={handleCreateGroup}>
              <Input
                onChange={(event) => setGroupTitle(event.target.value)}
                placeholder="Group name"
                value={groupTitle}
              />

              <ScrollArea className="h-44 rounded-md border">
                <div className="space-y-2 p-2">
                  {(users ?? []).map((user) => {
                    const selected = selectedMemberIds.includes(user._id);
                    return (
                      <button
                        className="flex w-full items-center justify-between rounded-md border px-2 py-1.5 text-left text-sm"
                        key={user._id}
                        onClick={() => {
                          setSelectedMemberIds((prev) =>
                            selected ? prev.filter((id) => id !== user._id) : [...prev, user._id],
                          );
                        }}
                        type="button"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span
                            className={`size-2 rounded-full ${user.isOnline ? "bg-emerald-500" : "bg-zinc-300"}`}
                          />
                          <span className="truncate">{user.name}</span>
                        </span>
                        {selected ? <Badge>Selected</Badge> : <Badge variant="outline">Add</Badge>}
                      </button>
                    );
                  })}
                </div>
              </ScrollArea>

              <Button className="w-full" disabled={loadingAction === "group"} type="submit">
                {loadingAction === "group" ? "Creating..." : "Create group"}
              </Button>
            </form>
            {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
