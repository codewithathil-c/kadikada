import { useState } from "react";
import { MapPin, Plus, Search, UserPlus } from "lucide-react";
import { createTempSupabase, supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { cleanPhone, fmtDay, inr, istDate, PHONE_RE, shortDay, showPhone } from "@/lib/format";
import { Alert, Avatar, Empty, ErrorBox, Field, Input, PageHead, PasswordInput, SectionCard, Sheet, Skeleton, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { MapPin as PinPicker, type LatLng } from "@/components/MapPin";
import { Card } from "@/components/ui/card";
import { MiniBars } from "@/components/MiniBars";
import { PeriodTotals, sumPeriods } from "@/components/PeriodTotals";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { EarnRow } from "@/pages/maker/MakerEarnings";

export default function AdminMakers() {
  const [adding, setAdding] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const { data, loading, error, reload } = useData(async () => unwrap(await supabase.rpc("earnings_daily", { p_days: 62 })) as EarnRow[], [refreshKey], ["orders"]);
  if (loading) return <div className="space-y-3"><Skeleton className="h-9 w-40" /><Skeleton className="h-56" /></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const byMaker = new Map<string, EarnRow[]>();
  data?.forEach((r) => byMaker.set(r.maker_id, [...(byMaker.get(r.maker_id) ?? []), r]));
  const days = Array.from({ length: 7 }, (_, i) => istDate(new Date(Date.now() - (6 - i) * 864e5)));
  return (
    <div className="space-y-4">
      <PageHead title={T.admin.makers}>
        <Button onClick={() => setAdding(true)}><Plus size={18} />Add food maker</Button>
      </PageHead>
      <Pickups key={refreshKey} />
      <p className="text-xs text-muted">{T.earn.note}</p>
      {byMaker.size === 0 ? <Empty emoji="👩‍🍳" title={T.earn.emptyTitle} hint={T.earn.emptyHint} /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {[...byMaker.entries()].sort((a, b) => sumPeriods(b[1], (r) => Number(r.amount)).month - sumPeriods(a[1], (r) => Number(r.amount)).month).map(([id, rows]) => (
            <Card key={id} className="space-y-4 p-4">
              <div className="flex items-center gap-3"><Avatar name={rows[0].maker_name} /><p className="text-lg font-extrabold">{rows[0].maker_name}</p></div>
              <PeriodTotals {...sumPeriods(rows, (r) => Number(r.amount))} />
              <MiniBars className="h-28" data={days.map((d) => ({ label: shortDay(d), value: rows.filter((r) => r.day === d).reduce((a, r) => a + Number(r.amount), 0) }))} format={(n) => `₹${n}`} />
              <details className="group rounded-xl bg-black/[0.03]"><summary className="cursor-pointer list-none px-3 py-2.5 text-sm font-bold [&::-webkit-details-marker]:hidden">{T.admin.tapForDays}</summary>
                <div className="divide-y divide-black/[0.06] px-3 pb-1">{rows.slice(0, 31).map((r) => <div key={r.day} className="flex justify-between py-2 text-sm"><span>{fmtDay(r.day)} · {r.items} {T.common.items}</span><b>{inr(r.amount)}</b></div>)}</div></details>
            </Card>
          ))}
        </div>
      )}
      <AddMakerSheet open={adding} onClose={() => setAdding(false)} onAdded={() => setRefreshKey((k) => k + 1)} />
    </div>
  );
}

interface Maker { id: string; name: string | null; phone: string | null; pickup_address: string | null; pickup_lat: number | null; pickup_lng: number | null }

/** Where the delivery boy collects each maker's food. */
function Pickups() {
  const { data, reload } = useData(async () => {
    const ids = (unwrap(await supabase.from("user_roles").select("user_id").eq("role", "maker")) as { user_id: string }[]).map((r) => r.user_id);
    return ids.length ? unwrap(await supabase.from("profiles").select("id,name,phone,pickup_address,pickup_lat,pickup_lng").in("id", ids).order("name")) as Maker[] : [];
  }, []);
  if (!data?.length) return null;
  return (
    <SectionCard title={T.ops.pickupAddress} icon={MapPin}>
      <div className="divide-y divide-black/[0.06]">{data.map((m) => <PickupRow key={m.id} m={m} onSaved={reload} />)}</div>
    </SectionCard>
  );
}

function PickupRow({ m, onSaved }: { m: Maker; onSaved: () => void }) {
  const [addr, setAddr] = useState(m.pickup_address ?? "");
  const [pin, setPin] = useState<LatLng | null>(m.pickup_lat != null && m.pickup_lng != null ? [m.pickup_lat, m.pickup_lng] : null);
  const [open, setOpen] = useState(false);
  const { run, busy } = useAction();
  const dirty = addr !== (m.pickup_address ?? "") || pin?.[0] !== (m.pickup_lat ?? undefined) || pin?.[1] !== (m.pickup_lng ?? undefined);
  return (
    <div className="space-y-2 py-3">
      <div className="flex items-center gap-3"><Avatar name={m.name} className="h-9 w-9 text-sm" /><p className="flex-1 font-bold">{m.name}</p>
        <button className="text-sm font-bold text-brand" onClick={() => setOpen(!open)}>{pin ? "📍 " : ""}{T.run.map}</button></div>
      <div className="flex gap-2">
        <Input value={addr} placeholder={T.ops.pickupAddress} onChange={(e) => setAddr(e.target.value)} />
        {dirty && <Button disabled={busy} onClick={() => run(async () => { unwrap(await supabase.rpc("admin_set_pickup", { p_user: m.id, p_address: addr, p_lat: pin?.[0] ?? null, p_lng: pin?.[1] ?? null })); onSaved(); }, T.ops.pickupSaved)}>{T.common.save}</Button>}
      </div>
      {open && <PinPicker value={pin} onChange={setPin} />}
    </div>
  );
}

interface Candidate { id: string; name: string | null; email: string | null; phone: string | null; user_roles: { role: string } | { role: string }[] | null }
const roleOf = (u: Candidate) => (Array.isArray(u.user_roles) ? u.user_roles[0]?.role : u.user_roles?.role) ?? "customer";

function AddMakerSheet({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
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
    if (roleOf(u) === "maker") return false;
    const s = q.trim().toLowerCase();
    return !s || [u.name, u.email, u.phone].some((v) => v?.toLowerCase().includes(s));
  });

  const reset = () => { setName(""); setPhone(""); setEmail(""); setPassword(""); setPickup(""); setQ(""); setErr(null); };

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
      unwrap(await supabase.rpc("admin_set_role", { p_user: uid, p_role: "maker" }));
      if (pickup.trim()) {
        unwrap(await supabase.rpc("admin_set_pickup", { p_user: uid, p_address: pickup.trim(), p_lat: null, p_lng: null }));
      }
      reset();
      onAdded();
      onClose();
    }, "Food maker added");
  };

  const promote = (u: Candidate) => {
    setErr(null);
    run(async () => {
      unwrap(await supabase.rpc("admin_set_role", { p_user: u.id, p_role: "maker" }));
      if (pickup.trim()) {
        unwrap(await supabase.rpc("admin_set_pickup", { p_user: u.id, p_address: pickup.trim(), p_lat: null, p_lng: null }));
      }
      reset();
      onAdded();
      onClose();
    }, "Food maker added");
  };

  const validNew = name.trim().length > 1 && PHONE_RE.test(phone) && email.includes("@") && password.length >= 6;

  return (
    <Sheet open={open} onClose={onClose} title="Add food maker">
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
            <Field label={T.common.name}><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Lakshmi Kitchen" /></Field>
            <Field label={T.common.phone}>
              <div className="flex gap-2">
                <span className="flex items-center rounded-xl bg-black/5 px-3.5 font-semibold">+91</span>
                <Input inputMode="numeric" required value={phone} onChange={(e) => setPhone(cleanPhone(e.target.value))} placeholder="9876543210" />
              </div>
            </Field>
            <Field label={T.common.email}><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="maker@example.com" /></Field>
            <Field label={T.auth.password} hint={T.auth.passwordHint}><PasswordInput required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
            <Field label={T.ops.pickupAddress}><Input value={pickup} onChange={(e) => setPickup(e.target.value)} placeholder="House / kitchen address (optional)" /></Field>
            {err && <Alert tone="error">{err}</Alert>}
            <Button className="h-12 w-full text-base" disabled={!validNew || busy}><UserPlus size={18} />Create food maker</Button>
          </form>
        ) : (
          <div className="space-y-3">
            <Field label={T.ops.pickupAddress}><Input value={pickup} onChange={(e) => setPickup(e.target.value)} placeholder="Pickup address to assign (optional)" /></Field>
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
                  <Button size="sm" variant="soft" disabled={busy} onClick={() => promote(u)}>Make maker</Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
