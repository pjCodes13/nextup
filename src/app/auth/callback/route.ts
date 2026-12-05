import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { getViewer, homeFor } from "@/lib/server/auth";

// Lands here from: Google sign-in, the sign-up confirmation email, and the password-reset email.
// Exchanges the one-time code for a session cookie, then sends the user to the right place.
const SAFE_NEXT = new Set(["/reset-password", "/profile", "/citizen"]);

export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin));

  if (url.searchParams.get("error")) {
    return to(`/login?error=${encodeURIComponent(url.searchParams.get("error_description") ?? "Sign-in was cancelled.")}`);
  }
  if (!code) return to("/login?error=" + encodeURIComponent("That link is invalid or has expired."));

  const sb = await supabaseServer();
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) {
    return to("/login?error=" + encodeURIComponent("That link has expired or was already used. Please try again."));
  }

  if (next && SAFE_NEXT.has(next)) return to(next);

  const v = await getViewer();
  if (v?.role === "citizen") {
    const { data } = await v.sb.from("profiles").select("phone, age, email").eq("id", v.user.id).maybeSingle();
    if (!data?.phone || !data?.age || !data?.email) return to("/profile");
  }
  return to(homeFor(v?.role ?? null));
}
