import { FormEvent } from "react";
import { ImagePlus, LoaderCircle, SmilePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";

type ChatComposerProps = {
  busy: boolean;
  message: string;
  selectedFile: File | null;
  onMessageChange: (value: string) => void;
  onFileChange: (file: File | null) => void;
  onInsertEmoji: (emoji: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
};

export function ChatComposer({
  busy,
  message,
  selectedFile,
  onMessageChange,
  onFileChange,
  onInsertEmoji,
  onSubmit,
}: ChatComposerProps) {
  return (
    <form className="sticky bottom-0 space-y-3 rounded-2xl border bg-card/90 p-3 shadow-lg backdrop-blur" onSubmit={(event) => void onSubmit(event)}>
      <Textarea
        className="min-h-20 rounded-xl"
        onChange={(event) => onMessageChange(event.target.value)}
        placeholder="Write a message..."
        rows={3}
        value={message}
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon-sm" type="button" variant="ghost" aria-label="Emoji">
                <SmilePlus className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {["😀", "😂", "😍", "👍", "🎉", "😮", "😢"].map((emoji) => (
                <DropdownMenuItem key={emoji} onClick={() => onInsertEmoji(emoji)}>
                  <span className="text-base">{emoji}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-accent/60">
            <ImagePlus className="size-4" />
            <span>{selectedFile ? selectedFile.name : "Attach"}</span>
            <input
              accept=".png,.jpg,.jpeg,.webp,.gif,.mp4,.webm,.mov,.mkv,.ogv,.pdf,.txt"
              className="hidden"
              onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
              type="file"
            />
          </label>
        </div>
        <Button className="transition-transform active:scale-[0.98]" disabled={busy} type="submit">
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : null}
          {busy ? "Sending..." : "Send"}
        </Button>
      </div>
    </form>
  );
}
