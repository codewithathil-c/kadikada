import { useState } from "react";
import { Check, X } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { inr } from "@/lib/format";
import { Empty, ErrorBox, PageHead, Skeleton, Tabs } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ItemForm } from "@/components/ItemForm";
import { ItemRow } from "@/components/ItemRow";
import { ItemPhoto, TagDot } from "@/components/ItemPhoto";
import { ReasonSheet } from "@/components/ReasonSheet";
import { T } from "@/lib/strings";
import type { Approval, FoodItem } from "@/lib/types";

export default function AdminItems() {
  const [tab, setTab] = useState<"pending" | "approved" | "rejected" | "all" | null>(null);
  const [editing, setEditing] = useState<FoodItem | null>(null);
  const [rejecting, setRejecting] = useState<FoodItem | null>(null);
  const { data, loading, error, reload } = useData(async () =>
    unwrap(await supabase.from("food_items").select("*, profiles!maker_id(name)").order("created_at", { ascending: false })) as FoodItem[], [], ["food_items"]);
  if (loading) return <div className="space-y-3"><Skeleton className="h-9 w-40" /><Skeleton className="h-10" /><div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3"><Skeleton className="h-64" /><Skeleton className="h-64" /></div></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const n = (a: Approval) => data!.filter((i) => i.approval === a).length;
  const active = tab ?? (n("pending") ? "pending" : "approved");
  const rows = active === "all" ? data! : data!.filter((i) => i.approval === active);
  const decide = async (id: string, approval: Approval, note: string | null) => {
    const { error } = await supabase.from("food_items").update({ approval, admin_note: note }).eq("id", id); if (error) throw error; await reload();
  };
  return (
    <div className="space-y-3">
      <PageHead title={T.admin.foodItems} />
      <Tabs value={active} onChange={setTab} items={[{ key: "pending", label: T.approval.pending, count: n("pending") }, { key: "approved", label: T.approval.approved, count: n("approved") },
        { key: "rejected", label: T.approval.rejected, count: n("rejected") }, { key: "all", label: T.common.all, count: data!.length }]} />
      {rows.length === 0 ? <Empty emoji={active === "pending" ? "✅" : "🥜"} title={active === "pending" ? T.admin.allReviewed : T.admin.noItems} hint={active === "pending" ? T.admin.allReviewedHint : undefined} /> : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {rows.map((i) => i.approval === "approved" ? (
            <ItemRow key={i.id} item={i} onChanged={reload} onEdit={() => setEditing(i)} extra={<Button variant="ghost" size="sm" className="self-start text-red-800" onClick={() => setRejecting(i)}>{T.admin.reject}</Button>} />
          ) : (
            <Card key={i.id} className="flex flex-col overflow-hidden">
              <ItemPhoto url={i.photo_url} tag={i.tag} className="aspect-[4/3] w-full" />
              <div className="flex flex-1 flex-col gap-2 p-4">
                <div className="flex items-start gap-2"><TagDot tag={i.tag} className="mt-0.5" /><div className="min-w-0"><p className="font-extrabold leading-snug">{i.name}</p><p className="text-sm text-muted">{T.admin.by(i.profiles?.name ?? "—")}</p></div><p className="ml-auto text-lg font-extrabold">{inr(i.price)}</p></div>
                {i.description && <p className="text-sm text-ink/80">{i.description}</p>}
                {i.admin_note && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-900"><b>{T.items.adminNote}:</b> {i.admin_note}</p>}
                <div className="mt-auto grid grid-cols-2 gap-2 pt-2">
                  <Button variant="success" onClick={() => decide(i.id, "approved", null)}><Check size={18} strokeWidth={3} />{T.admin.approve}</Button>
                  {i.approval === "pending" ? <Button variant="outline" className="border-red-300 text-red-800 hover:bg-red-50" onClick={() => setRejecting(i)}><X size={18} strokeWidth={3} />{T.admin.reject}</Button>
                    : <Button variant="outline" onClick={() => setEditing(i)}>{T.common.edit}</Button>}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      {editing && <ItemForm key={editing.id} open onClose={() => setEditing(null)} item={editing} onSaved={reload} />}
      <ReasonSheet open={!!rejecting} onClose={() => setRejecting(null)} title={T.admin.rejectItem} required onSubmit={(r) => decide(rejecting!.id, "rejected", r)} />
    </div>
  );
}
