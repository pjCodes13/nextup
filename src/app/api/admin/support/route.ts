import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fail, guard, limited, ok, tooMany } from "@/lib/server/http";

export async function GET() {
  const v = await guard(["admin"]);
  if (v instanceof NextResponse) return v;
  const { data: tickets, error } = await v.sb
    .from("support_tickets")
    .select("id, ticket_no, citizen_id, category, subject, description, status, admin_response, created_at, updated_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return fail(error);
  const ids = [...new Set(tickets.map((t) => t.citizen_id))];
  const { data: people } = ids.length
    ? await v.sb.from("profiles").select("id, full_name, email").in("id", ids)
    : { data: [] as { id: string; full_name: string; email: string | null }[] };
  const byId = new Map((people ?? []).map((p) => [p.id, p]));
  return ok({
    tickets: tickets.map(({ citizen_id, ...t }) => ({ ...t, citizen: byId.get(citizen_id) ?? null })),
  });
}

const Body = z.object({
  ticketId: z.string().uuid(),
  status: z.enum(["submitted", "in_progress", "resolved"]),
  response: z.string().trim().max(2000).optional(),
});

export async function POST(req: NextRequest) {
  const v = await guard(["admin"]);
  if (v instanceof NextResponse) return v;
  if (limited(`ticket-admin:${v.user.id}`, 60)) return tooMany();
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  const { error } = await v.sb.rpc("admin_update_ticket", { p_ticket: p.data.ticketId, p_status: p.data.status, p_response: p.data.response ?? null });
  if (error) return fail(error);
  return ok({ ok: true });
}
