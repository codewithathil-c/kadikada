import { useState } from "react";
import { CheckCircle2, Laptop, LogOut, MinusCircle, RefreshCw, ShieldAlert, Smartphone, Tablet } from "lucide-react";
import { supabase, unwrap } from "@/lib/supabase";
import { useData } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { PageHead, Skeleton, ErrorBox, useAction, useToast } from "@/components/ui/kit";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface DeviceSession {
  session_id: string;
  device_type: "desktop" | "mobile" | "tablet" | string;
  os: string;
  browser: string;
  device_name: string;
  ip: string | null;
  is_current: boolean;
  signed_out_at: string | null;
  last_active_at: string;
  created_at: string;
}

function fmtRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 120_000) return "Active now";
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins} min${mins === 1 ? "" : "s"} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  return `Last activity: ${new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
}

function groupLabel(os: string, type: string, count: number): string {
  const s = count === 1 ? "session" : "sessions";
  if (type === "mobile") return `${count} ${s} on ${os === "Unknown" ? "mobile" : os} phone(s)`;
  if (type === "tablet") return `${count} ${s} on ${os === "Unknown" ? "tablet" : os} tablet(s)`;
  return `${count} ${s} on ${os === "Unknown" ? "desktop" : os} computer`;
}

export default function AdminDevices() {
  const { signOut } = useAuth();
  const toast = useToast();
  const { run, busy } = useAction();
  const [infoKey, setInfoKey] = useState<string | null>(null);

  const { data, loading, error, reload } = useData<DeviceSession[]>(
    async () => unwrap(await supabase.rpc("admin_list_devices")) as DeviceSession[],
    [],
  );

  const sessions = data ?? [];
  const otherActive = sessions.filter((s) => !s.signed_out_at && !s.is_current).length;

  // Group sessions by device_type + os (matching Google "Your devices" layout)
  const groups = new Map<string, { type: string; os: string; items: DeviceSession[] }>();
  for (const s of sessions) {
    const key = `${s.device_type}::${s.os}`;
    const g = groups.get(key) ?? { type: s.device_type, os: s.os, items: [] };
    g.items.push(s);
    groups.set(key, g);
  }

  const revokeOne = (s: DeviceSession) =>
    run(async () => {
      if (s.is_current) {
        await signOut();
        return;
      }
      unwrap(await supabase.rpc("admin_revoke_device", { p_session_id: s.session_id }));
      toast(`Signed out ${s.device_name} (${s.browser})`);
      reload();
    });

  const revokeOthers = () =>
    run(async () => {
      const count = unwrap(await supabase.rpc("admin_revoke_other_devices")) as number;
      toast(count ? `Signed out ${count} other session${count === 1 ? "" : "s"}` : "No other active sessions");
      reload();
    });

  return (
    <div className="space-y-5">
      <PageHead title="Your devices">
        <div className="flex flex-wrap items-center gap-2">
          {otherActive > 0 && (
            <Button size="sm" variant="outline" disabled={busy} onClick={revokeOthers}>
              <LogOut size={15} />
              Sign out other devices ({otherActive})
            </Button>
          )}
          <Button size="sm" variant="soft" onClick={reload} aria-label="Refresh devices">
            <RefreshCw size={15} />
            Refresh
          </Button>
        </div>
      </PageHead>

      <p className="text-sm text-muted">
        Devices currently or recently signed in to your admin account. Sign out any session you don&apos;t recognize.
      </p>

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-48 rounded-2xl" />
        </div>
      ) : error ? (
        /could not find the function|schema cache/i.test(error) ? (
          <Card className="flex items-start gap-3 p-5 text-sm">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold text-ink">Device tracking SQL migration needed</p>
              <p className="mt-1 text-muted">
                Run <code className="rounded bg-black/5 px-1.5 py-0.5 text-xs">supabase/migrations/016_admin_devices.sql</code> in your Supabase SQL Editor to enable signed-in device tracking and remote sign-out.
              </p>
              <p className="mt-2 rounded bg-black/5 p-2 font-mono text-xs text-ink/70">{error}</p>
            </div>
          </Card>
        ) : (
          <ErrorBox message={error} retry={reload} />
        )
      ) : groups.size === 0 ? (
        <Card className="p-8 text-center text-sm text-muted">No sessions recorded yet.</Card>
      ) : (
        <div className="space-y-4">
          {[...groups.entries()].map(([key, g]) => {
            const Icon = g.type === "mobile" ? Smartphone : g.type === "tablet" ? Tablet : Laptop;
            const activeCount = g.items.filter((x) => !x.signed_out_at).length;
            const displayCount = activeCount || g.items.length;
            return (
              <Card key={key} className="overflow-hidden p-0">
                <div className="grid grid-cols-1 md:grid-cols-[280px_1fr]">
                  {/* Left summary column */}
                  <div className="flex items-start gap-4 border-b border-black/[0.06] bg-black/[0.015] p-5 md:border-b-0 md:border-r">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">
                      <Icon size={28} strokeWidth={1.8} />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-extrabold leading-snug text-ink">
                        {groupLabel(g.os, g.type, displayCount)}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setInfoKey(infoKey === key ? null : key)}
                        className="mt-1 text-xs font-semibold text-brand hover:underline"
                      >
                        What&apos;s a session?
                      </button>
                      {infoKey === key && (
                        <p className="mt-2 text-xs leading-relaxed text-muted">
                          Each browser or device where you sign in creates a session. Signing out revokes that device&apos;s access immediately.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right sessions list */}
                  <div className="divide-y divide-black/[0.06]">
                    {g.items.map((s) => (
                      <div key={s.session_id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-[15px] font-extrabold text-ink">{s.device_name}</p>
                          <p className="text-xs text-muted">
                            {s.browser}
                            {s.ip ? ` · ${s.ip}` : ""}
                          </p>
                          {!s.is_current && (
                            <p className="text-xs text-muted">
                              {s.signed_out_at
                                ? `Signed out · ${new Date(s.signed_out_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                                : fmtRelative(s.last_active_at)}
                            </p>
                          )}

                          <div className="pt-1">
                            {s.is_current ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600">
                                <CheckCircle2 size={15} />
                                Your current session
                              </span>
                            ) : s.signed_out_at ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                                <MinusCircle size={15} />
                                Signed out
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                Active session
                              </span>
                            )}
                          </div>
                        </div>

                        {!s.signed_out_at && (
                          <Button
                            size="sm"
                            variant={s.is_current ? "outline" : "soft"}
                            disabled={busy}
                            onClick={() => revokeOne(s)}
                          >
                            <LogOut size={14} />
                            Sign out
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
