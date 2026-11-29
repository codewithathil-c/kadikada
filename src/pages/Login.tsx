import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, useAction } from "@/components/ui/kit";
import { T } from "@/lib/strings";

export default function Login() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [info, setInfo] = useState("");
  const { run, busy } = useAction();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) setInfo(T.auth.checkEmail);
      }
    });
  };
  const google = () => run(async () => {
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
    if (error) throw error;
  });

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-5">
      <div className="text-center">
        <div className="text-6xl">🍠</div>
        <h1 className="text-3xl font-extrabold text-brand">{T.app.name}</h1>
        <p className="text-black/60">{T.app.tagline}</p>
      </div>
      <Card className="space-y-4 p-5">
        <h2 className="text-xl font-bold">{mode === "login" ? T.auth.loginTitle : T.auth.signupTitle}</h2>
        <form onSubmit={submit} className="space-y-3">
          <Field label={T.common.email}><Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label={T.auth.password} hint={mode === "signup" ? T.auth.passwordHint : undefined}>
            <Input type="password" required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {info && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{info}</p>}
          <Button className="h-12 w-full text-base" disabled={busy}>{mode === "login" ? T.auth.login : T.auth.signup}</Button>
        </form>
        <div className="flex items-center gap-3 text-xs text-black/40"><hr className="flex-1" />{T.auth.or}<hr className="flex-1" /></div>
        <Button variant="outline" className="h-12 w-full text-base" onClick={google} disabled={busy}>
          <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 010-9.4l-7.9-6.1a24 24 0 000 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
          {T.auth.google}
        </Button>
        <button className="w-full text-center text-sm text-brand underline" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setInfo(""); }}>
          {mode === "login" ? T.auth.toSignup : T.auth.toLogin}
        </button>
      </Card>
    </div>
  );
}
