import { createContext, forwardRef, useCallback, useContext, useState, type ReactNode } from "react";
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
export function Empty({ emoji = "🍽️", title, hint, children }: { emoji?: string; title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-14 text-center">
      <div className="text-5xl">{emoji}</div>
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

const field = "w-full rounded-lg border border-black/15 bg-white px-3 py-2.5 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-black/5";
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
      {hint && <span className="block text-xs text-black/50">{hint}</span>}
    </label>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
      className="flex items-center gap-3 disabled:opacity-50">
      <span className={cn("relative h-7 w-12 rounded-full transition", checked ? "bg-brand" : "bg-black/20")}>
        <span className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
      </span>
      {label && <span className="text-sm font-medium">{label}</span>}
    </button>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
      <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-cream p-5 md:max-w-lg md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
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
      <h1 className="text-xl font-bold">{title}</h1>
      {children}
    </div>
  );
}

export function Tabs<K extends string>({ value, onChange, items }: { value: K; onChange: (k: K) => void; items: { key: K; label: string; count?: number }[] }) {
  return (
    <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
      {items.map((i) => (
        <button key={i.key} onClick={() => onChange(i.key)}
          className={cn("shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium", value === i.key ? "border-brand bg-brand text-white" : "border-black/15 bg-white")}>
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
          <div key={t.id} className={cn("pointer-events-auto max-w-md rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg", t.kind === "ok" ? "bg-green-700" : "bg-red-700")}>{t.msg}</div>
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
        className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full p-2 text-black/50 hover:bg-black/5">
        {show ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  );
});
PasswordInput.displayName = "PasswordInput";
