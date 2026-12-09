import { useState } from "react";
import { Navigate } from "react-router-dom";
import { CheckCircle2, Sparkles } from "lucide-react";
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
  const authPhone = cleanPhone(session?.user.phone ?? "");
  const [name, setName] = useState(() => {
    if (profile?.name) return profile.name;
    try { return localStorage.getItem("kadiveetta.pendingName") || ""; } catch { return ""; }
  });
  const [phone, setPhone] = useState(profile?.phone || authPhone || "");
  const { run, busy } = useAction();

  if (profileComplete(profile)) return <Navigate to={homeFor(role)} replace />;

  const isPhoneVerified = PHONE_RE.test(phone) && authPhone === phone;
  const valid = name.trim().length > 1 && PHONE_RE.test(phone);

  return (
    <div className="min-h-dvh bg-gradient-to-b from-brand-100 via-brand-50 to-cream">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-5">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-20 w-20 items-center justify-center rounded-3xl bg-white shadow-float"><Sparkles className="h-9 w-9 text-brand" /></div>
          <h1 className="text-2xl font-extrabold tracking-tight">{T.onboarding.title}</h1>
          <p className="mt-1 text-muted">{T.onboarding.hint}</p>
        </div>
        <Card className="space-y-4 p-5 shadow-float">
          <Field label={T.common.name}>
            <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" autoFocus />
          </Field>

          <Field label={T.common.phone} hint={isPhoneVerified ? undefined : T.onboarding.phoneHint}>
            <div className="flex gap-2">
              <span className="flex items-center rounded-xl bg-black/5 px-3.5 font-semibold">+91</span>
              <Input
                inputMode="numeric"
                autoComplete="tel-national"
                value={phone}
                onChange={(e) => setPhone(cleanPhone(e.target.value))}
                placeholder="9876543210"
              />
              {isPhoneVerified && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-50 px-3 text-xs font-bold text-emerald-700">
                  <CheckCircle2 size={15} />{T.onboarding.verified}
                </span>
              )}
            </div>
          </Field>

          <Button
            size="lg"
            className="w-full"
            disabled={!valid || busy}
            onClick={() => run(async () => {
              const { error } = await supabase.from("profiles").update({ name: name.trim(), phone }).eq("id", session!.user.id);
              if (error) throw error;
              await refresh();
            })}
          >
            {T.onboarding.cta}
          </Button>
        </Card>
      </div>
    </div>
  );
}
