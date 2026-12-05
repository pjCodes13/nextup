/**
 * Data-isolation, authorisation and concurrency tests against the REAL Supabase project.
 * Creates throwaway users, runs every check with their own JWTs (anon key + RLS),
 * then deletes them.   Run:  npx tsx scripts/security-test.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";

const root = path.resolve(__dirname, "..");
for (const line of readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
}
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const anon = () => createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });

let pass = 0;
let failCount = 0;
const results: string[] = [];
function check(name: string, ok: boolean, detail = "") {
  if (ok) pass++;
  else failCount++;
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

const created: string[] = [];
const PW = `T3st-${Date.now()}-x!`;
async function user(tag: string, meta: Record<string, unknown>) {
  const email = `sectest.${tag}.${Date.now()}@nextup-test.example`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PW, email_confirm: true, user_metadata: meta });
  if (error) throw error;
  created.push(data.user.id);
  const c = anon();
  const s = await c.auth.signInWithPassword({ email, password: PW });
  if (s.error) throw s.error;
  return { id: data.user.id, c };
}

async function main() {
  const db = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
  await db.connect();
  const centres = (await db.query("select id, code from service_centres order by code")).rows;
  const nrth = centres.find((c) => c.code === "NRTH").id;
  const lksd = centres.find((c) => c.code === "LKSD").id;
  const svc = (await db.query("select id from service_types where key='utility'")).rows[0].id;

  const A = await user("a", { full_name: "Test Citizen A", phone: "+919811111111", age: 30 });
  const B = await user("b", { full_name: "Test Citizen B", phone: "+919822222222", age: 40 });
  const S = await user("s", { provisioned: true });
  await db.query("update user_roles set role='staff' where user_id=$1", [S.id]);
  await db.query("insert into staff_assignments (user_id, centre_id) values ($1,$2)", [S.id, nrth]);
  // a citizen trying to self-provision through metadata only gets citizen role
  const X = await user("x", { full_name: "Sneaky", phone: "+919833333333", age: 22, role: "admin" });
  const xr = (await db.query("select role from user_roles where user_id=$1", [X.id])).rows[0]?.role;
  check("signup metadata cannot grant admin", xr === "citizen", `role=${xr}`);

  // ── anonymous ──
  const an = anon();
  for (const t of ["profiles", "queue_tokens", "appointments", "predictions", "service_records", "user_roles", "staff_assignments", "token_sequences"]) {
    const { data, error } = await an.from(t).select("*").limit(5);
    check(`anon cannot read ${t}`, !!error || (data ?? []).length === 0, error?.code ?? `${data?.length} rows`);
  }
  for (const [fn, args] of [["generate_token", { p_centre: nrth, p_service: svc }], ["admin_overview", {}], ["staff_board", { p_centre: nrth }], ["staff_walk_in", { p_centre: nrth, p_service: svc }]] as const) {
    const { error } = await an.rpc(fn, args);
    check(`anon cannot call ${fn}`, !!error, error?.code);
  }
  const pub = await an.rpc("public_queue_stats");
  check("anon can read aggregate stats", !pub.error && Array.isArray(pub.data));
  check("aggregate stats contain no citizen identifiers", !JSON.stringify(pub.data).match(/citizen|phone|email|full_name/));

  // ── citizen isolation ──
  const tA = await A.c.rpc("generate_token", { p_centre: nrth, p_service: svc });
  check("citizen A can take a token", !tA.error, tA.error?.message);
  const dup = await A.c.rpc("generate_token", { p_centre: nrth, p_service: svc });
  check("duplicate active token rejected", !!dup.error && /active_token_exists/.test(dup.error.message));
  const tokA = tA.data?.[0]?.token_id;
  const bReadsA = await B.c.from("queue_tokens").select("*").eq("id", tokA);
  check("citizen B cannot read A's token", (bReadsA.data ?? []).length === 0);
  const bProf = await B.c.from("profiles").select("*").eq("id", A.id);
  check("citizen B cannot read A's profile", (bProf.data ?? []).length === 0);
  const bCancel = await B.c.rpc("cancel_token", { p_token: tokA });
  check("citizen B cannot cancel A's token", !!bCancel.error);
  const bPos = await B.c.rpc("my_token_position", { p_token: tokA });
  check("citizen B cannot query A's position", !!bPos.error);
  const selfAdmin = await A.c.from("user_roles").update({ role: "admin" }).eq("user_id", A.id).select();
  const roleNow = (await db.query("select role from user_roles where user_id=$1", [A.id])).rows[0].role;
  check("citizen cannot promote self to admin", roleNow === "citizen", selfAdmin.error?.code ?? "0 rows updated");
  const ins = await A.c.from("queue_tokens").insert({ token_number: "X-001", centre_id: nrth, service_type_id: svc, kind: "digital", citizen_id: A.id });
  check("citizen cannot insert tokens directly", !!ins.error, ins.error?.code);
  const upd = await A.c.from("profiles").update({ phone_verified: true }).eq("id", A.id).select();
  const pv = (await db.query("select phone_verified from profiles where id=$1", [A.id])).rows[0].phone_verified;
  check("citizen cannot mark own phone verified", pv === false, upd.error?.code ?? "0 rows");
  const aStaff = await A.c.rpc("staff_board", { p_centre: nrth });
  check("citizen cannot read staff board", !!aStaff.error);
  const aAdmin = await A.c.rpc("admin_overview");
  check("citizen cannot read admin overview", !!aAdmin.error);
  const aPred = await A.c.from("predictions").insert({ token_id: tokA, predicted_wait_min: 1, features: {}, model_version: "fake" });
  check("citizen cannot forge prediction records", !!aPred.error, aPred.error?.code);

  // ── booking: email required + overbooking under concurrency ──
  const slot = (await db.query(
    "select id from appointment_slots where centre_id=$1 and service_type_id=$2 and starts_at > now() + interval '2 days' and booked=0 order by starts_at limit 1", [lksd, svc])).rows[0].id;
  await db.query("update profiles set email = null where id = $1", [A.id]); // sign-up now stores the email; clear it to test the rule
  const noEmail = await A.c.rpc("book_appointment", { p_slot: slot });
  check("booking without email rejected", !!noEmail.error && /email_required/.test(noEmail.error.message));
  const bookers = [A, B];
  for (let i = 0; i < 4; i++) bookers.push(await user(`bk${i}`, { full_name: `Booker ${i}`, phone: `+91984444444${i}`, age: 25 }));
  for (const u of bookers) await u.c.rpc("complete_profile", { p_email: `x${u.id.slice(0, 6)}@nextup-test.example` });
  const all = await Promise.all(bookers.map((u) => u.c.rpc("book_appointment", { p_slot: slot })));
  const okCount = all.filter((r) => !r.error).length;
  const cap = (await db.query("select capacity, booked from appointment_slots where id=$1", [slot])).rows[0];
  check("6 concurrent bookings on a 3-seat slot never overbook", okCount === cap.capacity && cap.booked === cap.capacity, `${okCount} succeeded, booked=${cap.booked}/${cap.capacity}`);
  const again = await bookers.find((_, i) => !all[i].error)!.c.rpc("book_appointment", { p_slot: slot });
  check("duplicate active appointment rejected", !!again.error);

  // ── staff scope ──
  const board = await S.c.rpc("staff_board", { p_centre: nrth });
  check("staff can read own centre board", !board.error);
  check("staff board exposes no citizen_id", !JSON.stringify(board.data ?? []).includes("citizen_id"));
  const other = await S.c.rpc("staff_board", { p_centre: lksd });
  check("staff cannot read another centre", !!other.error);
  const sProf = await S.c.from("profiles").select("*").limit(5);
  check("staff cannot read citizen profiles", (sProf.data ?? []).length === 0);
  const sTok = await S.c.from("queue_tokens").select("*").limit(5);
  check("staff cannot read raw token rows", (sTok.data ?? []).length === 0);
  const lkCounter = (await db.query("select id from counters where centre_id=$1 limit 1", [lksd])).rows[0].id;
  const sOther = await S.c.rpc("staff_set_counter", { p_counter: lkCounter, p_open: true });
  check("staff cannot operate another centre's counter", !!sOther.error);

  // ── concurrent call-next: no token assigned to two counters ──
  const counters = (await db.query("select id from counters where centre_id=$1 order by number", [nrth])).rows.map((r) => r.id);
  for (const c of counters) await S.c.rpc("staff_set_counter", { p_counter: c, p_open: true });
  // free all counters first
  const busy = (await db.query("select id from queue_tokens where centre_id=$1 and status='serving'", [nrth])).rows;
  for (const b of busy) await S.c.rpc("staff_complete", { p_token: b.id });
  for (let i = 0; i < 3; i++) await S.c.rpc("staff_walk_in", { p_centre: nrth, p_service: svc });
  const calls = await Promise.all(counters.map((c) => S.c.rpc("staff_call_next", { p_counter: c })));
  const ids = calls.map((r) => r.data).filter(Boolean);
  check("concurrent Call Next never double-assigns", new Set(ids).size === ids.length, `${ids.length} assigned, ${new Set(ids).size} unique`);
  const dbl = (await db.query("select counter_id, count(*) from queue_tokens where status='serving' group by 1 having count(*)>1")).rowCount;
  check("at most one serving token per counter", dbl === 0);

  // ── cleanup ──
  await db.query("delete from queue_tokens where token_number like '%' and (citizen_id = any($1::uuid[]) or (kind='walk_in' and created_at > now() - interval '5 minutes' and centre_id=$2 and service_type_id=$3))", [created, nrth, svc]);
  await db.query("update appointment_slots set booked = 0 where id=$1", [slot]);
  await db.end();
}

main()
  .catch((e) => {
    failCount++;
    results.push(`ERROR ${e.message ?? e}`);
  })
  .finally(async () => {
    for (const id of created) await admin.auth.admin.deleteUser(id);
    console.log(results.join("\n"));
    console.log(`\n${pass} passed, ${failCount} failed`);
    process.exit(failCount ? 1 : 0);
  });

export type { SupabaseClient };
