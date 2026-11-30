import { Heart } from "lucide-react";
import { useFavs } from "@/lib/favs";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";

export function HeartButton({ id, className }: { id: string; className?: string }) {
  const f = useFavs();
  const on = f.has(id);
  return (
    <button type="button" aria-pressed={on} aria-label={on ? T.fav.remove : T.fav.save}
      onClick={(e) => { e.stopPropagation(); navigator.vibrate?.(8); f.toggle(id); }}
      className={cn("flex h-9 w-9 items-center justify-center rounded-full bg-white/95 shadow-sm transition active:scale-90", className)}>
      <Heart size={18} className={cn("transition", on ? "fill-red-500 text-red-500" : "text-black/55")} />
    </button>
  );
}
