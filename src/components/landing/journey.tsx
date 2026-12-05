"use client";
import { motion } from "framer-motion";
import { Home, MapPin, Ticket } from "lucide-react";
import { EASE_OUT, useLoop } from "./motion";

const stops = [
  { icon: Home, when: "At home", title: "Choose a centre and service", body: "See how busy each counter is and the predicted wait before you set out." },
  { icon: Ticket, when: "Before you go", title: "Take a token or book a time", body: "Join today's queue at once, or reserve a quieter slot later in the week." },
  { icon: MapPin, when: "When you're close", title: "Arrive as your turn comes up", body: "Follow the queue on your phone and walk to the counter when it calls you." },
];

/** A token's journey: the active stop advances along one line. */
export function Journey() {
  const { step, restart } = useLoop(3, 2600, 2);
  return (
    <div onMouseEnter={restart}>
      {/* the route */}
      <div className="relative mt-14 hidden h-px bg-paper/15 md:block" aria-hidden>
        <motion.div
          className="absolute inset-y-0 left-0 bg-clay"
          animate={{ width: `${(step / (stops.length - 1)) * 100}%` }}
          transition={{ duration: 1.1, ease: EASE_OUT }}
        />
        <motion.span
          className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-paper shadow-[0_0_0_6px_rgba(195,158,153,0.25)]"
          animate={{ left: `${(step / (stops.length - 1)) * 100}%` }}
          transition={{ duration: 1.1, ease: EASE_OUT }}
        />
      </div>
      <ol className="mt-6 grid gap-10 md:mt-10 md:grid-cols-3 md:gap-8">
        {stops.map((s, i) => {
          const on = i <= step;
          return (
            <li key={s.title} className="relative">
              <div className="flex items-center gap-3">
                <span className={`grid size-10 place-items-center rounded-full border transition-colors duration-700 ${on ? "border-clay bg-clay text-cocoa" : "border-paper/20 text-rose"}`}>
                  <s.icon className="size-4" />
                </span>
                <span className={`text-sm transition-colors duration-700 ${on ? "text-paper" : "text-rose/70"}`}>{s.when}</span>
              </div>
              <h3 className="mt-5 font-display text-2xl font-semibold">{s.title}</h3>
              <p className="mt-2 max-w-sm text-rose">{s.body}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
