import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { friendlyAuthError } from "@/lib/authErrors";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, Field, PasswordInput, Spinner, useToast } from "@/components/ui/kit";
import { T } from "@/lib/strings";

/** Shown when the user opens the link from the "reset password" email. */
export default function ResetPassword() {
  const { finishRecovery } = useAuth();
  const toast = useToast();
  const [pw, setPw] = useState(""); const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    if (pw !== confirm) return setError(T.auth.errors.mismatch);
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setError(friendlyAuthError(error).msg);
    toast(T.auth.passwordUpdated); finishRecovery();
  };
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 p-5">
      <div className="text-center"><div className="text-5xl">🔑</div><h1 className="text-2xl font-bold">{T.auth.newPasswordTitle}</h1></div>
      <Card className="p-5">
        <form onSubmit={submit} className="space-y-3">
          <Field label={T.auth.newPassword} hint={T.auth.passwordHint}><PasswordInput required minLength={6} autoFocus autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <Field label={T.auth.confirmPassword}><PasswordInput required minLength={6} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
          {error && <Alert tone="error">{error}</Alert>}
          <Button className="h-12 w-full text-base" disabled={busy}>{busy && <Spinner className="text-white" />}{T.auth.savePassword}</Button>
        </form>
      </Card>
    </div>
  );
}
