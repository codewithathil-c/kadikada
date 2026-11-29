import { useState } from "react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { Empty, ErrorBox, Loading, PageHead, Tabs } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { ItemForm } from "@/components/ItemForm";
import { ItemRow } from "@/components/ItemRow";
import { ReasonSheet } from "@/components/ReasonSheet";
import { T } from "@/lib/strings";
import type { Approval, FoodItem } from "@/lib/types";

export default function AdminItems() {
  const [tab, setTab] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [editing, setEditing] = useState<FoodItem | null>(null);
  const [rejecting, setRejecting] = useState<FoodItem | null>(null);
  const { data, loading, error, reload } = useData(async () =>
    unwrap(await supabase.from("food_items").select("*, profiles!maker_id(name)").order("created_at", { ascending: false })) as FoodItem[], [], ["food_items"]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const n = (a: Approval) => data!.filter((i) => i.approval === a).length;
  const rows = tab === "all" ? data! : data!.filter((i) => i.approval === tab);
  const decide = async (id: string, approval: Approval, note: string | null) => {
    const { error } = await supabase.from("food_items").update({ approval, admin_note: note }).eq("id", id); if (error) throw error; await reload();
  };
  return (
    <div className="space-y-3">
      <PageHead title={T.admin.foodItems} />
      <Tabs value={tab} onChange={setTab} items={[{ key: "pending", label: T.approval.pending, count: n("pending") }, { key: "approved", label: T.approval.approved, count: n("approved") },
        { key: "rejected", label: T.approval.rejected, count: n("rejected") }, { key: "all", label: T.common.all, count: data!.length }]} />
      {rows.length === 0 ? <Empty emoji="🥜" title={T.admin.noItems} /> : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((i) => (
            <ItemRow key={i.id} item={i} onChanged={reload} onEdit={() => setEditing(i)}
              extra={i.approval !== "approved" ? <div className="flex gap-2">
                <Button className="flex-1 bg-green-700 hover:bg-green-700/90" onClick={() => decide(i.id, "approved", null)}>{T.admin.approve}</Button>
                {i.approval === "pending" && <Button variant="outline" className="flex-1 border-red-300 text-red-700" onClick={() => setRejecting(i)}>{T.admin.reject}</Button>}
              </div> : <Button variant="outline" size="sm" onClick={() => setRejecting(i)}>{T.admin.reject}</Button>} />
          ))}
        </div>
      )}
      {editing && <ItemForm key={editing.id} open onClose={() => setEditing(null)} item={editing} onSaved={reload} />}
      <ReasonSheet open={!!rejecting} onClose={() => setRejecting(null)} title={T.admin.rejectItem} required onSubmit={(r) => decide(rejecting!.id, "rejected", r)} />
    </div>
  );
}
