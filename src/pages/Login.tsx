import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase, fetchAuthSettings } from "@/lib/supabase";
import { friendlyAuthError } from "@/lib/authErrors";
import { cleanPhone, PHONE_RE } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, Field, Input, PasswordInput, Spinner } from "@/components/ui/kit";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";

type Mode = "login" | "signup" | "forgot";
type Method = "phone" | "email";

/** Errors the OAuth provider sends back in the URL (?error_description=…) */
function readUrlError(): string | null {
  const q = new URLSearchParams(window.location.search + "&" + window.location.hash.replace(/^#/, ""));
  const d = q.get("error_description") ?? q.get("error");
  if (d) history.replaceState(null, "", window.location.pathname);
  return d ? d.replace(/\+/g, " ") : null;
}

export default function Login() {
  const [method, setMethod] = useState<Method>("email");
  const [mode, setMode] = useState<Mode>("login");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState<"form" | "google" | "resend" | null>(null);
  const [error, setError] = useState<string | null>(() => { const u = readUrlError(); return u ? `${T.auth.urlError}: ${u}` : null; });
  const [info, setInfo] = useState<string | null>(null);
  const [resendTo, setResendTo] = useState<string | null>(null);
  const [google, setGoogle] = useState(false);

  useEffect(() => { fetchAuthSettings().then((s) => setGoogle(!!s?.google)); }, []);

  const go = (m: Mode) => { setMode(m); setError(null); setInfo(null); setResendTo(null); setPassword(""); setConfirm(""); };
  const switchMethod = (m: Method) => { setMethod(m); setMode("login"); setOtpSent(false); setOtp(""); setError(null); setInfo(null); setResendTo(null); };
  const fail = (err: unknown, em: string) => { const f = friendlyAuthError(err); setError(f.msg); setResendTo(f.unconfirmed ? em : null); };

  const submitPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setInfo(null);
    if (!PHONE_RE.test(phone)) return;
    setBusy("form");
    try {
      const fullPhone = `+91${phone}`;
      if (!otpSent) {
        const { error } = await supabase.auth.signInWithOtp({ phone: fullPhone });
        if (error) throw error;
        setOtpSent(true);
        setInfo(T.auth.otpSent(phone));
      } else {
        const { error } = await supabase.auth.verifyOtp({ phone: fullPhone, token: otp.trim(), type: "sms" });
        if (error) throw error;
      }
    } catch (err) {
      fail(err, "");
    } finally {
      setBusy(null);
    }
  };

  const resendOtp = async () => {
    setBusy("resend"); setError(null);
    const { error } = await supabase.auth.signInWithOtp({ phone: `+91${phone}` });
    setBusy(null);
    if (error) fail(error, ""); else setInfo(T.auth.otpResent);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setInfo(null); setResendTo(null);
    const em = email.trim().toLowerCase();
    if (mode === "signup" && password !== confirm) return setError(T.auth.errors.mismatch);
    setBusy("form");
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: em, password });
        if (error) throw error;
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email: em, password, options: { emailRedirectTo: window.location.origin } });
        if (error) throw error;
        if (data.user && (data.user.identities?.length ?? 1) === 0) { setMode("login"); setError(T.auth.errors.exists); }   // already registered
        else if (!data.session) { setInfo(T.auth.checkEmail); setResendTo(em); }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(em, { redirectTo: window.location.origin });
        if (error) throw error;
        setInfo(T.auth.resetSent);
      }
    } catch (err) { fail(err, em); } finally { setBusy(null); }
  };

  const signInGoogle = async () => {
    setError(null); setBusy("google");
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
    if (error) { fail(error, ""); setBusy(null); }
  };

  const resend = async () => {
    if (!resendTo) return;
    setBusy("resend"); setError(null);
    const { error } = await supabase.auth.resend({ type: "signup", email: resendTo, options: { emailRedirectTo: window.location.origin } });
    setBusy(null);
    if (error) fail(error, resendTo); else { setInfo(T.auth.resent); }
  };

  const loading = busy === "form";
  return (
    <div className="relative min-h-dvh overflow-hidden bg-gradient-to-b from-brand-100 via-brand-50 to-cream">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 flex justify-around px-6 pt-5 text-3xl opacity-60"><span className="-rotate-12">🥜</span><span className="rotate-6">🍌</span><span className="-rotate-6">🥚</span><span className="rotate-12">🍵</span></div>
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-5">
      <div className="text-center">
        <img src="/logo.png" alt={T.app.name} className="mx-auto mb-3 h-24 w-24 rounded-3xl bg-white object-contain p-1.5 shadow-float" />
        <h1 className="text-3xl font-extrabold tracking-tight text-brand">{T.app.name}</h1>
        <p className="mt-1 text-lg font-bold leading-snug">{T.auth.headline}</p>
        <p className="text-sm text-muted">{T.auth.subline}</p>
      </div>

      <Card className="space-y-4 p-5 shadow-float">
        {mode !== "forgot" && (
          <div className="grid grid-cols-2 rounded-xl bg-black/5 p-1" role="tablist">
            {(["phone", "email"] as const).map((m) => (
              <button key={m} role="tab" aria-selected={method === m} type="button" onClick={() => switchMethod(m)}
                className={cn("rounded-lg py-2 text-sm font-semibold transition", method === m ? "bg-white shadow text-brand" : "text-black/60")}>
                {m === "phone" ? T.auth.phoneTab : T.auth.emailTab}
              </button>
            ))}
          </div>
        )}

        {method === "phone" && mode !== "forgot" ? (
          <form onSubmit={submitPhone} className="space-y-3">
            <Field label={T.common.phone} hint={T.onboarding.phoneHint}>
              <div className="flex gap-2">
                <span className="flex items-center rounded-xl bg-black/5 px-3.5 font-semibold">+91</span>
                <Input
                  inputMode="numeric"
                  autoComplete="tel-national"
                  disabled={otpSent}
                  value={phone}
                  onChange={(e) => setPhone(cleanPhone(e.target.value))}
                  placeholder="9876543210"
                />
              </div>
            </Field>
            {otpSent && (
              <Field label={T.auth.otpLabel}>
                <Input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                />
              </Field>
            )}
            {error && <Alert tone="error">{error}</Alert>}
            {info && <Alert tone="info">{info}</Alert>}
            {otpSent && (
              <div className="flex items-center justify-between text-sm">
                <button type="button" className="text-brand underline disabled:opacity-50" disabled={busy === "resend"} onClick={resendOtp}>{T.auth.resendOtp}</button>
                <button type="button" className="text-muted underline" onClick={() => { setOtpSent(false); setOtp(""); setError(null); setInfo(null); }}>{T.auth.changeNumber}</button>
              </div>
            )}
            <Button className="h-12 w-full text-base" disabled={busy !== null || !PHONE_RE.test(phone) || (otpSent && otp.length < 6)}>
              {loading && <Spinner className="text-white" />}
              {otpSent ? T.auth.verifyOtp : T.auth.sendOtp}
            </Button>
          </form>
        ) : (
          <>
            {mode !== "forgot" ? (
              <div className="flex items-center justify-center gap-4 text-sm font-semibold">
                {(["login", "signup"] as const).map((m) => (
                  <button key={m} type="button" onClick={() => go(m)}
                    className={cn("border-b-2 pb-1 transition", mode === m ? "border-brand text-brand" : "border-transparent text-black/50")}>
                    {m === "login" ? T.auth.tabLogin : T.auth.tabSignup}
                  </button>
                ))}
              </div>
            ) : (
              <div><h2 className="text-xl font-bold">{T.auth.forgotTitle}</h2><p className="text-sm text-black/60">{T.auth.forgotHint}</p></div>
            )}

            <form onSubmit={submit} className="space-y-3" noValidate={false}>
              <Field label={T.common.email}>
                <Input type="email" required autoComplete="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              {mode !== "forgot" && (
                <Field label={T.auth.password} hint={mode === "signup" ? T.auth.passwordHint : undefined}>
                  <PasswordInput required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
              )}
              {mode === "signup" && (
                <Field label={T.auth.confirmPassword}>
                  <PasswordInput required minLength={6} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                </Field>
              )}

              {mode === "login" && <button type="button" className="text-sm text-brand underline" onClick={() => go("forgot")}>{T.auth.forgot}</button>}

              {error && <Alert tone="error">{error}</Alert>}
              {info && <Alert tone="info">{info}</Alert>}
              {resendTo && (
                <button type="button" className="text-sm text-brand underline disabled:opacity-50" disabled={busy === "resend"} onClick={resend}>{T.auth.resend}</button>
              )}

              <Button className="h-12 w-full text-base" disabled={busy !== null}>
                {loading && <Spinner className="text-white" />}
                {mode === "login" ? T.auth.login : mode === "signup" ? T.auth.signup : T.auth.sendReset}
              </Button>
            </form>
          </>
        )}

        {mode === "forgot" ? (
          <button className="w-full text-center text-sm text-brand underline" onClick={() => go("login")}>{T.auth.backToLogin}</button>
        ) : google && (
          <>
            <div className="flex items-center gap-3 text-xs text-black/55"><hr className="flex-1" />{T.auth.or}<hr className="flex-1" /></div>
            <Button variant="outline" className="h-12 w-full text-base" onClick={signInGoogle} disabled={busy !== null}>
              {busy === "google" ? <Spinner /> : (
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 010-9.4l-7.9-6.1a24 24 0 000 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
              )}
              {T.auth.google}
            </Button>
          </>
        )}
      </Card>
      <Link to="/" className="block text-center text-sm font-bold text-brand">← {T.auth.browseAsGuest}</Link>
      <p className="text-center text-xs text-muted">{T.auth.footer}</p>
      </div>
    </div>
  );
}
