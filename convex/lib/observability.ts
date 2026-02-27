export function logOperation(
  operation: string,
  actorId: string,
  metadata: Record<string, unknown> = {},
) {
  console.info(
    JSON.stringify({
      level: "info",
      operation,
      actorId,
      ...metadata,
      at: Date.now(),
    }),
  );
}

export function logError(
  operation: string,
  actorId: string,
  code: string,
  message: string,
  metadata: Record<string, unknown> = {},
) {
  console.error(
    JSON.stringify({
      level: "error",
      operation,
      actorId,
      code,
      message,
      ...metadata,
      at: Date.now(),
    }),
  );
}
