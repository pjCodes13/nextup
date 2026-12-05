import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fail, guard, limited, ok, tooMany } from "@/lib/server/http";
import { getReference, getStats, predictFromStat, recordInitialPrediction } from "@/lib/server/queue";

const id = z.string().uuid();
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("call_next"), centreId: id, counterId: id }),
  z.object({ action: z.literal("complete"), centreId: id, tokenId: id, counterId: id, autoNext: z.boolean().optional() }),
  z.object({ action: z.literal("skip"), centreId: id, tokenId: id }),
  z.object({ action: z.literal("walk_in"), centreId: id, serviceId: id }),
  z.object({ action: z.literal("check_in"), centreId: id, ref: z.string().trim().regex(/^A[0-9A-F]{7}$/i, "Reference looks like A1B2C3D4") }),
  z.object({ action: z.literal("open"), centreId: id, counterId: id }),
  z.object({ action: z.literal("close"), centreId: id, counterId: id }),
]);

async function predictNew(sb: Parameters<typeof getStats>[0], centreId: string, serviceId: string, tokenId: string) {
  const [{ services }, stats] = await Promise.all([getReference(), getStats(sb)]);
  const stat = stats.find((s) => s.centre_id === centreId && s.service_type_id === serviceId)!;
  const svc = services.find((s) => s.id === serviceId)!;
  const { input, prediction } = predictFromStat(stat, svc.key, Math.max(0, stat.waiting - 1));
  await recordInitialPrediction(tokenId, input, prediction);
  return prediction;
}

export async function POST(req: NextRequest) {
  const v = await guard(["staff"]);
  if (v instanceof NextResponse) return v;
  if (limited(`staff:${v.user.id}`, 90)) return tooMany();
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const b = p.data;
  // fast path check; the SQL functions re-check centre membership themselves
  if (!v.centres.includes(b.centreId)) return NextResponse.json({ error: "Not your centre." }, { status: 403 });
  const sb = v.sb;
  try {
    switch (b.action) {
      case "call_next": {
        const { data, error } = await sb.rpc("staff_call_next", { p_counter: b.counterId });
        if (error) throw error;
        return ok({ called: data !== null, message: data ? "Next token called." : "No one is waiting for this counter." });
      }
      case "complete": {
        const { error } = await sb.rpc("staff_complete", { p_token: b.tokenId });
        if (error) throw error;
        if (b.autoNext) {
          const n = await sb.rpc("staff_call_next", { p_counter: b.counterId });
          if (n.error) throw n.error;
          return ok({ message: n.data ? "Completed. Next token assigned automatically." : "Completed. Queue is empty." });
        }
        return ok({ message: "Service completed." });
      }
      case "skip": {
        const { error } = await sb.rpc("staff_skip", { p_token: b.tokenId });
        if (error) throw error;
        return ok({ message: "Token skipped." });
      }
      case "walk_in": {
        const { data, error } = await sb.rpc("staff_walk_in", { p_centre: b.centreId, p_service: b.serviceId });
        if (error) throw error;
        const t = data[0] as { token_id: string; token_number: string };
        const prediction = await predictNew(sb, b.centreId, b.serviceId, t.token_id);
        return ok({ message: `Walk-in token ${t.token_number} issued.`, tokenNumber: t.token_number, prediction });
      }
      case "check_in": {
        const { data, error } = await sb.rpc("staff_check_in", { p_centre: b.centreId, p_ref: b.ref });
        if (error) throw error;
        const t = data[0] as { token_id: string; token_number: string };
        const { data: tok } = await sb.rpc("staff_board", { p_centre: b.centreId });
        const svcId = (tok as { id: string; service_type_id: string }[]).find((x) => x.id === t.token_id)?.service_type_id;
        if (svcId) await predictNew(sb, b.centreId, svcId, t.token_id);
        return ok({ message: `Checked in. Token ${t.token_number} joins the queue.`, tokenNumber: t.token_number });
      }
      case "open":
      case "close": {
        const { error } = await sb.rpc("staff_set_counter", { p_counter: b.counterId, p_open: b.action === "open" });
        if (error) throw error;
        return ok({ message: b.action === "open" ? "Counter opened." : "Counter closed." });
      }
    }
  } catch (e) {
    return fail(e);
  }
}
