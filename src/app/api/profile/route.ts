import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fail, guard, limited, ok, tooMany } from "@/lib/server/http";

export async function GET() {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  const { data, error } = await v.sb.from("profiles").select("full_name, phone, phone_verified, age, email").eq("id", v.user.id).single();
  if (error) return fail(error);
  return ok({ profile: data, loginEmail: v.user.email });
}

export async function POST(req: NextRequest) {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  if (limited(`profile:${v.user.id}`, 10)) return tooMany();
  const p = z.object({ email: z.string().trim().email().max(254) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const { error } = await v.sb.rpc("complete_profile", { p_email: p.data.email });
  if (error) return fail(error);
  return ok({ ok: true });
}
