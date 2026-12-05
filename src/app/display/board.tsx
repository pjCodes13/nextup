"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Maximize } from "lucide-react";
import { LogoMark } from "@/components/brand";
import { useLive } from "@/components/live";
import { brand } from "@/lib/brand";

type Feed = {
  centre: { name: string };
  serving: { token: string; counter: number | null; service: string }[];
  upcoming: { token: string; service: string; wait: number | null }[];
  services: { name: string; waiting: number; openCounters: number; wait: number | null }[];
  openCounters: number[];
};

// "liquid glass": translucent fill, heavy blur, hairline border, inner top highlight
const glass =
  "border border-white/15 bg-white/[0.06] backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_24px_60px_-28px_rgba(0,0,0,0.7)]";
const spring = { type: "spring", stiffness: 260, damping: 30 } as const;

export default function DisplayBoard({ centreId }: { centreId: string }) {
  const { data, error, channel } = useLive<Feed>(`/api/display?centreId=${centreId}`, { pollMs: 10_000 });
  const reduce = useReducedMotion();
  const [clock, setClock] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const prev = useRef<string[]>([]);

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }));
    tick();
    const i = setInterval(tick, 10_000);
    return () => clearInterval(i);
  }, []);

  // glow a newly called token for a few seconds
  useEffect(() => {
    if (!data) return;
    const now = data.serving.map((s) => s.token);
    const fresh = now.find((t) => !prev.current.includes(t));
    if (fresh && prev.current.length) {
      setFlash(fresh);
      setTimeout(() => setFlash(null), 6000);
    }
    prev.current = now;
  }, [data]);

  const slideIn = (dx: number) =>
    reduce
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
      : { initial: { opacity: 0, x: dx }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -dx } };

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#1a1312] text-paper">
      {/* soft colour fields behind the glass */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 -left-32 size-[38rem] rounded-full bg-[#916B66]/35 blur-[120px]" />
        <div className="absolute top-1/3 -right-40 size-[42rem] rounded-full bg-[#C39E99]/25 blur-[140px]" />
        <div className="absolute -bottom-48 left-1/3 size-[34rem] rounded-full bg-[#523E3B]/60 blur-[120px]" />
      </div>

      <div className="relative flex min-h-dvh flex-col p-6 lg:p-10">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <LogoMark className="size-10" />
            <div>
              <p className="font-display text-2xl font-semibold lg:text-3xl">{data?.centre.name ?? brand.name}</p>
              <p className="text-sm text-rose">{brand.tagline}</p>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <span className={`flex items-center gap-2 text-sm ${channel === "realtime" ? "text-[#8fd1a8]" : "text-rose"}`}>
              <span className="size-2 animate-pulse-soft rounded-full bg-current" /> {channel === "realtime" ? "Live" : "Syncing"}
            </span>
            <span className="tabular font-display text-4xl lg:text-5xl">{clock}</span>
            <button
              onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
              className={`rounded-xl p-3 transition hover:bg-white/10 ${glass}`}
              aria-label="Toggle full screen"
            >
              <Maximize className="size-5" />
            </button>
          </div>
        </header>

        {error && !data && <p className="mt-20 text-center text-2xl text-rose">Display offline: {error}</p>}

        {data && (
          <main className="mt-10 grid flex-1 gap-8 lg:grid-cols-2 lg:gap-12">
            {/* LEFT: up next, compact */}
            <section className="lg:max-w-xl">
              <h2 className="mb-4 font-sans text-sm font-medium uppercase tracking-[0.25em] text-clay">Up next</h2>
              <ol className="space-y-2.5">
                <AnimatePresence initial={false} mode="popLayout">
                  {data.upcoming.slice(0, 5).map((u, i) => (
                    <motion.li
                      key={u.token}
                      layout
                      {...slideIn(-40)}
                      transition={spring}
                      className={`flex items-center justify-between rounded-2xl px-5 py-3 ${glass}`}
                    >
                      <span className="tabular font-display text-3xl font-semibold">{u.token}</span>
                      <span className="text-right leading-tight">
                        <span className="block text-sm text-rose">{u.service}</span>
                        <span className="tabular text-lg">{i === 0 ? "Next" : u.wait === null ? "—" : `~${Math.round(u.wait)} min`}</span>
                      </span>
                    </motion.li>
                  ))}
                </AnimatePresence>
                {!data.upcoming.length && <li className={`rounded-2xl px-5 py-4 text-lg text-rose ${glass}`}>No one waiting.</li>}
              </ol>
              {data.upcoming.length > 5 && <p className="mt-3 text-sm text-rose">+{data.upcoming.length - 5} more in the queue</p>}
            </section>

            {/* RIGHT: now serving, centred */}
            <section className="flex flex-col justify-center">
              <h2 className="mb-5 font-sans text-sm font-medium uppercase tracking-[0.25em] text-clay">Now serving</h2>
              <div className="space-y-5">
                <AnimatePresence initial={false} mode="popLayout">
                  {data.serving.map((s) => (
                    <motion.div
                      key={s.token}
                      layout
                      {...slideIn(60)}
                      transition={spring}
                      className={`relative flex items-center justify-between overflow-hidden rounded-[2rem] px-10 py-8 ${glass}`}
                    >
                      {/* glow when freshly called */}
                      <motion.div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#C39E99]/45 to-transparent"
                        initial={false}
                        animate={{ opacity: flash === s.token ? 1 : 0 }}
                        transition={{ duration: 0.8 }}
                      />
                      <div className="relative">
                        <p className="tabular font-display text-7xl font-semibold leading-none xl:text-8xl">{s.token}</p>
                        <p className="mt-3 text-lg text-rose">{s.service}</p>
                      </div>
                      <div className="relative text-right">
                        <p className="text-sm uppercase tracking-[0.25em] text-clay">Counter</p>
                        <p className="tabular font-display text-7xl font-semibold leading-none xl:text-8xl">{s.counter}</p>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
                {!data.serving.length && (
                  <p className={`rounded-[2rem] px-10 py-10 text-2xl text-rose ${glass}`}>Counters will call the next token shortly.</p>
                )}
              </div>
            </section>
          </main>
        )}

        {data && (
          <footer className={`mt-8 flex flex-wrap items-center gap-x-8 gap-y-2 rounded-2xl px-6 py-3 text-sm ${glass}`}>
            {data.services.map((s) => (
              <span key={s.name} className="flex items-center gap-2">
                <span className="text-rose">{s.name}</span>
                <span className="tabular">{s.openCounters ? (s.wait === null ? "—" : `~${Math.round(s.wait)} min`) : "Unavailable"}</span>
              </span>
            ))}
            <span className="ml-auto text-xs text-paper/50">Estimated waits may change.</span>
          </footer>
        )}
      </div>
    </div>
  );
}
