import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { detachThisDevice } from "./push";
import { lang, savedLang, setLang } from "./strings";
import type { Profile, Role } from "./types";

interface Ctx {
  session: Session | null; profile: Profile | null; role: Role | null;
  /** true until we know who the user is AND have their profile — prevents screen flashes after login */
  loading: boolean;
  /** set when the profile could not be loaded (e.g. database not set up) */
  loadError: string | null;
  /** true while the user arrived from a password-reset email and must choose a new password */
  recovery: boolean;
  finishRecovery: () => void;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<Ctx>(null!);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState(false);
  const uidRef = useRef<string | null>(null);
  const lastLoadRef = useRef<{ uid: string; at: number } | null>(null);
  const seq = useRef(0); // ignore results of outdated loads

  const fetchBoth = (uid: string) => Promise.all([
    supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", uid).maybeSingle(),
  ]);

  const load = useCallback(async (s: Session | null, spinner: boolean) => {
    const my = ++seq.current;
    if (!s) { setProfile(null); setRole(null); setLoadError(null); setLoading(false); return; }
    if (s.user.email && !s.user.email_confirmed_at) {
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
      setRole(null);
      setLoadError("Please verify your email address before signing in.");
      setLoading(false);
      return;
    }
    if (spinner) setLoading(true);
    try {
      let [p, r] = await fetchBoth(s.user.id);
      if (p.error) throw p.error;
      if (!p.data) {
        // Verify the auth user still exists on the server (handles deleted accounts with cached local sessions)
        const { error: userErr } = await supabase.auth.getUser();
        if (userErr) {
          await supabase.auth.signOut({ scope: "local" });
          if (my !== seq.current) return;
          setSession(null);
          setProfile(null);
          setRole(null);
          setLoadError(null);
          return;
        }
        // account exists but has no profile row (created before the database was ready): create it, then re-read
        const fix = await supabase.rpc("ensure_profile");
        if (fix.error) throw new Error("ensure_profile: " + fix.error.message);
        [p, r] = await fetchBoth(s.user.id);
        if (p.error) throw p.error;
      }
      if (my !== seq.current) return;
      const prof = (p.data as Profile) ?? null, rl = (r.data?.role as Role) ?? "customer";
      if (rl === "admin") {
        const { error: sessErr } = await supabase.auth.getUser();
        if (sessErr) {
          await supabase.auth.signOut({ scope: "local" });
          if (my !== seq.current) return;
          try { sessionStorage.setItem("kadiveetta.justSignedOut", "1"); } catch { /* ignore */ }
          setSession(null);
          setProfile(null);
          setRole(null);
          setLoadError(null);
          if (window.location.pathname !== "/login") {
            window.history.replaceState(null, "", "/login");
            window.dispatchEvent(new PopStateEvent("popstate"));
          }
          return;
        }
      }
      // first visit on this phone: use the language saved on the account (makers default to Malayalam)
      if (!savedLang()) { const want = prof?.language ?? (rl === "maker" ? "ml" : "en"); if (want !== lang) { setLang(want); return; } setLang(want, false); }
      setProfile(prof);
      setRole(rl);
      setLoadError(null);
      lastLoadRef.current = { uid: s.user.id, at: Date.now() };
      if (rl === "admin") {
        const ua = navigator.userAgent || "";
        const device_type = /ipad|tablet/i.test(ua) ? "tablet" : /android|iphone|mobile/i.test(ua) ? "mobile" : "desktop";
        const os = /android/i.test(ua) ? "Android" : /iphone|ipad|ios/i.test(ua) ? "iOS" : /windows/i.test(ua) ? "Windows" : /mac os|macintosh/i.test(ua) ? "macOS" : /linux/i.test(ua) ? "Linux" : "Unknown";
        const browser = /edg\//i.test(ua) ? "Microsoft Edge" : /chrome|crios/i.test(ua) ? "Google Chrome" : /firefox|fxios/i.test(ua) ? "Firefox" : /safari/i.test(ua) ? "Safari" : "Browser";
        const device_name = os === "iOS" ? (/ipad/i.test(ua) ? "iPad" : "iPhone") : os === "macOS" ? "Mac" : os;
        void supabase.rpc("admin_register_device", { p_device_type: device_type, p_os: os, p_browser: browser, p_device_name: device_name }).then(() => {}, () => {});
      }
    } catch (e) {
      if (my !== seq.current) return;
      setLoadError((e as Error).message);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      const uid = s?.user.id ?? null;
      const changed = uid !== uidRef.current;   // supabase re-emits SIGNED_IN on tab focus: don't flash a spinner for that
      uidRef.current = uid;
      setSession(s);
      // Skip duplicate profile fetches when Supabase emits back-to-back INITIAL_SESSION / SIGNED_IN / TOKEN_REFRESHED
      const recent = uid && lastLoadRef.current?.uid === uid && Date.now() - lastLoadRef.current.at < 15000;
      if (!changed && recent && event !== "USER_UPDATED") return;
      setTimeout(() => load(s, changed), 0);   // never call supabase inside this callback directly
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  // pick up role/block changes and remote session revocations immediately on focus, visibility, or every 10s for admin
  useEffect(() => {
    const kickIfRevoked = async () => {
      if (role !== "admin" || !session) return false;
      const { error } = await supabase.auth.getUser();
      if (!error) return false;
      await supabase.auth.signOut({ scope: "local" });
      try { sessionStorage.setItem("kadiveetta.justSignedOut", "1"); } catch { /* ignore */ }
      setSession(null);
      setProfile(null);
      setRole(null);
      if (window.location.pathname !== "/login") {
        window.history.replaceState(null, "", "/login");
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
      return true;
    };
    const f = async () => {
      if (document.visibilityState !== "visible" || !session) return;
      if (await kickIfRevoked()) return;
      const recent = lastLoadRef.current?.uid === session.user.id && Date.now() - lastLoadRef.current.at < 30000;
      if (!recent) load(session, false);
    };
    const onFocus = () => { void kickIfRevoked(); };
    document.addEventListener("visibilitychange", f);
    window.addEventListener("focus", onFocus);
    const id = role === "admin" && session ? window.setInterval(() => {
      if (document.visibilityState === "visible") void kickIfRevoked();
    }, 10_000) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", f);
      window.removeEventListener("focus", onFocus);
      if (id !== undefined) clearInterval(id);
    };
  }, [session, role, load]);

  const value: Ctx = {
    session, profile, role, loading, loadError, recovery,
    finishRecovery: () => setRecovery(false),
    refresh: () => load(session, false),
    signOut: async () => {
      await detachThisDevice();
      await supabase.auth.signOut();
      try { sessionStorage.setItem("kadiveetta.justSignedOut", "1"); } catch { /* ignore */ }
      if (window.location.pathname !== "/login") {
        window.history.replaceState(null, "", "/login");
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    },
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const homeFor = (role: Role | null) =>
  role === "admin" ? "/admin" : role === "maker" ? "/maker/items" : role === "delivery" ? "/delivery" : "/";
