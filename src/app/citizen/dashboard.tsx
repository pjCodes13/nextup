"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { BellRing, CalendarClock, History, LifeBuoy, Loader2, MapPin, Sparkles, Ticket, TriangleAlert, X } from "lucide-react";
import { AppShell, Empty, Panel, SyncBadge, TabBar, useHashTab, Wait } from "@/components/app-shell";
import { NativeSelect, Stat } from "@/components/fields";
import { post, useLive } from "@/components/live";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HistoryPanel, RescheduleDialog, SupportPanel } from "./extras";

type Pred = { available: boolean; minutes?: number; low?: number; high?: number; reason?: string; supported?: boolean; warnings?: string[] };
type Centre = { id: string; code: string; name: string; area: string };
type Service = { id: string; key: string; name: string; description: string };
type Token = { id: string; token_number: string; centre_id: string; service_type_id: string; kind: string; status: string; checked_in_at: string };
type State = {
  profile: { full_name: string; email: string | null; phone_verified: boolean };
  centres: Centre[];
  services: Service[];
  active: Token | null;
  live: { ahead: number; nowServing: string | null; openCounters: number; waitingTotal: number; counterNumber: number | null; prediction: Pred | null } | null;
  last: Token | null;
  appointments: { id: string; ref: string; centreId: string; serviceId: string; status: string; startsAt: string | null }[];
};
type Overview = { rows: { centreId: string; serviceId: string; waiting: number; openCounters: number; prediction: Pred }[] };
type Slot = { id: string; startsAt: string; left: number; available: boolean; projectedQueue: number; predictedWait: number | null; predictedRange: [number, number] | null };

