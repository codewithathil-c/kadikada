import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { supabase } from "./supabase";
import { useAuth } from "./auth";
import { useToast, Sheet } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { T } from "./strings";
import { syncPush } from "./push";
import type { Notif } from "./types";

interface Ctx { list: Notif[]; unread: number; markAllRead: () => Promise<void>; markRead: (id: number) => Promise<void> }
const NCtx = createContext<Ctx>({ list: [], unread: 0, markAllRead: async () => {}, markRead: async () => {} });
export const useNotifications = () => useContext(NCtx);

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.35, 0.7].forEach((t) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.25, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.3);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.3);
    });
    navigator.vibrate?.([200, 100, 200]);
  } catch { /* audio blocked until the user taps once */ }
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { session, role } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [list, setList] = useState<Notif[]>([]);
  const [alert, setAlert] = useState<Notif | null>(null);
  const uid = session?.user.id;
  const roleRef = useRef(role); roleRef.current = role;

  const load = useCallback(async () => {
    if (!uid) return setList([]);
    const { data } = await supabase.from("notifications").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(60);
    setList((data as Notif[]) ?? []);
  }, [uid]);

  useEffect(() => {
    load();
    if (!uid) return;
    syncPush();   // attach this phone's alerts to whoever just logged in
    const ch = supabase.channel("notif-" + uid)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${uid}` }, (p) => {
        const n = p.new as Notif;
        setList((l) => [n, ...l]);
        if (roleRef.current === "admin" && n.kind === "new_order") { beep(); setAlert(n); }
        else toast(n.title);
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [uid, load, toast]);

  const markRead = async (id: number) => {
    setList((l) => l.map((n) => (n.id === id ? { ...n, read: true } : n)));
    await supabase.from("notifications").update({ read: true }).eq("id", id);
  };
  const markAllRead = async () => {
    setList((l) => l.map((n) => ({ ...n, read: true })));
    if (uid) await supabase.from("notifications").update({ read: true }).eq("user_id", uid).eq("read", false);
  };

  return (
    <NCtx.Provider value={{ list, unread: list.filter((n) => !n.read).length, markAllRead, markRead }}>
      {children}
      <Sheet open={!!alert} onClose={() => setAlert(null)} title={T.admin.newOrderAlert}>
        <div className="space-y-4 text-center">
          <Bell className="mx-auto text-brand" size={44} />
          <p className="text-xl font-bold">{alert?.title}</p>
          <p className="text-black/70">{alert?.body}</p>
          <Button className="w-full" onClick={() => { const l = alert?.link; if (alert) markRead(alert.id); setAlert(null); if (l) nav(l); }}>{T.admin.viewOrder}</Button>
        </div>
      </Sheet>
    </NCtx.Provider>
  );
}
