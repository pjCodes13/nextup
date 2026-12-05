import { NextResponse, type NextRequest } from "next/server";
import { getReference, getStats, predictFromStat } from "@/lib/server/queue";
import { supabaseAnon } from "@/lib/supabase/server";
import { fail, limited, tooMany } from "@/lib/server/http";

// Anonymous aggregate information only: counts and predicted waits, no tokens tied to people.
export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (limited(`pub:${ip}`, 60)) return tooMany();
  try {
    const [{ centres, services }, stats, served] = await Promise.all([getReference(), getStats(), supabaseAnon().rpc("public_served_today")]);
    const rows = stats.map((s) => {
      const svc = services.find((x) => x.id === s.service_type_id)!;
      const { prediction } = predictFromStat(s, svc.key, s.waiting);
      return {
        centreId: s.centre_id,
        serviceId: s.service_type_id,
        waiting: s.waiting,
        serving: s.serving,
        openCounters: s.open_counters,
        avgServiceMin: s.avg_service_min,
        nowServing: s.now_serving,
        prediction,
      };
    });
    return NextResponse.json(
      { centres, services, rows, servedToday: served.data ?? 0, updatedAt: new Date().toISOString() },
      { headers: { "Cache-Control": "public, s-maxage=5, stale-while-revalidate=10" } },
    );
  } catch (e) {
    return fail(e);
  }
}
