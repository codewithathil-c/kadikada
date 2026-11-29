import { useState } from "react";
import { ShoppingCart, Plus, Minus, Check, ChefHat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MapPin, type LatLng } from "@/components/MapPin";
import { MENU, STATUSES, type Status } from "@/lib/menu";
import { supabase } from "@/lib/supabase";

type Order = { id: string; total: number; status: Status; method: "razorpay" | "cod"; pin: LatLng };

export default function App() {
  const [cart, setCart] = useState<Record<number, number>>({});
  const [pin, setPin] = useState<LatLng>([12.9716, 77.5946]);
  const [method, setMethod] = useState<"razorpay" | "cod">("cod");
  const [order, setOrder] = useState<Order | null>(null);
  const [admin, setAdmin] = useState(false);

  const lines = MENU.filter((m) => cart[m.id]);
  const total = lines.reduce((s, m) => s + m.price * cart[m.id], 0);
  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const add = (id: number, d: number) => setCart((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + d) }));

  const place = () => {
    // Real app: insert into Supabase `orders` (RLS) + open Razorpay checkout for UPI/card.
    setOrder({ id: crypto.randomUUID().slice(0, 8), total, status: "placed", method, pin });
    setCart({});
  };
  const advance = () =>
    setOrder((o) => o && { ...o, status: STATUSES[Math.min(STATUSES.indexOf(o.status) + 1, 3)] });

  return (
    <div className="mx-auto max-w-5xl p-4">
      <header className="flex items-center justify-between py-3">
        <h1 className="text-2xl font-bold text-brand">🍛 Spice Route</h1>
        <div className="flex items-center gap-3 text-sm">
          <span className="rounded-full bg-black/5 px-3 py-1">{supabase ? "Supabase connected" : "Demo mode"}</span>
          <Button variant="outline" size="sm" onClick={() => setAdmin(!admin)}><ChefHat size={14} />{admin ? "Customer view" : "Admin view"}</Button>
        </div>
      </header>

      {admin ? (
        <Card className="p-6">
          <h2 className="mb-2 text-lg font-semibold">Kitchen dashboard</h2>
          {order ? (
            <div className="space-y-3">
              <p>Order <b>#{order.id}</b> · ₹{order.total} · {order.method.toUpperCase()}</p>
              <p>Status: <b>{order.status.replace(/_/g, " ")}</b></p>
              <Button onClick={advance} disabled={order.status === "delivered"}>Advance status</Button>
              <a className="block text-brand underline" target="_blank" rel="noreferrer"
                 href={`https://www.google.com/maps/dir/?api=1&destination=${order.pin[0]},${order.pin[1]}`}>
                Open delivery location in Google Maps
              </a>
            </div>
          ) : <p className="text-black/60">No orders yet. Place one from the customer view.</p>}
        </Card>
      ) : order ? (
        <Card className="p-6">
          <h2 className="text-lg font-semibold">Order #{order.id} placed 🎉</h2>
          <ol className="my-4 flex flex-wrap gap-2">
            {STATUSES.map((s, i) => (
              <li key={s} className={`flex items-center gap-1 rounded-full px-3 py-1 text-sm ${i <= STATUSES.indexOf(order.status) ? "bg-brand text-white" : "bg-black/5"}`}>
                {i <= STATUSES.indexOf(order.status) && <Check size={14} />}{s.replace(/_/g, " ")}
              </li>
            ))}
          </ol>
          <p className="text-sm text-black/60">Status updates live via Supabase Realtime (switch to Admin view to advance it in this demo).</p>
          <Button className="mt-4" variant="outline" onClick={() => setOrder(null)}>Order again</Button>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-[1fr_340px]">
          <div className="grid gap-3 sm:grid-cols-2">
            {MENU.map((m) => (
              <Card key={m.id} className="p-4">
                <div className="text-5xl">{m.emoji}</div>
                <h3 className="mt-2 font-semibold">{m.name}</h3>
                <p className="text-sm text-black/60">{m.desc}</p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="font-bold">₹{m.price}</span>
                  <div className="flex items-center gap-2">
                    {cart[m.id] ? <><Button size="icon" variant="outline" onClick={() => add(m.id, -1)}><Minus size={14} /></Button><span>{cart[m.id]}</span></> : null}
                    <Button size="icon" onClick={() => add(m.id, 1)}><Plus size={14} /></Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <Card className="h-fit space-y-3 p-4">
            <h2 className="flex items-center gap-2 font-semibold"><ShoppingCart size={18} />Cart ({count})</h2>
            {lines.map((m) => <div key={m.id} className="flex justify-between text-sm"><span>{m.name} × {cart[m.id]}</span><span>₹{m.price * cart[m.id]}</span></div>)}
            <p className="text-sm font-medium">Tap the map to drop your delivery pin</p>
            <MapPin value={pin} onChange={setPin} />
            <div className="flex gap-2 text-sm">
              {(["cod", "razorpay"] as const).map((k) => (
                <label key={k} className={`flex-1 cursor-pointer rounded-lg border p-2 text-center ${method === k ? "border-brand bg-brand/10" : "border-black/15"}`}>
                  <input type="radio" className="hidden" checked={method === k} onChange={() => setMethod(k)} />
                  {k === "cod" ? "Cash on delivery" : "UPI / Card"}
                </label>
              ))}
            </div>
            <Button className="w-full" disabled={!count} onClick={place}>Place order · ₹{total}</Button>
          </Card>
        </div>
      )}
    </div>
  );
}
