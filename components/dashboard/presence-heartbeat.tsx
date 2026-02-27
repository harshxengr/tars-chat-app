"use client";

import { useEffect } from "react";
import { useMutation } from "convex/react";
import type { FunctionReference } from "convex/server";
import { useUser } from "@clerk/nextjs";

export function PresenceHeartbeat() {
  const { isLoaded, user } = useUser();
  const setPresence = useMutation("users:setPresence" as unknown as FunctionReference<"mutation">);

  useEffect(() => {
    if (!isLoaded || !user?.id) {
      return;
    }

    void setPresence({ online: true });
    const timer = setInterval(() => {
      void setPresence({ online: true });
    }, 20_000);

    return () => {
      clearInterval(timer);
      void setPresence({ online: false });
    };
  }, [isLoaded, setPresence, user?.id]);

  return null;
}
