import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getReference, getStats, predictFromStat, recommendCounter } from "./queue";

export type BoardToken = {
  id: string;
  token_number: string;
  service_type_id: string;
  kind: string;
  status: string;
  counter_id: string | null;
  checked_in_at: string;
  called_at: string | null;
  completed_at: string | null;
};

/** Operational board for one centre: no citizen identifiers ever leave staff_board(). */
export async function loadBoard(sb: SupabaseClient, centreId: string) {
  const [{ centres, services }, stats, board, counters] = await Promise.all([
    getReference(),
    getStats(sb),
    sb.rpc("staff_board", { p_centre: centreId }),
    sb.from("counters").select("id, number, service_type_id, is_open").eq("centre_id", centreId).order("number"),
  ]);
  if (board.error) throw board.error;
  if (counters.error) throw counters.error;
  const tokens = board.data as BoardToken[];

  // per-service position -> ML prediction for every waiting token
  const pos: Record<string, number> = {};
  const waiting = tokens
    .filter((t) => t.status === "waiting")
    .map((t) => {
      const ahead = (pos[t.service_type_id] = (pos[t.service_type_id] ?? -1) + 1);
      const stat = stats.find((s) => s.centre_id === centreId && s.service_type_id === t.service_type_id)!;
      const svc = services.find((s) => s.id === t.service_type_id)!;
      return { ...t, ahead, prediction: predictFromStat(stat, svc.key, ahead).prediction };
    });
  const perService = services.map((svc) => {
    const stat = stats.find((s) => s.centre_id === centreId && s.service_type_id === svc.id)!;
    const prediction = predictFromStat(stat, svc.key, stat.waiting).prediction;
    const closed = counters.data.filter((c) => !c.is_open && (c.service_type_id === null || c.service_type_id === svc.id));
    return {
      serviceId: svc.id,
      waiting: stat.waiting,
      openCounters: stat.open_counters,
      avgServiceMin: stat.avg_service_min,
      prediction,
      recommendation: recommendCounter(stat, svc.key, prediction, closed),
    };
  });
  return {
    centre: centres.find((c) => c.id === centreId)!,
    services,
    counters: counters.data,
    waiting,
    serving: tokens.filter((t) => t.status === "serving"),
    recent: tokens
      .filter((t) => ["completed", "skipped"].includes(t.status))
      .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""))
      .slice(0, 8),
    perService,
  };
}
