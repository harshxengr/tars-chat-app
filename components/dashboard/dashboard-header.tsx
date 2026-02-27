"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import type { FunctionReference } from "convex/server";
import { LayoutDashboard, MessageCircleMore, Settings } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme-toggle";
import { ThemedUserButton } from "@/components/themed-user-button";

type CurrentUser = {
  name: string;
  isOnline: boolean;
};

function getInitials(name: string) {
  const words = name.trim().split(/\s+/).slice(0, 2);
  return words.map((word) => word[0]?.toUpperCase() ?? "").join("") || "U";
}

export function DashboardHeader() {
  const currentUser = useQuery("users:getCurrent" as unknown as FunctionReference<"query">) as
    | CurrentUser
    | undefined;

  return (
    <header className="sticky top-0 z-40 border-b bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-10 place-content-center rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/20">
            <MessageCircleMore className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Tars Chat</p>
            <p className="truncate text-sm font-semibold">{currentUser ? `Welcome, ${currentUser.name}` : "Dashboard"}</p>
          </div>
          {currentUser ? (
            <Badge variant="outline" className="hidden sm:inline-flex">
              <span className={`mr-1 size-2 rounded-full ${currentUser.isOnline ? "bg-emerald-500" : "bg-zinc-400"}`} />
              {currentUser.isOnline ? "Online" : "Away"}
            </Badge>
          ) : null}
        </div>

        <div className="hidden items-center gap-1 md:flex">
          <ThemeToggle />
          <Button variant="ghost" asChild>
            <Link href="/dashboard">
              <LayoutDashboard className="size-4" />
              Home
            </Link>
          </Button>
          <Button variant="ghost" asChild>
            <Link href="/dashboard/settings">
              <Settings className="size-4" />
              Settings
            </Link>
          </Button>
          <ThemedUserButton />
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          {currentUser ? (
            <Avatar size="sm">
              <AvatarFallback>{getInitials(currentUser.name)}</AvatarFallback>
            </Avatar>
          ) : null}
          <Sheet>
            <SheetTrigger asChild>
              <Button size="sm" variant="outline">
                Menu
              </Button>
            </SheetTrigger>
            <SheetContent side="right">
              <SheetHeader>
                <SheetTitle>Navigation</SheetTitle>
                <SheetDescription>Quick access to your workspace.</SheetDescription>
              </SheetHeader>
              <div className="space-y-2 px-4 pb-4">
                <Button className="w-full justify-start" variant="ghost" asChild>
                  <Link href="/dashboard">
                    <LayoutDashboard className="size-4" />
                    Home
                  </Link>
                </Button>
                <Button className="w-full justify-start" variant="ghost" asChild>
                  <Link href="/dashboard/settings">
                    <Settings className="size-4" />
                    Settings
                  </Link>
                </Button>
                <div className="pt-2">
                  <ThemedUserButton />
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
