import { Check, X } from "lucide-react";
import { fmtDateTime } from "@/lib/format";
import { T } from "@/lib/strings";
import type { OrderEvent } from "@/lib/types";

export function OrderTimeline({ events }: { events: OrderEvent[] }) {
  return (
    <ol className="space-y-0">
      {events.map((e, i) => {
        const bad = ["rejected", "cancelled", "not_delivered", "refunded"].includes(e.status);
        return (
          <li key={e.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className={`flex h-7 w-7 items-center justify-center rounded-full text-white ${bad ? "bg-red-600" : "bg-brand"}`}>
                {bad ? <X size={16} /> : <Check size={16} />}
              </span>
              {i < events.length - 1 && <span className="h-6 w-0.5 bg-brand/30" />}
            </div>
            <div className="pb-4">
              <p className="font-semibold">{T.status[e.status]}</p>
              <p className="text-xs text-black/55">{fmtDateTime(e.created_at)}</p>
              {e.note && <p className="text-sm text-black/70">{e.note}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
