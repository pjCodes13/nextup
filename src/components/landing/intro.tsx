"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CrowdCanvas } from "@/components/ui/skiper39";
import { brand } from "@/lib/brand";

const KEY = "nextup:intro-seen";
export const INTRO_DONE = "nextup:intro-done";

/** True when the intro overlay will cover the page on this load. */
export function introWillShow() {
  if (typeof window === "undefined") return false;
  return !sessionStorage.getItem(KEY) || new URLSearchParams(window.location.search).has("intro");
}

/** First visit in a session: full-screen crowd intro. Any key / click / tap enters. */
export function Intro() {
  const [show, setShow] = useState(false);
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    const force = new URLSearchParams(window.location.search).has("intro");
    if (sessionStorage.getItem(KEY) && !force) return;
    setTouch(window.matchMedia("(pointer: coarse)").matches);
    setShow(true);
    document.documentElement.style.overflow = "hidden";
  }, []);

  useEffect(() => {
    if (!show) return;
    const enter = () => {
      sessionStorage.setItem(KEY, "1");
      document.documentElement.style.overflow = "";
      setShow(false);
      window.dispatchEvent(new Event(INTRO_DONE));
    };
    window.addEventListener("keydown", enter, { once: true });
    window.addEventListener("pointerdown", enter, { once: true });
    return () => {
      window.removeEventListener("keydown", enter);
      window.removeEventListener("pointerdown", enter);
    };
  }, [show]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="intro"
          role="dialog"
          aria-label={`Welcome to ${brand.name}`}
          className="fixed inset-0 z-[100] flex cursor-pointer flex-col overflow-hidden bg-paper"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
        >
          <div className="relative z-10 px-6 pt-[9vh] text-center">
            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
              className="font-display text-[clamp(4rem,14vw,11rem)] font-semibold leading-[0.9] tracking-[-0.04em] text-cocoa"
            >
              {brand.name}
            </motion.h1>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3, duration: 0.6 }} className="mt-4 text-lg text-umber sm:text-2xl">
              {brand.tagline}
            </motion.p>
            <p className="animate-pulse-soft mt-8 text-sm font-medium uppercase tracking-[0.25em] text-cocoa">
              {touch ? "Tap to enter" : "Press any key to enter"}
            </p>
          </div>
          <div className="absolute inset-x-0 bottom-0">
            <CrowdCanvas src="/crowd/open-peeps.png" rows={15} cols={7} className="h-[62vh]" />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
