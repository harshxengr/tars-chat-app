"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import type { PaginatedQueryReference } from "convex/react";
import type { FunctionReference } from "convex/server";
import {
  ArrowDown,
  ArrowLeft,
  LoaderCircle,
  MessageSquare,
  MoreHorizontal,
  Users,
} from "lucide-react";
import { ChatComposer } from "@/components/chat/chat-composer";
import { MessageBubble } from "@/components/chat/message-bubble";
import { ConversationsPanel } from "@/components/dashboard/conversations-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { ChatMessage } from "@/lib/chat-message";
import { ConversationListItem } from "@/lib/conversation-list";
import { resolveConversationTitle } from "@/lib/conversation-title";
import { formatDaySeparator, getDayBucketKey } from "@/lib/time";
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
  const [detailsSheetOpen, setDetailsSheetOpen] = useState(false);
  const [shareMessageId, setShareMessageId] = useState<string | null>(null);
  const [shareTargetConversationIds, setShareTargetConversationIds] = useState<string[]>([]);
  const [sharingMessage, setSharingMessage] = useState(false);
  const [uploadingGroupAvatar, setUploadingGroupAvatar] = useState(false);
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
  const currentUser = useQuery("users:getCurrent" as unknown as FunctionReference<"query">) as
    | { name: string }
    | undefined;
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
  const setGroupAvatarFromStorage = useMutation(
    "groups:setAvatarFromStorage" as unknown as FunctionReference<"mutation">,
  );
  const toggleReaction = useMutation("reactions:toggle" as unknown as FunctionReference<"mutation">);
  const shareToConversations = useMutation(
    "messages:shareToConversations" as unknown as FunctionReference<"mutation">,
  );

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
  const resolvedConversationTitle = useMemo(
    () =>
      conversation
        ? resolveConversationTitle(conversation, currentUser?.name)
        : "Loading conversation...",
    [conversation, currentUser?.name],
  );
  const shareableConversations = useMemo(
    () => (conversations ?? []).filter((item) => item.conversationId !== conversationId),
    [conversationId, conversations],
  );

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

  async function handleSend(event: React.FormEvent<HTMLFormElement>) {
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

  async function handleSaveEdit() {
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

  async function handleAddMember(event: React.FormEvent<HTMLFormElement>) {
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

  async function handleUpdateGroupMetadata(event: React.FormEvent<HTMLFormElement>) {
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

  async function handleUploadGroupAvatar(file: File | null) {
    if (!file || !conversationId || conversation?.type !== "group") {
      return;
    }

    setError(null);
    setUploadingGroupAvatar(true);
    try {
      const { uploadUrl } = await getUploadUrl({});
      const uploadResponse = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
        },
        body: file,
      });
      if (!uploadResponse.ok) {
        throw new Error("Group avatar upload failed.");
      }
      const uploadJson = (await uploadResponse.json()) as { storageId: string };
      await setGroupAvatarFromStorage({
        conversationId: conversationId as never,
        storageId: uploadJson.storageId as never,
      });
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Failed to upload group image.");
    } finally {
      setUploadingGroupAvatar(false);
    }
  }

  function toggleShareTarget(conversationIdToToggle: string) {
    setShareTargetConversationIds((prev) =>
      prev.includes(conversationIdToToggle)
        ? prev.filter((id) => id !== conversationIdToToggle)
        : [...prev, conversationIdToToggle],
    );
  }

  function openShareSheet(messageId: string) {
    setError(null);
    setShareMessageId(messageId);
    setShareTargetConversationIds([]);
  }

  async function handleShareMessage() {
    if (!shareMessageId || !shareTargetConversationIds.length) {
      setError("Select at least one conversation to share this message.");
      return;
    }
    setError(null);
    setSharingMessage(true);
    try {
      await shareToConversations({
        messageId: shareMessageId as never,
        targetConversationIds: shareTargetConversationIds as never,
      });
      setShareMessageId(null);
      setShareTargetConversationIds([]);
    } catch (shareError) {
      setError(shareError instanceof Error ? shareError.message : "Failed to share message.");
    } finally {
      setSharingMessage(false);
    }
  }

  if (!conversationId) {
    return <p className="text-sm text-muted-foreground">Loading chat...</p>;
  }

  return (
    <section className="grid gap-4 xl:grid-cols-[320px_1fr_300px]">
      <aside className="hidden xl:block">
        {conversations ? (
          <ConversationsPanel
            activeConversationId={conversationId}
            conversations={conversations}
            currentUserName={currentUser?.name}
            unreadByConversation={unreadByConversation}
          />
        ) : null}
      </aside>

      <div className="space-y-4">
        <Card className="py-0 backdrop-blur-sm">
          <CardHeader className="px-5 pt-5 pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-1">
                <CardTitle className="text-lg font-semibold">{resolvedConversationTitle}</CardTitle>
                <CardDescription>{typingLabel ?? "Realtime messaging"}</CardDescription>
              </div>
              <div className="flex items-center gap-1">
                <Sheet onOpenChange={setDetailsSheetOpen} open={detailsSheetOpen}>
                  <SheetTrigger asChild>
                    <Button size="icon-sm" variant="ghost">
                      <MoreHorizontal className="size-4" />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="right" className="w-[90vw] max-w-sm">
                    <SheetHeader>
                      <SheetTitle>Chat Details</SheetTitle>
                      <SheetDescription>Members and settings.</SheetDescription>
                    </SheetHeader>
                    <div className="space-y-4 px-4 pb-4">{renderDetailsPanel()}</div>
                  </SheetContent>
                </Sheet>
              </div>
            </div>

            <div className="mt-1 flex items-center gap-2 xl:hidden">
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
                    <SheetDescription>Switch between chats quickly.</SheetDescription>
                  </SheetHeader>
                  <div className="px-4 pb-4">
                    {conversations ? (
                      <ConversationsPanel
                        activeConversationId={conversationId}
                        conversations={conversations}
                        currentUserName={currentUser?.name}
                        unreadByConversation={unreadByConversation}
                        title="Chats"
                      />
                    ) : (
                      <p className="text-sm text-muted-foreground">Loading conversations...</p>
                    )}
                  </div>
                </SheetContent>
              </Sheet>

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

          <CardContent className="space-y-4 px-4 py-4">
            <div
              className="chat-scroll h-[50vh] overflow-y-auto rounded-xl border bg-background/70 sm:h-[58vh]"
              onScroll={() => {
                if (isNearBottom()) {
                  setShowNewMessagesButton(false);
                }
              }}
              ref={messageListRef}
            >
              <div className="space-y-3 p-3">
                {orderedMessages.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No messages yet. Send the first one.</p>
                ) : (
                  orderedMessages.map((message, index) => {
                    const dayKey = getDayBucketKey(message.createdAt);
                    const previous = orderedMessages[index - 1];
                    const previousDayKey = previous ? getDayBucketKey(previous.createdAt) : null;
                    const showDaySeparator = dayKey !== previousDayKey;

                    return (
                      <div className="space-y-2" key={message._id}>
                        {showDaySeparator ? (
                          <div className="flex justify-center">
                            <span className="rounded-full border border-border/70 bg-background/80 px-3 py-1 text-xs text-muted-foreground shadow-sm backdrop-blur">
                              {formatDaySeparator(message.createdAt)}
                            </span>
                          </div>
                        ) : null}
                    <MessageBubble
                          busyAction={busyAction}
                          editingContent={editingContent}
                          isEditing={editingMessageId === message._id}
                          message={message}
                          onCancelEdit={() => {
                            setEditingMessageId(null);
                            setEditingContent("");
                          }}
                          onChangeEditingContent={setEditingContent}
                          onDelete={async () => {
                            await handleDelete(message._id);
                          }}
                          onSaveEdit={handleSaveEdit}
                      onStartEdit={() => {
                        setEditingMessageId(message._id);
                        setEditingContent(message.content ?? "");
                      }}
                      onShare={() => openShareSheet(message._id)}
                      onToggleReaction={async (emoji) => {
                        await toggleReaction({ messageId: message._id as never, emoji });
                      }}
                    />
                      </div>
                    );
                  })
                )}
              </div>
            </div>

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

            <ChatComposer
              busy={busyAction === "send"}
              message={newMessage}
              onFileChange={setSelectedFile}
              onInsertEmoji={(emoji) => setNewMessage((prev) => `${prev}${emoji}`)}
              onMessageChange={setNewMessage}
              onSubmit={handleSend}
              selectedFile={selectedFile}
            />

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
      </div>

      <aside>
        <Card className="hidden py-0 xl:block">
          <CardHeader className="px-5 pt-5 pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4" />
              {conversation?.type === "group" ? "Group Details" : "Chat Details"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 px-5 pb-5">{renderDetailsPanel()}</CardContent>
        </Card>

        {conversation?.type === "group" ? (
          <div className="xl:hidden">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" className="w-full">
                  <Users className="size-4" />
                  Group details
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[90vw] max-w-sm">
                <SheetHeader>
                  <SheetTitle>Group Details</SheetTitle>
                  <SheetDescription>Members and settings.</SheetDescription>
                </SheetHeader>
                <div className="space-y-4 px-4 pb-4">{renderDetailsPanel()}</div>
              </SheetContent>
            </Sheet>
          </div>
        ) : null}
      </aside>

      <Sheet
        onOpenChange={(open) => {
          if (!open) {
            setShareMessageId(null);
            setShareTargetConversationIds([]);
          }
        }}
        open={Boolean(shareMessageId)}
      >
        <SheetContent side="right" className="w-[92vw] max-w-md">
          <SheetHeader>
            <SheetTitle>Share Message</SheetTitle>
            <SheetDescription>Select conversations to forward this message.</SheetDescription>
          </SheetHeader>
          <div className="space-y-4 px-4 pb-4">
            {shareableConversations.length === 0 ? (
              <p className="text-sm text-muted-foreground">No other conversations available.</p>
            ) : (
              <div className="space-y-2">
                {shareableConversations.map((item) => {
                  const selected = shareTargetConversationIds.includes(item.conversationId);
                  return (
                    <button
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm",
                        selected ? "border-primary bg-primary/10" : "",
                      )}
                      key={item.conversationId}
                      onClick={() => toggleShareTarget(item.conversationId)}
                      type="button"
                    >
                      <span>{item.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {selected
                          ? "Selected"
                          : item.type === "dm"
                            ? "Direct message"
                            : `${item.memberCount} members`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <Button
              className="w-full"
              disabled={sharingMessage || shareableConversations.length === 0}
              onClick={() => void handleShareMessage()}
              type="button"
            >
              {sharingMessage ? "Sharing..." : "Share message"}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );

  function renderDetailsPanel() {
    if (conversation?.type !== "group") {
      return <p className="text-sm text-muted-foreground">Private conversation.</p>;
    }

    return (
      <>
        <ul className="space-y-2">
          {(members ?? []).map((member) => (
            <li className="flex items-center justify-between gap-3 rounded-xl border p-2" key={member.userId}>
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
          <form className="space-y-2 rounded-xl border p-3" onSubmit={handleUpdateGroupMetadata}>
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
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm">
              {uploadingGroupAvatar ? "Uploading..." : "Upload group image"}
              <input
                accept="image/*"
                className="hidden"
                disabled={uploadingGroupAvatar}
                onChange={(event) => void handleUploadGroupAvatar(event.target.files?.[0] ?? null)}
                type="file"
              />
            </label>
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
              Add
            </Button>
          </form>
        ) : null}

        <Separator />
        <div className="text-xs text-muted-foreground">{members?.length ?? 0} members</div>
      </>
    );
  }
}