const fmtTime = (s: string) => new Date(s).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
const fmtDate = (s: string) => new Date(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const istDate = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

const TABS = [
  { key: "queue", label: "Queue", icon: Ticket },
  { key: "book", label: "Book", icon: CalendarClock },
  { key: "activity", label: "Activity", icon: History },
  { key: "support", label: "Help", icon: LifeBuoy },
];

function greeting() {
  const h = new Date(Date.now() + 5.5 * 3600_000).getUTCHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function CitizenDashboard() {
  const { data, loading, error, reload, channel, syncedAt } = useLive<State>("/api/citizen/state", { pollMs: 15_000 });
  const pub = useLive<Overview>("/api/public/overview", { pollMs: 30_000 });
  const [centreId, setCentreId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, go] = useHashTab(TABS.map((t) => t.key));
  const notified = useRef<string>("");

  useEffect(() => {
    if (data && !centreId) {
      setCentreId(data.centres[0]?.id ?? "");
      setServiceId(data.services[0]?.id ?? "");
    }
  }, [data, centreId]);

  // P8 advance alerts, in-app only. Each stage fires once per token (remembered across reloads).
  const active = data?.active;
  const live = data?.live;
  const [alert, setAlert] = useState<{ stage: string; text: string } | null>(null);
  useEffect(() => {
    if (!active || !live) return;
    const once = (stage: string, show: () => void) => {
      const k = `nextup:alert:${active.id}:${stage}`;
      if (localStorage.getItem(k)) return false;
      localStorage.setItem(k, "1");
      show();
      return true;
    };
    const icon = <BellRing className="size-4" />;
    if (active.status === "serving") {
      const text = `It's your turn — go to counter ${live.counterNumber ?? ""}.`;
      once("called", () => toast.success(text, { duration: 15000, icon }));
      setAlert({ stage: "called", text });
      return;
    }
    if (live.ahead === 0) {
      once("next", () => toast.info("You're next! Please be near the counters.", { duration: 12000, icon }));
      setAlert({ stage: "next", text: "You're next. Please stay close to the counters." });
    } else if (live.ahead === 1) {
      once("one-ahead", () => toast.info("Only 1 person ahead of you.", { duration: 10000, icon }));
      setAlert({ stage: "one-ahead", text: "Only 1 person ahead of you. Start heading to the counters." });
    } else if (live.prediction?.available && (live.prediction.minutes ?? 99) <= 15) {
      once("15-min", () => toast.info("About 15 minutes to your turn.", { duration: 10000, icon }));
      setAlert({ stage: "15-min", text: "About 15 minutes to your turn. Good time to set off." });
    } else {
      setAlert(null);
    }
    notified.current = active.id;
  }, [active, live]);
  const [reschedule, setReschedule] = useState<State["appointments"][number] | null>(null);

  // queue progress: remember how many were ahead when we first saw the token
  const progress = useMemo(() => {
    if (!active || !live) return 0;
    if (active.status === "serving") return 100;
    const k = `nextup:ahead0:${active.id}`;
    const first = Number(localStorage.getItem(k) ?? NaN);
    const start = Number.isFinite(first) ? first : live.ahead;
    if (!Number.isFinite(first)) localStorage.setItem(k, String(live.ahead));
    return start === 0 ? 95 : Math.max(5, Math.round(((start - live.ahead) / (start + 1)) * 100));
  }, [active, live]);

  const quote = pub.data?.rows.find((r) => r.centreId === centreId && r.serviceId === serviceId);
  const centreName = (id: string) => data?.centres.find((c) => c.id === id)?.name ?? "";
  const serviceName = (id: string) => data?.services.find((s) => s.id === id)?.name ?? "";

  const getToken = async () => {
    setBusy("token");
    try {
      const r = await post<{ tokenNumber: string }>("/api/citizen/token", { centreId, serviceId });
      toast.success(`Token ${r.tokenNumber} issued`);
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const cancelToken = async () => {
    if (!active) return;
    setBusy("cancel");
    try {
      await post("/api/citizen/token/cancel", { tokenId: active.id });
      toast("Token cancelled");
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (loading && !data) {
    return (
      <AppShell role="Citizen" title="Loading your queue…">
        <div className="grid gap-6 lg:grid-cols-3"><Skeleton className="h-72 lg:col-span-2" /><Skeleton className="h-72" /></div>
      </AppShell>
    );
  }
  if (!data) {
    return (
      <AppShell role="Citizen" title="We couldn't load your dashboard">
        <Empty>{error ?? "Unknown error"} <Button variant="link" onClick={reload}>Try again</Button></Empty>
      </AppShell>
    );
  }

  const firstName = data.profile.full_name.split(" ")[0];
  return (
    <AppShell
      role="Citizen"
      title={tab === "book" ? "Book a time" : tab === "activity" ? "Your activity" : tab === "support" ? "How can we help?" : `${greeting()}, ${firstName}`}
      tabs={<TabBar items={TABS} value={tab} onChange={go} />}
      actions={<SyncBadge channel={channel} syncedAt={syncedAt} />}
    >
      {!data.profile.email && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">
          <span className="flex items-center gap-2 text-ink"><TriangleAlert className="size-4 text-warning" /> Add your email to book appointments.</span>
          <ButtonLink href="/profile" size="sm" className="press">Complete profile</ButtonLink>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* LIVE TOKEN */}
        {tab === "queue" && <>
        <Panel title={active ? "Your live token" : "Join today’s queue"} icon={<Ticket className="size-4" />} className="lg:col-span-2">
          {active && live ? (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
              {active.status === "serving" ? (
                <div className="mb-5 flex items-center gap-3 rounded-xl bg-success/10 p-4 text-success">
                  <BellRing className="size-5" />
                  <p className="font-medium">It&apos;s your turn. Go to counter {live.counterNumber}.</p>
                </div>
              ) : alert ? (
                <div role="status" className="mb-5 flex items-center gap-3 rounded-xl bg-blush p-4 text-cocoa">
                  <BellRing className="size-5 animate-pulse-soft" />
                  <p className="font-medium">{alert.text}</p>
                </div>
              ) : null}
              <div className="flex flex-wrap items-end justify-between gap-6">
                <div>
                  <p className="text-sm text-muted-foreground">{serviceName(active.service_type_id)} · {centreName(active.centre_id)}</p>
                  <p className="tabular mt-1 font-display text-[clamp(4.5rem,11vw,8.5rem)] leading-none font-semibold tracking-tight text-cocoa">{active.token_number}</p>
                  <span className="mt-2 inline-flex rounded-full bg-blush px-2.5 py-0.5 text-xs font-medium capitalize text-cocoa">
                    {active.status === "serving" ? "Being served" : "Waiting"}
                  </span>
                </div>
                <div className="text-right">
                  <p className="text-sm text-muted-foreground">Estimated wait</p>
                  {active.status === "serving" ? <p className="text-2xl font-semibold text-success">Now</p> : <Wait p={live.prediction} size="lg" />}
                  {live.prediction?.available && <p className="mt-1 text-xs text-muted-foreground">ML estimate, not a guarantee</p>}
                </div>
              </div>
              <div className="mt-6">
                <div className="h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Queue progress">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-clay to-cocoa" initial={false} animate={{ width: `${progress}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
                </div>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Stat label="Now serving" value={live.nowServing ?? "—"} />
                <Stat label="Ahead of you" value={active.status === "serving" ? 0 : live.ahead} />
                <Stat label="Open counters" value={live.openCounters} />
              </div>
              {active.status === "waiting" && (
                <Button variant="outline" className="press mt-6" onClick={cancelToken} disabled={busy === "cancel"}>
                  {busy === "cancel" ? <Loader2 className="size-4 animate-spin" /> : <X className="size-4" />} Cancel token
                </Button>
              )}
            </motion.div>
          ) : (
            <div className="space-y-5">
              {data.last && (
                <p className="rounded-lg bg-muted/70 p-3 text-sm text-muted-foreground">
                  Your last token {data.last.token_number} was <span className="font-medium text-ink">{data.last.status}</span>.
                </p>
              )}
                            <div className="grid gap-4 sm:grid-cols-2">
                <NativeSelect id="t-centre" label="Service centre" value={centreId} onChange={setCentreId}>
                  {data.centres.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </NativeSelect>
                <NativeSelect id="t-service" label="Service" value={serviceId} onChange={setServiceId}>
                  {data.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </NativeSelect>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-blush/60 p-5 sm:p-6">
                <div>
                  <p className="text-sm text-cocoa">Predicted wait if you join now</p>
                  <p className="mt-2 font-display"><Wait p={quote?.prediction} size="lg" /></p>
                  <p className="mt-2 text-sm text-muted-foreground">{quote?.waiting ? `${quote.waiting} waiting` : "Nobody waiting"}</p>
                </div>
                <Button className="press h-12 px-6 text-base max-sm:w-full" onClick={getToken} disabled={busy === "token" || !centreId || quote?.prediction.available === false}>
                  {busy === "token" && <Loader2 className="size-4 animate-spin" />} Get my token
                </Button>
              </div>
            </div>
          )}
        </Panel>

        {/* APPOINTMENTS */}
        <Panel title="Coming up" icon={<CalendarClock className="size-4" />}>
          {data.appointments.length ? (
            <ul className="space-y-3">
              {data.appointments.map((a) => <AppointmentItem key={a.id} a={a} centre={centreName(a.centreId)} service={serviceName(a.serviceId)} onDone={reload} onReschedule={() => setReschedule(a)} />)}
            </ul>
          ) : (
            <div className="space-y-4 text-sm text-muted-foreground"><p>No bookings yet. Pick a quieter time and skip the rush.</p><Button variant="outline" className="press h-11 px-4" onClick={() => go("book")}>Book a time</Button></div>
          )}
        </Panel>
        </>}

        {tab === "book" && <BookPanel state={data} onBooked={() => { void reload(); go("queue"); }} />}
        {tab === "activity" && <HistoryPanel centres={data.centres} services={data.services} refreshKey={`${data.last?.id ?? ""}:${data.appointments.length}`} />}
        {tab === "support" && <SupportPanel appointments={data.appointments.map((a) => ({ id: a.id, ref: a.ref }))} activeTokenId={active?.id ?? null} />}
      </div>
      <RescheduleDialog appt={reschedule} onClose={() => setReschedule(null)} onDone={reload} />
    </AppShell>
  );
}

function AppointmentItem({ a, centre, service, onDone, onReschedule }: { a: State["appointments"][number]; centre: string; service: string; onDone: () => void; onReschedule: () => void }) {
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    setBusy(true);
    try {
      await post("/api/citizen/appointments/cancel", { appointmentId: a.id });
      toast("Appointment cancelled");
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="rounded-xl border border-border p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-medium text-ink">{service}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3" />{centre}</p>
        </div>
        <span className="rounded-full bg-blush px-2 py-0.5 text-xs capitalize text-cocoa">{a.status.replace("_", " ")}</span>
      </div>
      {a.startsAt && <p className="tabular mt-3 text-sm text-ink">{fmtDate(a.startsAt)} · {fmtTime(a.startsAt)}</p>}
      <p className="mt-1 text-xs text-muted-foreground">Show reference <span className="font-mono font-semibold text-ink">{a.ref}</span> at check-in</p>
      {a.status === "booked" && (
        <div className="mt-2 -ml-2 flex flex-wrap gap-1">
          <Button variant="ghost" size="sm" className="press text-cocoa" onClick={onReschedule}>
            <CalendarClock className="size-3.5" /> Reschedule
          </Button>
          <Button variant="ghost" size="sm" className="press text-destructive" onClick={cancel} disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" />} Cancel appointment
          </Button>
        </div>
      )}
    </li>
  );
}

function BookPanel({ state, onBooked }: { state: State; onBooked: () => void }) {
  const days = useMemo(() => {
    const out: string[] = [];
    for (let i = 0; out.length < 7 && i < 10; i++) {
      const d = new Date(Date.now() + i * 86400_000);
      if (new Date(d.getTime() + 5.5 * 3600_000).getUTCDay() !== 0) out.push(istDate(d));
    }
    return out;
  }, []);
  const [centreId, setCentreId] = useState(state.centres[0]?.id ?? "");
  const [serviceId, setServiceId] = useState(state.services[0]?.id ?? "");
  const [date, setDate] = useState(days[0]);
  const [slots, setSlots] = useState<{ slots: Slot[]; recommended: string[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState<Slot | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!centreId || !serviceId) return;
    let off = false;
    setLoading(true);
    setErr(null);
    fetch(`/api/citizen/slots?centreId=${centreId}&serviceId=${serviceId}&date=${date}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        if (!off) setSlots(j);
      })
      .catch((e) => !off && setErr(e.message))
      .finally(() => !off && setLoading(false));
    return () => {
      off = true;
    };
  }, [centreId, serviceId, date, busy]);

  const book = async () => {
    if (!pick) return;
    setBusy(true);
    try {
      const r = await post<{ ref: string }>("/api/citizen/appointments", { slotId: pick.id });
      toast.success(`Booked. Your reference is ${r.ref}`);
      setPick(null);
      onBooked();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const now = Date.now();
  const upcoming = slots?.slots.filter((s) => new Date(s.startsAt).getTime() > now) ?? [];
  const hourOf = (s: Slot) => Number(new Date(s.startsAt).toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }));
  const groups = [
    { label: "Morning", items: upcoming.filter((s) => hourOf(s) < 12) },
    { label: "Afternoon", items: upcoming.filter((s) => hourOf(s) >= 12) },
  ].filter((g) => g.items.length);
  const StepLabel = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <p className="flex items-center gap-2.5 text-sm font-semibold text-ink">
      <span className="tabular grid size-6 place-items-center rounded-full bg-cocoa text-xs text-paper">{n}</span>
      {children}
    </p>
  );

  return (
    <Panel id="book" title="Three quick choices" icon={<CalendarClock className="size-4" />} className="lg:col-span-3">
      <div className="space-y-7">
        {/* 1 — where and what */}
        <div className="space-y-3">
          <StepLabel n={1}>Choose a centre and service</StepLabel>
          <div className="grid gap-4 sm:grid-cols-2">
            <NativeSelect id="b-centre" label="Service centre" value={centreId} onChange={setCentreId}>
              {state.centres.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </NativeSelect>
            <NativeSelect id="b-service" label="Service" value={serviceId} onChange={setServiceId}>
              {state.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </NativeSelect>
          </div>
        </div>

        {/* 2 — day */}
        <div className="space-y-3">
          <StepLabel n={2}>Pick a day</StepLabel>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7" role="radiogroup" aria-label="Date">
            {days.map((d) => {
              const dt = new Date(`${d}T12:00:00+05:30`);
              const on = d === date;
              return (
                <button key={d} role="radio" aria-checked={on} onClick={() => setDate(d)}
                  className={`press flex flex-col items-center rounded-xl border py-2.5 transition ${on ? "border-cocoa bg-cocoa text-paper" : "border-border bg-card text-ink hover:border-clay"}`}>
                  <span className={`text-xs ${on ? "text-rose" : "text-muted-foreground"}`}>{dt.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" })}</span>
                  <span className="tabular text-lg font-semibold leading-tight">{dt.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3 — time */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <StepLabel n={3}>Choose a time</StepLabel>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Sparkles className="size-3.5 text-umber" /> Quietest times are marked, based on projected demand
            </span>
          </div>

          {loading && !slots ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">{Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="h-16" />)}</div>
          ) : err ? (
            <p className="text-sm text-destructive">{err}</p>
          ) : slots && (
            <>
              {groups.map((g) => (
                <div key={g.label}>
                  <p className="mb-2 text-xs font-medium text-muted-foreground">{g.label}</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                    {g.items.map((s) => {
                      const quiet = slots.recommended.includes(s.id);
                      return (
                        <button key={s.id} disabled={!s.available} onClick={() => setPick(s)}
                          className={`press relative rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${quiet ? "border-umber bg-blush/60 hover:bg-blush" : "border-border bg-card hover:border-clay"}`}>
                          {quiet && (
                            <span className="absolute -top-2 right-2 rounded-full bg-umber px-1.5 py-0.5 text-[10px] font-semibold text-paper">Quietest</span>
                          )}
                          <span className="tabular block text-sm font-semibold text-ink">{fmtTime(s.startsAt)}</span>
                          <span className="block text-xs text-muted-foreground">
                            {s.available ? `${s.predictedRange ? `${s.predictedRange[0]}–${s.predictedRange[1]}` : "—"} min` : "Full"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {upcoming.length === 0 && <Empty>{slots.slots.length ? "All times have passed for today. Pick another day." : "No times on this day."}</Empty>}
              <p className="pt-1 text-xs text-muted-foreground">Waits are estimates, not guarantees. Your appointment joins the queue when you check in at the centre.</p>
            </>
          )}
        </div>
      </div>

      <Dialog open={!!pick} onOpenChange={(o) => !o && setPick(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm your appointment</DialogTitle>
            <DialogDescription>
              {state.services.find((s) => s.id === serviceId)?.name} at {state.centres.find((c) => c.id === centreId)?.name}
            </DialogDescription>
          </DialogHeader>
          {pick && (
            <div className="grid grid-cols-2 gap-3">
              <Stat label="When" value={fmtTime(pick.startsAt)} hint={fmtDate(pick.startsAt)} />
              <Stat label="Predicted wait" value={pick.predictedRange ? `${pick.predictedRange[0]}–${pick.predictedRange[1]} min` : "—"} hint={`${pick.left} places left`} />
            </div>
          )}
          {!state.profile.email && <p className="text-sm text-warning">Add your email in your profile first. Booking will be refused without it.</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPick(null)}>Back</Button>
            <Button className="press" onClick={book} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Book this slot</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
