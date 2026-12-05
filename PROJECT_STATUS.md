# PROJECT_STATUS

**Phase:** 1 (qualification). Phase 2 NOT started.
**Updated:** 2026-12-05

## Completed (code written)
- Next.js + TS + Tailwind v4 + shadcn (Base UI) + gsap/framer-motion/recharts scaffold
- Schema, RLS, transactional SECURITY DEFINER functions (`supabase/migrations/0001_init.sql`)
- Seed: 2 centres, 3 services, 8 counters, 14 days of slots, demo accounts (random passwords), demo queue
- ML: synthetic data (7,004 rows), Random Forest, chronological split, metrics, JSON export, TS inference
- Citizen: register, profile email gate, token, live tracking + "you're next" notification, booking with recommended slots, cancel
- Staff: counters open/close, call next, complete (+auto-assign), skip, walk-in, appointment check-in, launch display
- Admin: KPIs, demand chart, predicted-vs-actual, model metrics, live queues, what-if simulator, protected citizen table
- Public display (staff session only), landing page with intro crowd animation and lazy footer crowd, Terms, Privacy
- Docs: README, ARCHITECTURE, PHASE_2_BACKLOG

## Actual test results
| Test | Result |
|---|---|
| ML parity (TS vs sklearn, 200 cases) | PASS — max diff 1.2e-7 min |
| `tsc --noEmit` | PASS |
| `npm run build` | PASS |
| Security/RLS suite against Supabase | NOT RUN YET — waiting for Supabase credentials |
| End-to-end role flows in browser | NOT RUN YET — needs database |
| Deployment | NOT DONE — waiting for user approval (GitHub → Vercel) |

## Model metrics (simulated data only)
Test: MAE 6.362 min · RMSE 14.504 min · R² 0.9523 (n=1051). Validation: MAE 5.725 · RMSE 12.415 · R² 0.9594.

## External configuration required
1. Supabase project → values in `.env.local` (see README).
2. Vercel env vars (3 public/server values) at deploy time.
3. Supabase Auth → Site URL = deployed domain.
4. Optional: SMS provider (Twilio) in Supabase to enable phone OTP — not configured; phones shown "unverified".

## Known issues / limitations
- Phone OTP and email verification unavailable (no providers) — disclosed in UI and docs.
- Rate limiting is per-instance in memory.

## Next actions
1. Run migrate + seed against Supabase. 2. Run `scripts/security-test.ts`. 3. Browser-test all three roles.
4. Ask user to approve GitHub push + Vercel deploy.
