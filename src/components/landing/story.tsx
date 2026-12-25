"use client";
import { useEffect, useRef, useState } from "react";
import { CalendarCheck, Ticket } from "lucide-react";
import { ButtonLink } from "@/components/ui/button-link";
import demo from "@/lib/ml/demo.json";
import { glide, story } from "./glide";

const DAY = demo.day.municipal;
const QUIET = Math.min(...DAY.map((d) => d.wait));

// where each scene settles along the scroll (0..1); between them the ticket strip re-folds
const HOLD: [number, number][] = [[0, 0.08], [0.24, 0.36], [0.52, 0.8], [0.94, 1]];
const GROUND = [[251, 247, 246], [237, 223, 220], [42, 31, 29], [251, 247, 246]];
const NAMES = ["Skip the line", "Your token", "Quiet hours", "Your turn"];
const clock = (h: number) => `${((Math.floor(h) + 11) % 12) + 1}:${h % 1 ? "30" : "00"} ${h < 12 ? "am" : "pm"}`;

function sceneAt(q: number) {
  for (let i = 0; i < HOLD.length; i++) {
    if (q <= HOLD[i][1]) return q >= HOLD[i][0] ? i : i - 1 + (q - HOLD[i - 1][1]) / (HOLD[i][0] - HOLD[i - 1][1]);
  }
  return 3;
}

