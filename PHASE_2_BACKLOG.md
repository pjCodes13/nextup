# Phase 2 Backlog (DO NOT START until "I GOT SELECTED — START PHASE 2")

Budget: 120 min. Reserve ≥25 min for deploy, security re-test and demo. Test each before the next.

| # | Feature | Effort | Migration | Depends on | Touches |
|---|---|---|---|---|---|
| 1 | Prediction confidence range | 15 min | none | model | `ml/train.py` (save validation residual quantiles p10/p90 per bucket), `predict.ts`, `Wait` component |
| 2 | Customer care requests | 25 min | `0002_support.sql`: `support_tickets` (id, ticket_no, citizen_id, category, subject, description, token_id?, appointment_id?, status, admin_response, timestamps) + RLS owner/admin + functions `submit_ticket`, `admin_update_ticket` | — | new `/api/citizen/support`, `/api/admin/support`, citizen + admin tabs |
| 3 | Multilingual (EN/HI/KN) | 25 min | `0003`: `profiles.locale` (nullable) | — | `src/lib/i18n/{en,hi,kn}.ts`, `LanguageProvider` (cookie), Noto Sans Devanagari/Kannada via next/font |
| 4 | QR appointment pass + check-in | 20 min | `0004`: `checkin_passes` (opaque token hash, appointment_id, expires_at, used_at) | appointments | `qrcode` pkg, `staff_check_in_pass(token)` function, citizen pass dialog |
| 5 | Crowd heatmap | 15 min | none | slots API | reuse `projectedQueue` + `predictWait`; grid days × hours on landing/citizen |
| 6 | History | 10 min | none | — | citizen tab reading own tokens/appointments + `service_records` via a definer fn |
| 7 | Counter recommendations | 10 min | none | simulator | staff/admin: predict with counters+1; show when wait > threshold |
| 8 | Advance alerts | 10 min | none | citizen state | client dedup via localStorage keys per token+stage (15 min, 1 ahead, called) |
| 9 | Rescheduling | 15 min | function `reschedule_appointment(appt, new_slot)` (single txn, lock both slots) | booking | citizen dialog |
| 10 | Missed-token recovery | 15 min | `queue_tokens.skipped_at`; function `rejoin_token` (≤20 min, re-queued with new checked_in_at = now) | skip | citizen + staff |

## Acceptance criteria (summary)
1. Range shown as "12–18 min" on citizen, staff, display, admin; derived from validation residuals; labelled as an estimate.
2. Ticket number generated; citizen sees only own tickets; admin can respond + change status (Submitted → In Progress → Resolved); RLS-tested.
3. Language switch persists; landing, auth, booking, citizen dashboard, display, toasts translated; fonts render.
4. QR holds only an opaque expiring token; reuse/expired/other-centre rejected.
5. Heatmap colours low/moderate/high from model output; clicking a cell opens that slot day.
6. History private to owner/admin.
7. Recommendation never changes counters automatically.
8. Each alert fires once per token.
9. Failed reschedule keeps the original booking.
10. Rejoin only within 20 min, never interrupts a serving token; policy shown to the user.

Additional (only if time remains): centre comparison, display announcements, document checklist,
expanded analytics, staff audit log, CSV export, feedback, priority queues, counter transfers.
