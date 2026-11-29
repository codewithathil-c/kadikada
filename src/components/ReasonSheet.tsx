import { useState } from "react";
import { Sheet, Textarea, useAction } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { T } from "@/lib/strings";

/** Ask for a reason (reject / cancel) then run the action. */
export function ReasonSheet({ open, onClose, title, required, onSubmit, danger = true }: {
  open: boolean; onClose: () => void; title: string; required?: boolean; danger?: boolean; onSubmit: (reason: string) => Promise<unknown>;
}) {
  const [reason, setReason] = useState("");
  const { run, busy } = useAction();
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="space-y-3">
        <Textarea placeholder={T.common.reason} value={reason} onChange={(e) => setReason(e.target.value)} />
        <Button className={`w-full ${danger ? "bg-red-600 hover:bg-red-600/90" : ""}`} disabled={busy || (required && !reason.trim())}
          onClick={async () => { if (await run(() => onSubmit(reason.trim()))) { setReason(""); onClose(); } }}>
          {T.common.confirm}
        </Button>
      </div>
    </Sheet>
  );
}
