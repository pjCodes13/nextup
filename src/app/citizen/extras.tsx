"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarClock, History, LifeBuoy, Loader2, MessageSquareReply, Sparkles } from "lucide-react";
import { Empty, Panel } from "@/components/app-shell";
import { NativeSelect } from "@/components/fields";
import { post } from "@/components/live";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Named = { id: string; name: string };
const fmtDate = (s: string) => new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const fmtTime = (s: string) => new Date(s).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
const STATUS: Record<string, { label: string; tone: string }> = {
  submitted: { label: "Submitted", tone: "bg-blush text-cocoa" },
  in_progress: { label: "In progress", tone: "bg-warning/15 text-warning" },
  resolved: { label: "Resolved", tone: "bg-success/15 text-success" },
};

/* ───────────── P2: customer care ───────────── */
type Ticket = { id: string; ticket_no: string; category: string; subject: string; description: string; status: string; admin_response: string | null; created_at: string; updated_at: string };

export function SupportPanel({ appointments, activeTokenId }: { appointments: { id: string; ref: string }[]; activeTokenId: string | null }) {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState("booking");
  const [link, setLink] = useState("");
  const load = useCallback(() => {
    fetch("/api/citizen/support", { cache: "no-store" }).then((r) => r.json()).then((j) => setTickets(j.tickets ?? []));
  }, []);
  useEffect(load, [load]);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true);
    try {
      const r = await post<{ ticketNo: string }>("/api/citizen/support", {
        category,
        subject: f.get("subject"),
        description: f.get("description"),
        appointmentId: link.startsWith("a:") ? link.slice(2) : null,
        tokenId: link.startsWith("t:") ? link.slice(2) : null,
      });
      toast.success(`Request ${r.ticketNo} sent. We'll reply here.`);
      form.reset();
      setLink("");
      load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel id="support" title="Help & support" icon={<LifeBuoy className="size-4" />} className="lg:col-span-3">
      <div className="grid gap-8 lg:grid-cols-2">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <NativeSelect id="s-cat" label="Category" value={category} onChange={setCategory}>
              <option value="booking">Booking or appointment</option>
              <option value="token">Token or queue</option>
              <option value="account">My account</option>
              <option value="feedback">Feedback</option>
              <option value="other">Something else</option>
            </NativeSelect>
            <NativeSelect id="s-link" label="Related to (optional)" value={link} onChange={setLink}>
              <option value="">Nothing specific</option>
              {activeTokenId && <option value={`t:${activeTokenId}`}>My current token</option>}
              {appointments.map((a) => <option key={a.id} value={`a:${a.id}`}>Booking {a.ref}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-subject">Subject</Label>
            <Input id="s-subject" name="subject" maxLength={120} required placeholder="e.g. Need to change my document type" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-desc">Describe the issue</Label>
            <textarea id="s-desc" name="description" rows={4} maxLength={2000} required
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none transition focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30" />
          </div>
          <Button type="submit" className="press h-11" disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" />} Send request
          </Button>
        </form>

        <div>
          <p className="mb-3 text-sm font-medium text-ink">Your requests</p>
          {!tickets ? <Skeleton className="h-32" /> : tickets.length === 0 ? <Empty>No requests yet.</Empty> : (
            <ul className="max-h-96 space-y-3 overflow-y-auto pr-1">
              {tickets.map((t) => (
                <li key={t.id} className="rounded-xl border border-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{t.subject}</p>
                      <p className="text-xs text-muted-foreground"><span className="font-mono">{t.ticket_no}</span> · {fmtDate(t.created_at)}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[t.status]?.tone}`}>{STATUS[t.status]?.label}</span>
                  </div>
                  {t.admin_response && (
                    <p className="mt-3 flex gap-2 rounded-lg bg-muted/70 p-3 text-sm text-ink">
                      <MessageSquareReply className="mt-0.5 size-4 shrink-0 text-umber" /> {t.admin_response}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  );
}

/* ───────────── P6: history ───────────── */
type HistoryRow = { kind: "token" | "appointment"; ref: string; centre_id: string; service_type_id: string; status: string; at: string; wait_min: number | null; service_min: number | null };

export function HistoryPanel({ centres, services, refreshKey }: { centres: Named[]; services: Named[]; refreshKey: string }) {
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  useEffect(() => {
    fetch("/api/citizen/history", { cache: "no-store" }).then((r) => r.json()).then((j) => setRows(j.history ?? []));
  }, [refreshKey]);
  const name = (list: Named[], id: string) => list.find((x) => x.id === id)?.name ?? "";
  const tone = (s: string) => (s === "completed" ? "bg-success/15 text-success" : s === "cancelled" ? "bg-muted text-muted-foreground" : "bg-warning/15 text-warning");
  return (
    <Panel id="history" title="History" icon={<History className="size-4" />} className="lg:col-span-3">
      {!rows ? <Skeleton className="h-24" /> : rows.length === 0 ? <Empty>Your past tokens and appointments will appear here.</Empty> : (
        <div className="-mx-2 overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr><th className="px-2 py-2">Date</th><th className="px-2">Type</th><th className="px-2">Reference</th><th className="px-2">Service</th><th className="px-2">Status</th><th className="px-2">Waited</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.kind + r.ref + i} className="border-t border-border/70">
                  <td className="tabular px-2 py-2.5">{fmtDate(r.at)} <span className="text-muted-foreground">{fmtTime(r.at)}</span></td>
                  <td className="px-2 capitalize text-muted-foreground">{r.kind}</td>
                  <td className="px-2 font-mono text-ink">{r.ref}</td>
                  <td className="px-2">{name(services, r.service_type_id)} <span className="text-muted-foreground">· {name(centres, r.centre_id).split(" ")[0]}</span></td>
                  <td className="px-2"><span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${tone(r.status)}`}>{r.status.replace("_", " ")}</span></td>
                  <td className="tabular px-2">{r.wait_min === null ? "—" : `${Math.round(Number(r.wait_min))} min`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/* ───────────── P9: reschedule ───────────── */
type Slot = { id: string; startsAt: string; left: number; available: boolean; predictedRange: [number, number] | null };

export function RescheduleDialog({ appt, onClose, onDone }: {
  appt: { id: string; ref: string; centreId: string; serviceId: string; startsAt: string | null } | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const days = useMemo(() => {
    const out: string[] = [];
    for (let i = 0; out.length < 7 && i < 10; i++) {
      const d = new Date(Date.now() + i * 86400_000 + 5.5 * 3600_000);
      if (d.getUTCDay() !== 0) out.push(d.toISOString().slice(0, 10));
    }
    return out;
  }, []);
  const [date, setDate] = useState(days[0]);
  const [slots, setSlots] = useState<{ slots: Slot[]; recommended: string[] } | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!appt) return;
    setSlots(null);
    setPick(null);
    fetch(`/api/citizen/slots?centreId=${appt.centreId}&serviceId=${appt.serviceId}&date=${date}`, { cache: "no-store" })
      .then((r) => r.json()).then(setSlots);
  }, [appt, date]);
  const confirm = async () => {
    if (!appt || !pick) return;
    setBusy(true);
    try {
      await post("/api/citizen/appointments/reschedule", { appointmentId: appt.id, slotId: pick });
      toast.success(`Booking ${appt.ref} moved. Your reference stays the same.`);
      onDone();
      onClose();
    } catch (e) {
      toast.error((e as Error).message); // original booking is unchanged on any failure
    } finally {
      setBusy(false);
    }
  };
  const open = (slots?.slots ?? []).filter((s) => s.available);
  return (
    <Dialog open={!!appt} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CalendarClock className="size-4" /> Reschedule {appt?.ref}</DialogTitle>
          <DialogDescription>
            {appt?.startsAt && <>Currently {fmtDate(appt.startsAt)} at {fmtTime(appt.startsAt)}. </>}Your current time is kept until the new one is confirmed.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
          {days.map((d) => {
            const dt = new Date(`${d}T12:00:00+05:30`);
            return (
              <button key={d} onClick={() => setDate(d)} className={`press rounded-lg border py-1.5 text-center text-xs transition ${d === date ? "border-cocoa bg-cocoa text-paper" : "border-border hover:border-clay"}`}>
                <span className="block opacity-80">{dt.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" })}</span>
                <span className="tabular block text-sm font-semibold">{dt.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
              </button>
            );
          })}
        </div>
        <div className="max-h-64 overflow-y-auto">
          {!slots ? <Skeleton className="h-28" /> : open.length === 0 ? <Empty>No free times on this day.</Empty> : (
            <div className="grid grid-cols-3 gap-2">
              {open.map((s) => {
                const quiet = slots.recommended.includes(s.id);
                return (
                  <button key={s.id} onClick={() => setPick(s.id)}
                    className={`press relative rounded-lg border px-2 py-2 text-left text-xs transition ${pick === s.id ? "border-cocoa bg-cocoa text-paper" : quiet ? "border-umber bg-blush/60" : "border-border hover:border-clay"}`}>
                    {quiet && <Sparkles className="absolute top-1.5 right-1.5 size-3 text-umber" />}
                    <span className="tabular block text-sm font-semibold">{fmtTime(s.startsAt)}</span>
                    <span className="opacity-80">{s.predictedRange ? `${s.predictedRange[0]}–${s.predictedRange[1]} min` : "—"}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Keep current time</Button>
          <Button className="press" onClick={confirm} disabled={!pick || busy}>{busy && <Loader2 className="size-4 animate-spin" />} Move booking</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
