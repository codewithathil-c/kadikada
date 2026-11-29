import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Lines = Record<string, number>;
interface Ctx { lines: Lines; count: number; set: (id: string, qty: number) => void; add: (id: string, by?: number) => void; clear: () => void; replace: (l: Lines) => void }
const CartCtx = createContext<Ctx>(null!);
export const useCart = () => useContext(CartCtx);
const KEY = "kadiveetta.cart";

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<Lines>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; }
  });
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch { /* private mode */ } }, [lines]);
  const set = (id: string, qty: number) =>
    setLines((l) => { const n = { ...l }; if (qty <= 0) delete n[id]; else n[id] = qty; return n; });
  const value: Ctx = {
    lines, count: Object.values(lines).reduce((a, b) => a + b, 0),
    set, add: (id, by = 1) => set(id, (lines[id] ?? 0) + by), clear: () => setLines({}), replace: setLines,
  };
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}
