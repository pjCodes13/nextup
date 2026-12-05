import { NextResponse, type NextRequest } from "next/server";
import { fail, guard, ok } from "@/lib/server/http";
import { loadBoard } from "@/lib/server/board";

export async function GET(req: NextRequest) {
  const v = await guard(["staff"]);
  if (v instanceof NextResponse) return v;
  const centreId = req.nextUrl.searchParams.get("centreId") ?? v.centres[0];
  if (!centreId || !v.centres.includes(centreId)) return NextResponse.json({ error: "Not your centre." }, { status: 403 });
  try {
    const [board, appts] = await Promise.all([
      loadBoard(v.sb, centreId),
      v.sb.rpc("staff_upcoming_appointments", { p_centre: centreId }),
    ]);
    if (appts.error) throw appts.error;
    return ok({ ...board, appointments: appts.data, myCentres: v.centres });
  } catch (e) {
    return fail(e);
  }
}
