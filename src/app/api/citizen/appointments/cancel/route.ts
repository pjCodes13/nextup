import { NextResponse, type NextRequest } from "next/server";
import { fail, guard, isUuid, limited, ok, tooMany } from "@/lib/server/http";

export async function POST(req: NextRequest) {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  if (limited(`bookc:${v.user.id}`, 10)) return tooMany();
  const b = await req.json().catch(() => null);
  if (!isUuid(b?.appointmentId)) return NextResponse.json({ error: "Invalid appointment." }, { status: 400 });
  const { error } = await v.sb.rpc("cancel_appointment", { p_appt: b.appointmentId }); // ownership in SQL
  if (error) return fail(error);
  return ok({ ok: true });
}
