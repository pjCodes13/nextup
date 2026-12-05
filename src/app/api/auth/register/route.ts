import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/server";
import { fail, limited, tooMany } from "@/lib/server/http";

// Citizen self-registration. Role is ALWAYS citizen (set by the database trigger);
// nothing in this request can make someone staff or admin.
// No SMS provider is configured, so phone numbers are stored as UNVERIFIED (phone_verified = false).
const Body = z.object({
  fullName: z.string().trim().min(2).max(80).regex(/^[\p{L} .'-]+$/u, "Use letters only"),
  phone: z.string().trim().regex(/^\+?[0-9]{10,15}$/, "Enter 10–15 digits, optional +"),
  age: z.coerce.number().int().min(1).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(10).max(72),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (limited(`reg:${ip}`, 5, 10 * 60_000)) return tooMany();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the highlighted fields.", fields: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const { fullName, phone, age, email, password } = parsed.data;
  try {
    const { error } = await supabaseAdmin().auth.admin.createUser({
      email,
      password,
      email_confirm: true, // no email provider in the demo; the address is used as a login id
      user_metadata: { full_name: fullName, phone, age },
    });
    if (error) {
      if (/already|exists|registered/i.test(error.message)) {
        return NextResponse.json({ error: "An account with this email already exists. Sign in instead." }, { status: 409 });
      }
      throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
