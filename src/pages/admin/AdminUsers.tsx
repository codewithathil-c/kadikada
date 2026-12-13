import { useState } from "react";
import { Clock, Search } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { fmtDateTime, showPhone } from "@/lib/format";
import { Avatar, Badge, ErrorBox, Input, PageHead, Select, Skeleton, Tabs, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { T } from "@/lib/strings";
import type { Profile, Role } from "@/lib/types";

type U = Profile & {
  user_roles: { role: Role } | { role: Role }[] | null;
  last_sign_in_at?: string | null;
};
const roleOf = (u: U): Role => (Array.isArray(u.user_roles) ? u.user_roles[0]?.role : u.user_roles?.role) ?? "customer";
const tone: Record<Role, "red" | "orange" | "blue" | "gray"> = { admin: "red", maker: "orange", delivery: "blue", customer: "gray" };

export default function AdminUsers() {
  const { session } = useAuth();
  const [q, setQ] = useState("");
  const [role, setRole] = useState<"all" | Role>("all");
  const { run, busy } = useAction();
  const { data, loading, error, reload } = useData(async () => {
    const [profilesRes, loginsRes] = await Promise.all([
      supabase.from("profiles").select("*, user_roles(role)").order("created_at", { ascending: false }),
      supabase.rpc("admin_user_login_times"),
    ]);
    const users = unwrap(profilesRes) as U[];
    const loginMap = new Map<string, string | null>(
      ((loginsRes.data as { user_id: string; last_sign_in_at: string | null }[] | null) ?? []).map((r) => [r.user_id, r.last_sign_in_at]),
    );
    return users.map((u) => ({ ...u, last_sign_in_at: loginMap.get(u.id) ?? null }));
  }, [], ["profiles"]);
  if (loading) return <div className="space-y-3"><Skeleton className="h-9 w-32" /><Skeleton className="h-12" /><div className="grid gap-3 md:grid-cols-2"><Skeleton className="h-28" /><Skeleton className="h-28" /></div></div>;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const s = q.trim().toLowerCase();
  const count = (r: Role) => data!.filter((u) => roleOf(u) === r).length;
  const rows = data!.filter((u) => (role === "all" || roleOf(u) === role) && (!s || [u.name, u.email, u.phone].some((v) => v?.toLowerCase().includes(s))));
  const act = (fn: string, args: object, ok: string) => run(async () => { const { error } = await supabase.rpc(fn, args); if (error) throw error; await reload(); }, ok);

  return (
    <div className="space-y-3">
      <PageHead title={T.admin.users} />
      <div className="relative"><Search className="pointer-events-none absolute left-3.5 top-3.5 text-black/55" size={20} /><Input className="pl-11" placeholder={T.admin.searchUsers} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Tabs value={role} onChange={setRole} items={[{ key: "all", label: T.common.all, count: data!.length }, ...(["customer", "maker", "delivery", "admin"] as Role[]).map((r) => ({ key: r, label: T.role[r], count: count(r) }))]} />
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((u) => {
          const me = u.id === session?.user.id;
          return (
            <Card key={u.id} className="space-y-3 p-4">
              <div className="flex items-start gap-3">
                <Avatar name={u.name} />
                <div className="min-w-0 flex-1"><p className="truncate font-bold">{u.name || "—"}{me && <span className="text-xs font-normal text-muted"> ({T.admin.you})</span>}</p>
                  <p className="truncate text-xs text-muted">{u.email}</p><p className="text-xs text-muted">{showPhone(u.phone)}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted"><Clock size={12} className="shrink-0" /><span>{T.admin.lastLogin}: {u.last_sign_in_at ? fmtDateTime(u.last_sign_in_at) : T.admin.neverLoggedIn}</span></p></div>
                <div className="flex flex-col items-end gap-1"><Badge tone={tone[roleOf(u)]}>{T.role[roleOf(u)]}</Badge>{u.blocked && <Badge tone="red">{T.admin.blocked}</Badge>}</div>
              </div>
              <div className="flex items-center gap-2">
                <Select className="flex-1 !py-2" disabled={me || busy} value={roleOf(u)} aria-label={T.admin.changeRole} onChange={(e) => act("admin_set_role", { p_user: u.id, p_role: e.target.value }, T.common.saved)}>
                  {(["customer", "maker", "delivery", "admin"] as Role[]).map((r) => <option key={r} value={r}>{T.role[r]}</option>)}
                </Select>
                <Button variant="outline" size="sm" disabled={me || busy} className={u.blocked ? "" : "border-red-300 text-red-800 hover:bg-red-50"}
                  onClick={() => act("admin_set_blocked", { p_user: u.id, p_blocked: !u.blocked }, T.common.saved)}>{u.blocked ? T.admin.unblock : T.admin.block}</Button>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
