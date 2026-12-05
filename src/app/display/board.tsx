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
  upcoming: { token: string; service: string; wait: number | null; range: [number, number] | null }[];
  services: { name: string; waiting: number; openCounters: number; wait: number | null; range: [number, number] | null }[];
  openCounters: number[];
};

const EASE = [0.16, 1, 0.3, 1] as const; // exponential ease-out

export default function DisplayBoard({ centreId }: { centreId: string }) {
  const { data, error, channel } = useLive<Feed>(`/api/display?centreId=${centreId}`, { pollMs: 10_000 });
  const reduce = useReducedMotion();
  const [clock, setClock] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const prev = useRef<string[] | null>(null);

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }));
    tick();
    const i = setInterval(tick, 10_000);
    return () => clearInterval(i);
  }, []);

  // the one authored moment: a token that has just been called
  useEffect(() => {
    if (!data) return;
    const now = data.serving.map((s) => s.token);
    const called = prev.current ? now.find((t) => !prev.current!.includes(t)) : undefined;
    if (called) {
      setFresh(called);
      const t = setTimeout(() => setFresh(null), 8000);
      prev.current = now;
      return () => clearTimeout(t);
    }
    prev.current = now;
  }, [data]);

  // most recent call first; size steps down as more counters are busy
  const serving = data ? [...data.serving].reverse() : [];
  const big = serving.length <= 1 ? "text-[clamp(6rem,13vw,12rem)]" : serving.length === 2 ? "text-[clamp(4.5rem,8.5vw,8rem)]" : "text-[clamp(3.5rem,6vw,6rem)]";

  return (
    <div className="min-h-dvh bg-[#171110] text-paper selection:bg-clay/40 [background-image:radial-gradient(70%_60%_at_85%_0%,rgba(145,107,102,0.32),transparent_70%)]">
      <div className="flex min-h-dvh flex-col px-[4vw] py-[3.5vh]">
        <header className="flex items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <LogoMark className="size-11" />
            <h1 className="font-display text-[clamp(1.5rem,2.4vw,2.5rem)] font-semibold tracking-[-0.02em]">{data?.centre.name ?? brand.name}</h1>
          </div>
          <div className="flex items-center gap-6">
            <span className={`flex items-center gap-2 text-base ${channel === "realtime" ? "text-[#9fd6b2]" : "text-rose"}`}>
              <span className="size-2.5 rounded-full bg-current" />
              {channel === "realtime" ? "Live" : "Reconnecting"}
            </span>
            <span className="tabular font-display text-[clamp(2.25rem,3.6vw,3.5rem)] leading-none">{clock}</span>
            <button
              onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
              className="rounded-xl border border-white/15 p-3 text-rose transition-colors hover:bg-white/10 hover:text-paper focus-visible:outline-2 focus-visible:outline-clay"
              aria-label="Toggle full screen"
            >
              <Maximize className="size-5" />
            </button>
          </div>
        </header>

        {error && !data && <p className="mt-[20vh] text-center text-3xl text-rose">Display offline. Retrying…</p>}

        {data && (
          <main className="my-[3vh] grid flex-1 grid-cols-1 content-center items-center gap-[3vw] lg:grid-cols-[1fr_2fr]">
            {/* Up next — a ruled list, one third */}
            <section aria-labelledby="next-h" className="order-2 lg:order-1">
              <h2 id="next-h" className="font-display text-[clamp(1.25rem,1.8vw,1.75rem)] font-medium text-clay">Up next</h2>
              <ol className="mt-4 border-t border-white/12">
                <AnimatePresence initial={false} mode="popLayout">
                  {data.upcoming.slice(0, 6).map((u, i) => (
                    <motion.li
                      key={u.token}
                      layout={!reduce}
                      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? { opacity: 0 } : { opacity: 0, x: 40 }}
                      transition={{ duration: 0.5, ease: EASE }}
                      className="flex items-baseline justify-between gap-4 border-b border-white/12 py-[1.6vh]"
                    >
                      <span className="tabular font-display text-[clamp(1.75rem,2.6vw,2.6rem)] font-semibold leading-none">{u.token}</span>
                      <span className="min-w-0 truncate text-right text-[clamp(0.95rem,1.1vw,1.15rem)] text-rose">
                        {u.service.split(" ")[0]}
                        <span className="tabular ml-3 text-paper">{i === 0 ? "Next" : u.range ? `${u.range[0]}–${u.range[1]} min` : "—"}</span>
                      </span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
              {!data.upcoming.length && <p className="mt-5 text-xl text-rose">No one waiting.</p>}
              {data.upcoming.length > 6 && <p className="mt-4 text-lg text-rose">and {data.upcoming.length - 6} more</p>}
            </section>

            {/* Now serving — two thirds, the single glass sheet */}
            <section
              aria-labelledby="now-h"
              aria-live="polite"
              className="order-1 rounded-[2.25rem] border border-white/14 bg-white/[0.055] px-[3vw] py-[4vh] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_30px_70px_-30px_rgba(0,0,0,0.8)] backdrop-blur-2xl lg:order-2"
            >
              <h2 id="now-h" className="font-display text-[clamp(1.25rem,1.8vw,1.75rem)] font-medium text-clay">Now serving</h2>
              <div className="mt-[2vh] divide-y divide-white/12">
                <AnimatePresence initial={false} mode="popLayout">
                  {serving.map((s) => (
                    <motion.div
                      key={s.token}
                      layout={!reduce}
                      initial={reduce ? { opacity: 0 } : { opacity: 0, x: 80, filter: "blur(12px)" }}
                      animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                      exit={reduce ? { opacity: 0 } : { opacity: 0, x: -60, filter: "blur(8px)" }}
                      transition={{ duration: 0.8, ease: EASE }}
                      className="flex items-start justify-between gap-8 py-[2.2vh]"
                    >
                      <div className="min-w-0">
                        <p className={`tabular font-display font-semibold leading-[0.9] tracking-[-0.03em] transition-colors duration-700 ${big} ${fresh === s.token ? "text-[#f3dcd7]" : "text-paper"}`}>
                          {s.token}
                        </p>
                        <p className="mt-3 text-[clamp(1.1rem,1.5vw,1.5rem)] text-rose">{s.service}</p>
                      </div>
                      <div className="-mt-[4vh] shrink-0 text-right">
                        <p className="text-[clamp(1rem,1.3vw,1.3rem)] text-rose">Counter</p>
                        <p className={`tabular font-display font-semibold leading-[0.9] ${big}`}>{s.counter}</p>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
                {!serving.length && <p className="py-[4vh] text-[clamp(1.5rem,2.4vw,2.25rem)] text-rose">Counters will call the next token shortly.</p>}
              </div>
            </section>
          </main>
        )}

        {data && (
          <footer className="mt-[4vh] flex flex-wrap items-baseline gap-x-10 gap-y-2 border-t border-white/12 pt-[2vh] text-[clamp(1rem,1.2vw,1.25rem)]">
            {data.services.map((s) => (
              <span key={s.name}>
                <span className="text-rose">{s.name}</span>{" "}
                <span className="tabular">{s.openCounters ? (s.range ? `${s.range[0]}–${s.range[1]} min` : "—") : "closed"}</span>
              </span>
            ))}
            <span className="ml-auto text-base text-paper/55">Waits are estimates and can change.</span>
          </footer>
        )}
      </div>
    </div>
  );
}
