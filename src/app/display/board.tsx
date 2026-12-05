"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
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

export default function DisplayBoard({ centreId }: { centreId: string }) {
  const { data, error, channel } = useLive<Feed>(`/api/display?centreId=${centreId}`, { pollMs: 10_000 });
  const [clock, setClock] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const prev = useRef<string[]>([]);

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }));
    tick();
    const i = setInterval(tick, 10_000);
    return () => clearInterval(i);
  }, []);

  // highlight newly called tokens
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

  return (
    <div className="min-h-dvh bg-[#1f1716] p-6 text-paper lg:p-10">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <LogoMark className="size-10" />
          <div>
            <p className="font-display text-3xl font-semibold">{data?.centre.name ?? brand.name}</p>
            <p className="text-rose">{brand.tagline}</p>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <span className={`text-sm ${channel === "realtime" ? "text-[#8fd1a8]" : "text-rose"}`}>● {channel === "realtime" ? "Live" : "Syncing"}</span>
          <span className="tabular font-display text-5xl">{clock}</span>
          <button
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
            className="rounded-lg border border-paper/20 p-3 hover:bg-paper/10"
            aria-label="Toggle full screen"
          >
            <Maximize className="size-5" />
          </button>
        </div>
      </header>

      {error && !data && <p className="mt-20 text-center text-2xl text-rose">Display offline: {error}</p>}

      {data && (
        <div className="mt-10 grid gap-8 xl:grid-cols-[1.6fr_1fr]">
          <section>
            <h2 className="mb-5 text-2xl font-medium uppercase tracking-[0.2em] text-clay">Now serving</h2>
            {data.serving.length ? (
              <div className="grid gap-5 md:grid-cols-2">
                <AnimatePresence>
                  {data.serving.map((s) => (
                    <motion.div
                      key={s.token}
                      layout
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      className={`flex items-center justify-between rounded-3xl p-8 transition-colors duration-700 ${flash === s.token ? "bg-paper text-ink" : "bg-paper/10"}`}
                    >
                      <div>
                        <p className="tabular font-display text-8xl font-semibold leading-none">{s.token}</p>
                        <p className={`mt-3 text-xl ${flash === s.token ? "text-umber" : "text-rose"}`}>{s.service}</p>
                      </div>
                      <div className="text-right">
                        <p className={`text-xl uppercase tracking-widest ${flash === s.token ? "text-umber" : "text-clay"}`}>Counter</p>
                        <p className="tabular font-display text-8xl font-semibold leading-none">{s.counter}</p>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            ) : (
              <p className="rounded-3xl bg-paper/5 p-10 text-3xl text-rose">Counters will call the next token shortly.</p>
            )}
          </section>

          <section>
            <h2 className="mb-5 text-2xl font-medium uppercase tracking-[0.2em] text-clay">Up next</h2>
            <ol className="space-y-3">
              {data.upcoming.slice(0, 7).map((u, i) => (
                <li key={u.token} className="flex items-center justify-between rounded-2xl bg-paper/5 px-6 py-4">
                  <span className="tabular font-display text-5xl font-semibold">{u.token}</span>
                  <span className="text-right">
                    <span className="block text-lg text-rose">{u.service}</span>
                    <span className="tabular text-2xl">{i === 0 ? "Next" : u.wait === null ? "—" : `~${Math.round(u.wait)} min`}</span>
                  </span>
                </li>
              ))}
              {!data.upcoming.length && <li className="text-2xl text-rose">No one waiting.</li>}
            </ol>
          </section>
        </div>
      )}

      {data && (
        <footer className="mt-10 grid gap-4 border-t border-paper/10 pt-6 md:grid-cols-3">
          {data.services.map((s) => (
            <div key={s.name} className="flex items-center justify-between text-xl">
              <span className="text-rose">{s.name}</span>
              <span className="tabular">{s.openCounters ? (s.wait === null ? "—" : `~${Math.round(s.wait)} min`) : "Unavailable"} · {s.waiting} waiting</span>
            </div>
          ))}
        </footer>
      )}
      <p className="mt-6 text-sm text-paper/50">Wait times are machine-learning estimates and may change.</p>
    </div>
  );
}
