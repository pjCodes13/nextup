"use client";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { INTRO_DONE, introWillShow } from "./intro";

/** Hero animations wait until the intro overlay is gone, so they play where you can see them. */
function useIntroDone() {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!introWillShow()) return setDone(true);
    const on = () => setTimeout(() => setDone(true), 250);
    window.addEventListener(INTRO_DONE, on, { once: true });
    return () => window.removeEventListener(INTRO_DONE, on);
  }, []);
  return done;
}

export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/** One-time load entrance for hero content. Rests visible under reduced motion. */
export function Enter({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  const done = useIntroDone();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 18, filter: "blur(6px)" }}
      animate={done || reduce ? { opacity: 1, y: 0, filter: "blur(0px)" } : undefined}
      transition={{ duration: 0.9, delay, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}

/**
 * A step counter for small product loops: advances every `ms`, wraps at `steps`.
 * Frozen at `still` under reduced motion. `restart()` jumps back to 0 (used on hover).
 */
export function useLoop(steps: number, ms: number, still = steps - 1) {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const i = setInterval(() => setStep((s) => (s + 1) % steps), ms);
    return () => clearInterval(i);
  }, [steps, ms, reduce, epoch]);
  return {
    step: reduce ? still : step,
    reduce: !!reduce,
    restart: () => {
      setStep(0);
      setEpoch((e) => e + 1);
    },
  };
}

/** Emphasised words with a hand-drawn underline that draws once on load. */
export function Underlined({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const done = useIntroDone();
  return (
    <span className="relative inline-block whitespace-nowrap italic text-umber">
      {children}
      <svg aria-hidden viewBox="0 0 300 16" preserveAspectRatio="none" className="absolute -bottom-[0.12em] left-0 h-[0.22em] w-full overflow-visible">
        <motion.path
          d="M3 11 C 70 4, 150 3, 297 8"
          fill="none"
          stroke="#C39E99"
          strokeWidth="5"
          strokeLinecap="round"
          initial={reduce ? false : { pathLength: 0 }}
          animate={done || reduce ? { pathLength: 1 } : undefined}
          transition={{ duration: 1.1, delay: 0.55, ease: EASE_OUT }}
        />
      </svg>
    </span>
  );
}

/** Slides content in once when it scrolls into view. */
export function SlideIn({ children, from = "left", delay = 0, className }: { children: React.ReactNode; from?: "left" | "right" | "up"; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  const offset = from === "left" ? { x: -48 } : from === "right" ? { x: 48 } : { y: 32 };
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, ...offset }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.8, delay, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}
