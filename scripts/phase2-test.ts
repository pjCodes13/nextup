/**
 * Phase 2 tests against the real Supabase project: support tickets (P2), history (P6),
 * rescheduling (P9) and prediction ranges (P1). Creates throwaway users and deletes them.
 *   npx tsx scripts/phase2-test.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { predictWait } from "../src/lib/ml/predict";

const root = path.resolve(__dirname, "..");
for (const line of readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
}
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

let pass = 0;
let failCount = 0;
const check = (name: string, ok: boolean, detail = "") => {
  ok ? pass++ : failCount++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const created: string[] = [];
const PW = `P2-${Date.now()}-Aa1!`;
async function user(tag: string, role: "citizen" | "admin" | "staff" = "citizen") {
  const email = `p2test.${tag}.${Date.now()}@nextup-test.example`;
  const meta = role === "citizen" ? { full_name: `P2 ${tag}`, phone: "+919811100000", age: 30 } : { provisioned: true };
  const { data, error } = await admin.auth.admin.createUser({ email, password: PW, email_confirm: true, user_metadata: meta });
  if (error) throw error;
  created.push(data.user.id);
  const c = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await c.auth.signInWithPassword({ email, password: PW });
  if (s.error) throw s.error;
  return { id: data.user.id, c, email };
}

async function main() {
  const db = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
  await db.connect();
  const A = await user("a");
  const B = await user("b");
  const S = await user("s", "staff");
  const AD = await user("ad", "admin");
  await db.query("update user_roles set role='staff' where user_id=$1", [S.id]);
  await db.query("update user_roles set role='admin' where user_id=$1", [AD.id]);
  for (const u of [A, B]) await u.c.rpc("complete_profile", { p_email: u.email });

  // ── P1 ranges ──
  const p = predictWait({ hour: 11, dayOfWeek: 2, service: "documents", queueLength: 6, activeCounters: 2, avgServiceMin: 12 });
  check("P1 prediction has a range around it", p.available && p.low <= p.minutes && p.minutes <= p.high, p.available ? `${p.minutes} in ${p.low}-${p.high}` : "");

  // ── P2 tickets ──
  const ticket = await A.c.rpc("submit_ticket", { p_category: "booking", p_subject: "Need help", p_description: "My booking reference is not showing." });
  check("P2 citizen can submit a ticket", !ticket.error && /^T[0-9A-F]{7}$/.test(String(ticket.data)), ticket.error?.message ?? String(ticket.data));
  const tid = (await db.query("select id from support_tickets where ticket_no=$1", [ticket.data])).rows[0]?.id;
  check("P2 citizen sees own ticket", ((await A.c.from("support_tickets").select("id")).data ?? []).length === 1);
  check("P2 other citizen cannot see it", ((await B.c.from("support_tickets").select("id").eq("id", tid)).data ?? []).length === 0);
  check("P2 staff cannot see tickets", ((await S.c.from("support_tickets").select("id")).data ?? []).length === 0);
  const anon = createClient(URL, ANON, { auth: { persistSession: false } });
  const an = await anon.from("support_tickets").select("id");
  check("P2 anonymous cannot see tickets", !!an.error || (an.data ?? []).length === 0);
  const direct = await A.c.from("support_tickets").insert({ citizen_id: A.id, category: "other", subject: "x x x", description: "direct insert attempt" });
  check("P2 no direct inserts (must use function)", !!direct.error);
  const selfResolve = await A.c.rpc("admin_update_ticket", { p_ticket: tid, p_status: "resolved", p_response: "fixed it myself" });
  check("P2 citizen cannot update status", !!selfResolve.error);
  const slot = (await db.query("select id from appointment_slots where starts_at > now() + interval '3 days' and booked = 0 order by starts_at limit 1")).rows[0].id;
  const bBook = await B.c.rpc("book_appointment", { p_slot: slot });
  const bAppt = (await db.query("select id from appointments where citizen_id=$1 and status='booked'", [B.id])).rows[0]?.id;
  check("setup: B booked an appointment", !bBook.error && !!bAppt, bBook.error?.message);
  const linkOther = await A.c.rpc("submit_ticket", { p_category: "booking", p_subject: "Other booking", p_description: "Linking someone else's booking", p_appointment: bAppt });
  check("P2 cannot link another citizen's appointment", !!linkOther.error);
  const upd = await AD.c.rpc("admin_update_ticket", { p_ticket: tid, p_status: "in_progress", p_response: "We are looking into it." });
  check("P2 admin can reply and change status", !upd.error, upd.error?.message);
  const seen = (await A.c.from("support_tickets").select("status, admin_response").eq("id", tid).single()).data;
  check("P2 citizen sees the reply", seen?.status === "in_progress" && seen?.admin_response === "We are looking into it.");

  // ── P6 history ──
  const tok = await A.c.rpc("generate_token", { p_centre: (await db.query("select id from service_centres where code='NRTH'")).rows[0].id, p_service: (await db.query("select id from service_types where key='utility'")).rows[0].id });
  await A.c.rpc("cancel_token", { p_token: tok.data?.[0]?.token_id });
  const hA = await A.c.rpc("my_history");
  const hB = await B.c.rpc("my_history");
  check("P6 history shows own cancelled token", !hA.error && (hA.data ?? []).some((r: { kind: string; status: string }) => r.kind === "token" && r.status === "cancelled"), hA.error?.message);
  check("P6 history is private to the owner", !(hB.data ?? []).some((r: { ref: string }) => r.ref === tok.data?.[0]?.token_number));
  const anH = await anon.rpc("my_history");
  check("P6 anonymous cannot call history", !!anH.error);

  // ── P9 reschedule ──
  const other = (await db.query(
    "select s.id from appointment_slots s join appointment_slots o on o.id=$1 where s.centre_id=o.centre_id and s.service_type_id=o.service_type_id and s.id<>o.id and s.starts_at > now() + interval '3 days' and s.booked < s.capacity order by s.starts_at limit 1", [slot])).rows[0].id;
  const byA = await A.c.rpc("reschedule_appointment", { p_appt: bAppt, p_new_slot: other });
  check("P9 cannot reschedule someone else's booking", !!byA.error);
  const before = (await db.query("select booked from appointment_slots where id = any($1::uuid[]) order by id", [[slot, other]])).rows.map((r) => r.booked);
  const ok = await B.c.rpc("reschedule_appointment", { p_appt: bAppt, p_new_slot: other });
  const after = (await db.query("select id, booked from appointment_slots where id = any($1::uuid[])", [[slot, other]])).rows;
  const nowSlot = (await db.query("select slot_id from appointments where id=$1", [bAppt])).rows[0].slot_id;
  check("P9 owner can reschedule", !ok.error && nowSlot === other, ok.error?.message);
  check("P9 seat counts move atomically", after.find((r) => r.id === slot).booked === 0 && after.find((r) => r.id === other).booked >= 1, `before ${before.join(",")}`);
  // fill a slot then try to move into it: must fail and keep the current booking
  const full = (await db.query(
    "select s.id from appointment_slots s where s.centre_id=(select centre_id from appointment_slots where id=$1) and s.service_type_id=(select service_type_id from appointment_slots where id=$1) and s.id<>all($2::uuid[]) and s.starts_at > now() + interval '3 days' order by s.starts_at limit 1", [slot, [slot, other]])).rows[0].id;
  await db.query("update appointment_slots set booked = capacity where id=$1", [full]);
  const intoFull = await B.c.rpc("reschedule_appointment", { p_appt: bAppt, p_new_slot: full });
  const kept = (await db.query("select slot_id from appointments where id=$1", [bAppt])).rows[0].slot_id;
  check("P9 full slot rejected, original booking kept", !!intoFull.error && kept === other, intoFull.error?.message);
  await db.query("update appointment_slots set booked = (select count(*) from appointments a where a.slot_id = $1 and a.status in ('booked','checked_in')) where id=$1", [full]);

  // cleanup
  await B.c.rpc("cancel_appointment", { p_appt: bAppt });
  await db.query("delete from queue_tokens where citizen_id = any($1::uuid[])", [created]);
  await db.end();
}

main()
  .catch((e) => { failCount++; console.log("ERROR", e.message ?? e); })
  .finally(async () => {
    for (const id of created) await admin.auth.admin.deleteUser(id);
    console.log(`\n${pass} passed, ${failCount} failed`);
    process.exit(failCount ? 1 : 0);
  });
