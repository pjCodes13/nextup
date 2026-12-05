"use client";
import { AnimatePresence, motion } from "framer-motion";
import { BellRing, EyeOff, Minus, Plus } from "lucide-react";
import { EASE_OUT, useLoop } from "./motion";

/* Each tile shows a working fragment of NextUp, not an icon. Loops cycle in ~3 s and restart on hover. */

function Tile({ className = "", title, body, children, onHover, dark = false }: {
  className?: string; title: string; body: string; children: React.ReactNode; onHover?: () => void; dark?: boolean;
}) {
  return (
    <article
      onMouseEnter={onHover}
      className={`lift group flex flex-col overflow-hidden rounded-[1.75rem] border ${dark ? "border-cocoa bg-cocoa text-paper" : "border-border bg-card"} ${className}`}
    >
      <div className={`relative flex-1 overflow-hidden ${dark ? "" : "bg-[linear-gradient(180deg,#F7EFED,transparent)]"}`}>{children}</div>
      <div className="px-7 pt-5 pb-7">
        <h3 className={`font-display text-xl font-semibold ${dark ? "text-paper" : "text-ink"}`}>{title}</h3>
        <p className={`mt-1.5 max-w-md text-sm leading-6 ${dark ? "text-rose" : "text-muted-foreground"}`}>{body}</p>
      </div>
    </article>
  );
}

