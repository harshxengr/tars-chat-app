const ALLOWED_ATTACHMENT_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "video/ogg",
  "video/quicktime",
  "video/x-matroska",
  "application/pdf",
  "text/plain",
]);

export const MAX_ATTACHMENT_SIZE_BYTES = 50 * 1024 * 1024;

export function normalizeSearchQuery(query: string): string {
  return query.trim().toLowerCase();
}

export function isSearchQueryUsable(query: string): boolean {
  return normalizeSearchQuery(query).length > 0;
}

export function validateAttachmentInput(mimeType: string, sizeBytes: number): void {
  if (!ALLOWED_ATTACHMENT_TYPES.has(mimeType)) {
    throw new Error("Unsupported attachment type.");
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new Error("Attachment size is invalid.");
  }
}
