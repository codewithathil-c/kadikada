import { useSyncExternalStore } from "react";

/** Saved (♥) dishes live on the phone. No account data needed. */
const KEY = "kadiveetta.favs";
const read = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
let ids: string[] = read();
const subs = new Set<() => void>();
const write = (next: string[]) => { ids = next; try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ } subs.forEach((f) => f()); };

export function useFavs() {
  const snap = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => ids);
  return { ids: snap, has: (id: string) => snap.includes(id), toggle: (id: string) => write(snap.includes(id) ? snap.filter((x) => x !== id) : [...snap, id]) };
}
