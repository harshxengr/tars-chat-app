export type ChatMessage = {
  _id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl: string | null;
  content: string | null;
  kind: "text" | "system";
  createdAt: number;
  updatedAt: number;
  editedAt: number | null;
  deletedAt: number | null;
  isOwn: boolean;
  attachments: Array<{
    attachmentId: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    url: string | null;
  }>;
  reactions: Array<{
    emoji: "👍" | "❤️" | "😂" | "😮" | "😢";
    count: number;
    reacted: boolean;
  }>;
};
