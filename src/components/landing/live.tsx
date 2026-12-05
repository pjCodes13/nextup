"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, animate, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Building2, FileText, Landmark, Zap } from "lucide-react";
import { useLive } from "@/components/live";

type Pred = { available: boolean; minutes?: number; low?: number; high?: number };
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

const waitText = (p?: Pred) => (!p ? "—" : !p.available ? "Unavailable" : (p.high ?? 0) <= 1 ? "< 1 min" : p.low !== undefined ? `${p.low}–${p.high} min` : `~${Math.round(p.minutes!)} min`);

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

/** Interactive service cards with anonymous crowd indicators per centre. */
export function ServiceExplorer() {
  const { data } = useOverview();
  const [svcId, setSvcId] = useState<string | null>(null);
  const services = data?.services ?? [];
  const active = svcId ?? services[0]?.id;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {services.map((s) => {
        const Icon = ICON[s.key] ?? Building2;
        const on = s.id === active;
        const rows = data!.rows.filter((r) => r.serviceId === s.id);
        return (
          <motion.button key={s.id} onClick={() => setSvcId(s.id)} aria-pressed={on} initial={{ opacity: 0, x: 60 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.8, delay: data!.services.indexOf(s) * 0.12, ease: [0.16, 1, 0.3, 1] }}
            className={`lift press group flex flex-col rounded-3xl border p-6 text-left transition-colors ${on ? "border-cocoa bg-cocoa text-paper" : "border-border bg-card"}`}>
            <span className={`grid size-11 place-items-center rounded-2xl ${on ? "bg-paper/10" : "bg-blush text-cocoa"}`}><Icon className="size-5" /></span>
            <span className="mt-6 font-display text-2xl font-semibold">{s.name}</span>
            <span className={`mt-2 text-sm ${on ? "text-rose" : "text-muted-foreground"}`}>{s.description}</span>
            <span className="mt-6 space-y-2">
              {rows.map((r) => {
                const c = crowd(r.waiting, r.openCounters);
                const centre = data!.centres.find((x) => x.id === r.centreId)!;
                return (
                  <motion.span key={r.centreId + String(on)} initial={on ? { opacity: 0, x: -16 } : false} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.45, delay: on ? rows.indexOf(r) * 0.08 : 0, ease: [0.16, 1, 0.3, 1] }} className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm ${on ? "bg-paper/10" : "bg-muted/70"}`}>
                    <span>{centre.name.split(" ")[0]}</span>
                    <span className="flex items-center gap-2">
                      <motion.span key={waitText(r.prediction)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="tabular font-semibold">{waitText(r.prediction)}</motion.span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${on ? "bg-paper/15 text-paper" : c.tone}`}>{c.label}</span>
                    </span>
                  </motion.span>
                );
              })}
            </span>
          </motion.button>
        );
      })}
      {!data && Array.from({ length: 3 }, (_, i) => <div key={i} className="h-80 animate-pulse rounded-3xl bg-muted" />)}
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

/** Hero visual: the live board. */
export function HeroVisual() {
  return <LiveQueueVisual />;
}
