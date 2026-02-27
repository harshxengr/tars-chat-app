import { BootstrapCurrentUser } from "@/components/dashboard/bootstrap-current-user";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { PresenceHeartbeat } from "@/components/dashboard/presence-heartbeat";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background/95">
      <BootstrapCurrentUser />
      <PresenceHeartbeat />
      <DashboardHeader />
      <main className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-8">{children}</main>
    </div>
  );
}
