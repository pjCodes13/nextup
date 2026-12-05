"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, animate, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Building2, FileText, Landmark, Zap } from "lucide-react";
import { useLive } from "@/components/live";

type Pred = { available: boolean; minutes?: number };
type Overview = {
  centres: { id: string; code: string; name: string; area: string }[];
  services: { id: string; key: string; name: string; description: string }[];
  rows: { centreId: string; serviceId: string; waiting: number; serving: number; openCounters: number; nowServing: string | null; prediction: Pred }[];
  servedToday: number;
  updatedAt: string;
};

const ICON: Record<string, React.ElementType> = { documents: FileText, municipal: Landmark, utility: Zap };

export function useOverview() {
  return useLive<Overview>("/api/public/overview", { pollMs: 15_000 });
}

function crowd(waiting: number, counters: number) {
  if (!counters) return { label: "Closed", tone: "bg-muted text-muted-foreground", level: 0 };
  const per = waiting / counters;
  if (per < 3) return { label: "Quiet", tone: "bg-success/15 text-success", level: 1 };
  if (per < 7) return { label: "Moderate", tone: "bg-warning/15 text-warning", level: 2 };
  return { label: "Busy", tone: "bg-destructive/10 text-destructive", level: 3 };
}

const waitText = (p?: Pred) => (!p ? "—" : !p.available ? "Unavailable" : p.minutes! < 1 ? "< 1 min" : `~${Math.round(p.minutes!)} min`);

