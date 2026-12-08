import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

/** Re-run `cb` whenever any of these tables change (Supabase Realtime; RLS limits what each user receives). */
export function useLive(tables: string[], cb: () => void, enabled = true) {
  const ref = useRef(cb);
  ref.current = cb;
  const key = tables.join(",");
  useEffect(() => {
    if (!enabled || !tables.length) return;
    let t: ReturnType<typeof setTimeout>;
    const ch = supabase.channel("live-" + key + "-" + Math.random().toString(36).slice(2));
    tables.forEach((table) =>
      ch.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        clearTimeout(t);
        t = setTimeout(() => ref.current(), 250);
      }),
    );
    ch.subscribe();
    // also refresh when the phone comes back to the foreground (throttled to avoid bursts)
    let lastVis = Date.now();
    const vis = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastVis < 10000) return;
      lastVis = Date.now();
      ref.current();
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", vis);
      supabase.removeChannel(ch);
    };
  }, [key, enabled]);
}

export function useData<T>(fn: () => Promise<T>, deps: unknown[], live: string[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async () => {
    try {
      setData(await fn());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); }, [run]);
  useLive(live, run, live.length > 0);
  return { data, loading, error, reload: run };
}

/** Re-render every `ms` so time-based UI (e.g. "ordering opens at 3 PM") flips without a reload. */
export function useTick(ms = 30000) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [ms]);
}
