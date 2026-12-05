"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

/*
 * A little moving queue made from the Open Peeps sprite sheet used by the crowd animation
 * (Skiper UI / openpeeps.com). The sheet is 15 columns x 7 rows; each cell is one character.
 * Flows left to right: the front person (right, by the counter) leaves, everyone steps forward, a new person joins on the left.
 */
const COLS = 15;
const ROWS = 7;
const SHEET = "/crowd/open-peeps.png";

export type PeepRole = "citizen" | "staff" | "admin";

// a different crowd per login type
const POOLS: Record<PeepRole, number[]> = {
  citizen: [6, 11, 21, 33, 47, 9, 71],
  staff: [18, 37, 52, 64, 80, 96, 25],
  admin: [13, 14, 28, 44, 57, 104, 89],
};

function Peep({ index, front }: { index: number; front: boolean }) {
  const col = index % COLS;
  const row = Math.floor(index / COLS);
  return (
    <div
      aria-hidden
      className={`peep-bob h-[168px] w-[124px] bg-no-repeat ${front ? "" : "[animation-delay:-0.35s]"}`}
      style={{
        backgroundImage: `url(${SHEET})`,
        backgroundSize: `${COLS * 100}% ${ROWS * 100}%`,
        backgroundPosition: `${(col / (COLS - 1)) * 100}% ${(row / (ROWS - 1)) * 100}%`,
      }}
    />
  );
}

export function LoginPeeps({ role }: { role: PeepRole }) {
  const reduce = useReducedMotion();
  const pool = POOLS[role];
  const [start, setStart] = useState(0);

  // new crowd when the login type changes
  useEffect(() => setStart(0), [role]);

  // the queue advances every few seconds
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setStart((s) => (s + 1) % pool.length), 2000);
    return () => clearInterval(t);
  }, [reduce, pool.length, role]);

  const visible = [0, 1, 2].map((k) => pool[(start + k) % pool.length]);

  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-paper px-6 pt-6 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.6)]">
      {/* counter the queue walks towards */}
      <div className="absolute top-6 right-6 flex items-center gap-2 rounded-full bg-cocoa px-3 py-1 text-xs font-medium text-paper">
        <span className="size-1.5 animate-pulse-soft rounded-full bg-[#9fd6b2]" /> Counter open
      </div>
      <div className="flex h-[200px] items-end justify-center">
        <AnimatePresence mode="popLayout" initial={false}>
          {[...visible].reverse().map((idx, i, arr) => (
            <motion.div
              key={`${role}-${idx}`}
              layout={!reduce}
              initial={reduce ? { opacity: 0 } : { opacity: 0, x: -90 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, x: 90 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="-mx-2"
            >
              <Peep index={idx} front={i === arr.length - 1} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      {/* floor */}
      <div className="absolute inset-x-0 bottom-0 h-3 bg-rose/60" />
    </div>
  );
}
