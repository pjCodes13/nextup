import Link from "next/link";
import { brand } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Mark: a queue of three dots stepping toward an open arc (the counter). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7", className)}>
      <rect width="32" height="32" rx="9" fill="#523E3B" />
      <circle cx="8.5" cy="16" r="2.2" fill="#C39E99" />
      <circle cx="14.5" cy="16" r="2.6" fill="#DFC9C5" />
      <circle cx="21" cy="16" r="3.1" fill="#FBF7F6" />
      <path d="M24.5 9.5a8 8 0 0 1 0 13" stroke="#FBF7F6" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 rounded-md font-display text-xl font-semibold tracking-tight text-cocoa", className)}>
      <LogoMark />
      {brand.name}
    </Link>
  );
}
