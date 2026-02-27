"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { MoreHorizontal, Pencil, Share2, Trash2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { ChatMessage } from "@/lib/chat-message";
import { formatMessageTimestamp } from "@/lib/time";
import { cn } from "@/lib/utils";

const EMOJI_REACTIONS = ["👍", "❤️", "😂", "😮", "😢"] as const;
const LONG_PRESS_MS = 380;
const URL_PATTERN = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;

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

type MessageBubbleProps = {
  message: ChatMessage;
  isEditing: boolean;
  editingContent: string;
  busyAction: "send" | "edit" | "delete" | "member" | null;
  onChangeEditingContent: (value: string) => void;
  onSaveEdit: () => Promise<void>;
  onCancelEdit: () => void;
  onStartEdit: () => void;
  onDelete: () => Promise<void>;
  onToggleReaction: (emoji: (typeof EMOJI_REACTIONS)[number]) => Promise<void>;
  onShare: () => void;
};

export function MessageBubble({
  message,
  isEditing,
  editingContent,
  busyAction,
  onChangeEditingContent,
  onSaveEdit,
  onCancelEdit,
  onStartEdit,
  onDelete,
  onToggleReaction,
  onShare,
}: MessageBubbleProps) {
  const [mobileReactionOpen, setMobileReactionOpen] = useState(false);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bubbleRef = useRef<HTMLElement | null>(null);

  const senderLabel = message.isOwn ? "You" : message.senderName;

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!mobileReactionOpen) {
        return;
      }
      const target = event.target as Node;
      if (!bubbleRef.current?.contains(target)) {
        setMobileReactionOpen(false);
      }
    }

    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [mobileReactionOpen]);

  function clearLongPressTimer() {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }

  function handleTouchStart() {
    if (isEditing || message.deletedAt) {
      return;
    }
    clearLongPressTimer();
    longPressTimerRef.current = setTimeout(() => {
      setMobileReactionOpen(true);
    }, LONG_PRESS_MS);
  }

  function handleTouchEnd() {
    clearLongPressTimer();
  }

  async function handleSelectReaction(emoji: (typeof EMOJI_REACTIONS)[number]) {
    await onToggleReaction(emoji);
    setMobileReactionOpen(false);
  }

  function renderMessageContent(content: string) {
    return content.split(URL_PATTERN).map((part, index) => {
      if (!part) {
        return null;
      }
      if (URL_PATTERN.test(part)) {
        URL_PATTERN.lastIndex = 0;
        const href = part.startsWith("http://") || part.startsWith("https://") ? part : `https://${part}`;
        return (
          <a
            className="break-all text-primary underline underline-offset-2 hover:text-primary/80"
            href={href}
            key={`${part}-${index}`}
            rel="noreferrer"
            target="_blank"
          >
            {part}
          </a>
        );
      }
      URL_PATTERN.lastIndex = 0;
      return <span key={`${part}-${index}`}>{part}</span>;
    });
  }

  return (
    <article
      className={cn(
        "group relative w-fit max-w-[89%] overflow-visible rounded-2xl border px-3 py-1.5 shadow-sm transition-all duration-200 ease-in-out animate-in fade-in-0 slide-in-from-bottom-1",
        message.reactions.length > 0 ? "mb-2" : "",
        message.isOwn
          ? "ml-auto mr-3 border-primary/30 bg-primary/8 hover:bg-primary/12 sm:mr-4"
          : "mr-auto ml-3 border-border/80 bg-card hover:bg-accent/30 sm:ml-4",
      )}
      key={message._id}
      onTouchCancel={handleTouchEnd}
      onTouchEnd={handleTouchEnd}
      onTouchStart={handleTouchStart}
      ref={bubbleRef}
    >
      {!message.deletedAt && !isEditing ? (
        <div
          className={cn(
            "absolute top-0 left-3 z-20 hidden -translate-y-1/2 items-center gap-1 rounded-full border bg-background/95 p-1 shadow-lg backdrop-blur",
            "md:group-hover:flex",
            mobileReactionOpen ? "flex" : "",
          )}
        >
          {EMOJI_REACTIONS.map((emoji) => (
            <button
              className="rounded-full px-2 py-1 text-base transition-colors hover:bg-accent"
              key={emoji}
              onClick={() => void handleSelectReaction(emoji)}
              type="button"
            >
              {emoji}
            </button>
          ))}
        </div>
      ) : null}

      <div className="mb-1.5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar size="sm" className="ring-1 ring-border/60">
            <AvatarImage alt={senderLabel} src={message.senderAvatarUrl ?? undefined} />
            <AvatarFallback>{initials(senderLabel)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{senderLabel}</p>
          </div>
        </div>

        {message.isOwn && !message.deletedAt && !isEditing ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="opacity-0 transition-opacity group-hover:opacity-100" size="icon-xs" variant="ghost">
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onStartEdit}>
                <Pencil className="size-4" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onShare}>
                <Share2 className="size-4" />
                Share
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void onDelete()}>
                <Trash2 className="size-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : !message.deletedAt && !isEditing ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="opacity-0 transition-opacity group-hover:opacity-100" size="icon-xs" variant="ghost">
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onShare}>
                <Share2 className="size-4" />
                Share
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      {isEditing ? (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void onSaveEdit();
          }}
        >
          <Textarea onChange={(event) => onChangeEditingContent(event.target.value)} rows={2} value={editingContent} />
          <div className="flex gap-2">
            <Button disabled={busyAction === "edit"} size="sm" type="submit">
              Save
            </Button>
            <Button onClick={onCancelEdit} size="sm" type="button" variant="outline">
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="relative pb-5">
          <p className="text-sm leading-normal text-foreground">
            {message.deletedAt ? (
              <span className="italic text-muted-foreground">This message was deleted</span>
            ) : (
              renderMessageContent(message.content ?? "")
            )}
            {message.editedAt ? <span className="ml-2 text-xs text-muted-foreground">(edited)</span> : null}
          </p>

          {!message.deletedAt && message.attachments.length > 0 ? (
            <ul className="mt-2 space-y-2">
              {message.attachments.map((attachment) => {
                const isImage = attachment.mimeType.startsWith("image/");
                const isVideo = attachment.mimeType.startsWith("video/");
                return (
                  <li key={attachment.attachmentId}>
                    {attachment.url ? (
                      isImage ? (
                        <a href={attachment.url} rel="noreferrer" target="_blank">
                          <Image
                            alt={attachment.fileName}
                            className="max-h-80 w-full rounded-lg border object-cover"
                            height={900}
                            loading="lazy"
                            src={attachment.url}
                            width={1200}
                          />
                        </a>
                      ) : isVideo ? (
                        <div className="space-y-1">
                          <video
                            className="max-h-96 w-full rounded-lg border bg-black/70"
                            controls
                            crossOrigin="anonymous"
                            muted={false}
                            playsInline
                            preload="auto"
                          >
                            <source src={attachment.url} type={attachment.mimeType} />
                            Your browser does not support this video format.
                          </video>
                          <a
                            className="text-xs text-primary underline-offset-2 hover:underline"
                            href={attachment.url}
                            rel="noreferrer"
                            target="_blank"
                          >
                            Open original video
                          </a>
                        </div>
                      ) : (
                        <a
                          className="text-xs text-primary underline-offset-2 hover:underline"
                          href={attachment.url}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {attachment.fileName}
                        </a>
                      )
                    ) : (
                      <span className="text-xs text-muted-foreground">{attachment.fileName}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}

          <p className="absolute right-0 bottom-0 text-right text-[11px] text-muted-foreground">
            {formatMessageTimestamp(message.createdAt)} {message.isOwn ? "• Sent" : ""}
          </p>
        </div>
      )}

      {message.reactions.length > 0 ? (
        <div className="absolute left-2 -bottom-2 z-10 flex flex-wrap justify-start gap-1">
          {message.reactions.map((reaction) => (
            <Button
              className="h-6 rounded-full border bg-background/95 px-2 text-xs shadow-sm backdrop-blur"
              key={reaction.emoji}
              onClick={() => void onToggleReaction(reaction.emoji)}
              size="xs"
              type="button"
              variant={reaction.reacted ? "secondary" : "outline"}
            >
              {reaction.emoji} {reaction.count > 0 ? reaction.count : ""}
            </Button>
          ))}
        </div>
      ) : null}
    </article>
  );
}
