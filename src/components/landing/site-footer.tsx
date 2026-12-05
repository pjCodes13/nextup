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
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 pt-16 pb-6 sm:px-6 md:flex-row md:items-start md:justify-between">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">{brand.disclaimer}</p>
        </div>
        <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-8 gap-y-2 text-sm">
          <Link href="/terms" className="py-2 text-ink underline-offset-4 hover:underline">Terms</Link>
          <Link href="/privacy" className="py-2 text-ink underline-offset-4 hover:underline">Privacy Policy</Link>
          <a href="https://skiper-ui.com" target="_blank" rel="noopener noreferrer" className="py-2 text-muted-foreground underline-offset-4 hover:underline">{brand.crowdCredit}</a>
        </nav>
      </div>
      {/* crowd sits flush at the very bottom; top edge fades into the page */}
      <div
        ref={ref}
        aria-hidden="true"
        className="relative h-[clamp(260px,38vw,440px)] overflow-hidden [mask-image:linear-gradient(to_bottom,transparent_0%,black_28%)]"
      >
        {near && <CrowdCanvas src="/crowd/open-peeps.png" rows={15} cols={7} className="absolute inset-x-0 bottom-0 h-full" />}
      </div>
    </footer>
  );
}
