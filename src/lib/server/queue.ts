import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { predictWait, type Prediction, type PredictInput, type ServiceKey } from "@/lib/ml/predict";
import { supabaseAdmin, supabaseAnon } from "@/lib/supabase/server";

export type Centre = { id: string; code: string; name: string; area: string };
export type Service = { id: string; key: ServiceKey; prefix: string; name: string; description: string; avg_service_min: number };
export type Stat = {
  centre_id: string;
  service_type_id: string;
  waiting: number;
  serving: number;
  open_counters: number;
  avg_service_min: number;
  now_serving: string | null;
};

export async function getReference() {
  const sb = supabaseAnon();
  const [c, s] = await Promise.all([
    sb.from("service_centres").select("id, code, name, area").order("code"),
    sb.from("service_types").select("id, key, prefix, name, description, avg_service_min").order("prefix"),
  ]);
  if (c.error || s.error) throw new Error("reference_failed");
  return {
    centres: c.data as Centre[],
    services: (s.data as Service[]).map((x) => ({ ...x, avg_service_min: Number(x.avg_service_min) })),
  };
}

export async function getStats(sb?: SupabaseClient): Promise<Stat[]> {
  const { data, error } = await (sb ?? supabaseAnon()).rpc("public_queue_stats");
  if (error) throw error;
  return (data as Stat[]).map((d) => ({ ...d, avg_service_min: Number(d.avg_service_min) }));
}

/** Current hour/day in the centres' timezone (IST). dayOfWeek: 0 = Monday. */
export function istClock(at = new Date()) {
  const ist = new Date(at.getTime() + 5.5 * 3600_000);
  return { hour: ist.getUTCHours() + ist.getUTCMinutes() / 60, dayOfWeek: (ist.getUTCDay() + 6) % 7 };
}

export function predictFromStat(stat: Stat, service: ServiceKey, queueLength: number, at?: Date) {
  const input: PredictInput = {
    ...istClock(at),
    service,
    queueLength,
    activeCounters: stat.open_counters,
    avgServiceMin: stat.avg_service_min,
  };
  return { input, prediction: predictWait(input) };
}

/** Initial prediction is written with the service role so users cannot forge it. */
export async function recordInitialPrediction(tokenId: string, input: PredictInput, p: Prediction) {
  if (!p.available) return;
  await supabaseAdmin().from("predictions").insert({
    token_id: tokenId,
    predicted_wait_min: p.minutes,
    features: input,
    model_version: p.modelVersion,
    is_initial: true,
  });
}

/** Mirrors the training simulator's demand curve to project a future slot's queue. */
export function projectedQueue(hour: number, dow: number, avgSvc: number, counters: number, bookedNearby: number) {
  const morning = Math.exp(-((hour - 10.5) ** 2) / 1.2);
  const afternoon = 0.8 * Math.exp(-((hour - 15) ** 2) / 1.5);
  const weekday = ({ 0: 1.35, 1: 1.05, 2: 1, 3: 1, 4: 1.15, 5: 0.8 } as Record<number, number>)[dow] ?? 0.5;
  const lam = (0.25 + morning + afternoon) * weekday;
  const base = lam * 9 * (avgSvc / 9) * Math.pow(2.5 / Math.max(counters, 1), 0.6);
  return Math.min(60, Math.round(base + bookedNearby));
}

/**
 * P7: suggest opening one more eligible counter when the predicted wait passes a threshold.
 * Pure advice — counters only change when an authorised staff member clicks.
 */
export const RECOMMEND_THRESHOLD_MIN = 20;
export function recommendCounter(
  stat: Stat,
  service: ServiceKey,
  current: Prediction,
  closedEligible: { id: string; number: number }[],
) {
  if (!closedEligible.length || stat.waiting === 0) return null;
  // also recommend when no counter is open at all (service unavailable)
  if (current.available && current.minutes < RECOMMEND_THRESHOLD_MIN) return null;
  const counter = [...closedEligible].sort((a, b) => a.number - b.number)[0];
  const after = predictFromStat({ ...stat, open_counters: stat.open_counters + 1 }, service, stat.waiting).prediction;
  if (!after.available) return null;
  const now = current.available ? current.minutes : null;
  return {
    counterId: counter.id,
    counterNumber: counter.number,
    nowMinutes: now,
    afterMinutes: after.minutes,
    afterRange: [after.low, after.high] as [number, number],
    improvementPct: now && now > 0 ? Math.max(0, Math.round(((now - after.minutes) / now) * 100)) : null,
  };
}
