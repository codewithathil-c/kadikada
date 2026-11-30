import { useSyncExternalStore } from "react";

/** Which saved address is "current" (shown in the top bar, preselected at checkout). */
const KEY = "kadiveetta.addr";
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let current: string | null = read();
const subs = new Set<() => void>();
export const setSelectedAddress = (id: string | null) => { current = id; try { id ? localStorage.setItem(KEY, id) : localStorage.removeItem(KEY); } catch { /* private mode */ } subs.forEach((f) => f()); };
export const useSelectedAddress = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => current);