export function Story() {
  const wrap = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const blocks = useRef<(HTMLDivElement | null)[]>([]);
  const [scene, setScene] = useState(0);
  const [slot, setSlot] = useState(7);

  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const st = { p: 0, hour: 9 };
    let target = 0, raf = 0, stop: (() => void) | null = null, dead = false;
    let shownScene = -1, shownSlot = -1;
    const measure = () => {
      const el = wrap.current!, r = el.getBoundingClientRect(), room = el.offsetHeight - stage.current!.offsetHeight;
      return Math.min(1, Math.max(0, (64 - r.top) / Math.max(1, room)));
    };
    const paint = () => {
      const p = st.p, k = Math.min(2, Math.floor(p)), f = Math.min(1, Math.max(0, (p - k - 0.25) / 0.5));
      const g = GROUND[k].map((v, i) => Math.round(v + (GROUND[k + 1][i] - v) * f));
      stage.current!.style.backgroundColor = `rgb(${g})`;
      blocks.current.forEach((b, i) => {
        if (!b) return;
        const d = p - i, o = Math.min(1, Math.max(0, 1 - (Math.abs(d) - 0.06) / 0.26));
        b.style.opacity = String(o);
        b.style.transform = `translate3d(0,${-d * 90}px,0)`;
        b.style.visibility = o < 0.02 ? "hidden" : "visible";
      });
      const s = Math.round(p);
      if (s !== shownScene) setScene((shownScene = s));
    };
    const tick = () => {
      if (dead) return;
      raf = requestAnimationFrame(tick);
      if (story.held) return; // "Try it" is sliding this scene away
      const q = measure();
      target = sceneAt(q);
      const next = st.p + (target - st.p) * 0.14;
      st.p = Math.abs(target - next) < 0.0005 ? target : next;
      // inside the quiet-hours scene, scrolling walks through the day
      const w = Math.min(1, Math.max(0, (q - HOLD[2][0] + 0.02) / (HOLD[2][1] - HOLD[2][0])));
      const sel = w * 15;
      st.hour += (9 + Math.round(sel) / 2 - st.hour) * 0.2;
      const i = Math.round(sel);
      if (i !== shownSlot) setSlot((shownSlot = i));
      paint();
    };
    // the 3D library loads after the page is readable
    void Promise.all([import("./ribbon"), document.fonts.ready]).then(([m]) => {
      if (dead || !canvas.current) return;
      stop = m.createRibbon(canvas.current, () => st, still);
      canvas.current.style.opacity = "1";
      if (!still) tick();
    }).catch(() => { if (!dead && !still) tick(); }); // without WebGL the words still tell the story
    return () => { dead = true; cancelAnimationFrame(raf); stop?.(); };
  }, []);

  const jump = (i: number) => {
    const el = wrap.current!, room = el.offsetHeight - stage.current!.offsetHeight;
    glide(() => el.offsetTop - 64 + room * (HOLD[i][0] + 0.015), 900 + 350 * Math.abs(i - scene));
  };
  const dark = scene === 2;
  const block = "pointer-events-none absolute inset-x-0 top-0 mx-auto flex h-full w-full max-w-7xl flex-col px-4 pt-10 sm:px-6 lg:justify-center lg:pt-0 motion-reduce:static motion-reduce:h-auto motion-reduce:!py-16";
  const later = `${block} invisible opacity-0 motion-reduce:visible motion-reduce:opacity-100`;
  const h2 = "max-w-xl font-semibold text-balance text-[clamp(2.4rem,5.4vw,4.75rem)] leading-[1.02]";
  const now = DAY[slot];

  return (
    <section ref={wrap} id="story" aria-label="How NextUp works" className="relative h-[560vh] motion-reduce:h-auto">
      <div ref={stage} className="sticky top-16 h-[calc(100svh-4rem)] overflow-hidden bg-paper motion-reduce:static motion-reduce:h-auto">
        <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full cursor-grab touch-pan-y opacity-0 transition-opacity duration-700 active:cursor-grabbing motion-reduce:h-[calc(100svh-4rem)]" />

        <div ref={(el) => { blocks.current[0] = el; }} className={`${block} motion-reduce:min-h-[calc(100svh-4rem)]`}>
          <h1 className="max-w-2xl text-[clamp(2.9rem,6.6vw,5.9rem)] leading-[0.98] font-semibold text-balance text-ink">Skip the line, not your turn.</h1>
          <p className="mt-5 max-w-md text-lg text-muted-foreground">Take a token for a public service centre from home. Arrive when it’s nearly your turn.</p>
          <div className="pointer-events-auto mt-7 flex flex-wrap gap-3">
            <ButtonLink href="/citizen" size="lg" className="press h-12 px-6 text-base"><Ticket className="size-4" /> Get a token</ButtonLink>
            <ButtonLink href="/citizen#book" size="lg" variant="outline" className="press h-12 bg-card px-6 text-base"><CalendarCheck className="size-4" /> Book a time</ButtonLink>
          </div>
        </div>

        <div ref={(el) => { blocks.current[1] = el; }} className={later}>
          <h2 className={`${h2} text-ink`}>Your token stands in line for you</h2>
          <p className="mt-5 max-w-md text-lg text-ink/75">It keeps your place and counts down, wherever you are.</p>
        </div>

        <div ref={(el) => { blocks.current[2] = el; }} className={`${later} motion-reduce:mb-12 motion-reduce:rounded-3xl motion-reduce:bg-ink`}>
          <h2 className={`${h2} text-paper`}>Arrive in the quiet hours</h2>
            <p className="tabular mt-5 lg:mt-8">
              <span className={`block font-display text-[clamp(3.5rem,7vw,6rem)] leading-none font-semibold ${now.wait === QUIET ? "text-[#9fd6b2]" : "text-paper"}`}>{now.wait} min</span>
              <span className="mt-2 block text-lg text-rose">predicted on a Monday at {clock(now.hour)}</span>
            </p>
        </div>

        <div ref={(el) => { blocks.current[3] = el; }} className={later}>
          <h2 className={`${h2} text-ink`}>Walk in when your counter calls</h2>
          <p className="mt-5 max-w-md text-lg text-muted-foreground">Your phone and the hall board change at the same moment.</p>
          <div className="pointer-events-auto mt-7"><ButtonLink href="/citizen" size="lg" className="press h-12 px-6 text-base"><Ticket className="size-4" /> Get a token</ButtonLink></div>
        </div>

        <nav aria-label="Story scenes" className="absolute top-1/2 right-1 z-10 flex -translate-y-1/2 flex-col sm:right-3 motion-reduce:hidden">
          {NAMES.map((name, i) => (
            <button key={name} onClick={() => jump(i)} aria-label={name} aria-current={scene === i || undefined} className="group flex h-9 w-10 items-center justify-end pr-1">
              <span className={`h-[3px] rounded-full transition-[width,background-color] duration-300 ${scene === i ? `w-7 ${dark ? "bg-paper" : "bg-cocoa"}` : `w-3.5 ${dark ? "bg-paper/40 group-hover:bg-paper/80" : "bg-cocoa/30 group-hover:bg-cocoa/70"}`}`} />
            </button>
          ))}
        </nav>
      </div>
    </section>
  );
}
