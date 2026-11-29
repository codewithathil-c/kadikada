import { createContext, useContext, type ReactNode } from "react";
import { supabase, unwrap } from "./supabase";
import { useData } from "./data";
import { useAuth } from "./auth";
import type { Area, Category, Settings } from "./types";

interface Ctx { settings: Settings | null; areas: Area[]; categories: Category[]; reload: () => void }
const ShopCtx = createContext<Ctx>({ settings: null, areas: [], categories: [], reload: () => {} });
export const useShop = () => useContext(ShopCtx);

export function ShopProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const { data, reload } = useData(async () => {
    if (!session) return null;
    const [s, a, c] = await Promise.all([
      supabase.from("shop_settings").select("*").eq("id", 1).single(),
      supabase.from("delivery_areas").select("*").order("name"),
      supabase.from("categories").select("*").order("sort").order("name"),
    ]);
    return { settings: unwrap(s) as Settings, areas: unwrap(a) as Area[], categories: unwrap(c) as Category[] };
  }, [session?.user.id], session ? ["shop_settings"] : []);
  return (
    <ShopCtx.Provider value={{ settings: data?.settings ?? null, areas: data?.areas ?? [], categories: data?.categories ?? [], reload }}>
      {children}
    </ShopCtx.Provider>
  );
}
