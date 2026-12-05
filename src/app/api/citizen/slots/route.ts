import { NextResponse, type NextRequest } from "next/server";
import { fail, guard, isUuid, ok } from "@/lib/server/http";
import { getReference, istClock, projectedQueue } from "@/lib/server/queue";
import { predictWait } from "@/lib/ml/predict";

// Slots for one centre/service/day, each with a model-predicted wait from the
// projected queue at that time. The 3 lowest-wait available slots are recommended.
export async function GET(req: NextRequest) {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  const q = req.nextUrl.searchParams;
  const centreId = q.get("centreId");
  const serviceId = q.get("serviceId");
  const date = q.get("date") ?? "";
  if (!isUuid(centreId) || !isUuid(serviceId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Choose a centre, service and date." }, { status: 400 });
  }
  try {
    const { services } = await getReference();
    const svc = services.find((s) => s.id === serviceId);
    if (!svc) return NextResponse.json({ error: "Unknown service." }, { status: 400 });
    const from = new Date(`${date}T00:00:00+05:30`);
    const to = new Date(from.getTime() + 86400_000);
    const [slots, counters] = await Promise.all([
      v.sb.from("appointment_slots").select("id, starts_at, capacity, booked")
        .eq("centre_id", centreId).eq("service_type_id", serviceId)
        .gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()).order("starts_at"),
      v.sb.from("counters").select("id, service_type_id").eq("centre_id", centreId),
    ]);
    if (slots.error) throw slots.error;
    if (counters.error) throw counters.error;
    // planning assumption: every counter eligible for this service is staffed during opening hours
    const eligible = counters.data.filter((c) => c.service_type_id === null || c.service_type_id === serviceId).length;
    const now = Date.now();
    const rows = slots.data.map((s) => {
      const at = new Date(s.starts_at);
      const { hour, dayOfWeek } = istClock(at);
      const nearby = slots.data
        .filter((o) => Math.abs(new Date(o.starts_at).getTime() - at.getTime()) <= 30 * 60_000)
        .reduce((n, o) => n + o.booked, 0);
      const queue = projectedQueue(hour, dayOfWeek, svc.avg_service_min, eligible, nearby);
      const p = predictWait({ hour, dayOfWeek, service: svc.key, queueLength: queue, activeCounters: eligible, avgServiceMin: svc.avg_service_min });
      return {
        id: s.id,
        startsAt: s.starts_at,
        left: s.capacity - s.booked,
        available: s.capacity > s.booked && at.getTime() > now,
        projectedQueue: queue,
        predictedWait: p.available ? p.minutes : null,
        predictedRange: p.available ? [p.low, p.high] : null,
      };
    });
    const recommended = rows
      .filter((r) => r.available && r.predictedWait !== null)
      .sort((a, b) => a.predictedWait! - b.predictedWait!)
      .slice(0, 3)
      .map((r) => r.id);
    return ok({ slots: rows, recommended, eligibleCounters: eligible });
  } catch (e) {
    return fail(e);
  }
}
