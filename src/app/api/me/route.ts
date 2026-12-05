import { getViewer, homeFor } from "@/lib/server/auth";
import { ok } from "@/lib/server/http";

export async function GET() {
  const v = await getViewer();
  if (!v) return ok({ signedIn: false });
  return ok({ signedIn: true, role: v.role, home: homeFor(v.role) });
}
