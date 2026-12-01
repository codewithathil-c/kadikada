import { Languages } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { T, lang, setLang, type Lang } from "@/lib/strings";
import { cn } from "@/lib/utils";

/** English / Malayalam toggle. Saved on this phone, and on the account when logged in. */
export function LangSwitch({ className }: { className?: string }) {
  const { session } = useAuth();
  const pick = async (l: Lang) => {
    if (l === lang) return;
    if (session) await supabase.from("profiles").update({ language: l }).eq("id", session.user.id);
    setLang(l);
  };
  return (
    <div className={cn("flex items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-white p-3.5 shadow-card", className)}>
      <span className="flex items-center gap-2 font-bold"><Languages size={18} className="text-brand" />{T.lang.title}</span>
      <div className="flex rounded-xl bg-black/5 p-1" role="radiogroup" aria-label={T.lang.title}>
        {(["en", "ml"] as Lang[]).map((l) => (
          <button key={l} role="radio" aria-checked={lang === l} onClick={() => pick(l)}
            className={cn("rounded-lg px-3.5 py-1.5 text-sm font-bold transition", lang === l ? "bg-white text-brand shadow-sm" : "text-muted")}>{l === "en" ? "English" : "മലയാളം"}</button>
        ))}
      </div>
    </div>
  );
}
