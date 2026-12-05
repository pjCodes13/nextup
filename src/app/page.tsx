import { ArrowRight, CalendarCheck, Ticket } from "lucide-react";
import { Logo } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button-link";
import { Intro } from "@/components/landing/intro";
import { HeroFact, HeroVisual, LiveStats, ServiceExplorer } from "@/components/landing/live";
import { FeatureBento } from "@/components/landing/bento";
import { Journey } from "@/components/landing/journey";
import { Enter, SlideIn, Underlined } from "@/components/landing/motion";
import { SiteFooter } from "@/components/landing/site-footer";
import { brand } from "@/lib/brand";

export default function Home() {
  return (
    <>
      <Intro />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-cocoa focus:px-3 focus:py-2 focus:text-paper">Skip to content</a>
      <header className="sticky top-0 z-40 border-b border-border/60 bg-paper/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
            <a href="#services" className="underline-offset-8 transition-colors hover:text-ink hover:underline">Services</a>
            <a href="#features" className="underline-offset-8 transition-colors hover:text-ink hover:underline">Features</a>
            <a href="#how" className="underline-offset-8 transition-colors hover:text-ink hover:underline">How it works</a>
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
          <div aria-hidden className="pointer-events-none absolute inset-0 [background:radial-gradient(50%_60%_at_85%_10%,#EDDFDC_0%,transparent_70%)]" />
          <div className="relative mx-auto grid min-h-[calc(100dvh-4rem)] max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.05fr_1fr]">
            <div>
              <Enter>
                <h1 className="text-[clamp(2.6rem,5.6vw,4.8rem)] font-semibold leading-[1.02] text-balance text-ink">
                  Wait for public services <span className="whitespace-nowrap"><Underlined>from home</Underlined>,</span> not in the hall.
                </h1>
              </Enter>
              <Enter delay={0.12}>
                <p className="mt-6 max-w-xl text-lg text-muted-foreground">
                  {brand.name} gives citizens a digital token, a predicted wait and a live place in line, so you arrive at the counter when it&apos;s your turn.
                </p>
              </Enter>
              <Enter delay={0.22}>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <ButtonLink href="/citizen" size="lg" className="press h-12 px-6 text-base"><Ticket className="size-4" /> Generate a token</ButtonLink>
                  <ButtonLink href="/citizen#book" size="lg" variant="outline" className="press h-12 bg-card px-6 text-base"><CalendarCheck className="size-4" /> Book an appointment</ButtonLink>
                </div>
                <HeroFact />
              </Enter>
            </div>
            <Enter delay={0.3}>
              <HeroVisual />
            </Enter>
          </div>
        </section>

        {/* SERVICES */}
        <section id="services" className="scroll-mt-16 overflow-x-clip border-t border-border bg-card/40 py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <SlideIn from="left">
            <div className="max-w-2xl">
              <h2 className="text-4xl font-semibold text-balance text-ink sm:text-5xl">Services and how busy they are right now</h2>
              <p className="mt-4 text-muted-foreground">Pick a service to compare centres. Counts are anonymous totals; no one&apos;s details are shown.</p>
            </div>
            </SlideIn>
            <div className="mt-12"><ServiceExplorer /></div>
            <SlideIn from="up" delay={0.2} className="mt-6"><LiveStats /></SlideIn>
          </div>
        </section>

        {/* FEATURES */}
        <section id="features" className="scroll-mt-16 py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="max-w-3xl text-4xl font-semibold text-balance text-ink sm:text-5xl">Built for the people in the queue and the people running it</h2>
            <div className="mt-12"><FeatureBento /></div>
          </div>
        </section>

        {/* HOW */}
        <section id="how" className="scroll-mt-16 bg-cocoa py-24 text-paper">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="max-w-2xl text-4xl font-semibold text-balance sm:text-5xl">From your front door to the counter</h2>
            <Journey />
            <ButtonLink href="/login" size="lg" variant="secondary" className="press group mt-14 h-12 px-6 text-base">
              Create a free citizen account <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </ButtonLink>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
