"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { Eye, EyeOff, Megaphone, Minus, Plus, RotateCcw } from "lucide-react";
import demo from "@/lib/ml/demo.json";
import { useLive } from "@/components/live";

const SPRING = { type: "spring", bounce: 0.12, duration: 0.5 } as const;

function Tile({ title, className = "", dark = false, children }: { title: string; className?: string; dark?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  return (
    <article
      ref={ref}
      onPointerMove={(e) => {
        const r = ref.current!.getBoundingClientRect();
        ref.current!.style.setProperty("--x", `${e.clientX - r.left}px`);
        ref.current!.style.setProperty("--y", `${e.clientY - r.top}px`);
      }}
      className={`tile relative flex flex-col overflow-hidden rounded-[1.75rem] border p-6 sm:p-7 ${dark ? "border-cocoa bg-cocoa text-paper" : "border-border bg-card text-ink"} ${className}`}
    >
      <h3 className="relative font-display text-xl font-semibold sm:text-2xl">{title}</h3>
      {children}
    </article>
  );
}

/** A value that rolls to its next state. */
function Roll({ k, children, className = "" }: { k: string | number; children: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <span className={`relative inline-flex overflow-hidden pb-[0.12em] align-bottom ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={k} className="block whitespace-nowrap" initial={reduce ? { opacity: 0 } : { y: "100%" }} animate={{ y: 0, opacity: 1 }} exit={reduce ? { opacity: 0 } : { y: "-110%" }} transition={SPRING}>{children}</motion.span>
      </AnimatePresence>
    </span>
  );
}

/* ── live waits, real data ── */
type Pred = { available: boolean; minutes?: number; low?: number; high?: number };
type Overview = {
  centres: { id: string; name: string }[];
  services: { id: string; name: string }[];
  rows: { centreId: string; serviceId: string; waiting: number; openCounters: number; prediction: Pred }[];
};
const waitText = (p: Pred) => (!p.available ? "Closed" : (p.high ?? 0) <= 1 ? "No wait" : `${p.low}–${p.high} min`);

function LiveTile() {
  const { data, error } = useLive<Overview>("/api/public/overview", { pollMs: 15_000 });
  const [picked, setPicked] = useState<string | null>(null);
  const svc = picked ?? data?.services[0]?.id;
  const rows = data?.rows.filter((r) => r.serviceId === svc) ?? [];
  const most = Math.max(1, ...rows.map((r) => r.waiting));
  return (
    <Tile title="How long is the wait right now?" className="lg:col-span-4 lg:row-span-2">
      <div role="group" aria-label="Service" className="relative mt-5 flex flex-wrap gap-1.5">
        {(data?.services ?? []).map((s) => {
          const on = s.id === svc;
          return (
            <button key={s.id} aria-pressed={on} onClick={() => setPicked(s.id)} className={`press relative h-11 rounded-full px-4 text-sm font-medium ${on ? "text-paper" : "text-muted-foreground hover:text-ink"}`}>
              {on && <motion.span layoutId="live-svc" transition={SPRING} className="absolute inset-0 rounded-full bg-cocoa" />}
              <span className="relative">{s.name}</span>
            </button>
          );
        })}
      </div>
      <div className="relative mt-6 grid flex-1 gap-3 sm:grid-cols-2">
        {!data && !error && [0, 1].map((i) => <div key={i} className="min-h-56 animate-pulse rounded-2xl bg-muted" />)}
        {!data && error && <p className="text-muted-foreground sm:col-span-2">Live waits aren’t loading right now. Please try again in a minute.</p>}
        {rows.map((r) => (
          <div key={r.centreId} className="relative flex min-h-56 flex-col justify-between overflow-hidden rounded-2xl bg-muted p-5">
            <motion.div aria-hidden className="absolute inset-x-0 bottom-0 origin-bottom bg-blush" style={{ height: "100%" }} initial={false} animate={{ scaleY: r.waiting ? 0.18 + 0.62 * (r.waiting / most) : 0 }} transition={SPRING} />
            <p className="relative font-medium">{data!.centres.find((c) => c.id === r.centreId)?.name}</p>
            <div className="relative">
              <p className="tabular font-display text-[clamp(2.5rem,4.4vw,3.75rem)] leading-none font-semibold"><Roll k={`${svc}-${waitText(r.prediction)}`}>{waitText(r.prediction)}</Roll></p>
              <p className="mt-2 text-sm text-ink/70">{r.waiting === 0 ? "Nobody waiting" : `${r.waiting} waiting`} · {r.openCounters} {r.openCounters === 1 ? "counter" : "counters"} open</p>
            </div>
          </div>
        ))}
      </div>
    </Tile>
  );
}

/* ── open a counter, watch the wait drop ── */
function CounterTile() {
  const [n, setN] = useState(1);
  const wait = demo.waits[n - 1][8];
  const most = demo.waits[0][8];
  const b = "press grid size-11 place-items-center rounded-full border border-border bg-card hover:bg-muted disabled:opacity-35";
  return (
    <Tile title="Open another counter" className="lg:col-span-2">
      <div className="mt-4 flex items-end justify-between">
        <p className="tabular font-display text-6xl leading-none font-semibold"><Roll k={wait}>{wait}</Roll><span className="ml-2 font-sans text-base font-normal text-muted-foreground">min wait</span></p>
      </div>
      <div aria-hidden className="mt-4 h-2.5 overflow-hidden rounded-full bg-muted">
        <motion.div className="h-full origin-left rounded-full bg-gradient-to-r from-clay to-cocoa" initial={false} animate={{ scaleX: wait / most }} transition={SPRING} />
      </div>
      <div className="mt-auto flex items-center justify-between pt-5" role="group" aria-label="Open counters">
        <span className="text-sm text-muted-foreground">8 people, <span className="tabular font-semibold text-ink" aria-live="polite">{n}</span> {n === 1 ? "counter" : "counters"}</span>
        <span className="flex gap-2">
          <button className={b} disabled={n <= 1} onClick={() => setN(n - 1)} aria-label="Close a counter"><Minus className="size-4" /></button>
          <button className={b} disabled={n >= 4} onClick={() => setN(n + 1)} aria-label="Open a counter"><Plus className="size-4" /></button>
        </span>
      </div>
    </Tile>
  );
}

/* ── pull the ticket down: it comes free, turns green and is yours ── */
function PullTile() {
  const reduce = useReducedMotion();
  const y = useMotionValue(0);
  const tilt = useTransform(y, [0, 90], [0, 5]);
  const [mine, setMine] = useState(false);
  const busy = useRef(false);
  const settle = (to: number) => animate(y, to, reduce ? { duration: 0 } : { type: "spring", bounce: 0.18, duration: 0.85 });
  const free = () => { setMine(true); settle(34); };
  const tap = async () => {
    if (busy.current || mine) return;
    busy.current = true;
    if (!reduce) await animate(y, 48, { duration: 0.42, ease: [0.77, 0, 0.175, 1] }); // a tap pulls it for you
    free();
    busy.current = false;
  };
  return (
    <Tile title="Pull a token" dark className="min-h-[21rem] lg:col-span-2">
      <div className="absolute inset-x-0 top-20 flex justify-center">
        <div aria-hidden className="absolute top-0 z-10 h-4 w-52 rounded-full bg-ink shadow-[0_6px_14px_-4px_rgb(0_0_0/0.6)]" />
        {/* the next ticket shows in the slot once yours is out */}
        <div aria-hidden className="absolute top-2 h-8 w-44 overflow-hidden">
          <motion.div initial={false} animate={{ y: mine ? 0 : -32 }} transition={{ ...SPRING, delay: mine ? 0.25 : 0 }} className="h-6 rounded-b-md bg-rose" />
        </div>
        <motion.button
          style={{ y, rotate: tilt }}
          initial={false}
          animate={{ backgroundColor: mine ? "#2F6B4A" : "#FBF7F6", color: mine ? "#FFFFFF" : "#2A1F1D" }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          drag={mine ? false : "y"}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.6 }}
          dragTransition={{ bounceStiffness: 220, bounceDamping: 26 }}
          onDragEnd={(_, i) => { if (i.offset.y > 70 || i.velocity.y > 500) free(); }}
          onTap={() => void tap()}
          disabled={mine}
          aria-label={mine ? "Token U-017 is yours" : "Pull to get a token"}
          className="relative mt-2 w-44 touch-none cursor-grab rounded-b-xl px-4 pt-7 pb-4 select-none active:cursor-grabbing disabled:cursor-default"
        >
          <span className="tabular block font-display text-5xl leading-none font-semibold">U-017</span>
          <span className="mt-3 block border-t-2 border-dashed border-current/35 pt-3 text-sm"><Roll k={String(mine)}>{mine ? "This one’s yours" : "Pull down"}</Roll></span>
        </motion.button>
      </div>
      <AnimatePresence>
        {mine && (
          <motion.div initial={{ opacity: 0, y: reduce ? 0 : 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.35, delay: 0.35, ease: [0.23, 1, 0.32, 1] }} className="absolute inset-x-6 bottom-5 flex items-center justify-center gap-2">
            <Link href="/citizen" className="press inline-flex h-11 items-center rounded-xl bg-paper px-4 text-sm font-medium text-ink hover:bg-blush">Get a real one</Link>
            <button onClick={() => { setMine(false); settle(0); }} className="press h-11 rounded-xl px-3 text-sm text-rose hover:text-paper">Put it back</button>
          </motion.div>
        )}
      </AnimatePresence>
    </Tile>
  );
}

/* ── one tap moves both screens ── */
const LINE = ["U-014", "U-015", "U-016", "U-017"];
function CallTile() {
  const [at, setAt] = useState(0);
  const ahead = 3 - at;
  return (
    <Tile title="One tap moves every screen" className="lg:col-span-4">
      <div className="mt-5 grid flex-1 gap-3 sm:grid-cols-[1.5fr_1fr]">
        <div className="flex min-h-44 flex-col justify-between rounded-2xl bg-ink p-5 text-paper">
          <p className="text-sm text-rose">Hall board</p>
          <p className="tabular flex items-end justify-between font-display text-[clamp(3rem,6vw,5rem)] leading-none font-semibold"><Roll k={at}>{LINE[at]}</Roll><span className="text-clay"><span className="sr-only">Counter </span>3</span></p>
        </div>
        <div className={`flex min-h-44 flex-col justify-between rounded-2xl p-5 transition-colors duration-500 ${ahead ? "bg-blush" : "bg-success text-white"}`}>
          <p className={`text-sm ${ahead ? "text-cocoa" : "text-white/85"}`}>Your phone, U-017</p>
          <p className="font-display text-3xl leading-tight font-semibold" aria-live="polite">{ahead === 0 ? "Go to counter 3" : ahead === 1 ? "You’re next" : `${ahead} ahead of you`}</p>
        </div>
      </div>
      <button onClick={() => setAt(ahead ? at + 1 : 0)} className="press mt-4 inline-flex h-12 items-center justify-center gap-2 self-start rounded-xl bg-cocoa px-5 font-medium text-paper hover:bg-ink">
        {ahead ? <><Megaphone className="size-4" /> Call next</> : <><RotateCcw className="size-4" /> Start again</>}
      </button>
    </Tile>
  );
}

/* ── what staff can see ── */
function PrivacyTile() {
  const [staff, setStaff] = useState(true);
  return (
    <Tile title="Staff see tokens, not people" className="lg:col-span-2">
      <ul className="mt-5 divide-y divide-border">
        {[["D-005", "A. Verma"], ["U-017", "R. Kulkarni"], ["M-007", "M. Nair"]].map(([t, name], i) => (
          <li key={t} className="flex items-center justify-between py-3">
            <span className="tabular font-semibold">{t}</span>
            <motion.span aria-hidden={staff} initial={false} animate={{ filter: staff ? "blur(7px)" : "blur(0px)", opacity: staff ? 0.55 : 1 }} transition={{ duration: 0.35, delay: i * 0.05 }} className="select-none">{name}</motion.span>
          </li>
        ))}
      </ul>
      <button onClick={() => setStaff(!staff)} aria-pressed={!staff} className="press mt-auto inline-flex h-11 items-center gap-2 self-start rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted">
        {staff ? <><Eye className="size-4" /> View as administrator</> : <><EyeOff className="size-4" /> View as staff</>}
      </button>
    </Tile>
  );
}

export function Bento() {
  return (
    <div className="grid gap-4 lg:auto-rows-[minmax(17rem,auto)] lg:grid-cols-6">
      <LiveTile />
      <CounterTile />
      <PullTile />
      <CallTile />
      <PrivacyTile />
    </div>
  );
}
