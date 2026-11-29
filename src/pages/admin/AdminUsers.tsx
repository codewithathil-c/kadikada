import { useState } from "react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { showPhone } from "@/lib/format";
import { Badge, ErrorBox, Input, Loading, PageHead, Select, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { T } from "@/lib/strings";
import type { Profile, Role } from "@/lib/types";

type U = Profile & { user_roles: { role: Role } | { role: Role }[] | null };
const roleOf = (u: U): Role => (Array.isArray(u.user_roles) ? u.user_roles[0]?.role : u.user_roles?.role) ?? "customer";

export default function AdminUsers() {
  const { session } = useAuth();
  const [q, setQ] = useState("");
  const { run, busy } = useAction();
  const { data, loading, error, reload } = useData(async () =>
    unwrap(await supabase.from("profiles").select("*, user_roles(role)").order("created_at", { ascending: false })) as U[], [], ["profiles"]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const s = q.trim().toLowerCase();
  const rows = data!.filter((u) => !s || [u.name, u.email, u.phone].some((v) => v?.toLowerCase().includes(s)));
  const act = (fn: string, args: object, ok: string) => run(async () => { const { error } = await supabase.rpc(fn, args); if (error) throw error; await reload(); }, ok);

  return (
    <div className="space-y-3">
      <PageHead title={T.admin.users} />
      <Input placeholder={T.admin.searchUsers} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((u) => {
          const me = u.id === session?.user.id;
          return (
            <Card key={u.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><p className="truncate font-semibold">{u.name || "—"}{me && <span className="text-xs text-black/50"> ({T.admin.you})</span>}</p>
                  <p className="truncate text-xs text-black/60">{u.email}</p><p className="text-xs text-black/60">{showPhone(u.phone)}</p></div>
                {u.blocked && <Badge tone="red">{T.admin.blocked}</Badge>}
              </div>
              <div className="flex items-center gap-2">
                <Select className="flex-1" disabled={me || busy} value={roleOf(u)} onChange={(e) => act("admin_set_role", { p_user: u.id, p_role: e.target.value }, T.common.saved)}>
                  {(["customer", "maker", "delivery", "admin"] as Role[]).map((r) => <option key={r} value={r}>{T.role[r]}</option>)}
                </Select>
                <Button variant="outline" disabled={me || busy} className={u.blocked ? "" : "border-red-300 text-red-700"}
                  onClick={() => act("admin_set_blocked", { p_user: u.id, p_blocked: !u.blocked }, T.common.saved)}>{u.blocked ? T.admin.unblock : T.admin.block}</Button>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
