/**
 * Local database tooling. Reads .env.local; never runs in the browser or on Vercel.
 *   npx tsx scripts/db.ts migrate   – apply supabase/migrations/*.sql in order (tracked)
 *   npx tsx scripts/db.ts seed      – reference data + demo accounts + demo queue
 *
 * Demo account passwords are random and written to .demo-credentials.local.md (git-ignored).
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { Client } from "pg";
import { createClient } from "@supabase/supabase-js";
import { predictWait, type ServiceKey } from "../src/lib/ml/predict";

const root = path.resolve(__dirname, "..");
for (const line of readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
}
const need = (k: string) => {
  const v = process.env[k];
  if (!v || v.includes("YOUR-") || v.startsWith("your-")) throw new Error(`Set ${k} in .env.local`);
  return v;
};

async function pg() {
  const c = new Client({ connectionString: need("SUPABASE_DB_URL"), ssl: { rejectUnauthorized: false } });
  await c.connect();
  return c;
}

async function migrate() {
  const c = await pg();
  await c.query("create table if not exists public._migrations (name text primary key, applied_at timestamptz default now())");
  await c.query("alter table public._migrations enable row level security");
  const dir = path.join(root, "supabase", "migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    const done = await c.query("select 1 from public._migrations where name = $1", [f]);
    if (done.rowCount) { console.log("skip", f); continue; }
    await c.query("begin");
    try {
      await c.query(readFileSync(path.join(dir, f), "utf8"));
      await c.query("insert into public._migrations (name) values ($1)", [f]);
      await c.query("commit");
      console.log("applied", f);
    } catch (e) {
      await c.query("rollback");
      throw e;
    }
  }
  await c.end();
}

const pw = () => randomBytes(12).toString("base64url") + "!9a";

async function seed() {
  const c = await pg();
  await c.query(readFileSync(path.join(root, "supabase", "seed.sql"), "utf8"));
  console.log("reference data ok");

  const admin = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const centres = (await c.query("select id, code from service_centres order by code")).rows as { id: string; code: string }[];
  const services = (await c.query("select id, key, avg_service_min from service_types")).rows as { id: string; key: ServiceKey; avg_service_min: string }[];
  const nrth = centres.find((x) => x.code === "NRTH")!;
  const lksd = centres.find((x) => x.code === "LKSD")!;

  type Acct = { email: string; role: "admin" | "staff" | "citizen"; centre?: string; name?: string; phone?: string; age?: number };
  const accounts: Acct[] = [
    { email: "admin@nextup-demo.example", role: "admin" },
    { email: "staff.northgate@nextup-demo.example", role: "staff", centre: nrth.id },
    { email: "staff.lakeside@nextup-demo.example", role: "staff", centre: lksd.id },
    { email: "citizen.asha@nextup-demo.example", role: "citizen", name: "Asha Verma (demo)", phone: "+919800000001", age: 34 },
    { email: "citizen.ravi@nextup-demo.example", role: "citizen", name: "Ravi Kulkarni (demo)", phone: "+919800000002", age: 52 },
  ];
  const extraCitizens = ["Meera N", "Arjun S", "Fatima K", "John D", "Lakshmi P", "Kabir M", "Divya R", "Sanjay T"].map((n, i) => ({
    email: `citizen.sim${i + 1}@nextup-demo.example`, role: "citizen" as const, name: `${n} (synthetic)`, phone: `+91980000010${i}`, age: 22 + i * 6,
  }));

  const creds: string[] = [];
  const ids: Record<string, string> = {};
  const { data: existing } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const a of [...accounts, ...extraCitizens]) {
    const password = pw();
    const meta = a.role === "citizen" ? { full_name: a.name, phone: a.phone, age: a.age } : { provisioned: true };
    let id = existing?.users.find((u) => u.email === a.email)?.id;
    if (id) {
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      if (error) throw error;
    } else {
      const { data, error } = await admin.auth.admin.createUser({ email: a.email, password, email_confirm: true, user_metadata: meta });
      if (error) throw error;
      id = data.user.id;
    }
    ids[a.email] = id;
    if (a.role !== "citizen") {
      await c.query("update user_roles set role = $2 where user_id = $1", [id, a.role]);
      if (a.centre) await c.query("insert into staff_assignments (user_id, centre_id) values ($1,$2) on conflict do nothing", [id, a.centre]);
    } else {
      await c.query("update profiles set email = $2 where id = $1 and email is null", [id, a.email]);
    }
    if (!a.email.includes(".sim")) creds.push(`| ${a.role} | ${a.email} | \`${password}\` |`);
  }
  writeFileSync(path.join(root, ".demo-credentials.local.md"),
    `# NextUp demo accounts (LOCAL ONLY — git-ignored, do not share publicly)\n\nRegenerated ${new Date().toISOString()}\n\n| Role | Email | Password |\n|---|---|---|\n${creds.join("\n")}\n`);
  console.log("accounts ok → .demo-credentials.local.md");

  // demo queue: reset today's demo tokens, then create completed + waiting tokens
  await c.query("delete from service_records where is_synthetic");
  await c.query("delete from queue_tokens where citizen_id = any($1::uuid[]) or (kind = 'walk_in' and token_number like '%-9%')",
    [Object.values(ids)]);
  await c.query("update appointments set status='cancelled' where citizen_id = any($1::uuid[]) and status in ('booked','checked_in')", [Object.values(ids)]);
  await c.query("update appointment_slots s set booked = (select count(*) from appointments a where a.slot_id = s.id and a.status in ('booked','checked_in'))");

  const sims = extraCitizens.map((e) => ids[e.email]);
  let simIdx = 0;
  const now = Date.now();
  // completed (synthetic) service history for the predicted-vs-actual chart
  for (let i = 0; i < 24; i++) {
    const centre = i % 2 ? lksd : nrth;
    const svc = services[i % 3];
    const checked = new Date(now - (6 * 60 - i * 12) * 60000);
    const q = 1 + (i * 7) % 9;
    const counters = 1 + (i % 3);
    const ist = new Date(checked.getTime() + 5.5 * 3600000);
    const p = predictWait({ hour: ist.getUTCHours() + ist.getUTCMinutes() / 60, dayOfWeek: (ist.getUTCDay() + 6) % 7, service: svc.key,
      queueLength: q, activeCounters: counters, avgServiceMin: Number(svc.avg_service_min) });
    const predicted = p.available ? p.minutes : null;
    const actual = Math.max(0.5, (predicted ?? 8) * (0.7 + ((i * 37) % 60) / 100));
    const dur = Number(svc.avg_service_min) * (0.75 + ((i * 13) % 50) / 100);
    const called = new Date(checked.getTime() + actual * 60000);
    const done = new Date(called.getTime() + dur * 60000);
    const tok = await c.query(
      `insert into queue_tokens (token_number, centre_id, service_type_id, kind, status, checked_in_at, called_at, completed_at, issued_day)
       values ($1,$2,$3,'walk_in','completed',$4,$5,$6,(($4)::timestamptz at time zone 'Asia/Kolkata')::date - 1) returning id`,
      [`${svc.key[0].toUpperCase()}-9${String(i).padStart(2, "0")}`, centre.id, svc.id, checked, called, done]);
    await c.query(
      `insert into service_records (token_id, centre_id, service_type_id, actual_wait_min, service_duration_min, predicted_wait_min, model_version, is_synthetic, completed_at)
       values ($1,$2,$3,$4,$5,$6,$7,true,$8)`,
      [tok.rows[0].id, centre.id, svc.id, actual.toFixed(2), dur.toFixed(2), predicted, p.modelVersion, done]);
  }
  // live waiting tokens from synthetic citizens (Northgate)
  for (let i = 0; i < 6; i++) {
    const svc = services[i % 3];
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: sims[simIdx] })]);
    await c.query(
      `insert into queue_tokens (token_number, centre_id, service_type_id, citizen_id, kind, checked_in_at)
       values (public._next_token_number($1,$2), $1, $2, $3, 'digital', now() - ($4 || ' minutes')::interval)`,
      [nrth.id, svc.id, sims[simIdx++], String(40 - i * 6)]);
  }
  // upcoming appointments for the remaining synthetic citizens
  for (let i = 0; i < 2; i++) {
    const slot = await c.query(
      `select id, centre_id, service_type_id from appointment_slots
       where centre_id = $1 and starts_at > now() + interval '1 hour' and booked < capacity order by starts_at offset $2 limit 1`, [nrth.id, i * 3]);
    const s = slot.rows[0];
    if (!s) break;
    await c.query("insert into appointments (citizen_id, slot_id, centre_id, service_type_id) values ($1,$2,$3,$4)",
      [sims[simIdx++], s.id, s.centre_id, s.service_type_id]);
    await c.query("update appointment_slots set booked = booked + 1 where id = $1", [s.id]);
  }
  console.log("demo queue ok");
  await c.end();
}

const cmd = process.argv[2];
(cmd === "migrate" ? migrate() : cmd === "seed" ? seed() : Promise.reject(new Error("usage: migrate | seed")))
  .then(() => process.exit(0))
  .catch((e) => { console.error(e.message ?? e); process.exit(1); });
