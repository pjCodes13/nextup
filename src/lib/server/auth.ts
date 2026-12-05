import "server-only";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export type Role = "citizen" | "staff" | "admin";

/** The signed-in user with their TRUSTED role (from user_roles, never from the client). */
export async function getViewer() {
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser(); // validates the JWT with Supabase Auth
  if (!user) return null;
  const { data: r } = await sb.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();
  const role = (r?.role ?? null) as Role | null;
  let centres: string[] = [];
  if (role === "staff") {
    const { data } = await sb.from("staff_assignments").select("centre_id").eq("user_id", user.id);
    centres = (data ?? []).map((d) => d.centre_id as string);
  }
  return { sb, user, role, centres };
}
export type Viewer = NonNullable<Awaited<ReturnType<typeof getViewer>>>;

export const homeFor = (role: Role | null) =>
  role === "admin" ? "/admin" : role === "staff" ? "/staff" : role === "citizen" ? "/citizen" : "/login";

/** For server components: redirect if the role does not match. */
export async function requirePage(role: Role) {
  const v = await getViewer();
  if (!v) redirect("/login");
  if (v.role !== role) redirect(homeFor(v.role));
  return v;
}
