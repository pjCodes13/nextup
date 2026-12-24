"use client";
import { useState } from "react";
import { toast } from "sonner";
import { CalendarCheck, Check, ChevronRight, DoorClosed, DoorOpen, Lightbulb, Loader2, Megaphone, MonitorPlay, SkipForward, Ticket, Users } from "lucide-react";
import { AppShell, Empty, Panel, SyncBadge, TabBar, useHashTab, Wait } from "@/components/app-shell";
import { NativeSelect } from "@/components/fields";
import { post, useLive } from "@/components/live";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

type Pred = { available: boolean; minutes?: number; low?: number; high?: number; supported?: boolean };
type Rec = { counterId: string; counterNumber: number; nowMinutes: number | null; afterMinutes: number; afterRange: [number, number]; improvementPct: number | null } | null;
type Tok = { id: string; token_number: string; service_type_id: string; kind: string; status: string; counter_id: string | null; checked_in_at: string; called_at: string | null; completed_at: string | null };
type Board = {
  centre: { id: string; name: string };
  services: { id: string; name: string; prefix: string }[];
  counters: { id: string; number: number; service_type_id: string | null; is_open: boolean }[];
  waiting: (Tok & { ahead: number; prediction: Pred })[];
  serving: Tok[];
  recent: Tok[];
  perService: { serviceId: string; waiting: number; openCounters: number; avgServiceMin: number; prediction: Pred; recommendation: Rec }[];
  appointments: { ref_code: string; service_type_id: string; starts_at: string; status: string }[];
  myCentres: string[];
};

const TABS = [
  { key: "desk", label: "Desk", icon: Megaphone },
  { key: "bookings", label: "Bookings", icon: CalendarCheck },
];

const t = (s: string) => new Date(s).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
const mins = (from: string) => Math.max(0, Math.round((Date.now() - new Date(from).getTime()) / 60000));

