"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import type { PaginatedQueryReference } from "convex/react";
import type { FunctionReference } from "convex/server";
import {
  ArrowDown,
  ArrowLeft,
  ImagePlus,
  LoaderCircle,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Trash2,
  Users,
} from "lucide-react";
import { ConversationList } from "@/components/dashboard/conversation-list";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { ChatMessage } from "@/lib/chat-message";
import { ConversationListItem } from "@/lib/conversation-list";
import { formatMessageTimestamp } from "@/lib/time";
import { cn } from "@/lib/utils";

type GroupMember = {
  userId: string;
  name: string;
  email: string | null;
  role: "owner" | "admin" | "member";
  isOnline: boolean;
};

type DirectoryUser = {
  _id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  isOnline: boolean;
};

const EMOJI_REACTIONS = ["👍", "❤️", "😂", "😮", "😢"] as const;

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "U"
  );
}

export default function ChatPage() {
  const params = useParams<{ conversationId: string }>();
  const conversationId = params.conversationId;

  const [newMessage, setNewMessage] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"send" | "edit" | "delete" | "member" | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [groupTitleInput, setGroupTitleInput] = useState("");
  const [groupAvatarInput, setGroupAvatarInput] = useState("");
  const [showNewMessagesButton, setShowNewMessagesButton] = useState(false);
  const [failedSendPayload, setFailedSendPayload] = useState<{
    content: string;
    file: File | null;
  } | null>(null);

  const messageListRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastReadMessageIdRef = useRef<string | null>(null);
  const hydratedConversationIdRef = useRef<string | null>(null);

  const conversation = useQuery(
    "conversations:getMineById" as unknown as FunctionReference<"query">,
    conversationId ? { conversationId: conversationId as never } : "skip",
  ) as ConversationListItem | undefined;
  const conversations = useQuery(
    "conversations:listMine" as unknown as FunctionReference<"query">,
  ) as ConversationListItem[] | undefined;
  const unreadCounts = useQuery(
    "conversations:unreadCounts" as unknown as FunctionReference<"query">,
  ) as { conversationId: string; unreadCount: number }[] | undefined;

  const members = useQuery(
    "groups:listMembers" as unknown as FunctionReference<"query">,
    conversationId && conversation?.type === "group" ? { conversationId: conversationId as never } : "skip",
  ) as GroupMember[] | undefined;
  const users = useQuery(
    "users:listDirectory" as unknown as FunctionReference<"query">,
    conversation?.type === "group" ? { search: "" } : "skip",
  ) as DirectoryUser[] | undefined;
  const typers = useQuery(
    "typing:get" as unknown as FunctionReference<"query">,
    conversationId ? { conversationId: conversationId as never } : "skip",
  ) as { userId: string; name: string }[] | undefined;

  const { results, status, loadMore } = usePaginatedQuery(
    "messages:listByConversation" as unknown as PaginatedQueryReference,
    conversationId ? { conversationId: conversationId as never } : "skip",
    { initialNumItems: 20 },
  );

  const sendMessage = useMutation("messages:send" as unknown as FunctionReference<"mutation">);
  const sendWithAttachment = useMutation(
    "messages:sendWithAttachment" as unknown as FunctionReference<"mutation">,
  );
  const getUploadUrl = useMutation("attachments:getUploadUrl" as unknown as FunctionReference<"mutation">);
  const editMessage = useMutation("messages:edit" as unknown as FunctionReference<"mutation">);
  const removeMessage = useMutation("messages:remove" as unknown as FunctionReference<"mutation">);
  const markRead = useMutation("messages:markRead" as unknown as FunctionReference<"mutation">);
  const setTyping = useMutation("typing:set" as unknown as FunctionReference<"mutation">);
  const clearTyping = useMutation("typing:clear" as unknown as FunctionReference<"mutation">);
  const addMember = useMutation("groups:addMember" as unknown as FunctionReference<"mutation">);
  const removeMember = useMutation("groups:removeMember" as unknown as FunctionReference<"mutation">);
  const updateGroupMetadata = useMutation(
    "groups:updateMetadata" as unknown as FunctionReference<"mutation">,
  );
  const toggleReaction = useMutation("reactions:toggle" as unknown as FunctionReference<"mutation">);

  const orderedMessages = useMemo(() => [...(results as ChatMessage[])].reverse(), [results]);
  const latestMessageId = orderedMessages.length ? orderedMessages[orderedMessages.length - 1]._id : null;
  const canManageMembers =
    conversation?.type === "group" &&
    (conversation.myRole === "owner" || conversation.myRole === "admin");
  const addableUsers = useMemo(() => {
    const memberIds = new Set((members ?? []).map((member) => member.userId));
    return (users ?? []).filter((user) => !memberIds.has(user._id));
  }, [members, users]);
  const unreadByConversation = useMemo(() => {
    const map: Record<string, number> = {};
    for (const unread of unreadCounts ?? []) {
      map[unread.conversationId] = unread.unreadCount;
    }
    return map;
  }, [unreadCounts]);
  const typingLabel = useMemo(() => {
    if (!typers?.length) {
      return null;
    }
    return `${typers.map((typer) => typer.name).join(", ")} typing...`;
  }, [typers]);

  function isNearBottom() {
    const container = messageListRef.current;
    if (!container) {
      return true;
    }
    return container.scrollHeight - container.scrollTop - container.clientHeight < 100;
  }

  function scrollToBottom() {
    const container = messageListRef.current;
    if (!container) {
      return;
    }
    container.scrollTop = container.scrollHeight;
  }

  useEffect(() => {
    if (!conversation || conversation.type !== "group") {
      return;
    }

    if (hydratedConversationIdRef.current === conversation.conversationId) {
      return;
    }

    hydratedConversationIdRef.current = conversation.conversationId;
    setGroupTitleInput(conversation.title);
    setGroupAvatarInput(conversation.avatarUrl ?? "");
  }, [conversation]);

  useEffect(() => {
    if (!conversationId || !latestMessageId || latestMessageId === lastReadMessageIdRef.current) {
      return;
    }
    lastReadMessageIdRef.current = latestMessageId;
    void markRead({ conversationId: conversationId as never });
  }, [conversationId, latestMessageId, markRead]);

  useEffect(() => {
    if (!conversationId) {
      return;
    }

    if (!newMessage.trim()) {
      void clearTyping({ conversationId: conversationId as never });
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      return;
    }

    void setTyping({ conversationId: conversationId as never });
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      void clearTyping({ conversationId: conversationId as never });
    }, 2000);

    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, [clearTyping, conversationId, newMessage, setTyping]);

  useEffect(() => {
    if (!orderedMessages.length) {
      return;
    }

    if (isNearBottom()) {
      scrollToBottom();
      setShowNewMessagesButton(false);
      return;
    }

    setShowNewMessagesButton(true);
  }, [orderedMessages]);

  async function sendPayload(content: string, file: File | null) {
    if (!conversationId || (!content.trim() && !file)) {
      return;
    }

    setError(null);
    setBusyAction("send");
    setFailedSendPayload(null);
    try {
      if (file) {
        const { uploadUrl } = await getUploadUrl({});
        const uploadResponse = await fetch(uploadUrl, {
          method: "POST",
          headers: {
            "Content-Type": file.type || "application/octet-stream",
          },
          body: file,
        });

        if (!uploadResponse.ok) {
          throw new Error("Attachment upload failed.");
        }

        const uploadJson = (await uploadResponse.json()) as { storageId: string };
        await sendWithAttachment({
          conversationId: conversationId as never,
          content,
          storageId: uploadJson.storageId as never,
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          sizeBytes: file.size,
        });
      } else {
        await sendMessage({ conversationId: conversationId as never, content });
      }

      setNewMessage("");
      setSelectedFile(null);
      await clearTyping({ conversationId: conversationId as never });
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Failed to send message.");
      setFailedSendPayload({ content, file });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendPayload(newMessage, selectedFile);
  }

  async function retryLastSend() {
    if (!failedSendPayload) {
      return;
    }
    const payload = failedSendPayload;
    setFailedSendPayload(null);
    await sendPayload(payload.content, payload.file);
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingMessageId) {
      return;
    }

    setError(null);
    setBusyAction("edit");
    try {
      await editMessage({ messageId: editingMessageId as never, content: editingContent });
      setEditingMessageId(null);
      setEditingContent("");
    } catch (editError) {
      setError(editError instanceof Error ? editError.message : "Failed to edit message.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDelete(messageId: string) {
    setError(null);
    setBusyAction("delete");
    try {
      await removeMessage({ messageId: messageId as never });
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Failed to delete message.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!conversationId || !selectedMemberId) {
      return;
    }
    setError(null);
    setBusyAction("member");
    try {
      await addMember({ conversationId: conversationId as never, userId: selectedMemberId as never });
      setSelectedMemberId("");
    } catch (memberError) {
      setError(memberError instanceof Error ? memberError.message : "Failed to add member.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRemoveMember(userId: string) {
    if (!conversationId) {
      return;
    }
    setError(null);
    setBusyAction("member");
    try {
      await removeMember({ conversationId: conversationId as never, userId: userId as never });
    } catch (memberError) {
      setError(memberError instanceof Error ? memberError.message : "Failed to remove member.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleUpdateGroupMetadata(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!conversationId || conversation?.type !== "group") {
      return;
    }
    setError(null);
    setBusyAction("member");
    try {
      await updateGroupMetadata({
        conversationId: conversationId as never,
        title: groupTitleInput,
        avatarUrl: groupAvatarInput,
      });
    } catch (metadataError) {
      setError(metadataError instanceof Error ? metadataError.message : "Failed to update group.");
    } finally {
      setBusyAction(null);
    }
  }

  if (!conversationId) {
    return <p className="text-sm text-muted-foreground">Loading chat...</p>;
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <aside className="hidden lg:block">
        <Card className="py-0">
          <CardHeader className="px-5 pt-5 pb-2">
            <CardTitle className="text-base">All Conversations</CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            {conversations ? (
              <ConversationList conversations={conversations} unreadByConversation={unreadByConversation} />
            ) : (
              <p className="text-sm text-muted-foreground">Loading conversations...</p>
            )}
          </CardContent>
        </Card>
      </aside>

      <div className="space-y-4">
        <Card className="py-0">
          <CardHeader className="px-5 pt-5 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <CardTitle className="text-lg">{conversation?.title ?? "Loading conversation..."}</CardTitle>
                {typingLabel ? <CardDescription>{typingLabel}</CardDescription> : null}
              </div>

              <div className="flex items-center gap-2 lg:hidden">
                <Sheet>
                  <SheetTrigger asChild>
                    <Button size="sm" variant="outline">
                      <MessageSquare className="size-4" />
                      Chats
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-[90vw] max-w-sm">
                    <SheetHeader>
                      <SheetTitle>Conversations</SheetTitle>
                      <SheetDescription>Switch between active chats.</SheetDescription>
                    </SheetHeader>
                    <div className="px-4 pb-4">
                      {conversations ? (
                        <ConversationList conversations={conversations} unreadByConversation={unreadByConversation} />
                      ) : (
                        <p className="text-sm text-muted-foreground">Loading conversations...</p>
                      )}
                    </div>
                  </SheetContent>
                </Sheet>

                {conversation?.type === "group" ? (
                  <Sheet>
                    <SheetTrigger asChild>
                      <Button size="sm" variant="outline">
                        <Users className="size-4" />
                        Group
                      </Button>
                    </SheetTrigger>
                    <SheetContent side="right" className="w-[90vw] max-w-sm">
                      <SheetHeader>
                        <SheetTitle>Group Details</SheetTitle>
                        <SheetDescription>Members and group controls.</SheetDescription>
                      </SheetHeader>
                      <div className="space-y-4 px-4 pb-4">{renderGroupPanel()}</div>
                    </SheetContent>
                  </Sheet>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-3 lg:hidden">
              <Button variant="ghost" size="sm" asChild>
                <Link href="/dashboard">
                  <ArrowLeft className="size-4" />
                  Back
                </Link>
              </Button>
            </div>
          </CardHeader>

          <Separator />

          {status === "CanLoadMore" || status === "LoadingMore" ? (
            <div className="px-5 pt-4">
              <Button
                disabled={status === "LoadingMore"}
                onClick={() => loadMore(20)}
                size="sm"
                type="button"
                variant="outline"
              >
                {status === "LoadingMore" ? <LoaderCircle className="size-4 animate-spin" /> : null}
                {status === "LoadingMore" ? "Loading..." : "Load older messages"}
              </Button>
            </div>
          ) : null}

          <CardContent className="space-y-4 px-5 py-4">
            <ScrollArea
              className="h-[56vh] rounded-lg border"
              onScrollCapture={() => {
                if (isNearBottom()) {
                  setShowNewMessagesButton(false);
                }
              }}
            >
              <div className="space-y-3 p-3" ref={messageListRef}>
                {orderedMessages.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No messages yet. Send the first one.</p>
                ) : (
                  orderedMessages.map((message) => {
                    return (
                      <article
                        className={cn(
                          "rounded-xl border px-3 py-2",
                          message.isOwn ? "ml-4 border-primary/30 bg-primary/5" : "mr-4 bg-card",
                        )}
                        key={message._id}
                      >
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2">
                            <Avatar size="sm">
                              <AvatarFallback>{initials(message.senderName)}</AvatarFallback>
                            </Avatar>
                            <p className="truncate text-sm font-semibold">{message.senderName}</p>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {formatMessageTimestamp(message.createdAt)}
                          </span>
                        </div>

                        {editingMessageId === message._id ? (
                          <form className="space-y-2" onSubmit={handleEditSubmit}>
                            <Textarea
                              onChange={(event) => setEditingContent(event.target.value)}
                              rows={2}
                              value={editingContent}
                            />
                            <div className="flex gap-2">
                              <Button disabled={busyAction === "edit"} size="sm" type="submit">
                                Save
                              </Button>
                              <Button
                                onClick={() => {
                                  setEditingMessageId(null);
                                  setEditingContent("");
                                }}
                                size="sm"
                                type="button"
                                variant="outline"
                              >
                                Cancel
                              </Button>
                            </div>
                          </form>
                        ) : (
                          <p className="text-sm text-foreground">
                            {message.deletedAt ? (
                              <span className="italic text-muted-foreground">This message was deleted</span>
                            ) : (
                              message.content
                            )}
                            {message.editedAt ? <span className="ml-2 text-xs text-muted-foreground">(edited)</span> : null}
                          </p>
                        )}

                        {message.attachments.length > 0 ? (
                          <ul className="mt-2 space-y-1">
                            {message.attachments.map((attachment) => (
                              <li key={attachment.attachmentId}>
                                {attachment.url ? (
                                  <a
                                    className="text-xs text-primary underline-offset-2 hover:underline"
                                    href={attachment.url}
                                    rel="noreferrer"
                                    target="_blank"
                                  >
                                    {attachment.fileName}
                                  </a>
                                ) : (
                                  <span className="text-xs text-muted-foreground">{attachment.fileName}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        ) : null}

                        <div className="mt-2 flex flex-wrap gap-1">
                          {EMOJI_REACTIONS.map((emoji) => {
                            const found = message.reactions.find((reaction) => reaction.emoji === emoji);
                            const count = found?.count ?? 0;
                            const reacted = found?.reacted ?? false;
                            return (
                              <Button
                                className="h-7 rounded-full px-2"
                                key={emoji}
                                onClick={() => void toggleReaction({ messageId: message._id as never, emoji })}
                                size="xs"
                                type="button"
                                variant={reacted ? "secondary" : "outline"}
                              >
                                {emoji} {count > 0 ? count : ""}
                              </Button>
                            );
                          })}
                        </div>

                        {message.isOwn && !message.deletedAt && editingMessageId !== message._id ? (
                          <div className="mt-2 flex gap-2">
                            <Button
                              onClick={() => {
                                setEditingMessageId(message._id);
                                setEditingContent(message.content ?? "");
                              }}
                              size="xs"
                              type="button"
                              variant="ghost"
                            >
                              <Pencil className="size-3" />
                              Edit
                            </Button>
                            <Button
                              disabled={busyAction === "delete"}
                              onClick={() => void handleDelete(message._id)}
                              size="xs"
                              type="button"
                              variant="ghost"
                            >
                              <Trash2 className="size-3" />
                              Delete
                            </Button>
                          </div>
                        ) : null}
                      </article>
                    );
                  })
                )}
              </div>
            </ScrollArea>

            {showNewMessagesButton ? (
              <Button
                className="rounded-full"
                onClick={() => {
                  scrollToBottom();
                  setShowNewMessagesButton(false);
                }}
                size="sm"
                type="button"
              >
                <ArrowDown className="size-4" />
                New messages
              </Button>
            ) : null}

            <form className="space-y-3 rounded-lg border p-3" onSubmit={handleSend}>
              <Textarea
                onChange={(event) => setNewMessage(event.target.value)}
                placeholder="Type a message..."
                rows={3}
                value={newMessage}
              />
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                  <ImagePlus className="size-4" />
                  <span>{selectedFile ? selectedFile.name : "Attach file"}</span>
                  <input
                    accept=".png,.jpg,.jpeg,.webp,.pdf,.txt"
                    className="hidden"
                    onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                    type="file"
                  />
                </label>
                <Button disabled={busyAction === "send"} type="submit">
                  {busyAction === "send" ? <LoaderCircle className="size-4 animate-spin" /> : null}
                  {busyAction === "send" ? "Sending..." : "Send"}
                </Button>
              </div>
            </form>

            {error ? (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                <p>{error}</p>
                {failedSendPayload ? (
                  <Button className="mt-2" onClick={() => void retryLastSend()} size="sm" type="button" variant="outline">
                    Retry send
                  </Button>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>

        {conversation?.type === "group" ? (
          <div className="hidden lg:block">
            <Card className="py-0">
              <CardHeader className="px-5 pt-5 pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="size-4" />
                  Group Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 px-5 pb-5">{renderGroupPanel()}</CardContent>
            </Card>
          </div>
        ) : null}
      </div>
    </section>
  );

  function renderGroupPanel() {
    if (conversation?.type !== "group") {
      return null;
    }

    return (
      <>
        <ul className="space-y-2">
          {(members ?? []).map((member) => (
            <li className="flex items-center justify-between gap-3 rounded-md border p-2" key={member.userId}>
              <div>
                <p className="flex items-center gap-2 text-sm font-medium">
                  <span className={cn("size-2 rounded-full", member.isOnline ? "bg-emerald-500" : "bg-zinc-400")} />
                  {member.name}
                </p>
                <p className="text-xs text-muted-foreground">{member.role}</p>
              </div>
              {canManageMembers ? (
                <Button
                  disabled={busyAction === "member"}
                  onClick={() => void handleRemoveMember(member.userId)}
                  size="xs"
                  type="button"
                  variant="ghost"
                >
                  Remove
                </Button>
              ) : null}
            </li>
          ))}
        </ul>

        {canManageMembers ? (
          <form className="space-y-2 rounded-md border p-3" onSubmit={handleUpdateGroupMetadata}>
            <p className="text-sm font-medium">Group settings</p>
            <Input
              onChange={(event) => setGroupTitleInput(event.target.value)}
              placeholder="Group title"
              value={groupTitleInput}
            />
            <Input
              onChange={(event) => setGroupAvatarInput(event.target.value)}
              placeholder="Avatar URL"
              value={groupAvatarInput}
            />
            <Button disabled={busyAction === "member"} size="sm" type="submit">
              Save group
            </Button>
          </form>
        ) : null}

        {canManageMembers ? (
          <form className="flex items-center gap-2" onSubmit={handleAddMember}>
            <Select onValueChange={setSelectedMemberId} value={selectedMemberId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select user" />
              </SelectTrigger>
              <SelectContent>
                {addableUsers.map((user) => (
                  <SelectItem key={user._id} value={user._id}>
                    {user.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button disabled={busyAction === "member" || !selectedMemberId} size="sm" type="submit" variant="secondary">
              <MoreHorizontal className="size-4" />
              Add
            </Button>
          </form>
        ) : null}
      </>
    );
  }
}
