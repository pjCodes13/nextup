"use client";
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, BrainCircuit, FlaskConical, Lock, Loader2, Search, Users } from "lucide-react";
import { AppShell, Empty, Panel, SyncBadge, Wait } from "@/components/app-shell";
import { NativeSelect, Stat } from "@/components/fields";
import { post, useLive } from "@/components/live";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SupportAdmin } from "./support";

type Pred = { available: boolean; minutes?: number; low?: number; high?: number; supported?: boolean; warnings?: string[]; reason?: string };
type M = { mae: number; rmse: number; r2: number; n: number };
type Data = {
  overview: { served: number; served_synthetic: number; avg_wait: number | null; open_counters: number; waiting: number; citizens: number; appointments_active: number };
  demand: Record<string, string | number>[];
  centres: { id: string; code: string; name: string }[];
  live: { centre: string; centre_id: string; service: string; serviceKey: string; service_type_id: string; waiting: number; open_counters: number; avg_service_min: number; prediction: Pred; recommendation: { counterNumber: number; afterRange: [number, number]; improvementPct: number | null } | null }[];
  predictedVsActual: { i: number; predicted: number; actual: number; synthetic: boolean }[];
  liveMae: number | null;
  liveCount: number;
  model: { version: string; metrics: { validation: M; test: M }; data_note: string; split: { train: number; validation: number; test: number; method: string }; supported_ranges: Record<string, [number, number]>; trained_rows: number };
};

const AX = { fontSize: 12, fill: "#6b524e" };
const TT = { contentStyle: { borderRadius: 12, border: "1px solid #e5d5d1", fontSize: 12 } };
const CENTRE_COLORS = ["#523E3B", "#C39E99"];

