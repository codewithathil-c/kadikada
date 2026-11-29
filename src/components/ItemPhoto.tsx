import { cn } from "@/lib/utils";
import type { Tag } from "@/lib/types";
import { T } from "@/lib/strings";

const emoji: Record<Tag, string> = { veg: "🥔", egg: "🥚", non_veg: "🍗" };
export function ItemPhoto({ url, tag, className }: { url: string | null; tag: Tag; className?: string }) {
  return url
    ? <img src={url} alt="" loading="lazy" className={cn("object-cover", className)} />
    : <div className={cn("flex items-center justify-center bg-orange-100 text-4xl", className)}>{emoji[tag]}</div>;
}
export function TagDot({ tag }: { tag: Tag }) {
  const c = tag === "veg" ? "border-green-600 bg-green-600" : tag === "egg" ? "border-yellow-500 bg-yellow-400" : "border-red-600 bg-red-600";
  return <span title={T.tag[tag]} className={`inline-block h-3.5 w-3.5 rounded-sm border-2 ${c}`} />;
}
