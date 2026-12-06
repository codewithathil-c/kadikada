import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, Phone, User } from "lucide-react";
import { supabase, fetchAuthSettings } from "@/lib/supabase";
import { friendlyAuthError } from "@/lib/authErrors";
import { cleanPhone, PHONE_RE } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Alert, Field, Input, Spinner } from "@/components/ui/kit";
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

export default function Login({ onGuest }: { onGuest?: () => void }) {
  const nav = useNavigate();
  const [step, setStep] = useState<"name" | "auth">(() => {
    try { return localStorage.getItem("kadiveetta.pendingName") ? "auth" : "name"; } catch { return "name"; }
  });
  const [name, setName] = useState(() => {
    try { return localStorage.getItem("kadiveetta.pendingName") || ""; } catch { return ""; }
  });
  const [method, setMethod] = useState<Method>("email");
  const [mode, setMode] = useState<Mode>("signup");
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
        const cleanName = name.trim();
        if (cleanName) {
          try { localStorage.setItem("kadiveetta.pendingName", cleanName); } catch { /* private mode */ }
        }
        const { data, error } = await supabase.auth.signUp({
          email: em,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            ...(cleanName ? { data: { name: cleanName } } : {}),
          },
        });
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

  const continueWithName = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (clean.length < 2) return;
    try { localStorage.setItem("kadiveetta.pendingName", clean); } catch { /* private mode */ }
    setMode("signup");
    setStep("auth");
  };

  const handleGuest = () => {
    onGuest?.();
    nav("/");
  };

  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const loading = busy === "form";
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[#FFFBF7]">
      {/* Top wavy orange header */}
      {step === "name" ? (
        <div className="relative overflow-hidden bg-gradient-to-br from-[#FF8424] via-[#FF5412] to-[#E03D18] pb-14 pt-8 text-white">
          <svg aria-hidden viewBox="0 0 1440 200" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full opacity-35">
            <path d="M0,35 C320,130 640,-15 980,75 C1210,135 1350,70 1440,35 L1440,0 L0,0 Z" fill="#FFB347" />
            <path d="M0,125 C340,55 720,175 1100,85 C1280,40 1375,85 1440,105 L1440,200 L0,200 Z" fill="#C82F0E" />
          </svg>
          <div className="relative mx-auto flex max-w-md items-center justify-center px-5">
            <div className="flex items-center gap-2.5">
              <img src="/logo.png" alt={T.app.name} className="h-12 w-12 rounded-full bg-white object-contain p-0.5 shadow-sm" />
              <span className="text-2xl font-extrabold tracking-tight">{T.app.name}</span>
            </div>
          </div>
          <svg aria-hidden viewBox="0 0 1440 64" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 -bottom-px h-9 w-full text-[#FFFBF7]">
            <path d="M0,26 C320,66 640,-8 1020,38 C1220,62 1350,40 1440,18 L1440,64 L0,64 Z" fill="currentColor" />
          </svg>
        </div>
      ) : (
        <div className="relative">
          <div className="relative h-14 overflow-hidden bg-gradient-to-r from-[#FF8424] via-[#FF5412] to-[#E03D18]">
            <svg aria-hidden viewBox="0 0 1440 60" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 -bottom-px h-8 w-full text-[#FFFBF7]">
              <path d="M0,20 C260,55 580,-5 960,34 C1180,56 1330,30 1440,12 L1440,60 L0,60 Z" fill="currentColor" />
            </svg>
          </div>
          <div className="relative mx-auto flex max-w-md items-center justify-center px-5 pt-2">
            <button
              type="button"
              onClick={() => { setStep("name"); setError(null); setInfo(null); }}
              aria-label={T.common.back}
              className="absolute left-5 flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand transition hover:bg-brand-100"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="flex items-center gap-2.5">
              <img src="/logo.png" alt={T.app.name} className="h-11 w-11 rounded-full bg-white object-contain p-0.5 shadow-xs" />
              <span className="text-2xl font-extrabold tracking-tight text-brand">{T.app.name}</span>
            </div>
          </div>
        </div>
      )}

      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 pb-8 pt-2">
        {step === "name" ? (
          <>
            <div className="text-center">
              <div className="relative mx-auto mb-5 flex h-24 w-28 items-center justify-center">
                <div className="absolute inset-0 rounded-[2rem] bg-brand-100/70 blur-[1px]" />
                <svg viewBox="0 0 64 64" className="relative h-14 w-14 text-brand" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 42h40" />
                  <path d="M16 42a16 16 0 0 1 32 0" />
                  <circle cx="32" cy="22" r="3" />
                  <path d="M48 16l4-3M51 23h5" />
                </svg>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-ink">What&apos;s your name?</h1>
              <p className="mt-1 text-sm text-muted">Let&apos;s get to know you better</p>
            </div>

            <form onSubmit={continueWithName} className="space-y-4">
              <div className="relative flex items-center rounded-2xl border border-black/[0.08] bg-white px-3.5 shadow-card focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
                <User size={18} className="shrink-0 text-brand" />
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  autoComplete="name"
                  autoFocus
                  maxLength={80}
                  className="h-12 w-full bg-transparent px-3 text-[15px] font-medium text-ink outline-none placeholder:text-black/40"
                />
              </div>

              <Button
                type="submit"
                disabled={name.trim().length < 2}
                className="h-12 w-full rounded-full bg-gradient-to-r from-[#FF6D1F] to-[#E03D18] text-base font-bold text-white shadow-md hover:opacity-95"
              >
                Continue
                <ArrowRight size={18} />
              </Button>
            </form>

            <div className="flex items-center justify-center gap-2 pt-2" aria-hidden>
              <span className="h-1.5 w-6 rounded-full bg-brand" />
              <span className="h-1.5 w-4 rounded-full bg-black/15" />
              <span className="h-1.5 w-4 rounded-full bg-black/15" />
            </div>

            <div className="space-y-2 text-center text-sm">
              <p className="text-muted">
                Already have an account?{" "}
                <button type="button" onClick={() => { setMode("login"); setStep("auth"); }} className="font-bold text-brand hover:underline">
                  {T.auth.tabLogin}
                </button>
              </p>
              <button type="button" onClick={handleGuest} className="font-bold text-brand/85 hover:text-brand">
                ← {T.auth.browseAsGuest}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="text-center">
              <h1 className="text-2xl font-extrabold tracking-tight text-ink">
                {mode === "signup" ? "Create your account" : mode === "login" ? "Welcome back" : T.auth.forgotTitle}
              </h1>
              <p className="mt-1 text-sm text-muted">
                {mode === "signup"
                  ? (name.trim() ? `Hi ${name.trim()}, sign up to order homemade snacks` : "Sign up to order your favorite homemade snacks")
                  : mode === "login"
                    ? "Log in to your account to continue"
                    : T.auth.forgotHint}
              </p>
            </div>

            {mode !== "forgot" && (
              <div className="grid grid-cols-2 rounded-2xl bg-black/[0.05] p-1" role="tablist">
                {(["email", "phone"] as const).map((m) => (
                  <button
                    key={m}
                    role="tab"
                    aria-selected={method === m}
                    type="button"
                    onClick={() => switchMethod(m)}
                    className={cn("rounded-xl py-2 text-sm font-semibold transition", method === m ? "bg-white text-brand shadow-xs" : "text-black/60")}
                  >
                    {m === "phone" ? T.auth.phoneTab : T.auth.emailTab}
                  </button>
                ))}
              </div>
            )}

            {method === "phone" && mode !== "forgot" ? (
              <form onSubmit={submitPhone} className="space-y-3.5">
                <div className="relative flex items-center rounded-2xl border border-black/[0.08] bg-white px-3.5 shadow-card focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
                  <Phone size={18} className="shrink-0 text-brand" />
                  <span className="pl-3 text-sm font-bold text-ink">+91</span>
                  <input
                    inputMode="numeric"
                    autoComplete="tel-national"
                    disabled={otpSent}
                    value={phone}
                    onChange={(e) => setPhone(cleanPhone(e.target.value))}
                    placeholder="Enter mobile number"
                    className="h-12 w-full bg-transparent px-2.5 text-[15px] font-medium text-ink outline-none placeholder:text-black/40 disabled:opacity-60"
                  />
                </div>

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
                      className="rounded-2xl"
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

                <Button
                  className="h-12 w-full rounded-full bg-gradient-to-r from-[#FF6D1F] to-[#E03D18] text-base font-bold text-white shadow-md hover:opacity-95"
                  disabled={busy !== null || !PHONE_RE.test(phone) || (otpSent && otp.length < 6)}
                >
                  {loading && <Spinner className="text-white" />}
                  {otpSent ? T.auth.verifyOtp : T.auth.sendOtp}
                </Button>
              </form>
            ) : (
              <form onSubmit={submit} className="space-y-3" noValidate={false}>
                <div className="relative flex items-center rounded-2xl border border-black/[0.08] bg-white px-3.5 shadow-card focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
                  <Mail size={18} className="shrink-0 text-brand" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    autoCapitalize="none"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    className="h-12 w-full bg-transparent px-3 text-[15px] font-medium text-ink outline-none placeholder:text-black/40"
                  />
                </div>

                {mode !== "forgot" && (
                  <div className="relative flex items-center rounded-2xl border border-black/[0.08] bg-white px-3.5 shadow-card focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
                    <Lock size={18} className="shrink-0 text-brand" />
                    <input
                      type={showPw ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === "signup" ? "Create a password" : "Enter your password"}
                      className="h-12 w-full bg-transparent px-3 text-[15px] font-medium text-ink outline-none placeholder:text-black/40"
                    />
                    <button type="button" onClick={() => setShowPw((s) => !s)} aria-label="Toggle password" className="text-black/45 hover:text-black/75">
                      {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                )}

                {mode === "signup" && (
                  <div className="relative flex items-center rounded-2xl border border-black/[0.08] bg-white px-3.5 shadow-card focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
                    <Lock size={18} className="shrink-0 text-brand" />
                    <input
                      type={showConfirm ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      placeholder="Confirm password"
                      className="h-12 w-full bg-transparent px-3 text-[15px] font-medium text-ink outline-none placeholder:text-black/40"
                    />
                    <button type="button" onClick={() => setShowConfirm((s) => !s)} aria-label="Toggle confirm password" className="text-black/45 hover:text-black/75">
                      {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                )}

                {mode === "login" && (
                  <div className="text-right">
                    <button type="button" className="text-xs font-semibold text-brand hover:underline" onClick={() => go("forgot")}>{T.auth.forgot}</button>
                  </div>
                )}

                {error && <Alert tone="error">{error}</Alert>}
                {info && <Alert tone="info">{info}</Alert>}
                {resendTo && (
                  <button type="button" className="text-sm text-brand underline disabled:opacity-50" disabled={busy === "resend"} onClick={resend}>{T.auth.resend}</button>
                )}

                <Button
                  className="h-12 w-full rounded-full bg-gradient-to-r from-[#FF6D1F] to-[#E03D18] text-base font-bold text-white shadow-md hover:opacity-95"
                  disabled={busy !== null}
                >
                  {loading && <Spinner className="text-white" />}
                  {mode === "login" ? T.auth.login : mode === "signup" ? T.auth.signup : T.auth.sendReset}
                </Button>
              </form>
            )}

            {mode === "forgot" ? (
              <button type="button" className="w-full text-center text-sm font-bold text-brand hover:underline" onClick={() => go("login")}>{T.auth.backToLogin}</button>
            ) : (
              <>
                {google && (
                  <>
                    <div className="flex items-center gap-3 text-xs text-black/45"><hr className="flex-1 border-black/10" />or continue with<hr className="flex-1 border-black/10" /></div>
                    <Button variant="outline" className="h-12 w-full rounded-2xl bg-white text-base shadow-card" onClick={signInGoogle} disabled={busy !== null}>
                      {busy === "google" ? <Spinner /> : (
                        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 010-9.4l-7.9-6.1a24 24 0 000 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
                      )}
                      Google
                    </Button>
                  </>
                )}

                <div className="flex items-center justify-center gap-2 pt-1" aria-hidden>
                  <span className="h-1.5 w-4 rounded-full bg-black/15" />
                  <span className="h-1.5 w-6 rounded-full bg-brand" />
                  <span className="h-1.5 w-4 rounded-full bg-black/15" />
                </div>

                <div className="space-y-1.5 text-center text-sm">
                  <p className="text-muted">
                    {mode === "signup" ? "Already have an account? " : "New here? "}
                    <button
                      type="button"
                      onClick={() => go(mode === "signup" ? "login" : "signup")}
                      className="font-bold text-brand hover:underline"
                    >
                      {mode === "signup" ? T.auth.tabLogin : T.auth.tabSignup}
                    </button>
                  </p>
                  <button type="button" onClick={handleGuest} className="font-bold text-brand/85 hover:text-brand">
                    ← {T.auth.browseAsGuest}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Subtle layered bottom wave accent */}
      <svg aria-hidden viewBox="0 0 1440 90" preserveAspectRatio="none" className="pointer-events-none h-12 w-full">
        <path d="M0,40 C360,85 960,5 1440,55 L1440,90 L0,90 Z" fill="#FFE8D6" fillOpacity="0.65" />
        <path d="M0,62 C440,18 1020,86 1440,36 L1440,90 L0,90 Z" fill="#FFD6B8" fillOpacity="0.55" />
      </svg>
    </div>
  );
}
