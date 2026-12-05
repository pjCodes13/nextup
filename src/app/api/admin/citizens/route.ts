import { NextResponse, type NextRequest } from "next/server";
import { fail, guard, ok } from "@/lib/server/http";

// Full citizen records: admins only (RLS policy "own profile" also allows is_admin()).
export async function GET(req: NextRequest) {
  const v = await guard(["admin"]);
  if (v instanceof NextResponse) return v;
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60).replace(/[%,()_\\]/g, "");
  try {
    let query = v.sb.from("profiles").select("id, full_name, phone, phone_verified, age, email, created_at")
      .order("created_at", { ascending: false }).limit(100);
    if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`);
    const { data, error } = await query;
    if (error) throw error;
    return ok({ citizens: data });
  } catch (e) {
    return fail(e);
  }
}
