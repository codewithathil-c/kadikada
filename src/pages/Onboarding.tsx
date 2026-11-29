import { useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth, homeFor } from "@/lib/auth";
import { cleanPhone, PHONE_RE } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, useAction } from "@/components/ui/kit";
import { T } from "@/lib/strings";

export const profileComplete = (p: { name: string | null; phone: string | null } | null) =>
  !!p && !!p.name?.trim() && !!p.phone;

export default function Onboarding() {
  const { profile, session, refresh, role } = useAuth();
  const [name, setName] = useState(profile?.name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const { run, busy } = useAction();
  if (profileComplete(profile)) return <Navigate to={homeFor(role)} replace />;
  const valid = name.trim().length > 1 && PHONE_RE.test(phone);
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 p-5">
      <div className="text-center"><div className="text-5xl">👋</div><h1 className="text-2xl font-bold">{T.onboarding.title}</h1><p className="text-black/60">{T.onboarding.hint}</p></div>
      <Card className="space-y-4 p-5">
        <Field label={T.common.name}><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
        <Field label={T.common.phone} hint={T.onboarding.phoneHint}>
          <div className="flex gap-2"><span className="flex items-center rounded-lg bg-black/5 px-3">+91</span>
            <Input inputMode="numeric" value={phone} onChange={(e) => setPhone(cleanPhone(e.target.value))} placeholder="9876543210" /></div>
        </Field>
        <Button className="h-12 w-full text-base" disabled={!valid || busy}
          onClick={() => run(async () => {
            const { error } = await supabase.from("profiles").update({ name: name.trim(), phone }).eq("id", session!.user.id);
            if (error) throw error;
            await refresh();
          })}>{T.common.continue}</Button>
      </Card>
    </div>
  );
}