/* A — a token counting down to "your turn" */
function TokenTile() {
  const { step, restart } = useLoop(5, 1400, 4);
  const ahead = [4, 3, 2, 1, 0][step];
  const wait = [14, 11, 7, 4, 0][step];
  const pct = [12, 32, 54, 76, 100][step];
  return (
    <Tile
      className="lg:col-span-4 lg:row-span-2"
      title="Know your wait before you leave"
      body="Your token updates the moment the queue moves: people ahead, the counter, and a wait estimate that recalculates as counters open and close."
      onHover={restart}
    >
      <div className="flex h-full min-h-72 items-center justify-center p-8">
        <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-[0_24px_50px_-30px_rgb(82_62_59/0.45)]">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Utility Services · Lakeside</p>
              <p className="tabular mt-1 font-display text-6xl font-semibold tracking-tight text-cocoa">U-017</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Estimated wait</p>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.p
                  key={wait}
                  initial={{ y: 14, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -14, opacity: 0 }}
                  transition={{ duration: 0.4, ease: EASE_OUT }}
                  className="tabular text-3xl font-semibold text-ink"
                >
                  {wait === 0 ? "Now" : `~${wait} min`}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
          <div className="mt-6 h-2 overflow-hidden rounded-full bg-muted">
            <motion.div className="h-full rounded-full bg-gradient-to-r from-clay to-cocoa" animate={{ width: `${pct}%` }} transition={{ duration: 0.7, ease: EASE_OUT }} />
          </div>
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              Ahead of you <span className="tabular font-semibold text-ink">{ahead}</span>
            </span>
            <span className="text-muted-foreground">
              Counter <span className="tabular font-semibold text-ink">{ahead === 0 ? 3 : "—"}</span>
            </span>
          </div>
          <AnimatePresence>
            {ahead === 0 && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
                className="mt-5 flex items-center gap-2 rounded-xl bg-success/10 px-4 py-3 text-sm font-medium text-success"
              >
                <BellRing className="size-4" /> It&apos;s your turn. Go to counter 3.
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Tile>
  );
}

/* B — slot picker, quietest time highlighted */
function SlotsTile() {
  const { step, restart } = useLoop(3, 1100, 2);
  const slots = [
    { t: "1:00", w: 23, q: true },
    { t: "1:30", w: 42 },
    { t: "2:00", w: 48 },
    { t: "2:30", w: 65 },
    { t: "3:00", w: 85 },
    { t: "4:30", w: 41, q: true },
  ];
  return (
    <Tile className="lg:col-span-2" title="Quieter times, marked first" body="When you book, the least crowded slots of the day are tagged so you can skip the rush." onHover={restart}>
      <div className="grid grid-cols-3 gap-2 p-6">
        {slots.map((s, i) => {
          const on = s.q && (i === 0 ? step >= 1 : step >= 2);
          return (
            <div key={s.t} className={`relative rounded-xl border px-2.5 py-2 transition-colors duration-500 ${on ? "border-umber bg-blush" : "border-border bg-card"}`}>
              <AnimatePresence>
                {on && (
                  <motion.span
                    initial={{ opacity: 0, y: 4, scale: 0.8 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.35, ease: EASE_OUT }}
                    className="absolute -top-2 right-1.5 rounded-full bg-umber px-1.5 text-[9px] font-semibold leading-4 text-paper"
                  >
                    Quietest
                  </motion.span>
                )}
              </AnimatePresence>
              <p className="tabular text-sm font-semibold text-ink">{s.t}</p>
              <p className="tabular text-[11px] text-muted-foreground">~{s.w} min</p>
            </div>
          );
        })}
      </div>
    </Tile>
  );
}

/* C — alerts stacking in */
function AlertTile() {
  const { step, restart } = useLoop(4, 1000, 3);
  const alerts = [
    { k: "a", text: "2 people ahead of you", tone: "bg-card text-ink" },
    { k: "b", text: "You're next. Stay close.", tone: "bg-blush text-cocoa" },
    { k: "c", text: "Your turn. Counter 3.", tone: "bg-success/10 text-success" },
  ].slice(0, step);
  return (
    <Tile className="lg:col-span-2" title="Told when it's your turn" body="Alerts appear on your token screen as you move up, so you can wait wherever you like." onHover={restart}>
      <div className="flex min-h-44 flex-col-reverse gap-2 p-6">
        <AnimatePresence initial={false}>
          {alerts.map((a) => (
            <motion.div
              key={a.k}
              layout
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className={`flex items-center gap-2 rounded-xl border border-border px-3.5 py-2.5 text-sm font-medium shadow-[0_8px_20px_-14px_rgb(82_62_59/0.5)] ${a.tone}`}
            >
              <BellRing className="size-3.5 shrink-0" /> {a.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Tile>
  );
}

/* D — what-if: add a counter, watch the wait drop */
function WhatIfTile() {
  const { step, restart } = useLoop(2, 1800, 1);
  const counters = step ? 3 : 2;
  const wait = step ? 54 : 86;
  return (
    <Tile className="lg:col-span-3" title="Try a change before making it" body="Managers test more counters or faster service and see the predicted wait before anything changes on the floor." onHover={restart}>
      <div className="space-y-4 p-6">
        <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
          <span className="text-sm text-muted-foreground">Open counters</span>
          <span className="flex items-center gap-3">
            <Minus className="size-4 text-muted-foreground" />
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={counters} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: 0.35, ease: EASE_OUT }} className="tabular w-4 text-center text-lg font-semibold text-ink">
                {counters}
              </motion.span>
            </AnimatePresence>
            <Plus className={`size-4 transition-colors ${step ? "text-cocoa" : "text-muted-foreground"}`} />
          </span>
        </div>
        <div className="space-y-2">
          {[{ l: "Now", w: 86, c: "bg-rose" }, { l: "With change", w: wait, c: "bg-cocoa" }].map((b) => (
            <div key={b.l} className="flex items-center gap-3 text-xs">
              <span className="w-20 shrink-0 text-muted-foreground">{b.l}</span>
              <div className="h-6 flex-1 rounded-md bg-muted">
                <motion.div className={`h-full rounded-md ${b.c}`} animate={{ width: `${(b.w / 90) * 100}%` }} transition={{ duration: 0.8, ease: EASE_OUT }} />
              </div>
              <span className="tabular w-14 text-right font-semibold text-ink">{b.w} min</span>
            </div>
          ))}
        </div>
      </div>
    </Tile>
  );
}

/* E — privacy: what staff see vs what they don't */
function PrivacyTile() {
  const { step, restart } = useLoop(2, 1600, 1);
  return (
    <Tile className="lg:col-span-3" title="Staff see tokens, not people" body="Counter staff work from token numbers. Names, phones and emails stay with you and authorised administrators, enforced in the database." onHover={restart}>
      <div className="space-y-2 p-6">
        {[["D-005", "Document"], ["U-017", "Utility"], ["M-007", "Municipal"]].map(([t, s], i) => (
          <div key={t} className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-2.5 text-sm">
            <span className="tabular font-semibold text-ink">{t}</span>
            <span className="text-muted-foreground">{s}</span>
            <span className="relative w-28 text-right">
              <motion.span
                className="absolute inset-y-0 right-0 flex items-center gap-1 text-muted-foreground"
                animate={{ opacity: step ? 1 : 0, filter: step ? "blur(0px)" : "blur(4px)" }}
                transition={{ duration: 0.5, delay: i * 0.08, ease: EASE_OUT }}
              >
                <EyeOff className="size-3.5" /> hidden
              </motion.span>
              <motion.span
                className="text-ink"
                animate={{ opacity: step ? 0 : 1, filter: step ? "blur(4px)" : "blur(0px)" }}
                transition={{ duration: 0.5, delay: i * 0.08, ease: EASE_OUT }}
              >
                {["A. Verma", "R. Kulkarni", "M. Nair"][i]}
              </motion.span>
            </span>
          </div>
        ))}
      </div>
    </Tile>
  );
}

/* F — the hall display, a token sliding into Now serving */
function DisplayTile() {
  const { step, restart } = useLoop(3, 1500, 1);
  const queue = ["D-005", "U-017", "D-006", "U-018", "M-008"];
  const serving = queue[step];
  const next = queue.slice(step + 1, step + 4);
  return (
    <Tile dark className="lg:col-span-6" title="A board the whole hall can read" body="Staff put the queue on any screen in the waiting hall. It updates live, shows token numbers only, and needs a staff sign-in to open." onHover={restart}>
      <div className="grid gap-6 p-7 md:grid-cols-[1fr_2fr]">
        <ol className="divide-y divide-white/10 border-y border-white/10">
          <AnimatePresence initial={false} mode="popLayout">
            {next.map((t) => (
              <motion.li key={t} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 30 }} transition={{ duration: 0.5, ease: EASE_OUT }} className="tabular py-2.5 font-display text-2xl font-semibold">
                {t}
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
        <div className="flex items-center justify-between rounded-3xl border border-white/15 bg-white/[0.06] px-8 py-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.p
              key={serving}
              initial={{ opacity: 0, x: 50, filter: "blur(10px)" }}
              animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, x: -40, filter: "blur(6px)" }}
              transition={{ duration: 0.7, ease: EASE_OUT }}
              className="tabular font-display text-[clamp(3rem,7vw,5.5rem)] font-semibold leading-none"
            >
              {serving}
            </motion.p>
          </AnimatePresence>
          <div className="text-right">
            <p className="text-sm text-rose">Counter</p>
            <p className="tabular font-display text-[clamp(3rem,7vw,5.5rem)] font-semibold leading-none">{[1, 3, 1][step]}</p>
          </div>
        </div>
      </div>
    </Tile>
  );
}

export function FeatureBento() {
  return (
    <div className="grid gap-4 lg:grid-cols-6">
      <TokenTile />
      <SlotsTile />
      <AlertTile />
      <WhatIfTile />
      <PrivacyTile />
      <DisplayTile />
    </div>
  );
}

