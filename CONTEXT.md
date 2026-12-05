# CONTEXT.md — handover for any AI assistant or developer

Read this first, then PROJECT_STATUS.md, ARCHITECTURE.md, PHASE_2_BACKLOG.md, README.md.

## What this is
**NextUp** — "Skip the line, Not your turn." Hackathon project for PS 02 (Queue & Appointment
Intelligence for Public Services). Single Next.js app: digital tokens, appointment booking, live queue
tracking, staff desk, admin analytics, TV public display, and a real Random Forest wait-time model.

## Current state (2026-12-05)
- **Phase 1: complete and tested locally.** Phase 2 NOT started — only start when the user says
  exactly "I GOT SELECTED — START PHASE 2", then follow PHASE_2_BACKLOG.md in priority order.
- **GitHub:** private repo https://github.com/pjCodes13/nextup (branch `main`). Everything committed.
- **Vercel:** NOT deployed yet. User must approve before deploying.
- **Supabase project:** `nextup`, ref `rswbrmkdwdcmlemfsmhl`, region ap-south-1. Migrations 0001–0003 applied, seeded.
- Last test run: DB security suite 38/38, API smoke 31/31, ML parity pass, tsc + eslint clean,
  npm audit 0 vulnerabilities, production build passes.

## Secrets (never commit, never paste in chat)
- `.env.local` — Supabase URL, anon key, service-role key, DB connection string (git-ignored).
- `.demo-credentials.local.md` — demo account passwords (git-ignored). Regenerated every `seed`.
- Demo accounts: admin@nextup-demo.example, staff.northgate@…, staff.lakeside@…, citizen.asha@…, citizen.ravi@… (all `@nextup-demo.example`).

## Run it (Windows; use Git Bash or `npx.cmd` in PowerShell)
```
npm install
npm run dev                         # http://localhost:3000 (or next free port)
npx tsx scripts/db.ts migrate       # apply new supabase/migrations/*.sql
npx tsx scripts/db.ts seed          # reset demo data + new demo passwords
npx tsx scripts/security-test.ts    # RLS/auth/concurrency tests (consumes demo queue → reseed after)
npx tsx ml/parity.test.ts           # TS vs sklearn model parity
npm run build                       # stop dev server first (they share .next)
```
Retrain model: `uv run --python 3.12 --no-project --with numpy --with pandas --with scikit-learn ml/train.py`
(set `UV_PYTHON_INSTALL_DIR` to a temp folder if uv's Python links are broken).
Replay landing intro animation: open `/?intro`.

## Stack
Next.js 15 App Router, TypeScript, Tailwind v4, shadcn/ui (**Base UI — no `asChild`; use `ButtonLink`**),
framer-motion, gsap (crowd canvas only), Supabase (Postgres/Auth/Realtime/RLS), Recharts, lucide-react, zod.
Fonts: Fraunces (display) + Geist. Palette in `src/app/globals.css` + `src/lib/brand.ts`:
blush #EDDFDC, rose #DFC9C5, clay #C39E99, umber #916B66, cocoa #523E3B, paper #FBF7F6.

## Key files
- `supabase/migrations/` — 0001 schema+RLS+functions, 0002 revoke write grants, 0003 public_served_today().
- `src/lib/server/` — auth.ts (trusted role), http.ts (guard, errors, rate limit), queue.ts, board.ts.
- `src/app/api/**` — all route handlers; every one calls `guard([...roles])`.
- `src/lib/ml/` — model.json (exported forest, rf-v1.1.0), predict.ts (TS inference).
- `src/app/{citizen,staff,admin,display,login,profile}` — role pages.
- `src/components/landing/` — intro.tsx (crowd intro), live.tsx (hero board, service cards, stats),
  bento.tsx (feature tiles with loops), journey.tsx, motion.tsx (Enter, SlideIn, Underlined, useLoop), site-footer.tsx.
- `src/components/ui/skiper39.tsx` — CrowdCanvas (keep attribution comment; sprite at /public/crowd/open-peeps.png).

## Rules that must not be broken
- Never disable RLS. All writes go through SECURITY DEFINER functions that check `auth.uid()`.
- Staff must never receive citizen ids/names/phones/emails (use `staff_board()`).
- Roles come only from `user_roles`; signup can never grant staff/admin.
- Service-role key is server-only. No secrets in client code, URLs, logs or git.
- Don't fabricate metrics. Model metrics are on simulated data only (test MAE 7.84, RMSE 13.92, R² 0.973).
- Additive migrations only (new `000N_*.sql`); never edit applied ones.
- Ask the user before pushing/deploying or anything outward-facing.

## User's design preferences (learned this session)
- ML/model metrics must NOT appear on the landing page — only admin dashboard and /terms.
- Likes: 3 service cards, slide-in animations, clean bento with live product-UI tiles, crowd footer at the very bottom.
- Dislikes: floating decorative tiles, eyebrow pill labels, "01/02/03" step numbers, cluttered layouts.
- Display board: Up next = left third (compact ruled list), Now serving = right two-thirds, glass panel, centred vertically.
- Booking panel: step flow (centre+service → day chips → time slots with "Quietest" tags; past times hidden).
- Removed by user request: hero error line, demo-data footnote, OTP notice on register form.

## Known limitations
- No SMS/email provider: phone stored as unverified; email not verified (disclosed in Privacy + profile).
- Rate limiting is in-memory per server instance.

## Next steps
1. When user approves: deploy to Vercel — set env vars NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
   SUPABASE_SERVICE_ROLE_KEY; then Supabase Auth → URL Configuration → Site URL = Vercel domain. Re-test all 3 roles live.
2. Keep PROJECT_STATUS.md updated after every change.