/** Hero visual: the real queue of the first centre, drawn from live anonymous aggregates. */
export function LiveQueueVisual() {
  const { data, channel, error } = useOverview();
  const [ci, setCi] = useState(0);
  const centre = data?.centres[ci];
  const rows = data?.rows.filter((r) => r.centreId === centre?.id) ?? [];
  return (
    <div className="relative rounded-[28px] border border-rose bg-card p-2 shadow-[0_30px_80px_-40px_rgb(82_62_59/0.55)]">
      <div className="flex items-center justify-between gap-3 rounded-t-[22px] border-b border-border px-4 py-3">
        <div className="flex gap-1" role="tablist" aria-label="Service centre">
          {(data?.centres ?? []).map((c, i) => (
            <button key={c.id} role="tab" aria-selected={i === ci} onClick={() => setCi(i)}
              className={`press rounded-full px-3 py-1.5 text-xs font-medium transition ${i === ci ? "bg-cocoa text-paper" : "text-muted-foreground hover:bg-muted"}`}>
              {c.name.split(" ")[0]}
            </button>
          ))}
        </div>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className={`size-2 rounded-full ${channel === "realtime" ? "animate-pulse-soft bg-success" : "bg-warning"}`} /> Live queue
        </span>
      </div>
      <div className="space-y-2 p-3">
        {!data && error && <p className="rounded-2xl bg-muted/60 p-6 text-sm text-muted-foreground">Live queue data is unavailable right now. Please try again shortly.</p>}
        {!data && !error &&
          Array.from({ length: 3 }, (_, i) => <div key={i} className="h-[92px] animate-pulse rounded-2xl bg-muted" />)}
        {rows.map((r) => {
          const svc = data!.services.find((s) => s.id === r.serviceId)!;
          const Icon = ICON[svc.key] ?? Building2;
          const c = crowd(r.waiting, r.openCounters);
          return (
            <div key={r.serviceId} className="rounded-2xl bg-muted/60 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-xl bg-card text-cocoa"><Icon className="size-4" /></span>
                  <div>
                    <p className="text-sm font-semibold text-ink">{svc.name}</p>
                    <p className="text-xs text-muted-foreground">Now serving <span className="tabular font-semibold text-ink">{r.nowServing ?? "—"}</span></p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="tabular text-sm font-semibold text-ink">{waitText(r.prediction)}</p>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${c.tone}`}>{c.label}</span>
                </div>
              </div>
              <div className="mt-3 flex h-4 items-center gap-1 overflow-hidden" aria-label={`${r.waiting} people waiting`}>
                <AnimatePresence initial={false}>
                  {Array.from({ length: Math.min(r.waiting, 28) }, (_, i) => (
                    <motion.span key={i} layout initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 400, damping: 28 }}
                      className={`size-3 shrink-0 rounded-full ${i === 0 ? "bg-cocoa" : "bg-clay"}`} />
                  ))}
                </AnimatePresence>
                {r.waiting === 0 && <span className="text-xs text-muted-foreground">No queue · walk straight in</span>}
                {r.waiting > 28 && <span className="text-xs text-muted-foreground">+{r.waiting - 28}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Services: pick a service on the left, compare centres on the right. Anonymous totals only. */
export function ServiceExplorer() {
  const { data } = useOverview();
  const [svcId, setSvcId] = useState<string | null>(null);
  const reduce = useReducedMotion();
  if (!data) {
    return (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="h-72 animate-pulse rounded-3xl bg-muted" />
        <div className="h-72 animate-pulse rounded-3xl bg-muted" />
      </div>
    );
  }
  const active = data.services.find((s) => s.id === svcId) ?? data.services[0];
  const rows = data.rows
    .filter((r) => r.serviceId === active.id)
    .map((r) => ({ ...r, centre: data.centres.find((c) => c.id === r.centreId)! }));
  const open = rows.filter((r) => r.prediction.available);
  const best = open.length ? open.reduce((a, b) => (a.prediction.minutes! <= b.prediction.minutes! ? a : b)) : null;
  const max = Math.max(15, ...open.map((r) => r.prediction.minutes!));
  const ActiveIcon = ICON[active.key] ?? Building2;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      {/* service list */}
      <div role="tablist" aria-label="Service" className="flex flex-col gap-2">
        {data.services.map((s) => {
          const Icon = ICON[s.key] ?? Building2;
          const on = s.id === active.id;
          return (
            <button
              key={s.id}
              role="tab"
              aria-selected={on}
              onClick={() => setSvcId(s.id)}
              className={`press group flex items-center gap-4 rounded-2xl border px-5 py-4 text-left transition-colors duration-300 ${on ? "border-cocoa bg-cocoa text-paper" : "border-border bg-card hover:border-clay"}`}
            >
              <span className={`grid size-11 shrink-0 place-items-center rounded-xl transition-colors ${on ? "bg-paper/10 text-paper" : "bg-blush text-cocoa"}`}>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-lg font-semibold">{s.name}</span>
                <span className={`block truncate text-sm ${on ? "text-rose" : "text-muted-foreground"}`}>{s.description}</span>
              </span>
              <ArrowRight className={`size-4 shrink-0 transition-transform duration-300 ${on ? "translate-x-0 opacity-100" : "-translate-x-1 opacity-0 group-hover:translate-x-0 group-hover:opacity-60"}`} />
            </button>
          );
        })}
      </div>

      {/* centre comparison */}
      <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 sm:p-8">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={active.id}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="flex items-center gap-3">
              <ActiveIcon className="size-5 text-umber" />
              <h3 className="font-display text-2xl font-semibold text-ink">{active.name}</h3>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">Predicted wait if you join now, by centre</p>

            <div className="mt-7 space-y-6">
              {rows.map((r, i) => {
                const c = crowd(r.waiting, r.openCounters);
                const isBest = best?.centreId === r.centreId && open.length > 1;
                const pct = r.prediction.available ? Math.max(6, (r.prediction.minutes! / max) * 100) : 0;
                return (
                  <div key={r.centreId}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <span className="flex items-center gap-2 font-medium text-ink">
                        {r.centre.name}
                        {isBest && <span className="rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">Quickest now</span>}
                      </span>
                      <span className="tabular text-2xl font-semibold text-ink">{waitText(r.prediction)}</span>
                    </div>
                    <div className="mt-2 h-3 overflow-hidden rounded-full bg-muted">
                      <motion.div
                        className={`h-full rounded-full ${isBest ? "bg-cocoa" : "bg-clay"}`}
                        initial={reduce ? false : { width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.9, delay: reduce ? 0 : 0.1 + i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                      />
                    </div>
                    <p className="mt-2 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                      <span><span className="tabular font-medium text-ink">{r.waiting}</span> waiting</span>
                      <span><span className="tabular font-medium text-ink">{r.openCounters}</span> counter{r.openCounters === 1 ? "" : "s"} open</span>
                      <span className={`rounded-full px-2 text-[11px] font-medium leading-5 ${c.tone}`}>{c.label}</span>
                    </p>
                  </div>
                );
              })}
            </div>

            <a
              href="/citizen"
              className="press group mt-8 inline-flex h-11 items-center gap-2 rounded-lg bg-cocoa px-5 text-sm font-medium text-paper transition-colors hover:bg-cocoa/90"
            >
              {best ? `Get a token at ${best.centre.name.split(" ")[0]}` : "Get a token"}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </a>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function CountUp({ to, decimals = 0 }: { to: number; decimals?: number }) {
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce ? to : 0);
  useEffect(() => {
    if (reduce) return setV(to);
    const c = animate(0, to, { duration: 1.2, ease: [0.2, 0.8, 0.2, 1], onUpdate: setV });
    return () => c.stop();
  }, [to, reduce]);
  return <>{v.toFixed(decimals)}</>;
}

/** Live figures as one ruled row, not a grid of stat cards. */
export function LiveStats() {
  const { data } = useOverview();
  const waiting = data?.rows.reduce((n, r) => n + r.waiting, 0) ?? 0;
  const counters = data?.rows.reduce((n, r) => Math.max(n, r.openCounters), 0) ?? 0;
  const servedToday = data?.servedToday ?? 0;
  const open = data?.rows.filter((r) => r.prediction.available) ?? [];
  const best = open.length ? open.reduce((a, b) => (a.prediction.minutes! <= b.prediction.minutes! ? a : b)) : null;
  const bestLabel = best
    ? `${data!.services.find((s) => s.id === best.serviceId)?.name.split(" ")[0]} · ${data!.centres.find((c) => c.id === best.centreId)?.name.split(" ")[0]}`
    : "no counters open";
  const items = [
    { k: "Waiting now", v: <CountUp to={waiting} />, note: "across both centres" },
    { k: "Open counters", v: <CountUp to={counters} />, note: "busiest service" },
    { k: "Served today", v: <CountUp to={servedToday} />, note: "citizens helped" },
    { k: "Shortest wait", v: best ? <>~<CountUp to={Math.max(1, Math.round(best.prediction.minutes!))} /> min</> : "—", note: bestLabel },
  ];
  return (
    <dl className="grid grid-cols-2 border-y border-border lg:grid-cols-4">
      {items.map((i, idx) => (
        <div key={i.k} className={`px-1 py-6 sm:px-6 ${idx % 2 ? "border-l border-border" : ""} ${idx > 1 ? "border-t border-border lg:border-t-0" : ""} ${idx === 2 ? "lg:border-l" : ""}`}>
          <dt className="text-sm text-muted-foreground">{i.k}</dt>
          <dd className="tabular mt-1 font-display text-3xl font-semibold text-ink">{i.v}</dd>
          <dd className="text-xs text-muted-foreground">{i.note}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One hard, live fact for the hero. */
export function HeroFact() {
  const { data } = useOverview();
  if (!data) return <p className="mt-8 h-5 w-72 animate-pulse rounded bg-muted" />;
  const waiting = data.rows.reduce((n, r) => n + r.waiting, 0);
  return (
    <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-success/60 motion-reduce:hidden" />
        <span className="relative inline-flex size-2 rounded-full bg-success" />
      </span>
      <span>
        <span className="tabular font-semibold text-ink">{waiting}</span> {waiting === 1 ? "person" : "people"} waiting across{" "}
        <span className="tabular font-semibold text-ink">{data.centres.length}</span> centres right now
      </span>
    </p>
  );
}

/** Live board with a sample phone ticket overlapping its corner. */
export function HeroVisual() {
  const reduce = useReducedMotion();
  return (
    <div className="relative lg:pl-6">
      <LiveQueueVisual />
      <motion.div
        aria-hidden
        className="absolute -bottom-20 -left-2 hidden w-60 rounded-2xl border border-border bg-card p-4 shadow-[0_24px_50px_-24px_rgb(82_62_59/0.55)] sm:block lg:-left-10"
        animate={reduce ? undefined : { y: [0, -6, 0] }}
        transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-muted-foreground">Your token</span>
          <span className="flex items-center gap-1 text-[11px] text-success">
            <span className="size-1.5 rounded-full bg-success" /> Waiting
          </span>
        </div>
        <p className="tabular mt-1 font-display text-4xl font-semibold tracking-tight text-cocoa">U-017</p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-clay to-cocoa" />
        </div>
        <p className="mt-2 flex justify-between text-xs text-muted-foreground">
          <span><span className="tabular font-semibold text-ink">2</span> ahead</span>
          <span className="tabular font-semibold text-ink">~6 min</span>
        </p>
      </motion.div>
    </div>
  );
}
