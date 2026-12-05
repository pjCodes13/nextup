import { NextResponse } from "next/server";
import { fail, guard, ok } from "@/lib/server/http";
import { getReference, getStats, predictFromStat } from "@/lib/server/queue";

// Everything here is read with the citizen's own session, so RLS limits it to their rows.
export async function GET() {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  try {
    const [{ centres, services }, stats, profile, tokens, appts] = await Promise.all([
      getReference(),
      getStats(v.sb),
      v.sb.from("profiles").select("full_name, email, phone_verified").eq("id", v.user.id).single(),
      v.sb.from("queue_tokens")
        .select("id, token_number, centre_id, service_type_id, kind, status, counter_id, checked_in_at, called_at, completed_at")
        .order("created_at", { ascending: false }).limit(5),
      v.sb.from("appointments")
        .select("id, ref_code, centre_id, service_type_id, status, appointment_slots(starts_at)")
        .in("status", ["booked", "checked_in"]).order("created_at", { ascending: false }),
    ]);
    if (profile.error) throw profile.error;
    if (tokens.error) throw tokens.error;
    if (appts.error) throw appts.error;

    const active = tokens.data.find((t) => t.status === "waiting" || t.status === "serving") ?? null;
    let live = null;
    if (active) {
      const stat = stats.find((s) => s.centre_id === active.centre_id && s.service_type_id === active.service_type_id)!;
      const svc = services.find((s) => s.id === active.service_type_id)!;
      let counterNumber: number | null = null;
      if (active.counter_id) {
        const { data } = await v.sb.from("counters").select("number").eq("id", active.counter_id).single();
        counterNumber = data?.number ?? null;
      }
      let ahead = 0;
      if (active.status === "waiting") {
        const { data, error } = await v.sb.rpc("my_token_position", { p_token: active.id });
        if (error) throw error;
        ahead = data?.[0]?.ahead ?? 0;
      }
      const { prediction } = predictFromStat(stat, svc.key, ahead);
      live = {
        ahead,
        nowServing: stat.now_serving,
        openCounters: stat.open_counters,
        waitingTotal: stat.waiting,
        counterNumber,
        prediction: active.status === "waiting" ? prediction : null,
      };
    }
    // the most recent finished token, so the UI can show "completed" / "skipped" once
    const last = tokens.data.find((t) => t !== active && ["completed", "skipped", "cancelled"].includes(t.status)) ?? null;

    return ok({
      profile: profile.data,
      centres,
      services,
      active,
      live,
      last,
      appointments: appts.data.map((a) => ({
        id: a.id,
        ref: a.ref_code,
        centreId: a.centre_id,
        serviceId: a.service_type_id,
        status: a.status,
        startsAt: (a.appointment_slots as unknown as { starts_at: string } | null)?.starts_at ?? null,
      })),
    });
  } catch (e) {
    return fail(e);
  }
}