export default function StaffDashboard() {
  const [centreId, setCentreId] = useState<string | null>(null);
  const url = `/api/staff/state${centreId ? `?centreId=${centreId}` : ""}`;
  const { data, loading, error, reload, channel, syncedAt } = useLive<Board>(url, { pollMs: 15_000 });
  const [tab, go] = useHashTab(TABS.map((x) => x.key));
  const [busy, setBusy] = useState<string | null>(null);
  const [autoNext, setAutoNext] = useState(true);
  const [walkSvc, setWalkSvc] = useState("");
  const [ref, setRef] = useState("");

  const act = async (key: string, body: Record<string, unknown>) => {
    if (!data) return;
    setBusy(key);
    try {
      const r = await post<{ message?: string }>("/api/staff/action", { centreId: data.centre.id, ...body });
      toast.success(r.message ?? "Done");
      await reload();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (!data) {
    return (
      <AppShell role="Staff" title={loading ? "Loading the service desk…" : "Could not load the desk"}>
        {loading ? <div className="grid gap-4 md:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-40" />)}</div> : <Empty>{error}</Empty>}
      </AppShell>
    );
  }
  const svc = (id: string | null) => data.services.find((s) => s.id === id)?.name ?? "All services";
  const servingAt = (cid: string) => data.serving.find((s) => s.counter_id === cid);

  return (
    <AppShell
      role="Staff"
      title={data.centre.name}
      tabs={<TabBar items={TABS} value={tab} onChange={go} />}
      actions={
        <>
          <SyncBadge channel={channel} syncedAt={syncedAt} />
          <Button size="sm" variant="outline" className="press" onClick={() => window.open(`/display?centreId=${data.centre.id}`, "nextup-display")}>
            <MonitorPlay className="size-4" /> <span className="hidden sm:inline">Hall display</span>
          </Button>
        </>
      }
    >
      {data.myCentres.length > 1 && (
        <NativeSelect id="centre" label="Centre" value={data.centre.id} onChange={setCentreId} className="mb-6 max-w-sm">
          {data.myCentres.map((c) => <option key={c} value={c}>{c === data.centre.id ? data.centre.name : c}</option>)}
        </NativeSelect>
      )}

      {tab === "desk" && <>
      {/* per-service snapshot */}
      <div className="grid gap-4 sm:grid-cols-3">
        {data.perService.map((p) => (
          <div key={p.serviceId} className="rounded-2xl border border-border bg-card p-5">
            <p className="text-sm font-medium text-muted-foreground">{svc(p.serviceId)}</p>
            <div className="mt-3 flex items-end justify-between">
              <p className="tabular text-4xl font-semibold text-ink">{p.waiting}<span className="ml-1 text-sm font-normal text-muted-foreground">waiting</span></p>
              <div className="text-right text-sm">
                <Wait p={p.prediction} />
                <p className="text-xs text-muted-foreground">{p.openCounters} counter{p.openCounters === 1 ? "" : "s"} · {p.avgServiceMin.toFixed(1)} min avg</p>
              </div>
            </div>
            {p.recommendation && (
              <div className="mt-4 rounded-xl bg-warning/10 p-3 text-sm">
                <p className="flex items-start gap-2 text-ink">
                  <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />
                  <span>
                    Open counter {p.recommendation.counterNumber}: wait drops to about {p.recommendation.afterRange[0]}–{p.recommendation.afterRange[1]} min
                    {p.recommendation.improvementPct !== null && <> (<span className="font-semibold">{p.recommendation.improvementPct}% shorter</span>)</>}.
                  </span>
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="press mt-2 bg-card"
                  disabled={!!busy}
                  onClick={() => act(`oc-${p.recommendation!.counterId}`, { action: "open", counterId: p.recommendation!.counterId })}
                >
                  <DoorOpen className="size-4" /> Open counter {p.recommendation.counterNumber}
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* counters */}
      <div className="mt-6 flex items-center justify-between">
        <h2 className="font-sans text-sm font-semibold text-cocoa">Counters</h2>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={autoNext} onChange={(e) => setAutoNext(e.target.checked)} className="size-4 accent-[#523E3B]" />
          Auto-assign next token after completing
        </label>
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {data.counters.map((c) => {
          const s = servingAt(c.id);
          return (
            <div key={c.id} className={`rounded-2xl border p-5 transition ${c.is_open ? "border-clay bg-card" : "border-dashed border-border bg-muted/40"}`}>
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-display text-2xl font-semibold text-ink">Counter {c.number}</p>
                  <p className="text-xs text-muted-foreground">{svc(c.service_type_id)}</p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${c.is_open ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}>{c.is_open ? "Open" : "Closed"}</span>
              </div>
              <div className="my-5 min-h-16">
                {s ? (
                  <>
                    <p className="text-xs text-muted-foreground">Serving · {mins(s.called_at ?? s.checked_in_at)} min</p>
                    <p className="tabular font-display text-4xl font-semibold text-cocoa">{s.token_number}</p>
                  </>
                ) : (
                  <p className="pt-4 text-sm text-muted-foreground">{c.is_open ? "Idle — call the next token" : "Counter closed"}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {c.is_open && !s && (
                  <Button size="sm" className="press" disabled={!!busy} onClick={() => act(`call-${c.id}`, { action: "call_next", counterId: c.id })}>
                    {busy === `call-${c.id}` ? <Loader2 className="size-4 animate-spin" /> : <Megaphone className="size-4" />} Call next
                  </Button>
                )}
                {s && (
                  <>
                    <Button size="sm" className="press" disabled={!!busy} onClick={() => act(`done-${c.id}`, { action: "complete", tokenId: s.id, counterId: c.id, autoNext })}>
                      {busy === `done-${c.id}` ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Complete
                    </Button>
                    <Button size="sm" variant="outline" className="press" disabled={!!busy} onClick={() => act(`skip-${s.id}`, { action: "skip", tokenId: s.id })}>
                      <SkipForward className="size-4" /> Skip
                    </Button>
                  </>
                )}
                {!s && (
                  <Button size="sm" variant="ghost" className="press" disabled={!!busy} onClick={() => act(`oc-${c.id}`, { action: c.is_open ? "close" : "open", counterId: c.id })}>
                    {c.is_open ? <DoorClosed className="size-4" /> : <DoorOpen className="size-4" />} {c.is_open ? "Close" : "Open counter"}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      </>}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {tab === "desk" && <Panel title={`Waiting queue (${data.waiting.length})`} icon={<Users className="size-4" />} className="lg:col-span-2">
          {data.waiting.length ? (
            <div className="-mx-2 overflow-x-auto">
              <table className="w-full min-w-[360px] text-sm">
                <thead className="text-left text-sm font-normal text-muted-foreground">
                  <tr><th className="px-2 py-2">Token</th><th className="px-2">Service</th><th className="px-2">Est. wait</th><th className="px-2" /></tr>
                </thead>
                <tbody>
                  {data.waiting.map((w) => (
                    <tr key={w.id} className="border-t border-border/70">
                      <td className="tabular px-2 py-2.5 font-semibold text-ink">{w.token_number}</td>
                      <td className="px-2">{svc(w.service_type_id)}</td>
                      <td className="px-2"><Wait p={w.prediction} /></td>
                      <td className="px-2 text-right">
                        <Button size="sm" variant="ghost" className="press h-8" disabled={!!busy} onClick={() => act(`skip-${w.id}`, { action: "skip", tokenId: w.id })} aria-label={`Skip ${w.token_number}`}>
                          <SkipForward className="size-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No one is waiting. New tokens appear here instantly.</Empty>
          )}
        </Panel>}

        <div className={tab === "desk" ? "space-y-6" : "grid gap-6 lg:col-span-3 lg:grid-cols-3"}>
          {tab === "desk" && <Panel title="Walk-in token" icon={<Ticket className="size-4" />}>
            <div className="flex items-end gap-2">
              <NativeSelect id="walk" label="Service" value={walkSvc || data.services[0]?.id} onChange={setWalkSvc} className="flex-1">
                {data.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </NativeSelect>
              <Button className="press h-11" disabled={!!busy} onClick={() => act("walk", { action: "walk_in", serviceId: walkSvc || data.services[0]?.id })}>
                {busy === "walk" && <Loader2 className="size-4 animate-spin" />} Issue
              </Button>
            </div>
          </Panel>}
          <Panel title="Check in appointment" icon={<CalendarCheck className="size-4" />}>
            <form
              className="flex items-end gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await act("checkin", { action: "check_in", ref })) setRef("");
              }}
            >
              <div className="flex-1 space-y-1.5">
                <label htmlFor="ref" className="text-sm font-medium">Booking reference</label>
                <Input id="ref" value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} placeholder="A1B2C3D4" maxLength={8} className="h-11 font-mono" />
              </div>
              <Button type="submit" className="press h-11" disabled={!!busy || ref.length !== 8}>
                {busy === "checkin" && <Loader2 className="size-4 animate-spin" />} Check in
              </Button>
            </form>
          </Panel>
          {tab === "bookings" && <><Panel title="Upcoming appointments" icon={<CalendarCheck className="size-4" />}>
            {data.appointments.length ? (
              <ul className="divide-y divide-border/70 text-sm">
                {data.appointments.slice(0, 8).map((a) => (
                  <li key={a.ref_code} className="flex items-center justify-between py-2">
                    <button className="font-mono font-medium text-ink hover:underline" onClick={() => setRef(a.ref_code)} title="Use this reference">{a.ref_code}</button>
                    <span className="text-muted-foreground">{svc(a.service_type_id)}</span>
                    <span className="tabular text-muted-foreground">{new Date(a.starts_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} {t(a.starts_at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No upcoming bookings.</Empty>
            )}
          </Panel>
          <Panel title="Recently finished" icon={<ChevronRight className="size-4" />}>
            {data.recent.length ? (
              <ul className="flex flex-wrap gap-2 text-sm">
                {data.recent.map((r) => (
                  <li key={r.id} className={`tabular rounded-md px-2 py-1 ${r.status === "completed" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground line-through"}`}>{r.token_number}</li>
                ))}
              </ul>
            ) : (
              <Empty>Nothing finished yet today.</Empty>
            )}
          </Panel></>}
        </div>
      </div>
    </AppShell>
  );
}
