"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { LogOut } from "lucide-react";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { supabaseBrowser } from "@/lib/supabase/client";

export function AppShell({
  role,
  title,
  subtitle,
  actions,
  tabs,
  children,
}: {
  role: "Citizen" | "Staff" | "Administrator";
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  tabs?: React.ReactNode;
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
              <LogOut className="size-4" /> <span className="max-sm:sr-only">Sign out</span>
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 pt-6 pb-28 sm:px-6 sm:pb-12">
        {tabs}
        <div className="mb-6">
          <h1 className="text-3xl font-semibold text-ink sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 max-w-2xl text-muted-foreground">{subtitle}</p>}
        </div>
        {children}
      </main>
    </div>
  );
}

export type TabItem = { key: string; label: string; icon: React.ElementType };

/** Active tab, kept in the URL hash so links such as /citizen#book open the right one. */
export function useHashTab(keys: string[], first = keys[0]) {
  const [tab, setTab] = useState(first);
  const known = keys.join();
  useEffect(() => {
    const read = () => { const h = window.location.hash.slice(1); if (known.split(",").includes(h)) setTab(h); };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [known]);
  const go = useCallback((k: string) => { setTab(k); window.history.replaceState(null, "", `#${k}`); window.scrollTo({ top: 0 }); }, []);
  return [tab, go] as const;
}

/** One job per tab. Pills on wide screens, a thumb-reach bar at the bottom on phones. */
export function TabBar({ items, value, onChange }: { items: TabItem[]; value: string; onChange: (k: string) => void }) {
  return (
    <nav aria-label="Sections" className="z-30 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:border-t max-sm:border-border max-sm:bg-card max-sm:pb-[env(safe-area-inset-bottom)] sm:mb-8">
      <div className="flex sm:w-fit sm:gap-1 sm:rounded-full sm:border sm:border-border sm:bg-card sm:p-1">
        {items.map((t) => {
          const on = t.key === value;
          return (
            <button key={t.key} onClick={() => onChange(t.key)} aria-current={on ? "page" : undefined}
              className={`press relative flex items-center justify-center font-medium max-sm:h-16 max-sm:flex-1 max-sm:flex-col max-sm:gap-1 max-sm:text-xs sm:h-11 sm:gap-2 sm:rounded-full sm:px-5 sm:text-sm ${on ? "text-cocoa sm:text-paper" : "text-muted-foreground hover:text-ink"}`}>
              {on && <motion.span layoutId="tab" transition={{ type: "spring", bounce: 0.1, duration: 0.4 }} className="absolute max-sm:inset-x-6 max-sm:top-0 max-sm:h-1 max-sm:rounded-b-full max-sm:bg-cocoa sm:inset-0 sm:rounded-full sm:bg-cocoa" />}
              <t.icon className="relative size-5 sm:size-4" /><span className="relative">{t.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function SyncBadge({ channel, syncedAt }: { channel: "realtime" | "polling"; syncedAt: Date | null }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" title={syncedAt ? `Updated ${syncedAt.toLocaleTimeString()}` : undefined}>
      <span className={`size-2 rounded-full ${channel === "realtime" ? "animate-pulse-soft bg-success" : "bg-warning"}`} />
      {channel === "realtime" ? "Live" : "Reconnecting"}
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
    <span className={`tabular font-semibold whitespace-nowrap text-ink ${size === "lg" ? "text-5xl leading-none sm:text-6xl" : ""}`} title={`Most likely about ${Math.round(p.minutes ?? 0)} min. The range covers about 8 in 10 waits.`}>
      {rangeText(p)}
      {p.supported === false && <span className="ml-1 align-super text-[10px] font-medium text-warning" title="Input outside trained range">*</span>}
    </span>
  );
}
