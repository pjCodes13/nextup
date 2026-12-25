"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CrowdCanvas } from "@/components/ui/skiper39";
import { Logo } from "@/components/brand";
import { brand } from "@/lib/brand";

/** Footer with the crowd animation, mounted only when the footer is near the viewport. */
export function SiteFooter() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "300px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <footer className="bg-paper">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-8 border-t border-border pt-4">
        <Logo />
        <nav aria-label="Legal" className="flex items-center gap-x-6 text-sm">
          <Link href="/terms" className="py-2 text-ink underline-offset-4 hover:underline">Terms</Link>
          <Link href="/privacy" className="py-2 text-ink underline-offset-4 hover:underline">Privacy Policy</Link>
        </nav>
        </div>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{brand.disclaimer} <a href="https://skiper-ui.com" target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">{brand.crowdCredit}</a></p>
      </div>
      {/* crowd sits flush at the very bottom; top edge fades into the page */}
      <div
        ref={ref}
        aria-hidden="true"
        className="relative mt-2 h-[clamp(260px,38vw,440px)] overflow-hidden [mask-image:linear-gradient(to_bottom,transparent_0%,black_18%)]"
      >
        {near && <CrowdCanvas src="/crowd/open-peeps.png" rows={15} cols={7} className="absolute inset-x-0 bottom-0 h-full" />}
      </div>
    </footer>
  );
}
