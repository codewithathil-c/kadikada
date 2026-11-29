import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import type { Profile, Role } from "./types";

interface Ctx {
  session: Session | null; profile: Profile | null; role: Role | null; loading: boolean;
  refresh: () => Promise<void>; signOut: () => Promise<void>;
}
const AuthCtx = createContext<Ctx>(null!);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (s: Session | null) => {
    if (!s) { setProfile(null); setRole(null); setLoading(false); return; }
    const [p, r] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", s.user.id).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", s.user.id).maybeSingle(),
    ]);
    setProfile((p.data as Profile) ?? null);
    setRole((r.data?.role as Role) ?? "customer");
    setLoading(false);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); load(data.session); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); setTimeout(() => load(s), 0); });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  // pick up role/block changes made by the admin when the user returns to the app
  useEffect(() => {
    const f = () => document.visibilityState === "visible" && session && load(session);
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [session, load]);

  const value: Ctx = {
    session, profile, role, loading,
    refresh: () => load(session),
    signOut: async () => { await supabase.auth.signOut(); },
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const homeFor = (role: Role | null) =>
  role === "admin" ? "/admin" : role === "maker" ? "/maker" : role === "delivery" ? "/delivery" : "/";
