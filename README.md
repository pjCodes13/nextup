# NextUp — Skip the line, Not your turn.

Queue and appointment intelligence for public service centres: digital tokens, appointment
booking, live queue tracking, staff operations, a public display board, admin analytics and
**real machine-learning wait-time predictions** (Random Forest, trained in Python, served in TypeScript).

> Independent hackathon project (PS 02). Not affiliated with any government body. All demo data is fictional.

## Try it

Live site: **https://nextup-hazel.vercel.app** — sign in at **/login** and pick the tab that matches the account.

| Login tab | Email | Password |
|---|---|---|
| Staff (Northgate centre) | `staff.northgate@nextup-demo.example` | `lJ9QFuE7YuemTbGN!9a` |
| Staff (Lakeside centre) | `staff.lakeside@nextup-demo.example` | `vHcLGqUT0JmtJlGd!9a` |
| Admin | `admin@nextup-demo.example` | `7HLq49EL-tZEf8EX!9a` |

**Citizens:** create your own account on the **Citizen → Register** tab (a confirmation email is sent), or use **Continue with Google**.
Please don't enter real personal details on this public demo — anyone with the admin login above can see registered citizen records.

## Stack
Next.js 15 (App Router) · TypeScript · Tailwind CSS v4 · shadcn/ui (Base UI) · Framer Motion · GSAP ·
Supabase (Postgres, Auth, Realtime, RLS) · Recharts · Lucide · Python + NumPy + Pandas + scikit-learn (training only) · Vercel.

## Setup
```bash
npm install
cp .env.example .env.local     # fill in the four values (see below)
npx tsx scripts/db.ts migrate  # applies supabase/migrations/*.sql
npx tsx scripts/db.ts seed     # centres, services, counters, slots, demo accounts, demo queue
npm run dev
```
Demo account passwords are generated randomly by `seed` and written to `.demo-credentials.local.md`
(git-ignored). Re-running `seed` rotates them.

## Environment variables
| Name | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | anon/publishable key — safe because RLS is on every table |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | used for registration and writing prediction records |
| `SUPABASE_DB_URL` | local scripts only | session-pooler connection string; not needed on Vercel |

## Database migrations
SQL lives in `supabase/migrations`. `scripts/db.ts migrate` applies files in order and records them
in `public._migrations`. Add new **additive** files (`0002_*.sql`, …); never edit applied ones.

## Model training
```bash
uv run --python 3.12 --no-project --with numpy --with pandas --with scikit-learn ml/train.py
npx tsx ml/parity.test.ts   # TypeScript inference must match sklearn (max diff 1e-4)
```
Writes `src/lib/ml/model.json` (trees + preprocessing), `model-meta.json` (metrics, version, ranges)
and `ml/parity_fixtures.json`. The data is simulated and seeded (seed 42), so runs are reproducible.

## Commands
| Command | Purpose |
|---|---|
| `npm run dev` / `npm run build` / `npm start` | Next.js |
| `npx tsx scripts/db.ts migrate \| seed` | database |
| `npx tsx scripts/security-test.ts` | RLS / authorisation / concurrency tests against the real DB |
| `npx tsx ml/parity.test.ts` | ML parity test |

## Deployment (Vercel)
1. Push to GitHub, import the repo in Vercel (framework: Next.js).
2. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` in Project → Settings → Environment Variables.
3. Deploy. In Supabase → Authentication → URL Configuration, set the Site URL to the Vercel domain.

## Known limitations
- **Phone OTP is not enabled**: no SMS provider is configured. Phone numbers are stored and labelled *unverified*. Adding Twilio in Supabase Auth would enable it.
- Email is used as the login identifier and is not verified (no email provider configured).
- The model is trained and evaluated on **simulated** data only; it has not been validated on real queues.
- API rate limiting is in-memory per server instance (best-effort on serverless). Database constraints are the hard guarantee.
- Appointment slots are seeded for 14 days; re-run `seed` to extend.

