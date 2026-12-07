import { useState } from "react";
import { Plus } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { Empty, ErrorBox, Loading, PageHead } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { ItemForm } from "@/components/ItemForm";
import { ItemRow } from "@/components/ItemRow";
import { T } from "@/lib/strings";
import type { FoodItem } from "@/lib/types";

export default function MakerItems() {
  const { session } = useAuth();
  const [editing, setEditing] = useState<FoodItem | null | "new">(null);
  const { data, loading, error, reload } = useData(async () =>
    unwrap(await supabase.from("food_items").select("*").eq("maker_id", session!.user.id).order("created_at", { ascending: false })) as FoodItem[],
    [session?.user.id], ["food_items"]);

  return (
    <div className="space-y-3">
      <PageHead title={T.items.mine}><Button onClick={() => setEditing("new")}><Plus size={18} />{T.common.add}</Button></PageHead>
      {loading ? <Loading /> : error ? <ErrorBox message={error} retry={reload} /> : !data?.length ? (
        <Empty emoji="🥥" title={T.items.emptyTitle} hint={T.items.emptyHint}><Button onClick={() => setEditing("new")}>{T.items.add}</Button></Empty>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{data.map((i) => <ItemRow key={i.id} item={i} onChanged={reload} onEdit={() => setEditing(i)} />)}</div>
      )}
      {editing && <ItemForm key={editing === "new" ? "new" : editing.id} open onClose={() => setEditing(null)} item={editing === "new" ? null : editing} onSaved={reload} />}
    </div>
  );
}
