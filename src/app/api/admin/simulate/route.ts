import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { guard, limited, ok, tooMany } from "@/lib/server/http";
import { predictWait, SERVICE_KEYS } from "@/lib/ml/predict";
import { istClock } from "@/lib/server/queue";

// What-if simulation: pure model inference. Never reads or writes live queue rows.
const Scenario = z.object({
  queueLength: z.number().int().min(0).max(500),
  activeCounters: z.number().int().min(0).max(50),
  avgServiceMin: z.number().min(0.5).max(120),
});
const Body = z.object({ service: z.enum(SERVICE_KEYS), current: Scenario, simulated: Scenario });

export async function POST(req: NextRequest) {
  const v = await guard(["admin"]);
  if (v instanceof NextResponse) return v;
  if (limited(`sim:${v.user.id}`, 120)) return tooMany();
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid scenario." }, { status: 400 });
  const clock = istClock();
  // outside opening hours the simulator evaluates at the nearest open hour, and says so
  const hour = Math.min(16.9, Math.max(9, clock.hour));
  const run = (s: z.infer<typeof Scenario>) => predictWait({ ...clock, hour, service: p.data.service, ...s });
  const cur = run(p.data.current);
  const sim = run(p.data.simulated);
  let diff: number | null = null;
  let pct: number | null = null;
  if (cur.available && sim.available) {
    diff = Math.round((sim.minutes - cur.minutes) * 10) / 10;
    pct = cur.minutes > 0.5 ? Math.round(((cur.minutes - sim.minutes) / cur.minutes) * 1000) / 10 : null;
  }
  return ok({ current: cur, simulated: sim, diff, improvementPct: pct, evaluatedHour: hour, clampedHour: hour !== clock.hour });
}
