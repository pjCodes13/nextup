"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/**
 * Fetches a JSON endpoint and re-fetches whenever the centre's queue_signals row
 * changes (Supabase Realtime; the row carries no personal data). A 20 s poll is a
 * fallback in case the websocket drops.
 */
export function useLive<T>(url: string | null, opts: { pollMs?: number } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncedAt, setSyncedAt] = useState<Date | null>(null);
  const [channel, setChannel] = useState<"realtime" | "polling">("polling");
  const inflight = useRef(false);

  const reload = useCallback(async () => {
    if (!url || inflight.current) return;
    inflight.current = true;
    try {
      const r = await fetch(url, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Request failed");
      setData(j);
      setError(null);
      setSyncedAt(new Date());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      inflight.current = false;
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    if (!url) return;
    void reload();
    const sb = supabaseBrowser();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const debounced = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void reload(), 250);
    };
    const ch = sb
      .channel(`signals-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "queue_signals" }, debounced)
      .subscribe((status: string) => setChannel(status === "SUBSCRIBED" ? "realtime" : "polling"));
    const poll = setInterval(() => void reload(), opts.pollMs ?? 20_000);
    return () => {
      clearInterval(poll);
      if (timer) clearTimeout(timer);
      void sb.removeChannel(ch);
    };
  }, [url, reload, opts.pollMs]);

  return { data, error, loading, reload, syncedAt, channel };
}

export async function post<T = { message?: string }>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Request failed");
  return j as T;
}
