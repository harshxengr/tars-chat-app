"use client";

import { SignIn } from "@clerk/nextjs";
import { useTheme } from "next-themes";

export default function SignInPage() {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const fallbackRedirectUrl =
    process.env.NEXT_PUBLIC_CLERK_SIGN_IN_FORCE_REDIRECT_URL ?? "/dashboard";

  return (
    <SignIn
      fallbackRedirectUrl={fallbackRedirectUrl}
      forceRedirectUrl={fallbackRedirectUrl}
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
              card: "rounded-2xl border border-white/10 bg-[#1c1e2a] text-slate-100 shadow-xl backdrop-blur-sm",
              headerTitle: "text-slate-50",
              headerSubtitle: "text-slate-300",
              socialButtonsBlockButton:
                "rounded-xl border border-white/10 bg-white/5 text-slate-100 hover:bg-white/10",
              socialButtonsBlockButtonText: "text-slate-100",
              formFieldLabel: "text-slate-200",
              formFieldInput:
                "rounded-xl border border-white/10 bg-white/5 text-slate-100 placeholder:text-slate-400",
              footerActionText: "text-slate-300",
              footerActionLink: "font-medium text-cyan-400 hover:text-cyan-300",
              dividerLine: "bg-white/10",
              dividerText: "text-slate-400",
              formButtonPrimary: "rounded-xl",
            }
          : {
              card: "rounded-2xl border shadow-xl backdrop-blur-sm",
              formButtonPrimary: "rounded-xl",
              formFieldInput: "rounded-xl",
              footerActionLink: "font-medium",
            },
      }}
    />
  );
}
