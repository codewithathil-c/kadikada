import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { Tag } from "@/lib/types";
import { T } from "@/lib/strings";

const emoji: Record<Tag, string> = { veg: "🥔", egg: "🥚", non_veg: "🍗" };
const tint: Record<Tag, string> = { veg: "from-amber-100 to-orange-200", egg: "from-yellow-100 to-amber-200", non_veg: "from-orange-100 to-red-200" };

export function ItemPhoto({ url, tag, className }: { url: string | null; tag: Tag; className?: string }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [url]);
  // a missing/broken picture falls back to the tinted emoji tile instead of a broken-image icon
  return url && !bad
    ? <img src={url} alt="" loading="lazy" decoding="async" onError={() => setBad(true)} className={cn("object-cover", className)} />
    : <div aria-hidden className={cn("flex items-center justify-center bg-gradient-to-br text-4xl", tint[tag], className)}>{emoji[tag]}</div>;
}

/** The Indian food-labelling mark: green = veg, yellow = egg, red = non-veg. */
export function TagDot({ tag, className }: { tag: Tag; className?: string }) {
  const c = tag === "veg" ? "border-green-700 bg-green-700" : tag === "egg" ? "border-amber-500 bg-amber-500" : "border-red-700 bg-red-700";
  return (
    <span title={T.tag[tag]} role="img" aria-label={T.tag[tag]} className={cn("inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border-2 bg-white", c.split(" ")[0], className)}>
      <span className={cn("h-2 w-2 rounded-full", c.split(" ")[1])} />
    </span>
  );
}
