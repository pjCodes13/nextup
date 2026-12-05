# NextUp — Architecture

## Application structure
```
src/app/            routes: / /login /profile /citizen /staff /admin /display /terms /privacy
src/app/api/        route handlers (all server-side authorisation)
  public/overview   anonymous aggregates + predictions
  auth/register     citizen sign-up (service role, zod validation, rate limit)
  me, profile       role lookup, profile completion
  citizen/*         state, token, token/cancel, slots, appointments, appointments/cancel
  staff/state, staff/action, display
  admin/overview, admin/citizens, admin/simulate
src/lib/ml/         model.json (exported forest), predict.ts (TS inference), model-meta.json
src/lib/server/     auth.ts (trusted role), http.ts (guard, errors, rate limit), queue.ts, board.ts
src/lib/supabase/   server/admin/anon + browser clients
src/components/     app-shell, live (realtime hook), landing/*, ui/* (shadcn + skiper39 CrowdCanvas)
supabase/           migrations/0001_init.sql, seed.sql
ml/                 train.py, parity.test.ts, parity_fixtures.json
scripts/            db.ts (migrate/seed), security-test.ts
```

## Database schema (Phase 1)
| Table | Purpose |
|---|---|
| `service_centres`, `service_types`, `counters` | reference data; counter `service_type_id` null = serves all |
| `profiles` | **identity** (name, phone, age, email, phone_verified) — separate from queue data |
| `user_roles` | trusted role per auth user (citizen/staff/admin); no client write policies |
| `staff_assignments` | staff ↔ centre |
| `appointment_slots` | capacity + booked, `CHECK (booked between 0 and capacity)` |
| `appointments` | opaque `ref_code`; partial unique index = one active per citizen per service |
| `token_sequences` | per-centre/service/day counter for human-readable numbers (`U-007`) |
| `queue_tokens` | operational queue; partial unique: one active token per citizen, one serving token per counter |
| `predictions` | initial ML prediction per token (features + model version), written by the server only |
| `service_records` | actual wait + service duration + predicted wait at completion; `is_synthetic` flag |
| `queue_signals` | per-centre version counter for Realtime (no personal data) |

## Authorisation architecture
- **RLS enabled on every table.** Read policies: reference data public; profiles/tokens/appointments
  owner-or-admin; predictions/service_records admin-only. **No insert/update/delete policies exist.**
- **All mutations** go through `SECURITY DEFINER` functions that check `auth.uid()` against
  `user_roles` / `staff_assignments` (`is_admin()`, `is_staff_of(centre)`) and lock rows
  (`FOR UPDATE`, `SKIP LOCKED`). Execute is revoked from `anon`/`public`.
- Staff read the queue through `staff_board()` / `staff_upcoming_appointments()` which return token
  data **without citizen ids**; staff cannot select `profiles` or raw `queue_tokens`.
- Route handlers call `guard([...roles])`, which validates the JWT with Supabase (`getUser`) and reads
  the role from `user_roles`. Frontend tabs are hints only; middleware only refreshes sessions.
- The service-role key is used server-side only for registration (`createUser`) and inserting
  prediction records (so citizens cannot forge them).
- Security headers: CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, HSTS.

## API endpoints
| Method/path | Role | Notes |
|---|---|---|
| GET `/api/public/overview` | anyone | aggregate counts, predicted waits, served-today total (`public_served_today()`, synthetic excluded); 60/min/IP |
| POST `/api/auth/register` | anyone | 5/10 min/IP |
| GET `/api/me` | any | trusted role + home route |
| GET/POST `/api/profile` | citizen | email required before booking |
| GET `/api/citizen/state` | citizen | own token, position, prediction, appointments |
| POST `/api/citizen/token`, `/token/cancel` | citizen | `generate_token`, `cancel_token` |
| GET `/api/citizen/slots` | citizen | slots + predicted wait + 3 recommendations |
| POST `/api/citizen/appointments`, `/appointments/cancel` | citizen | atomic booking |
| GET `/api/staff/state` | staff (own centre) | board, counters, appointments, per-token predictions |
| POST `/api/staff/action` | staff (own centre) | call_next, complete(+autoNext), skip, walk_in, check_in, open, close |
| GET `/api/display` | staff (own centre) | token/counter numbers only |
| GET `/api/admin/overview`, `/api/admin/citizens` | admin | analytics, protected records |
| POST `/api/admin/simulate` | admin | pure inference, no DB writes |

## Real-time synchronisation
Triggers on `queue_tokens`, `counters`, `appointments` bump `queue_signals.version` for the centre.
Clients subscribe to `postgres_changes` on `queue_signals` only (the one table in the
`supabase_realtime` publication) and re-fetch their own authorised endpoint. No private rows are ever
broadcast. A 10–30 s poll is the fallback; the UI shows "Live" vs "Polling". The database is the
single source of truth.

## Scheduling policy
First come, first served by `checked_in_at` (tie-break `created_at`) within the counter's eligible
services. Appointments enter the queue only when staff check them in; future appointments are
never counted as waiting. "Complete" can auto-assign the next eligible token to the same counter.

## ML training and inference
- `ml/train.py`: 140 synthetic days (Mon–Sat, 9:00–17:00), demand curve with morning/afternoon peaks
  and weekday multipliers, lognormal service times per service, lunch/late-day slowdowns, random counter pauses.
  Targets from a discrete-event FCFS multi-counter simulation → **6,856 observations** (half the queue lengths demand-driven, half uniform 0–40 so short queues at every counter count are covered).
- Features: hour, day_of_week, one-hot service, queue_length, active_counters, avg_service_min.
- Chronological 70/15/15 split (no leakage). `RandomForestRegressor(n_estimators=40, max_depth=10, min_samples_leaf=8)`.
- Test (simulated): **MAE 7.84 min, RMSE 13.92 min, R² 0.973**; validation MAE 7.65, RMSE 12.77, R² 0.970. (v1.0.0 predicted ~49 min for an empty one-counter queue because training data lacked short single-counter queues; fixed in v1.1.0.)
- Export: per-tree `children_left/right, feature, threshold, value` → `model.json`. `predict.ts` walks the
  trees exactly like sklearn (`x <= threshold` → left). Parity: 200 cases, max diff 1.4e-7 min.
- Zero open counters → "service unavailable" (no prediction). Inputs outside trained ranges are flagged.
- Initial predictions are stored at token creation; `staff_complete` writes the actual wait next to it.
- Slot recommendations: projected queue at slot time (training demand curve + bookings within ±30 min)
  → model prediction → lowest three available.

## Reusable components
`AppShell`, `Panel`, `Wait`, `SyncBadge`, `Empty`, `Stat`, `NativeSelect`, `ButtonLink`, `useLive`, `post`,
`Logo/LogoMark`, `CrowdCanvas` (skiper39: className sizing, load-cancel safe, single active instance,
reduced-motion still frame), `Intro`, `SiteFooter` (lazy-mounted crowd).

## Important decisions
- One Next.js app; no Python server (inference in TS from exported trees).
- DB functions own business rules → concurrency safety (row locks, partial unique indexes, CHECK constraints).
- Branding centralised in `src/lib/brand.ts` + CSS tokens in `globals.css`.
- shadcn generated Base UI components (no `asChild`), hence `ButtonLink`.
