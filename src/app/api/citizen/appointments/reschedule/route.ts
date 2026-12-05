import { NextResponse, type NextRequest } from "next/server";
import { fail, guard, isUuid, limited, ok, tooMany } from "@/lib/server/http";

// Atomic: reschedule_appointment() moves the booking in one transaction, so a failure keeps the original slot.
export async function POST(req: NextRequest) {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  if (limited(`resched:${v.user.id}`, 8)) return tooMany();
  const b = await req.json().catch(() => null);
  if (!isUuid(b?.appointmentId) || !isUuid(b?.slotId)) return NextResponse.json({ error: "Choose a new time." }, { status: 400 });
  const { error } = await v.sb.rpc("reschedule_appointment", { p_appt: b.appointmentId, p_new_slot: b.slotId });
  if (error) return fail(error);
  return ok({ ok: true });
}
