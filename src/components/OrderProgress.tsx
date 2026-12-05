import { Check } from "lucide-react";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/lib/types";

export const STEPS = ["placed", "confirmed", "cooking", "ready", "picked_up", "out_for_delivery", "delivered"] as const;

/** Seven-step progress tracker. Drawn for use on a dark/brand background. */
export function OrderProgress({ status, assigned }: { status: OrderStatus; assigned?: boolean }) {
  const effective: OrderStatus =
    assigned && (status === "placed" || status === "confirmed" || status === "cooking") ? "ready" : status;
  const cur = STEPS.indexOf(effective as (typeof STEPS)[number]);
  if (cur < 0) return null;
  return (
    <ol className="flex items-start" aria-label={T.orders.timeline}>
      {STEPS.map((s, i) => (
        <li key={s} className="relative flex-1 text-center" aria-current={i === cur ? "step" : undefined}>
          {i > 0 && <span className={cn("absolute right-1/2 top-[13px] h-[3px] w-full rounded-full", i <= cur ? "bg-white" : "bg-white/25")} />}
          <span className={cn("relative mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold",
            i < cur ? "bg-white text-brand" : i === cur ? "anim-ringw bg-white text-brand" : "bg-white/25 text-white")}>
            {i < cur || effective === "delivered" ? <Check size={15} strokeWidth={3.5} /> : i + 1}
          </span>
          <span className={cn("mt-1.5 block text-[10px] font-semibold leading-tight", i <= cur ? "text-white" : "text-white/70")}>{T.orders.step[s]}</span>
        </li>
      ))}
    </ol>
  );
}
