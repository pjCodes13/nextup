import Link from "next/link";
import { ArrowRight, BellRing, BrainCircuit, CalendarCheck, FlaskConical, MonitorPlay, ShieldCheck, Ticket } from "lucide-react";
import { Logo } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button-link";
import { Intro } from "@/components/landing/intro";
import { LiveQueueVisual, LiveStats, ServiceExplorer } from "@/components/landing/live";
import { SiteFooter } from "@/components/landing/site-footer";
import { modelMeta } from "@/lib/ml/predict";
import { brand } from "@/lib/brand";

const features = [
  { icon: BrainCircuit, title: "Wait times from a trained model", body: "A Random Forest trained on 6,800 simulated visits estimates your wait from queue length, open counters, service type and time of day.", span: "lg:col-span-2" },
  { icon: CalendarCheck, title: "Quieter slots, suggested first", body: "Booking shows the three least crowded times for the day you pick.", span: "" },
  { icon: BellRing, title: "Told when you're next", body: "Your token screen updates the moment staff call the queue forward.", span: "" },
  { icon: FlaskConical, title: "What-if planning for managers", body: "Try more counters or faster service and see the predicted wait change before changing anything on the floor.", span: "" },
  { icon: ShieldCheck, title: "Private by design", body: "Staff see token numbers, not names. Personal records stay with you and authorised administrators, enforced in the database.", span: "" },
  { icon: MonitorPlay, title: "A display the whole room can read", body: "A full-screen board for the waiting hall, updated live from the same queue.", span: "lg:col-span-2" },
];

const steps = [
  { n: "01", title: "Choose a centre and service", body: "See how busy each counter is and the predicted wait before you leave home." },
  { n: "02", title: "Take a token or book a time", body: "Join today's queue instantly, or reserve a quieter slot later in the week." },
  { n: "03", title: "Arrive when it's nearly your turn", body: "Follow the queue on your phone and head to the counter when you're called." },
];

export default function Home() {
  const m = modelMeta.metrics.test;
  return (
    <>
      <Intro />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-cocoa focus:px-3 focus:py-2 focus:text-paper">Skip to content</a>
      <header className="sticky top-0 z-40 border-b border-border/60 bg-paper/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
            <a href="#services" className="hover:text-ink">Services</a>
            <a href="#features" className="hover:text-ink">Features</a>
            <a href="#how" className="hover:text-ink">How it works</a>
          </nav>
          <div className="flex items-center gap-2">
            <ButtonLink href="/login" variant="ghost" className="press hidden sm:inline-flex">Sign in</ButtonLink>
            <ButtonLink href="/citizen" className="press">Get a token</ButtonLink>
          </div>
        </div>
      </header>

      <main id="main">
        {/* HERO */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-0 [background:radial-gradient(50%_60%_at_85%_10%,#EDDFDC_0%,transparent_70%),radial-gradient(40%_50%_at_0%_100%,#F4ECEA_0%,transparent_70%)]" />
          <div className="relative mx-auto grid min-h-[calc(100dvh-4rem)] max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.05fr_1fr]">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-rose bg-card px-3 py-1 text-xs font-medium text-cocoa">
                <span className="size-1.5 rounded-full bg-success" /> Live queues at two demo centres
              </p>
              <h1 className="mt-6 text-[clamp(2.6rem,5.6vw,4.8rem)] font-semibold leading-[1.02] text-ink">
                Wait for public services from home, not in the hall.
              </h1>
              <p className="mt-6 max-w-xl text-lg text-muted-foreground">
                {brand.name} gives citizens a digital token, a predicted wait and a live place in line, so you arrive at the counter when it&apos;s your turn.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <ButtonLink href="/citizen" size="lg" className="press h-12 px-6 text-base"><Ticket className="size-4" /> Generate a token</ButtonLink>
                <ButtonLink href="/citizen#book" size="lg" variant="outline" className="press h-12 bg-card px-6 text-base"><CalendarCheck className="size-4" /> Book an appointment</ButtonLink>
              </div>
              <p className="mt-6 text-sm text-muted-foreground">
                Predictions average <span className="font-semibold text-ink">{m.mae.toFixed(1)} min</span> error on held-out simulated data.
              </p>
            </div>
            <LiveQueueVisual />
          </div>
        </section>

        {/* SERVICES */}
        <section id="services" className="scroll-mt-16 border-t border-border bg-card/40 py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <h2 className="text-4xl font-semibold text-ink sm:text-5xl">Services and how busy they are right now</h2>
                <p className="mt-4 text-muted-foreground">Pick a service to compare centres. Counts are anonymous totals; no one&apos;s details are shown.</p>
              </div>
            </div>
            <div className="mt-12"><ServiceExplorer /></div>
            <div className="mt-6"><LiveStats r2={m.r2} mae={m.mae} rows={modelMeta.trained_rows} /></div>
            <p className="mt-3 text-xs text-muted-foreground">Demo data: centres, citizens and historical visits are fictional. Model metrics are measured on simulated data only.</p>
          </div>
        </section>

        {/* FEATURES */}
        <section id="features" className="scroll-mt-16 py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="max-w-3xl text-4xl font-semibold text-ink sm:text-5xl">Built for the people in the queue and the people running it</h2>
            <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {features.map((f) => (
                <article key={f.title} className={`lift rounded-3xl border border-border bg-card p-7 ${f.span}`}>
                  <span className="grid size-11 place-items-center rounded-2xl bg-blush text-cocoa"><f.icon className="size-5" /></span>
                  <h3 className="mt-6 font-display text-xl font-semibold text-ink">{f.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{f.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* HOW */}
        <section id="how" className="scroll-mt-16 bg-cocoa py-24 text-paper">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="text-4xl font-semibold sm:text-5xl">Three steps to your turn</h2>
            <ol className="mt-12 grid gap-4 md:grid-cols-3">
              {steps.map((s) => (
                <li key={s.n} className="rounded-3xl bg-paper/5 p-7 ring-1 ring-paper/10">
                  <span className="tabular font-display text-5xl font-semibold text-clay">{s.n}</span>
                  <h3 className="mt-6 font-display text-2xl font-semibold">{s.title}</h3>
                  <p className="mt-2 text-rose">{s.body}</p>
                </li>
              ))}
            </ol>
            <ButtonLink href="/login" size="lg" variant="secondary" className="press mt-12 h-12 px-6 text-base">
              Create a free citizen account <ArrowRight className="size-4" />
            </ButtonLink>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
