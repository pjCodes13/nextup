"use client";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { LifeBuoy, Loader2 } from "lucide-react";
import { Empty, Panel } from "@/components/app-shell";
import { post } from "@/components/live";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

type Ticket = {
  id: string; ticket_no: string; category: string; subject: string; description: string; status: string;
  admin_response: string | null; created_at: string; updated_at: string;
  citizen: { full_name: string; email: string | null } | null;
};
const STATUSES = [
  { v: "submitted", label: "Submitted", tone: "bg-blush text-cocoa" },
  { v: "in_progress", label: "In progress", tone: "bg-warning/15 text-warning" },
  { v: "resolved", label: "Resolved", tone: "bg-success/15 text-success" },
] as const;
const fmt = (s: string) => new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

function TicketCard({ t, onSaved }: { t: Ticket; onSaved: () => void }) {
  const [status, setStatus] = useState(t.status);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await post("/api/admin/support", { ticketId: t.id, status, response: reply || undefined });
      toast.success(`${t.ticket_no} updated`);
      setReply("");
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const tone = STATUSES.find((s) => s.v === t.status)?.tone;
  return (
    <li className="rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-ink">{t.subject}</p>
          <p className="text-xs text-muted-foreground">
            <span className="font-mono">{t.ticket_no}</span> · <span className="capitalize">{t.category}</span> · {t.citizen?.full_name ?? "Unknown"}{t.citizen?.email ? ` (${t.citizen.email})` : ""} · {fmt(t.created_at)}
          </p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{STATUSES.find((s) => s.v === t.status)?.label}</span>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm text-ink">{t.description}</p>
      {t.admin_response && <p className="mt-3 rounded-lg bg-muted/70 p-3 text-sm"><span className="font-medium">Last reply:</span> {t.admin_response}</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <textarea aria-label={`Reply to ${t.ticket_no}`} value={reply} onChange={(e) => setReply(e.target.value)} rows={2} maxLength={2000} placeholder="Write a reply the citizen will see…"
          className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30" />
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 rounded-lg border border-input bg-card px-3 text-sm">
          {STATUSES.map((s) => <option key={s.v} value={s.v}>{s.label}</option>)}
        </select>
        <Button className="press h-10" onClick={save} disabled={busy || (status === t.status && !reply.trim())}>
          {busy && <Loader2 className="size-4 animate-spin" />} Save
        </Button>
      </div>
    </li>
  );
}

export function SupportAdmin() {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [filter, setFilter] = useState<"open" | "all">("open");
  const load = useCallback(() => {
    fetch("/api/admin/support", { cache: "no-store" }).then((r) => r.json()).then((j) => setTickets(j.tickets ?? []));
  }, []);
  useEffect(load, [load]);
  const shown = (tickets ?? []).filter((t) => filter === "all" || t.status !== "resolved");
  return (
    <Panel title="Customer care requests" icon={<LifeBuoy className="size-4" />}
      action={
        <div className="flex gap-1 rounded-lg bg-muted p-1 text-xs">
          {(["open", "all"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`rounded-md px-3 py-1 ${filter === f ? "bg-card font-medium text-ink shadow-xs" : "text-muted-foreground"}`}>
              {f === "open" ? "Open" : "All"}
            </button>
          ))}
        </div>
      }>
      {!tickets ? <Skeleton className="h-40" /> : shown.length === 0 ? <Empty>{filter === "open" ? "No open requests." : "No requests yet."}</Empty> : (
        <ul className="space-y-3">{shown.map((t) => <TicketCard key={t.id} t={t} onSaved={load} />)}</ul>
      )}
    </Panel>
  );
}
