import { createContext, useContext, type ReactNode } from "react";
import { supabase, unwrap } from "./supabase";
import { useData } from "./data";
import type { Area, Category, Settings, Slot } from "./types";

interface Ctx { settings: Settings | null; areas: Area[]; categories: Category[]; slots: Slot[]; loaded: boolean; reload: () => void }
const ShopCtx = createContext<Ctx>({ settings: null, areas: [], categories: [], slots: [], loaded: false, reload: () => {} });
export const useShop = () => useContext(ShopCtx);

/** Shop settings, areas, categories and delivery slots: public, fetched immediately in parallel with auth. */
export function ShopProvider({ children }: { children: ReactNode }) {
  const { data, reload } = useData(async () => {
    const [s, a, c, sl] = await Promise.all([
      supabase.from("shop_settings").select("*").eq("id", 1).single(),
      supabase.from("delivery_areas").select("*").order("name"),
      supabase.from("categories").select("*").order("sort").order("name"),
      supabase.from("slots").select("*").order("sort"),
    ]);
    return { settings: unwrap(s) as Settings, areas: unwrap(a) as Area[], categories: unwrap(c) as Category[], slots: (sl.error ? [] : sl.data) as Slot[] };
  }, [], ["shop_settings", "slots"]);
  return (
    <ShopCtx.Provider value={{ settings: data?.settings ?? null, areas: data?.areas ?? [], categories: data?.categories ?? [], slots: data?.slots ?? [], loaded: !!data, reload }}>
      {children}
    </ShopCtx.Provider>
  );
}
