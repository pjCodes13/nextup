import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fail, guard, limited, ok, tooMany } from "@/lib/server/http";

// Citizens see only their own tickets (RLS) and create them through submit_ticket(),
// which also checks that any linked token/appointment belongs to them.
export async function GET() {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  const { data, error } = await v.sb
    .from("support_tickets")
    .select("id, ticket_no, category, subject, description, status, admin_response, created_at, updated_at, token_id, appointment_id")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return fail(error);
  return ok({ tickets: data });
}

const Body = z.object({
  category: z.enum(["booking", "token", "account", "feedback", "other"]),
  subject: z.string().trim().min(3, "Add a short subject").max(120),
  description: z.string().trim().min(10, "Describe the issue in a little more detail").max(2000),
  tokenId: z.string().uuid().nullable().optional(),
  appointmentId: z.string().uuid().nullable().optional(),
});

export async function POST(req: NextRequest) {
  const v = await guard(["citizen"]);
  if (v instanceof NextResponse) return v;
  if (limited(`ticket:${v.user.id}`, 5, 10 * 60_000)) return tooMany();
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? "Check the form." }, { status: 400 });
  const { data, error } = await v.sb.rpc("submit_ticket", {
    p_category: p.data.category,
    p_subject: p.data.subject,
    p_description: p.data.description,
    p_token: p.data.tokenId ?? null,
    p_appointment: p.data.appointmentId ?? null,
  });
  if (error) return fail(error);
  return ok({ ticketNo: data });
}
