import { T } from "./strings";

export interface FriendlyError { msg: string; unconfirmed?: boolean }

/** Turn Supabase auth errors into short, plain messages. */
export function friendlyAuthError(err: unknown): FriendlyError {
  const e = err as { message?: string; code?: string; error_code?: string; status?: number };
  const code = e?.code ?? e?.error_code ?? "";
  const m = (e?.message ?? String(err)).toLowerCase();
  const E = T.auth.errors;
  if (code === "email_not_confirmed" || m.includes("email not confirmed")) return { msg: E.unconfirmed, unconfirmed: true };
  if (code === "invalid_credentials" || m.includes("invalid login credentials")) return { msg: E.wrongLogin };
  if (code === "user_already_exists" || m.includes("already registered")) return { msg: E.exists };
  if (code === "weak_password" || m.includes("password should be")) return { msg: E.weak };
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || m.includes("rate limit") || e?.status === 429) return { msg: E.rateLimit };
  if (code === "signup_disabled" || m.includes("signups not allowed")) return { msg: E.signupOff };
  if (code === "validation_failed" && m.includes("email")) return { msg: E.badEmail };
  if (m.includes("failed to fetch") || m.includes("network") || m.includes("load failed")) return { msg: E.offline };
  if (m.includes("same password") || code === "same_password") return { msg: E.samePassword };
  if (m.includes("phone") && (m.includes("disabled") || m.includes("unsupported") || m.includes("provider"))) return { msg: E.phoneDisabled };
  if (code === "otp_expired" || (m.includes("otp") && (m.includes("invalid") || m.includes("expired")))) return { msg: E.badOtp };
  if (m.includes("expired") || m.includes("invalid") && m.includes("token")) return { msg: E.linkExpired };
  return { msg: E.generic };
}
