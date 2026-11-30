import { cn } from "@/lib/utils";

/** Floats above the bottom navigation on phones (and bottom of the page on desktop). */
export function StickyBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 px-3 md:bottom-4 md:left-60">
      <div className={cn("anim-rise pointer-events-auto mx-auto max-w-xl", className)}>{children}</div>
    </div>
  );
}
