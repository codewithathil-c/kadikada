import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const timedFetch: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(15000);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(input, { ...init, signal });
};

export const configured = Boolean(url && key);
export const supabase = createClient(url ?? "http://localhost", key ?? "missing", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  global: { fetch: timedFetch },
});

/** Ephemeral client for admin-created accounts so the admin's own session stays signed in. */
export const createTempSupabase = () =>
  createClient(url ?? "http://localhost", key ?? "missing", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "kadiveetta-temp-signup" },
  });

/** Throw a readable Error if a Supabase call failed, otherwise return its data. */
export function unwrap<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

/** Which login methods the Supabase project has switched on (public endpoint). Returns null if it can't be read. */
export async function fetchAuthSettings(): Promise<{ google: boolean; signupOpen: boolean } | null> {
  try {
    const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key ?? "" } });
    if (!r.ok) return null;
    const j = await r.json();
    return { google: !!j?.external?.google, signupOpen: !j?.disable_signup };
  } catch { return null; }
}
