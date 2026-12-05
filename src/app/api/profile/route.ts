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

const Body = z.object({
  email: z.string().trim().email().max(254),
  phone: z.string().trim().regex(/^\+?[0-9]{10,15}$/).optional(),
  age: z.coerce.number().int().min(1).max(120).optional(),
});

export async function POST(req: NextRequest) {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  if (limited(`profile:${v.user.id}`, 10)) return tooMany();
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) {
    const field = p.error.issues[0]?.path[0];
    const msg = field === "phone" ? "Enter a phone number with 10–15 digits." : field === "age" ? "Enter a valid age." : "Enter a valid email address.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  const { error } = await v.sb.rpc("complete_profile", { p_email: p.data.email, p_phone: p.data.phone ?? null, p_age: p.data.age ?? null });
  if (error) return fail(error);
  return ok({ ok: true });
}
