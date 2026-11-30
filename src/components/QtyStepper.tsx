import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { T } from "@/lib/strings";

/** −  2  +  : big enough for thumbs. `max` disables +, qty 0 hides via onChange(0). */
export function QtyStepper({ qty, max, onChange, size = "md", className }: { qty: number; max?: number; onChange: (n: number) => void; size?: "md" | "sm"; className?: string }) {
  const btn = size === "sm" ? "h-8 w-8" : "h-10 w-10";
  return (
    <div className={cn("inline-flex items-center rounded-xl bg-brand text-white shadow-sm", className)}>
      <button type="button" aria-label={T.common.less} onClick={() => { navigator.vibrate?.(8); onChange(qty - 1); }} className={cn("flex items-center justify-center rounded-l-xl hover:bg-brand-hover active:scale-90", btn)}><Minus size={16} strokeWidth={3} /></button>
      <span aria-live="polite" className={cn("min-w-7 text-center font-bold", size === "sm" ? "text-sm" : "text-base")}>{qty}</span>
      <button type="button" aria-label={T.common.more1} disabled={max !== undefined && qty >= max} onClick={() => { navigator.vibrate?.(8); onChange(qty + 1); }}
        className={cn("flex items-center justify-center rounded-r-xl hover:bg-brand-hover active:scale-90 disabled:opacity-40", btn)}><Plus size={16} strokeWidth={3} /></button>
    </div>
  );
}
