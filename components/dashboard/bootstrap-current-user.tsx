"use client";

import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import type { FunctionReference } from "convex/server";
import { useUser } from "@clerk/nextjs";

export function BootstrapCurrentUser() {
  const { user, isLoaded } = useUser();
  const upsertCurrentUser = useMutation(
    "users:upsertCurrentUser" as unknown as FunctionReference<"mutation">,
  );
  const bootstrappedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded || !user?.id) {
      return;
    }
    if (bootstrappedUserIdRef.current === user.id) {
      return;
    }

    bootstrappedUserIdRef.current = user.id;
    void upsertCurrentUser();
  }, [isLoaded, upsertCurrentUser, user?.id]);

  return null;
}
