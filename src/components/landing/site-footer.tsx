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
    <footer className="border-t border-border bg-paper">
      <div ref={ref} className="relative h-[42vh] min-h-64 overflow-hidden" aria-hidden="true">
        {near && <CrowdCanvas src="/crowd/open-peeps.png" rows={15} cols={7} className="absolute inset-x-0 bottom-0 h-full" />}
      </div>
      <div className="mx-auto flex max-w-7xl flex-col gap-6 border-t border-border px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <Logo />
          <p className="mt-2 max-w-md text-xs text-muted-foreground">{brand.disclaimer}</p>
        </div>
        <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <Link href="/terms" className="py-2 text-ink underline-offset-4 hover:underline">Terms</Link>
          <Link href="/privacy" className="py-2 text-ink underline-offset-4 hover:underline">Privacy Policy</Link>
          <a href="https://skiper-ui.com" target="_blank" rel="noopener noreferrer" className="py-2 text-muted-foreground underline-offset-4 hover:underline">{brand.crowdCredit}</a>
        </nav>
      </div>
    </footer>
  );
}
