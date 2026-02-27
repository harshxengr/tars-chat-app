"use client";

import { UserButton } from "@clerk/nextjs";
import { useTheme } from "next-themes";

export function ThemedUserButton() {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const afterSignOutUrl = process.env.NEXT_PUBLIC_CLERK_AFTER_SIGN_OUT_URL ?? "/sign-in";

  return (
    <UserButton
      afterSignOutUrl={afterSignOutUrl}
      appearance={{
        variables: isDark
          ? {
              colorBackground: "hsl(240 18% 14%)",
              colorText: "hsl(210 20% 98%)",
              colorTextSecondary: "hsl(215 20% 80%)",
              colorInputBackground: "hsl(240 14% 18%)",
              colorInputText: "hsl(210 20% 98%)",
              colorPrimary: "hsl(197 85% 52%)",
            }
          : {
              colorBackground: "hsl(0 0% 100%)",
              colorText: "hsl(222 47% 11%)",
              colorTextSecondary: "hsl(215 16% 40%)",
              colorInputBackground: "hsl(210 40% 98%)",
              colorInputText: "hsl(222 47% 11%)",
              colorPrimary: "hsl(197 85% 42%)",
            },
        elements: isDark
          ? {
              avatarBox: "ring-1 ring-white/15",
              userButtonPopoverCard:
                "rounded-2xl border border-white/10 bg-[#1c1e2a] text-slate-100 shadow-xl backdrop-blur-sm",
              userButtonPopoverActionButton: "rounded-lg text-slate-100 hover:bg-white/10",
              userButtonPopoverActionButtonText: "text-slate-100",
              userButtonPopoverActionButtonIcon: "text-slate-300",
              userButtonPopoverFooter: "text-slate-300",
              userPreviewMainIdentifier: "font-semibold text-slate-50",
              userPreviewSecondaryIdentifier: "text-slate-300",
            }
          : {
              avatarBox: "ring-1 ring-border",
              userButtonPopoverCard: "rounded-2xl border shadow-xl backdrop-blur-sm",
              userPreviewMainIdentifier: "font-semibold",
              userPreviewSecondaryIdentifier: "text-muted-foreground",
              menuButton: "rounded-lg",
            },
      }}
    />
  );
}
