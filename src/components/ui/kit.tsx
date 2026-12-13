import { createContext, forwardRef, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Eye, EyeOff, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { T } from "@/lib/strings";

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("animate-spin text-brand", className)} size={22} />;
}
export function Loading() {
  return <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>;
}
export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="rounded-xl bg-red-50 p-4 text-sm text-red-800">
      {message}
      {retry && <button className="ml-2 underline" onClick={retry}>{T.common.retry}</button>}
    </div>
  );
}
export function Empty({ emoji, icon, image, imageClassName, title, hint, children }: { emoji?: string; icon?: ReactNode; image?: string; imageClassName?: string; title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-[62dvh] flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
      {image ? (
        <img src={image} alt="" fetchPriority="high" decoding="async" className={cn("w-auto object-contain select-none", imageClassName ?? "-mb-8 h-56 sm:-mb-10 sm:h-64")} draggable={false} />
      ) : icon ? (
        <div className="mb-1 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50">{icon}</div>
      ) : emoji ? (
        <div className="text-5xl">{emoji}</div>
      ) : null}
      <p className="text-lg font-semibold">{title}</p>
      {hint && <p className="max-w-xs text-sm text-black/60">{hint}</p>}
      {children}
    </div>
  );
}

const tones = {
  gray: "bg-black/5 text-black/70", green: "bg-green-100 text-green-800", orange: "bg-orange-100 text-orange-800",
  red: "bg-red-100 text-red-800", blue: "bg-blue-100 text-blue-800", yellow: "bg-yellow-100 text-yellow-800",
};
export function Badge({ tone = "gray", children, className }: { tone?: keyof typeof tones; children: ReactNode; className?: string }) {
  return <span className={cn("inline-block rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

const field = "w-full rounded-xl border border-black/15 bg-white px-3.5 py-3 text-base text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15 disabled:bg-black/5";
export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn(field, className)} {...p} />
));
export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} rows={3} className={cn(field, className)} {...p} />
));
export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => (
  <select ref={ref} className={cn(field, className)} {...p} />
));
Input.displayName = "Input"; Textarea.displayName = "Textarea"; Select.displayName = "Select";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-black/60">{hint}</span>}
    </label>
  );
}

export function Switch({ checked, onChange, label, disabled, tone = "brand" }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean; tone?: "brand" | "leaf" }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
      className="flex items-center gap-3 disabled:opacity-50">
      <span className={cn("relative h-7 w-12 rounded-full transition", checked ? (tone === "leaf" ? "bg-leaf" : "bg-brand") : "bg-black/25")}>
        <span className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
      </span>
      {label && <span className="text-sm font-medium">{label}</span>}
    </button>
  );
}

export function Sheet({ open, onClose, title, wide, children }: { open: boolean; onClose: () => void; title: string; wide?: boolean; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", esc); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-ink/50 backdrop-blur-[2px] md:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={cn(
          "anim-sheet max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-cream p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-float md:rounded-3xl",
          wide ? "md:mx-6 md:max-w-4xl lg:max-w-6xl" : "md:max-w-lg",
        )}
        onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 md:hidden" />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label={T.common.close} className="rounded-full p-2 hover:bg-black/5"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

export function Tabs<K extends string>({ value, onChange, items }: { value: K; onChange: (k: K) => void; items: { key: K; label: string; count?: number }[] }) {
  return (
    <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
      {items.map((i) => (
        <button key={i.key} onClick={() => onChange(i.key)}
          className={cn("shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition", value === i.key ? "border-brand bg-brand text-white" : "border-black/12 bg-white text-ink hover:bg-black/[0.03]")}>
          {i.label}{i.count != null ? ` (${i.count})` : ""}
        </button>
      ))}
    </div>
  );
}

// ---- toasts ----
type Toast = { id: number; msg: string; kind: "ok" | "err" };
const ToastCtx = createContext<(msg: string, kind?: "ok" | "err") => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((msg: string, kind: "ok" | "err" = "ok") => {
    const id = Date.now() + Math.random();
    setList((l) => [...l, { id, msg, kind }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4">
        {list.map((t) => (
          <div key={t.id} role="status" className={cn("anim-rise pointer-events-auto flex max-w-md items-start gap-2 rounded-2xl px-4 py-3 text-sm font-medium text-white shadow-float", t.kind === "ok" ? "bg-leaf" : "bg-red-700")}>
            <span aria-hidden>{t.kind === "ok" ? "✓" : "!"}</span><span>{t.msg}</span></div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** Run an async action, show a toast on success/failure. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(true);
    try { await fn(); if (okMsg) toast(okMsg); return true; }
    catch (e) { toast((e as Error).message, "err"); return false; }
    finally { setBusy(false); }
  }, [toast]);
  return { run, busy };
}

export function Alert({ tone, children }: { tone: "error" | "info"; children: ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"}
      className={cn("rounded-lg p-3 text-sm", tone === "error" ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800")}>{children}</div>
  );
}

export const PasswordInput = forwardRef<HTMLInputElement, Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">>(({ className, ...p }, ref) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input ref={ref} type={show ? "text" : "password"} className={cn(field, "pr-12", className)} {...p} />
      <button type="button" tabIndex={-1} onClick={() => setShow(!show)} aria-label={show ? T.auth.hidePassword : T.auth.showPassword}
        className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full p-2 text-black/60 hover:bg-black/5">
        {show ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  );
});
PasswordInput.displayName = "PasswordInput";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton rounded-xl", className)} />;
}

export function Avatar({ name, className }: { name?: string | null; className?: string }) {
  const initials = (name ?? "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
  return <span aria-hidden className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand", className)}>{initials}</span>;
}

const statTone = { brand: "bg-brand-50 text-brand", green: "bg-leaf-50 text-leaf", amber: "bg-amber-100 text-amber-800", red: "bg-red-100 text-red-700", blue: "bg-blue-100 text-blue-700" };
/** A big-number tile: icon bubble, label, value, optional hint. */
export function Stat({ icon: Icon, label, value, hint, tone = "brand", alert }: { icon: React.ComponentType<{ size?: number }>; label: string; value: ReactNode; hint?: ReactNode; tone?: keyof typeof statTone; alert?: boolean }) {
  return (
    <div className={cn("flex items-start gap-3 rounded-2xl border bg-white p-4 shadow-card", alert ? "border-red-300 ring-2 ring-red-100" : "border-black/[0.06]")}>
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", statTone[tone])}><Icon size={20} /></span>
      <div className="min-w-0"><p className="text-xs font-semibold text-muted">{label}</p><p className="text-2xl font-extrabold leading-tight tracking-tight">{value}</p>{hint && <p className="text-xs text-muted">{hint}</p>}</div>
    </div>
  );
}

/** A titled white card for grouping related controls. */
export function SectionCard({ title, icon: Icon, action, children, className }: { title: string; icon?: React.ComponentType<{ size?: number; className?: string }>; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-black/[0.06] bg-white p-4 shadow-card", className)}>
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-base font-extrabold">{Icon && <Icon size={18} className="text-brand" />}{title}</h2>{action}</div>
      {children}
    </section>
  );
}
