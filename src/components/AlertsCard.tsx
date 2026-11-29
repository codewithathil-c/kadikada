import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, useAction, useToast } from "@/components/ui/kit";
import { disablePush, enablePush, getPushState, sendTestAlert, type PushState } from "@/lib/push";
import { T } from "@/lib/strings";

export function usePushState() {
  const [state, setState] = useState<PushState | null>(null);
  const refresh = () => getPushState().then(setState);
  useEffect(() => { refresh(); }, []);
  return { state, refresh };
}

export function AlertsCard() {
  const { state, refresh } = usePushState();
  const { run, busy } = useAction();
  const toast = useToast();
  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start gap-3">
        <BellRing className="mt-0.5 shrink-0 text-brand" />
        <div><h2 className="font-bold">{T.push.title}</h2><p className="text-sm text-black/60">{T.push.subtitle}</p></div>
      </div>
      {state === "off" && <Button className="w-full" disabled={busy} onClick={async () => { await run(enablePush, T.push.on); refresh(); }}>{T.push.turnOn}</Button>}
      {state === "on" && (
        <div className="space-y-2">
          <Alert tone="info">{T.push.on}</Alert>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" disabled={busy} onClick={() => run(sendTestAlert, T.push.testSent)}>{T.push.sendTest}</Button>
            <Button variant="ghost" disabled={busy} onClick={async () => { await run(disablePush); toast(T.push.turnedOff); refresh(); }}>{T.push.turnOff}</Button>
          </div>
        </div>
      )}
      {state === "denied" && <Alert tone="error">{T.push.denied}</Alert>}
      {state === "needs-install" && <Alert tone="info">{T.push.needsInstall}</Alert>}
      {state === "unsupported" && <Alert tone="error">{T.push.unsupported}</Alert>}
      {state === "not-configured" && <Alert tone="error">{T.push.notConfigured}</Alert>}
    </Card>
  );
}
