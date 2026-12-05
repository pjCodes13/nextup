import { NextResponse, type NextRequest } from "next/server";
import { fail, guard, isUuid, limited, ok, tooMany } from "@/lib/server/http";
import { getReference, getStats, predictFromStat, recordInitialPrediction } from "@/lib/server/queue";

export async function POST(req: NextRequest) {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  if (limited(`tok:${v.user.id}`, 6)) return tooMany();
  const b = await req.json().catch(() => null);
  if (!isUuid(b?.centreId) || !isUuid(b?.serviceId)) return NextResponse.json({ error: "Choose a centre and service." }, { status: 400 });
  try {
    const { data, error } = await v.sb.rpc("generate_token", { p_centre: b.centreId, p_service: b.serviceId });
    if (error) throw error;
    const t = data[0] as { token_id: string; token_number: string };
    // initial prediction recorded before service begins (for predicted-vs-actual evaluation)
    const [{ services }, stats] = await Promise.all([getReference(), getStats(v.sb)]);
    const stat = stats.find((s) => s.centre_id === b.centreId && s.service_type_id === b.serviceId)!;
    const svc = services.find((s) => s.id === b.serviceId)!;
    const { input, prediction } = predictFromStat(stat, svc.key, Math.max(0, stat.waiting - 1));
    await recordInitialPrediction(t.token_id, input, prediction);
    return ok({ tokenNumber: t.token_number, prediction });
  } catch (e) {
    return fail(e);
  }
}
