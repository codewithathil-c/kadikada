import { useState } from "react";
import { MapPin, Plus } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { fmtDay, inr, istDate, shortDay } from "@/lib/format";
import { Avatar, Empty, ErrorBox, Input, PageHead, SectionCard, Skeleton, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { MapPin as PinPicker, type LatLng } from "@/components/MapPin";
import { AddStaffSheet } from "@/components/AddStaffSheet";
import { Card } from "@/components/ui/card";
import { MiniBars } from "@/components/MiniBars";
import { PeriodTotals, sumPeriods } from "@/components/PeriodTotals";
import { T } from "@/lib/strings";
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
      <AddStaffSheet
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={() => setRefreshKey((k) => k + 1)}
        role="maker"
        title="Add food maker"
        namePlaceholder="e.g. Lakshmi Kitchen"
        showPickup
      />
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
