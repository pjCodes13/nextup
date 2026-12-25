import { Logo } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button-link";
import { Bento } from "@/components/landing/bento";
import { Intro } from "@/components/landing/intro";
import { SiteFooter } from "@/components/landing/site-footer";
import { Story } from "@/components/landing/story";
import { TryLink } from "@/components/landing/try-link";

export default function Home() {
  return (
    <>
      <Intro />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-cocoa focus:px-3 focus:py-2 focus:text-paper">Skip to content</a>
      <header className="sticky top-0 z-40 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            <TryLink className="flex h-11 items-center px-3 text-sm font-medium text-ink underline-offset-8 hover:underline" />
            <ButtonLink href="/login" className="press h-10 px-4">Sign in</ButtonLink>
          </div>
        </div>
      </header>
      <main id="main">
        <Story />
        <section id="try" tabIndex={-1} className="scroll-mt-16 pt-20 pb-8 outline-none sm:pt-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="text-[clamp(2.25rem,4.6vw,4rem)] leading-[1.04] font-semibold text-ink">Have a go</h2>
            <div className="mt-8"><Bento /></div>
            <p className="mt-5 text-sm text-muted-foreground">Wait times come from our own model, trained on simulated queues. Live figures show only totals, never people.</p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
