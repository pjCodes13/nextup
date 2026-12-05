"use client";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/** One-time load entrance for hero content. Rests visible under reduced motion. */
export function Enter({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 18, filter: "blur(6px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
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
