import { cn } from "@/lib/utils";

/** Tiny dependency-free bar chart. Highlights the last bar (today). */
export function MiniBars({ data, format, className }: { data: { label: string; value: number }[]; format?: (n: number) => string; className?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className={cn("flex h-32 items-end gap-2", className)} role="img" aria-label={data.map((d) => `${d.label}: ${format ? format(d.value) : d.value}`).join(", ")}>
      {data.map((d, i) => {
        const last = i === data.length - 1;
        return (
          <div key={d.label + i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
            <span className={cn("text-[11px] font-bold", last ? "text-brand" : "text-muted")}>{d.value ? (format ? format(d.value) : d.value) : ""}</span>
            <div className={cn("w-full rounded-t-lg transition-all", last ? "bg-brand" : "bg-brand-200")} style={{ height: `${Math.max(d.value ? 6 : 2, (d.value / max) * 78)}%` }} />
            <span className={cn("text-[11px] font-semibold", last ? "text-ink" : "text-muted")}>{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}
