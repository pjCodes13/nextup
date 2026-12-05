# PROJECT_STATUS

**Phase:** 2 — priorities 1, 2, 6, 7, 8, 9 (user order) DONE and tested; see CONTEXT.md §13.
**Updated:** 2026-12-05
**Supabase project:** `nextup` (ref `rswbrmkdwdcmlemfsmhl`, region ap-south-1). Migrations 0001–0002 applied, seed applied.
**Deployment:** LIVE at https://nextup-hazel.vercel.app (Vercel production, verified 2026-12-05: pages, live data, auth guards, all 3 role logins).

## Completed
- Schema, RLS, SECURITY DEFINER transactional functions, hardened grants (SELECT only for API roles)
- Seed: 2 centres, 3 services, 8 counters, 14 days of slots, demo accounts (random passwords → `.demo-credentials.local.md`, git-ignored), demo queue + 24 synthetic completed records
- ML: 6,856 synthetic observations, Random Forest rf-v1.1.0, chronological split, JSON export, TS inference
- Citizen: register, profile email gate, digital token, live tracking, "you're next" / "your turn" notifications, slot recommendations, booking, cancellation
- Staff: open/close counter, call next, complete (+auto-assign), skip, walk-in, appointment check-in, launch display
- Admin: KPIs, demand chart, predicted-vs-actual + live MAE, model metrics, live queues, what-if simulator, protected citizen records
- Staff-only public display with realtime updates; landing page with crowd intro and lazy footer crowd; Terms; Privacy

## Actual test results (all run 2026-12-05)
| Test | Result |
|---|---|
| ML parity TS vs sklearn (200 cases) | PASS, max diff 1.4e-7 min |
| `tsc --noEmit`, `eslint` | PASS |
| `npm run build` (clean) | PASS |
| `scripts/security-test.ts` vs real Supabase | **38/38 PASS** (anon isolation, cross-citizen isolation, self-promotion blocked, forged predictions blocked, email gate, 6 concurrent bookings on 3-seat slot → exactly 3, duplicate bookings/tokens rejected, staff scope + no citizen ids, concurrent Call Next no double assignment) |
| API without session | all private endpoints 401; `/display` → redirect to /login |
| Registration API | invalid → 400 per field; duplicate → 409; injected `role: admin` → citizen; email gate enforced |
| Browser: citizen | sign-in, token D-002, position/ETA, realtime "You're next" → "Go to counter 1", booking AAEF3F0F |
| Browser: staff | complete, open counter, walk-in D-003, check-in → D-004 FCFS after D-003 |
| Browser: display | realtime update D-003 → Counter 1; token numbers only |
| Browser: admin | overview, metrics, simulator (2→3 counters: 85.6 → 53.8 min, 37.1%), zero-counter = unavailable, citizen table |
| Login tab vs trusted role | staff creds on Admin tab rejected and signed out |

## Bugs found and fixed
- Model v1.0.0 predicted ~49 min for an empty 1-counter queue (training data lacked short single-counter queues) → v1.1.0 adds uniform queue coverage.
- `generate_series(time, time, interval)` unsupported in seed → integer series.
- Default Supabase grants allowed INSERT/UPDATE/DELETE/TRUNCATE to API roles (blocked by RLS/no API, but TRUNCATE bypasses RLS) → revoked in 0002.

## Model metrics (simulated data only)
Test: MAE 7.84 · RMSE 13.92 · R² 0.973 (n=1029). Validation: MAE 7.65 · RMSE 12.77 · R² 0.970.

## External configuration required
1. Vercel env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
2. Supabase Auth → URL configuration → Site URL = Vercel domain.
3. Optional: SMS provider for phone OTP (not configured; phones shown "unverified").

## Known limitations
- Phone OTP and email verification unavailable (no providers) — disclosed in UI.
- Rate limiting is in-memory per instance.
- Running `security-test.ts` consumes demo queue tokens → run `scripts/db.ts seed` afterwards.

## Next actions
1. User approval → push to a private GitHub repo → deploy on Vercel → set env vars → verify deployed app.
2. Rehearse demo flow (see README).