export default function AdminDashboard() {
  const { data, loading, error, channel, syncedAt } = useLive<Data>("/api/admin/overview", { pollMs: 20_000 });
  if (!data) {
    return (
      <AppShell role="Administrator" title={loading ? "Loading analytics…" : "Could not load analytics"}>
        {loading ? <div className="grid gap-4 md:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-28" />)}</div> : <Empty>{error}</Empty>}
      </AppShell>
    );
  }
  const o = data.overview;
  return (
    <AppShell role="Administrator" title="Operations overview" subtitle="Live queue health, model accuracy and protected citizen records across all centres." actions={<SyncBadge channel={channel} syncedAt={syncedAt} />}>
      <Tabs defaultValue="overview">
        <TabsList className="mb-6">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="sim">What-if simulator</TabsTrigger>
          <TabsTrigger value="citizens">Citizens</TabsTrigger>
          <TabsTrigger value="support">Support</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Citizens served" value={o.served} hint={o.served_synthetic ? `includes ${o.served_synthetic} synthetic demo records` : "from live records"} />
            <Stat label="Avg actual wait" value={o.avg_wait === null ? "—" : `${o.avg_wait} min`} hint="check-in → called" />
            <Stat label="Open counters" value={o.open_counters} hint={`${o.waiting} citizens waiting now`} />
            <Stat label="Active bookings" value={o.appointments_active} hint={`${o.citizens} registered citizens`} />
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <Panel title="Predicted vs actual wait (minutes)" icon={<Activity className="size-4" />} className="lg:col-span-3">
              {data.predictedVsActual.length ? (
                <>
                  <div className="h-72">
                    <ResponsiveContainer>
                      <LineChart data={data.predictedVsActual} margin={{ left: -16, right: 8, top: 8 }}>
                        <CartesianGrid stroke="#f0e5e2" vertical={false} />
                        <XAxis dataKey="i" tick={AX} tickLine={false} axisLine={false} label={{ value: "Completed tokens (oldest → newest)", position: "insideBottom", offset: -2, ...AX }} height={36} />
                        <YAxis tick={AX} tickLine={false} axisLine={false} />
                        <Tooltip {...TT} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Line type="monotone" dataKey="predicted" name="Predicted" stroke="#C39E99" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="actual" name="Actual" stroke="#523E3B" strokeWidth={2} dot={{ r: 2 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Initial prediction recorded at check-in vs observed wait. {data.predictedVsActual.filter((p) => p.synthetic).length} of {data.predictedVsActual.length} points are synthetic demo records.
                    {data.liveMae !== null && ` Live MAE so far: ${data.liveMae} min over ${data.liveCount} real tokens.`}
                  </p>
                </>
              ) : (
                <Empty>Complete a few tokens to compare predictions with reality.</Empty>
              )}
            </Panel>

            <Panel title="Model evaluation" icon={<BrainCircuit className="size-4" />} className="lg:col-span-2">
              <div className="grid grid-cols-3 gap-3">
                <Stat label="MAE" value={`${data.model.metrics.test.mae}`} hint="minutes" />
                <Stat label="RMSE" value={`${data.model.metrics.test.rmse}`} hint="minutes" />
                <Stat label="R²" value={data.model.metrics.test.r2.toFixed(3)} hint="test split" />
              </div>
              <dl className="mt-4 grid grid-cols-[120px_1fr] gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">Model</dt><dd className="font-mono text-xs leading-5">{data.model.version} · Random Forest</dd>
                <dt className="text-muted-foreground">Validation</dt><dd className="tabular">MAE {data.model.metrics.validation.mae} · R² {data.model.metrics.validation.r2}</dd>
                <dt className="text-muted-foreground">Split</dt><dd className="tabular">{data.model.split.train}/{data.model.split.validation}/{data.model.split.test} chronological</dd>
                <dt className="text-muted-foreground">Training rows</dt><dd className="tabular">{data.model.trained_rows}</dd>
              </dl>
              <p className="mt-4 rounded-lg bg-warning/10 p-3 text-xs text-ink">{data.model.data_note}</p>
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <Panel title="Service demand, last 7 days (tokens)" icon={<Activity className="size-4" />} className="lg:col-span-2">
              <div className="h-64">
                <ResponsiveContainer>
                  <BarChart data={data.demand} margin={{ left: -16, right: 8, top: 8 }}>
                    <CartesianGrid stroke="#f0e5e2" vertical={false} />
                    <XAxis dataKey="service" tick={AX} tickLine={false} axisLine={false} interval={0} tickFormatter={(v: string) => v.split(" ")[0]} />
                    <YAxis tick={AX} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip {...TT} cursor={{ fill: "#f4ecea" }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {data.centres.map((c, i) => <Bar key={c.code} dataKey={c.code} name={c.name.split(" ")[0]} fill={CENTRE_COLORS[i % 2]} radius={[6, 6, 0, 0]} />)}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Live queues" icon={<Users className="size-4" />} className="lg:col-span-3">
              <div className="-mx-2 overflow-x-auto">
                <table className="w-full min-w-[480px] text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr><th className="px-2 py-2">Centre</th><th className="px-2">Service</th><th className="px-2">Waiting</th><th className="px-2">Counters</th><th className="px-2">Predicted wait</th><th className="px-2">Suggestion</th></tr>
                  </thead>
                  <tbody>
                    {data.live.map((l) => (
                      <tr key={l.centre + l.service} className="border-t border-border/70">
                        <td className="px-2 py-2 font-medium">{l.centre}</td>
                        <td className="px-2">{l.service}</td>
                        <td className="tabular px-2">{l.waiting}</td>
                        <td className="tabular px-2">{l.open_counters}</td>
                        <td className="px-2"><Wait p={l.prediction} /></td>
                        <td className="px-2 text-xs">{l.recommendation ? <span className="text-warning">Open counter {l.recommendation.counterNumber} → {l.recommendation.afterRange[0]}–{l.recommendation.afterRange[1]} min{l.recommendation.improvementPct !== null ? ` (−${l.recommendation.improvementPct}%)` : ""}</span> : <span className="text-muted-foreground">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        </TabsContent>

        <TabsContent value="sim"><Simulator data={data} /></TabsContent>
        <TabsContent value="citizens"><Citizens /></TabsContent>
        <TabsContent value="support"><SupportAdmin /></TabsContent>
      </Tabs>
    </AppShell>
  );
}

type SimResult = { current: Pred; simulated: Pred; diff: number | null; improvementPct: number | null; clampedHour: boolean; evaluatedHour: number };

function Slider({ label, value, min, max, step = 1, onChange, unit }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void; unit?: string }) {
  const id = label.replace(/\s/g, "-");
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <label htmlFor={id} className="font-medium">{label}</label>
        <span className="tabular font-semibold text-cocoa">{value}{unit}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-2 w-full accent-[#523E3B]" />
    </div>
  );
}

function Simulator({ data }: { data: Data }) {
  const [rowKey, setRowKey] = useState(`${data.live[0]?.centre_id}:${data.live[0]?.service_type_id}`);
  const row = data.live.find((l) => `${l.centre_id}:${l.service_type_id}` === rowKey) ?? data.live[0];
  const serviceKey = row.serviceKey;
  const current = { queueLength: row.waiting, activeCounters: row.open_counters, avgServiceMin: Math.round(row.avg_service_min * 10) / 10 };
  const [sim, setSim] = useState(current);
  const [res, setRes] = useState<SimResult | null>(null);
  const [busy, setBusy] = useState(false);

  // reset scenario when the selected queue changes
  useEffect(() => {
    setSim({ queueLength: Math.max(row.waiting, 8), activeCounters: Math.max(row.open_counters, 1) + 1, avgServiceMin: Math.round(row.avg_service_min * 10) / 10 });
  }, [rowKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        setRes(await post<SimResult>("/api/admin/simulate", { service: serviceKey, current, simulated: sim }));
      } catch {
        setRes(null);
      } finally {
        setBusy(false);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [sim, rowKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const chart = res ? [
    { name: "Current", wait: res.current.available ? res.current.minutes : 0 },
    { name: "Simulated", wait: res.simulated.available ? res.simulated.minutes : 0 },
  ] : [];
  const warnings = [...(res?.simulated.warnings ?? [])];

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Panel title="Scenario" icon={<FlaskConical className="size-4" />} className="lg:col-span-2">
        <NativeSelect id="sim-row" label="Start from live queue" value={rowKey} onChange={setRowKey}>
          {data.live.map((l) => <option key={l.centre_id + l.service_type_id} value={`${l.centre_id}:${l.service_type_id}`}>{l.centre} · {l.service}</option>)}
        </NativeSelect>
        <p className="mt-3 text-xs text-muted-foreground">Current: {current.queueLength} waiting · {current.activeCounters} counters · {current.avgServiceMin} min avg</p>
        <div className="mt-6 space-y-6">
          <Slider label="Queue length" value={sim.queueLength} min={0} max={80} onChange={(n) => setSim({ ...sim, queueLength: n })} />
          <Slider label="Active counters" value={sim.activeCounters} min={0} max={8} onChange={(n) => setSim({ ...sim, activeCounters: n })} />
          <Slider label="Avg service duration" value={sim.avgServiceMin} min={2} max={30} step={0.5} unit=" min" onChange={(n) => setSim({ ...sim, avgServiceMin: n })} />
        </div>
        <p className="mt-6 flex items-center gap-2 text-xs text-muted-foreground"><Lock className="size-3" /> Simulation only — live queues and counters are never changed.</p>
      </Panel>
      <Panel title="Model output" icon={<BrainCircuit className="size-4" />} className="lg:col-span-3" action={busy ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : null}>
        {res ? (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Current" value={res.current.available ? `${Math.round(res.current.minutes!)}m` : "N/A"} hint={res.current.available ? `range ${res.current.low}–${res.current.high} min` : "no counters"} />
              <Stat label="Simulated" value={res.simulated.available ? `${Math.round(res.simulated.minutes!)}m` : "N/A"} hint={res.simulated.available ? `range ${res.simulated.low}–${res.simulated.high} min` : "no counters"} />
              <Stat label="Difference" value={res.diff === null ? "—" : `${res.diff > 0 ? "+" : ""}${res.diff}m`} />
              <Stat label="Improvement" value={res.improvementPct === null ? "—" : `${res.improvementPct}%`} hint={res.improvementPct === null ? "not applicable" : res.improvementPct >= 0 ? "shorter wait" : "longer wait"} />
            </div>
            <div className="mt-6 h-56">
              <ResponsiveContainer>
                <BarChart data={chart} layout="vertical" margin={{ left: 8, right: 24 }}>
                  <CartesianGrid stroke="#f0e5e2" horizontal={false} />
                  <XAxis type="number" tick={AX} tickLine={false} axisLine={false} unit="m" />
                  <YAxis type="category" dataKey="name" tick={AX} tickLine={false} axisLine={false} width={80} />
                  <Tooltip {...TT} cursor={{ fill: "#f4ecea" }} formatter={(v) => [`${v} min`, "Predicted wait"]} />
                  <Bar dataKey="wait" fill="#916B66" radius={[0, 8, 8, 0]} barSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {(!res.simulated.available || warnings.length > 0 || res.clampedHour) && (
              <ul className="mt-4 space-y-1 rounded-lg bg-warning/10 p-3 text-xs text-ink">
                {!res.simulated.available && <li>Zero counters: the service would be unavailable.</li>}
                {warnings.map((w) => <li key={w}>Unsupported input: {w} The model may extrapolate poorly.</li>)}
                {res.clampedHour && <li>Outside opening hours: evaluated at {res.evaluatedHour.toFixed(1)}h.</li>}
              </ul>
            )}
          </>
        ) : (
          <Skeleton className="h-64" />
        )}
      </Panel>
    </div>
  );
}

function Citizens() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<{ id: string; full_name: string; phone: string | null; phone_verified: boolean; age: number | null; email: string | null; created_at: string }[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`/api/admin/citizens?q=${encodeURIComponent(q)}`, { cache: "no-store" })
        .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setRows(j.citizens); })
        .catch((e) => setErr(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <Panel title="Protected citizen records" icon={<Lock className="size-4" />}
      action={<div className="relative w-56"><Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" /><Input aria-label="Search citizens" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" /></div>}>
      <p className="mb-4 text-xs text-muted-foreground">Visible to administrators only (enforced by row-level security). All demo records are fictional.</p>
      {err ? <Empty>{err}</Empty> : !rows ? <Skeleton className="h-40" /> : rows.length ? (
        <div className="-mx-2 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr><th className="px-2 py-2">Name</th><th className="px-2">Phone</th><th className="px-2">Age</th><th className="px-2">Email</th><th className="px-2">Joined</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border/70">
                  <td className="px-2 py-2 font-medium">{r.full_name}</td>
                  <td className="tabular px-2">{r.phone ?? "—"} {r.phone && <span className="text-xs text-muted-foreground">{r.phone_verified ? "✓" : "(unverified)"}</span>}</td>
                  <td className="tabular px-2">{r.age}</td>
                  <td className="px-2">{r.email ?? <span className="text-muted-foreground">—</span>}</td>
                  <td className="tabular px-2 text-muted-foreground">{new Date(r.created_at).toLocaleDateString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>No citizens match.</Empty>}
    </Panel>
  );
}
