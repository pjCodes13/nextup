import "server-only";
import { NextResponse } from "next/server";
import { getViewer, type Role, type Viewer } from "./auth";

// Known database error codes -> safe, user-facing messages. Anything else is generic.
const MESSAGES: Record<string, [number, string]> = {
  forbidden: [403, "You are not allowed to do that."],
  not_authenticated: [401, "Please sign in."],
  email_required: [409, "Add your email in your profile before booking."],
  profile_missing: [409, "Complete your profile first."],
  invalid_email: [400, "Enter a valid email address."],
  too_many_open_tickets: [409, "You already have 5 open requests. Please wait for a reply."],
  ticket_not_found: [404, "Request not found."],
  invalid_status: [400, "Invalid status."],
  not_reschedulable: [409, "Only upcoming bookings can be rescheduled."],
  same_slot: [409, "That is already your booked time."],
  slot_mismatch: [409, "Pick a time for the same centre and service."],
  invalid_phone: [400, "Enter a phone number with 10–15 digits."],
  invalid_age: [400, "Enter a valid age."],
  active_token_exists: [409, "You already have an active token."],
  active_appointment_exists: [409, "You already have an active appointment for this service."],
  slot_full: [409, "That slot just filled up. Pick another."],
  slot_in_past: [409, "That slot has already started."],
  slot_not_found: [404, "Slot not found."],
  not_cancellable: [409, "This can no longer be cancelled."],
  counter_closed: [409, "Open the counter first."],
  counter_busy: [409, "This counter is still serving a token."],
  not_serving: [409, "That token is not being served."],
  not_skippable: [409, "That token can no longer be skipped."],
  appointment_not_found: [404, "No booking with that reference at this centre."],
  appointment_not_checkinable: [409, "That booking is already checked in, cancelled or completed."],
  appointment_not_today: [409, "That booking is for another day."],
  citizen_has_active_token: [409, "This citizen already has an active token."],
};

export function fail(e: unknown) {
  const msg = (e as { message?: string })?.message ?? "";
  const code = Object.keys(MESSAGES).find((k) => msg.includes(k));
  if (code) {
    const [status, text] = MESSAGES[code];
    return NextResponse.json({ error: text, code }, { status });
  }
  console.error("[api]", msg.slice(0, 200)); // no request bodies / personal data in logs
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export const ok = (data: unknown) =>
  NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });

/** Authenticate + authorise by trusted role. Returns a response on failure. */
export async function guard(roles: Role[]): Promise<Viewer | NextResponse> {
  const v = await getViewer();
  if (!v) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!v.role || !roles.includes(v.role)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  return v;
}

// Simple fixed-window limiter. Per server instance (best-effort on serverless);
// the database constraints are the real guarantee against abuse of queue/booking ops.
const hits = new Map<string, { n: number; t: number }>();
export function limited(key: string, max = 20, windowMs = 60_000) {
  const now = Date.now();
  if (hits.size > 5000) {
    // drop expired windows so memory cannot grow without bound
    for (const [k, v] of hits) if (now - v.t > windowMs) hits.delete(k);
  }
  const h = hits.get(key);
  if (!h || now - h.t > windowMs) {
    hits.set(key, { n: 1, t: now });
    return false;
  }
  h.n++;
  return h.n > max;
}
export const tooMany = () => NextResponse.json({ error: "Too many requests. Slow down a little." }, { status: 429 });

export const isUuid = (s: unknown): s is string =>
  typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
