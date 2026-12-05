"use client";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { supabaseBrowser } from "@/lib/supabase/client";

export function AppShell({
  role,
  title,
  subtitle,
  actions,
  children,
}: {
  role: "Citizen" | "Staff" | "Administrator";
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const signOut = async () => {
    await supabaseBrowser().auth.signOut();
    router.replace("/login");
    router.refresh();
  };
  return (
    <div className="min-h-dvh bg-paper">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-paper/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="hidden rounded-full bg-blush px-2.5 py-0.5 text-xs font-medium text-cocoa sm:inline">{role}</span>
          </div>
          <div className="flex items-center gap-2">
            {actions}
            <Button variant="ghost" size="sm" onClick={signOut} className="press">
              <LogOut className="size-4" /> Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-8">
          <h1 className="text-3xl font-semibold text-ink sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 max-w-2xl text-muted-foreground">{subtitle}</p>}
        </div>
        {children}
      </main>
    </div>
  );
}

export function SyncBadge({ channel, syncedAt }: { channel: "realtime" | "polling"; syncedAt: Date | null }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" title="Data source: Supabase database">
      <span className={`size-2 rounded-full ${channel === "realtime" ? "animate-pulse-soft bg-success" : "bg-warning"}`} />
      {channel === "realtime" ? "Live" : "Polling every 20 s"}
      {syncedAt && <span className="tabular hidden sm:inline">· {syncedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>}
    </span>
  );
}

export function Panel({ title, icon, children, className = "", action, id }: { title: string; icon?: React.ReactNode; children: React.ReactNode; className?: string; action?: React.ReactNode; id?: string }) {
  return (
    <section id={id} className={`scroll-mt-20 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_0_rgb(82_62_59/0.04)] ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-sans text-sm font-semibold tracking-normal text-cocoa">
          {icon}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-rose bg-muted/50 px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

/** "12–18 min" style estimate: an ~80% range from the model's validation errors. */
export function rangeText(p: { minutes?: number; low?: number; high?: number }) {
  const m = Math.round(p.minutes ?? 0);
  if (p.low === undefined || p.high === undefined) return m < 1 ? "< 1 min" : `~${m} min`;
  if (p.high <= 1) return "< 1 min";
  return `${p.low}–${p.high} min`;
}

export function Wait({ p, size = "md" }: { p: { available: boolean; minutes?: number; low?: number; high?: number; reason?: string; supported?: boolean } | null | undefined; size?: "md" | "lg" }) {
  if (!p) return <span className="text-muted-foreground">—</span>;
  if (!p.available) return <span className="text-sm font-medium text-warning">Service unavailable — no open counters</span>;
  return (
    <span className={`tabular font-semibold whitespace-nowrap text-ink ${size === "lg" ? "text-4xl" : ""}`} title={`Most likely about ${Math.round(p.minutes ?? 0)} min. The range covers about 8 in 10 waits.`}>
      {rangeText(p)}
      {p.supported === false && <span className="ml-1 align-super text-[10px] font-medium text-warning" title="Input outside trained range">*</span>}
    </span>
  );
}
