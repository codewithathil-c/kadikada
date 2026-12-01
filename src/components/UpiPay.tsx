import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { upiUri } from "@/lib/schedule";
import { inr } from "@/lib/format";
import { T } from "@/lib/strings";

/** UPI QR code + "open UPI app" link for an exact amount. */
export function UpiPay({ upiId, name, amount, note, compact }: { upiId: string; name?: string | null; amount: number; note: string; compact?: boolean }) {
  const uri = upiUri({ pa: upiId, pn: name, am: amount, tn: note });
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { QRCode.toDataURL(uri, { margin: 1, width: 360, errorCorrectionLevel: "M" }).then(setSrc).catch(() => setSrc(null)); }, [uri]);
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-4 text-center shadow-card">
      <p className="text-sm font-semibold text-muted">{T.pay.scan}</p>
      {src ? <img src={src} alt={`UPI QR for ${inr(amount)}`} className={compact ? "h-44 w-44" : "h-56 w-56"} /> : <div className="skeleton h-44 w-44" />}
      <p className="text-2xl font-extrabold">{inr(amount)}</p>
      <p className="text-xs text-muted">{upiId}</p>
      <a href={uri} className="mt-1 w-full rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white">{T.pay.openApp}</a>
    </div>
  );
}
