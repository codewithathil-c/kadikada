import { useState } from "react";
import { Search, UserPlus } from "lucide-react";
import { createTempSupabase, supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { cleanPhone, PHONE_RE, showPhone } from "@/lib/format";
import { Alert, Avatar, Field, Input, PasswordInput, Sheet, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";

interface Candidate { id: string; name: string | null; email: string | null; phone: string | null; user_roles: { role: string } | { role: string }[] | null }
const roleOf = (u: Candidate) => (Array.isArray(u.user_roles) ? u.user_roles[0]?.role : u.user_roles?.role) ?? "customer";

/** Shared modal sheet for adding a Food maker or Delivery boy (create new account or promote an existing user). */
export function AddStaffSheet({
  open, onClose, onAdded, role, title, namePlaceholder, showPickup,
}: {
  open: boolean; onClose: () => void; onAdded: () => void; role: "maker" | "delivery"; title: string; namePlaceholder?: string; showPickup?: boolean;
}) {
  const [tab, setTab] = useState<"new" | "existing">("new");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pickup, setPickup] = useState("");
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const { run, busy } = useAction();

  const users = useData(async () => open
    ? unwrap(await supabase.from("profiles").select("id,name,email,phone,user_roles(role)").order("created_at", { ascending: false })) as Candidate[]
    : [], [open]);

  const candidates = (users.data ?? []).filter((u) => {
    if (roleOf(u) === role) return false;
    const s = q.trim().toLowerCase();
    return !s || [u.name, u.email, u.phone].some((v) => v?.toLowerCase().includes(s));
  });

  const reset = () => { setName(""); setPhone(""); setEmail(""); setPassword(""); setPickup(""); setQ(""); setErr(null); };

  const assignAndFinish = async (uid: string) => {
    unwrap(await supabase.rpc("admin_set_role", { p_user: uid, p_role: role }));
    if (showPickup && pickup.trim()) {
      unwrap(await supabase.rpc("admin_set_pickup", { p_user: uid, p_address: pickup.trim(), p_lat: null, p_lng: null }));
    }
    reset();
    onAdded();
    onClose();
  };

  const createNew = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    run(async () => {
      const temp = createTempSupabase();
      const { data, error } = await temp.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: { data: { name: name.trim(), full_name: name.trim() } },
      });
      if (error) throw error;
      const uid = data.user?.id;
      if (!uid) throw new Error("Could not create account");
      if (data.session) {
        await temp.from("profiles").update({ name: name.trim(), phone }).eq("id", uid);
      }
      await assignAndFinish(uid);
    }, `${T.role[role]} added`);
  };

  const promote = (u: Candidate) => {
    setErr(null);
    run(() => assignAndFinish(u.id), `${T.role[role]} added`);
  };

  const validNew = name.trim().length > 1 && PHONE_RE.test(phone) && email.includes("@") && password.length >= 6;

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 rounded-xl bg-black/5 p-1" role="tablist">
          {([["new", "Create new account"], ["existing", "Existing user"]] as const).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setErr(null); }}
              className={cn("rounded-lg py-2 text-xs font-bold transition", tab === k ? "bg-white text-brand shadow" : "text-black/60")}>
              {label}
            </button>
          ))}
        </div>

        {tab === "new" ? (
          <form onSubmit={createNew} className="space-y-3">
            <Field label={T.common.name}><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder={namePlaceholder} /></Field>
            <Field label={T.common.phone}>
              <div className="flex gap-2">
                <span className="flex items-center rounded-xl bg-black/5 px-3.5 font-semibold">+91</span>
                <Input inputMode="numeric" required value={phone} onChange={(e) => setPhone(cleanPhone(e.target.value))} placeholder="9876543210" />
              </div>
            </Field>
            <Field label={T.common.email}><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="staff@example.com" /></Field>
            <Field label={T.auth.password} hint={T.auth.passwordHint}><PasswordInput required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
            {showPickup && <Field label={T.ops.pickupAddress}><Input value={pickup} onChange={(e) => setPickup(e.target.value)} placeholder="House / kitchen address (optional)" /></Field>}
            {err && <Alert tone="error">{err}</Alert>}
            <Button className="h-12 w-full text-base" disabled={!validNew || busy}><UserPlus size={18} />{title}</Button>
          </form>
        ) : (
          <div className="space-y-3">
            {showPickup && <Field label={T.ops.pickupAddress}><Input value={pickup} onChange={(e) => setPickup(e.target.value)} placeholder="Pickup address to assign (optional)" /></Field>}
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T.admin.searchUsers} />
            </div>
            <div className="max-h-64 divide-y divide-black/[0.06] overflow-y-auto rounded-2xl border border-black/[0.07] bg-white">
              {candidates.length === 0 ? (
                <p className="p-4 text-center text-sm text-muted">No matching users found</p>
              ) : candidates.map((u) => (
                <div key={u.id} className="flex items-center gap-3 p-3">
                  <Avatar name={u.name} className="h-9 w-9 text-sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{u.name || "—"}</p>
                    <p className="truncate text-xs text-muted">{u.email || showPhone(u.phone)}</p>
                  </div>
                  <Button size="sm" variant="soft" disabled={busy} onClick={() => promote(u)}>Assign</Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
