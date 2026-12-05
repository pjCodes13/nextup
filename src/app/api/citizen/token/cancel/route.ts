import { NextResponse, type NextRequest } from "next/server";
import { fail, guard, isUuid, limited, ok, tooMany } from "@/lib/server/http";

export async function POST(req: NextRequest) {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  if (limited(`tokc:${v.user.id}`, 10)) return tooMany();
  const b = await req.json().catch(() => null);
  if (!isUuid(b?.tokenId)) return NextResponse.json({ error: "Invalid token." }, { status: 400 });
  const { error } = await v.sb.rpc("cancel_token", { p_token: b.tokenId }); // ownership checked in SQL
  if (error) return fail(error);
  return ok({ ok: true });
}
