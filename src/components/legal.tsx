import Link from "next/link";
import { Logo } from "@/components/brand";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4"><Logo /><Link href="/" className="text-sm text-muted-foreground hover:text-ink">Back to home</Link></div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-14">
        <h1 className="text-4xl font-semibold text-ink">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated {updated}</p>
        <div className="mt-10 space-y-8 leading-7 text-ink [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:text-muted-foreground [&_ul]:space-y-1.5 [&_ul]:text-muted-foreground">
          {children}
        </div>
      </main>
    </div>
  );
}
