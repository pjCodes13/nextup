import { NextResponse, type NextRequest } from "next/server";
import { fail, guard, isUuid, limited, ok, tooMany } from "@/lib/server/http";

export async function POST(req: NextRequest) {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  if (limited(`book:${v.user.id}`, 8)) return tooMany();
  const b = await req.json().catch(() => null);
  if (!isUuid(b?.slotId)) return NextResponse.json({ error: "Choose a slot." }, { status: 400 });
  // email requirement, capacity and duplicate checks are enforced atomically in book_appointment()
  const { data, error } = await v.sb.rpc("book_appointment", { p_slot: b.slotId });
  if (error) return fail(error);
  const { data: a } = await v.sb.from("appointments").select("ref_code").eq("id", data).single();
  return ok({ ref: a?.ref_code });
}
