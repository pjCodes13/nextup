import { NextResponse } from "next/server";
import { fail, guard, ok } from "@/lib/server/http";

// The caller's own past tokens and appointments, with recorded waits (my_history() filters by auth.uid()).
export async function GET() {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  const { data, error } = await v.sb.rpc("my_history");
  if (error) return fail(error);
  return ok({ history: data });
}
