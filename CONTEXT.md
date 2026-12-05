# CONTEXT.md — complete handover for the next AI model or developer

Read this whole file first. Then PROJECT_STATUS.md, ARCHITECTURE.md, PHASE_2_BACKLOG.md, README.md.
Do NOT rebuild anything from scratch — the app is finished for Phase 1 and fully tested.

---

## 1. Where the project lives
- **MAIN working copy (complete — use this):** `%USERPROFILE%\OneDrive\Desktop\NextUp\` — a git clone of the repo
  PLUS the git-ignored secret files (`.env.local`, `.demo-credentials.local.md`), `node_modules` installed, linked to Vercel (`.vercel/`).
  Hand this folder to the next tool. (An older partial copy at `%USERPROFILE%\Documents\NextUp\` lacks .git and .env — ignore it.)
- **GitHub (private, code only, no secrets):** https://github.com/pjCodes13/nextup — branch `main`.
- **LIVE (Vercel production):** https://nextup-hazel.vercel.app — Vercel project `pjcodes13/nextup`, deployed from the Desktop folder with
  `vercel deploy --prod --yes`. Env vars set on Vercel (production): NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY (type config — public
  by design, protected by RLS), SUPABASE_SERVICE_ROLE_KEY. SUPABASE_DB_URL is local-only. Redeploy after changes with the same command.
- **Supabase project:** name `nextup`, ref `rswbrmkdwdcmlemfsmhl`, region ap-south-1 (Mumbai),
  dashboard https://supabase.com/dashboard/project/rswbrmkdwdcmlemfsmhl

## 2. What this is
**NextUp** — tagline "Skip the line, Not your turn." Hackathon PS 02: Queue & Appointment Intelligence
for Public Services. One Next.js app: digital tokens, appointment booking, live queue tracking, staff desk,
admin analytics + what-if simulator, staff-only TV display, and a real Random Forest wait-time model
(trained in Python, exported to JSON, inference in TypeScript on the server).

## 3. Status
- **Phase 1: complete and tested.** **Phase 2: NOT started.** Only start Phase 2 when the user says exactly
  "I GOT SELECTED — START PHASE 2"; then follow PHASE_2_BACKLOG.md in strict priority order, using additive migrations.
- Last full test run (all passing): DB security suite 38/38 (`scripts/security-test.ts`), API/auth smoke 31/31,
  ML parity (max diff 1.4e-7), `tsc` + `eslint` clean, `npm audit` 0 vulnerabilities, clean `npm run build`.
- Last change: hero entrance + "from home" underline now wait until the intro overlay is dismissed
  (`introWillShow()` / `INTRO_DONE` event in `src/components/landing/intro.tsx`, `useIntroDone()` in `motion.tsx`).

## 4. Secrets — never commit, never print in chat, never put in client code
Both files are git-ignored and exist ONLY in the local backup folder:
- `.env.local` — `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`.
- `.demo-credentials.local.md` — demo account passwords. **Regenerated every time `scripts/db.ts seed` runs.**
Demo accounts (emails, all `@nextup-demo.example`): `admin@`, `staff.northgate@`, `staff.lakeside@`,
`citizen.asha@`, `citizen.ravi@`. Login page tabs: Citizen / Staff / Admin (tab must match the role).

## 5. Run it (Windows)
PowerShell blocks `npx.ps1`/`npm.ps1` — use Git Bash, or `npx.cmd` / `npm.cmd` in PowerShell.
```
cd %USERPROFILE%\OneDrive\Desktop\NextUp
npm install                          # node_modules is not in git; reinstall if missing
npm run dev                          # http://localhost:3000 (or next free port)
npx tsx scripts/db.ts migrate        # apply new supabase/migrations/*.sql (tracked in public._migrations)
npx tsx scripts/db.ts seed           # reset demo queue + slots + NEW demo passwords
npx tsx scripts/security-test.ts     # RLS/auth/concurrency suite (uses up demo queue → run seed after)
npx tsx ml/parity.test.ts            # TS inference vs sklearn
npm run build                        # STOP the dev server first (both use .next) — or delete .next before restarting dev
```
- Retrain model: `uv run --python 3.12 --no-project --with numpy --with pandas --with scikit-learn ml/train.py`
  (if uv's Python links are broken, set `UV_PYTHON_INSTALL_DIR` to a temp folder first). Then run the parity test.
- Replay the landing intro animation: open `/?intro` (normally shows once per browser session).
- Supabase CLI: `npx supabase login` (user logs in themselves); project is linked via `supabase/.temp` (git-ignored).

## 6. Stack
Next.js 15.5 App Router · TypeScript · Tailwind v4 · shadcn/ui **(Base UI flavour — no `asChild`; use `ButtonLink`
from `src/components/ui/button-link.tsx` for links styled as buttons)** · framer-motion · gsap (crowd canvas only) ·
Supabase Postgres/Auth/Realtime/RLS · Recharts · lucide-react · zod.
`package.json` has an npm `overrides` pinning `postcss ^8.5.34` (security fix for Next's bundled copy) — keep it.
Fonts: Fraunces (display) + Geist (body). Palette (`src/app/globals.css`, `src/lib/brand.ts`):
blush #EDDFDC · rose #DFC9C5 · clay #C39E99 · umber #916B66 · cocoa #523E3B · paper #FBF7F6 · ink #2A1F1D.

## 7. Code map
- `supabase/migrations/0001_init.sql` schema, RLS, SECURITY DEFINER functions (generate_token, book_appointment,
  staff_call_next (FCFS + SKIP LOCKED), staff_complete, staff_check_in, staff_board (no citizen ids), admin_overview, public_queue_stats…);
  `0002_harden_grants.sql` API roles get SELECT only; `0003_public_served_today.sql`. `supabase/seed.sql` reference data.
- `scripts/db.ts` migrate/seed · `scripts/security-test.ts` · `ml/train.py` · `ml/parity.test.ts`.
- `src/lib/server/` auth.ts (getViewer, trusted role) · http.ts (guard, safe errors, rate limit, isUuid) · queue.ts (stats, predictions, slot projection) · board.ts (staff board).
- `src/lib/ml/` model.json (rf-v1.1.0) · predict.ts · model-meta.json · synthetic-history.json.
- `src/app/api/` public/overview, me, auth/register, profile, citizen/{state,token,token/cancel,slots,appointments,appointments/cancel},
  staff/{state,action}, display, admin/{overview,citizens,simulate}. Every route calls `guard([...roles])`.
- Pages: `/` landing, `/login`, `/profile`, `/citizen`, `/staff`, `/admin`, `/display`, `/terms`, `/privacy`.
- `src/components/live.ts` useLive (Supabase Realtime on `queue_signals` + polling fallback) and `post()`.
- `src/components/landing/` intro.tsx (crowd intro, `?intro`), live.tsx (hero live board, HeroFact, 3 service cards, LiveStats row),
  bento.tsx (6 product-UI tiles with loops), journey.tsx (How it works), motion.tsx (Enter, SlideIn, Underlined, useLoop, useIntroDone), site-footer.tsx (crowd at very bottom).
- `src/components/ui/skiper39.tsx` CrowdCanvas — keep the Skiper UI attribution comment; sprite `public/crowd/open-peeps.png`.

## 8. Rules that must not be broken
- Never disable RLS. All writes go through SECURITY DEFINER functions that check `auth.uid()` + `user_roles`/`staff_assignments`.
- Staff must never receive citizen ids, names, phones, emails or ages. Public/anon endpoints return aggregates only.
- Roles come only from `user_roles`; sign-up can never grant staff/admin.
- Service-role key is server-only. No secrets in client code, URLs, logs or git.
- Don't fabricate metrics. Model metrics are on SIMULATED data only: rf-v1.2.0, 11,732 rows — test MAE 8.92 · RMSE 15.65 · R² 0.965 (val MAE 8.47, R² 0.964); interval coverage 78.7% (80% target).
- Migrations are additive (`0004_*.sql` next); never edit applied ones.
- Ask the user before pushing, deploying or anything outward-facing. Commit with the attribution line used in git log.

## 9. User's preferences (learned this session — respect them)
- ML/model metrics only on the admin dashboard and `/terms` — never on the landing page.
- Landing: headline "Wait for public services *from home*, not in the hall." with drawn underline; live board on the right
  (no floating ticket); 3 service cards (slide-in on scroll); ruled stats row (Waiting now, Open counters, Served today, Shortest wait);
  bento of live product-UI tiles; "From your front door to the counter" journey; footer links above, crowd animation at the very bottom.
- Dislikes: floating decorative tiles, eyebrow/pill labels, "01/02/03" numbers, cluttered layouts, AI-slop look.
- Display (`/display`): Up next = left third (ruled compact list), Now serving = right two-thirds glass panel, board centred vertically, slide + blur-in on call.
- Booking panel: steps (centre+service → day chips row → time slots grouped Morning/Afternoon with "Quietest" tags; past times hidden; no "times have passed" line).
- Removed on request: hero MAE line, demo-data footnote, OTP notice on register form.
- User uses design skills `design-taste-frontend` and `impeccable`; apply them for visual work.

## 10. Known limitations
- No SMS/email provider: phone stored as unverified, email not verified (disclosed in Privacy Policy and profile page).
- Rate limiting is in-memory per server instance (DB constraints are the hard guarantee).
- Appointment slots seeded for 14 days from the last seed — re-run seed to extend.

## 11. Next steps
1. Deployed and verified live (pages 200, live data, private APIs 401 without login, all 3 role logins work, non-admins 403 on citizen records).
2. Optional: Supabase → Authentication → URL Configuration → Site URL = https://nextup-hazel.vercel.app (only matters if email links are ever enabled).
3. For the demo: replay the intro at https://nextup-hazel.vercel.app/?intro . Demo passwords are in `.demo-credentials.local.md` (Desktop folder; regenerated by every seed).
4. Wait for "I GOT SELECTED — START PHASE 2" before any Phase 2 work. Update PROJECT_STATUS.md after every change, push to GitHub, redeploy.

## 12. Auth providers (added 2026-12-05)
- **Email confirmation + password reset** via Supabase Auth using **Gmail SMTP** (smtp.gmail.com:587, Gmail app password,
  ~500/day; Supabase email rate limit 60/hour). Sender: the Gmail in `.env.local` `SMTP_USER`/`SMTP_SENDER`.
- **Sign in with Google**: Google Cloud project `nextup-516811` (personal account), OAuth client "Web client 1", app **In production**.
  Redirect URI: `https://rswbrmkdwdcmlemfsmhl.supabase.co/auth/v1/callback`; JS origins: live site + http://localhost:3010.
