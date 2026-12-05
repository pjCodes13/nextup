import { NextResponse } from "next/server";
import { fail, guard, ok } from "@/lib/server/http";
import { getReference, getStats, predictFromStat, recommendCounter } from "@/lib/server/queue";
import { modelMeta } from "@/lib/ml/predict";
import history from "@/lib/ml/synthetic-history.json";

export async function GET() {
  const v = await guard(["admin"]);
  if (v instanceof NextResponse) return v;
  try {
    const [{ centres, services }, stats, overview, tokens, records, counters] = await Promise.all([
      getReference(),
      getStats(v.sb),
      v.sb.rpc("admin_overview"),
      v.sb.from("queue_tokens").select("service_type_id, centre_id, status").gte("created_at", new Date(Date.now() - 7 * 86400_000).toISOString()),
      v.sb.from("service_records")
        .select("completed_at, actual_wait_min, predicted_wait_min, service_duration_min, is_synthetic, service_type_id, centre_id")
        .order("completed_at", { ascending: false }).limit(60),
      v.sb.from("counters").select("id, number, centre_id, service_type_id, is_open"),
    ]);
    if (overview.error) throw overview.error;
    if (tokens.error) throw tokens.error;
    if (records.error) throw records.error;

    const demand = services.map((s) => ({
      service: s.name,
      ...Object.fromEntries(centres.map((c) => [c.code, tokens.data.filter((t) => t.service_type_id === s.id && t.centre_id === c.id).length])),
    }));
    const live = stats.map((s) => {
      const svc = services.find((x) => x.id === s.service_type_id)!;
      const prediction = predictFromStat(s, svc.key, s.waiting).prediction;
      const closed = (counters.data ?? []).filter((c) => c.centre_id === s.centre_id && !c.is_open && (c.service_type_id === null || c.service_type_id === s.service_type_id));
      return { ...s, centre: centres.find((c) => c.id === s.centre_id)!.code, service: svc.name, serviceKey: svc.key, prediction, recommendation: recommendCounter(s, svc.key, prediction, closed) };
    });
    const pva = records.data
      .filter((r) => r.predicted_wait_min !== null)
      .reverse()
      .map((r, i) => ({ i: i + 1, predicted: Number(r.predicted_wait_min), actual: Number(r.actual_wait_min), synthetic: r.is_synthetic }));
    const liveErr = pva.filter((p) => !p.synthetic);
    const liveMae = liveErr.length ? liveErr.reduce((s, p) => s + Math.abs(p.predicted - p.actual), 0) / liveErr.length : null;

    return ok({
      overview: overview.data[0],
      demand,
      centres,
      live,
      predictedVsActual: pva,
      liveMae: liveMae === null ? null : Math.round(liveMae * 10) / 10,
      liveCount: liveErr.length,
      model: modelMeta,
      history,
    });
  } catch (e) {
    return fail(e);
  }
}
