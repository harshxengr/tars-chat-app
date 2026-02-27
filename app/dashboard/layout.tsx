import { BootstrapCurrentUser } from "@/components/dashboard/bootstrap-current-user";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { PresenceHeartbeat } from "@/components/dashboard/presence-heartbeat";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,hsl(184_40%_97%),transparent_35%),linear-gradient(180deg,hsl(0_0%_100%),hsl(210_25%_97%))]">
      <BootstrapCurrentUser />
      <PresenceHeartbeat />
      <DashboardHeader />
      <main className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-8">{children}</main>
    </div>
  );
}