- Keys live ONLY in `.env.local`: SMTP_USER, SMTP_PASS, SMTP_SENDER, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (not needed on Vercel —
  they're stored in Supabase Auth). Supabase auth settings are in `supabase/config.jsonc` (uses env(...) refs, no secrets).
  Apply changes with: load those env vars, then `npx supabase config push` (preview) → `--yes` after user approval.
  Keep mfa.totp=true, sms.enable_confirmations=true, storage.vector=false, otp_length=8 to match the hosted project.
- Code: `src/app/auth/callback/route.ts` (PKCE code exchange; Google users without phone/age → /profile),
  `src/app/reset-password/page.tsx`, login page (Google button, Forgot password, Resend confirmation, client signUp),
  migration `0004_auth_providers.sql` (phone/age nullable for Google users; complete_profile(email, phone, age)).
- The old `/api/auth/register` route was removed (it bypassed email verification).

## 13. Phase 2 (STARTED 2026-12-05 — user changed the priority order to 1, 2, 6, 7, 8, 9)
All six are DONE and tested (`npx tsx scripts/phase2-test.ts` → 19/19; `scripts/security-test.ts` → 38/38):
- **P1 Prediction ranges:** `ml/train.py` stores 10th–90th percentile validation residuals per predicted-wait bucket in
  `model-meta.json → intervals` (80% target; rf-v1.2.0 measured 78.7% on test). `predictWait()` returns `low`/`high`;
  UI shows "12–18 min" everywhere (Wait/rangeText in app-shell, display board, landing, slots, simulator).
- **P2 Customer care:** table `support_tickets` (migration 0005), `submit_ticket()` (ownership of linked token/appointment,
  max 5 open), `admin_update_ticket()`. APIs `/api/citizen/support`, `/api/admin/support`. UI: citizen "Help & support" panel,
  admin "Support" tab (reply + Submitted/In progress/Resolved).
- **P6 History:** `my_history()` (own tokens + appointments with recorded wait). API `/api/citizen/history`. Citizen "History" panel.
- **P7 Counter recommendations:** `recommendCounter()` in `src/lib/server/queue.ts` (threshold 20 min, needs a closed eligible counter);
  shown on staff desk service cards with an "Open counter N" button (staff must click) and as an admin live-queue "Suggestion" column.
- **P8 Advance alerts:** citizen dashboard, in-app only: ~15 min away, 1 ahead, next, called. Each fires once per token (localStorage key
  `nextup:alert:<token>:<stage>`). No SMS/email is claimed.
- **P9 Rescheduling:** `reschedule_appointment()` locks both slots in fixed order, all-or-nothing (full slot → original kept).
  API `/api/citizen/appointments/reschedule`; "Reschedule" button + dialog on citizen appointments.
Not done (not requested): P3 multilingual, P4 QR passes, P5 heatmap, P10 missed-token recovery, extras.

## 14. Model rf-v1.2.0 (more realistic simulation)
240 simulated days → 11,732 rows. Added: month-start (days 1–7) demand surge ×1.25, Saturday half-day (closes 13:30, 60% volume),
6% no-shows/quick queries, longer document-service tail (mean 13 min, CV 0.55), slower opening (before 9:30).
Test: MAE 8.92 · RMSE 15.65 · R² 0.965. Prediction ranges cover 78.7% of test waits (80% target). Parity PASS.

## 15. Post-hackathon cleanup (owner's request)
- Google sign-in REMOVED: provider disabled in Supabase, button and code removed from the login page, Google Cloud project deleted.
- Gmail SMTP REMOVED: Supabase uses its built-in mailer again (rate-limited, ~2 emails/hour). The Gmail app password was revoked.
  SMTP_* and GOOGLE_* keys were removed from `.env.local`. To re-enable either, follow §12 with new credentials.
- The owner's personal NextUp accounts were deleted. Demo accounts remain.
- Email confirmation turned OFF (sign-up logs in immediately). All real user accounts and their data were deleted;
  only fictional demo accounts (@nextup-demo.example) remain.
