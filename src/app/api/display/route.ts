import { NextResponse, type NextRequest } from "next/server";
import { fail, guard, ok } from "@/lib/server/http";
import { loadBoard } from "@/lib/server/board";

// Public display feed: token numbers, counter numbers and waits only. Staff session required.
export async function GET(req: NextRequest) {
  const v = await guard(["staff"]);
  if (v instanceof NextResponse) return v;
  const centreId = req.nextUrl.searchParams.get("centreId") ?? v.centres[0];
  if (!centreId || !v.centres.includes(centreId)) return NextResponse.json({ error: "Not your centre." }, { status: 403 });
  try {
    const b = await loadBoard(v.sb, centreId);
    const counterNo = (id: string | null) => b.counters.find((c) => c.id === id)?.number ?? null;
    const svcName = (id: string) => b.services.find((s) => s.id === id)?.name ?? "";
    return ok({
      centre: { name: b.centre.name },
      serving: b.serving.map((t) => ({ token: t.token_number, counter: counterNo(t.counter_id), service: svcName(t.service_type_id) })),
      upcoming: b.waiting.slice(0, 10).map((t) => ({
        token: t.token_number,
        service: svcName(t.service_type_id),
        wait: t.prediction.available ? t.prediction.minutes : null,
        range: t.prediction.available ? [t.prediction.low, t.prediction.high] : null,
      })),
      services: b.perService.map((p) => ({
        name: svcName(p.serviceId),
        waiting: p.waiting,
        openCounters: p.openCounters,
        wait: p.prediction.available ? p.prediction.minutes : null,
        range: p.prediction.available ? [p.prediction.low, p.prediction.high] : null,
      })),
      openCounters: b.counters.filter((c) => c.is_open).map((c) => c.number),
    });
  } catch (e) {
    return fail(e);
  }
}
