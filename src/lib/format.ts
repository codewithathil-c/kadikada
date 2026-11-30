const TZ = "Asia/Kolkata";

export const inr = (n: number | string | null | undefined) =>
  "₹" + Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true });

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

/** YYYY-MM-DD in Indian time */
export const istDate = (d: Date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
export const startOfTodayIST = () => new Date(istDate() + "T00:00:00+05:30");

export const fmtDay = (ymd: string) =>
  new Date(ymd + "T00:00:00+05:30").toLocaleDateString("en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });

/** Monday of this week (IST) as YYYY-MM-DD */
export const weekStartIST = () => {
  const [y, m, d] = istDate().split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
  return dt.toISOString().slice(0, 10);
};
export const monthStartIST = () => istDate().slice(0, 8) + "01";

/** "5 min ago", "2 h ago", or a short date */
export const timeAgo = (iso: string) => {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 60 * 24) return `${Math.floor(m / 60)} h ago`;
  return fmtDateTime(iso);
};
/** "Mon, 30 Nov" for today's date, in Indian time */
export const todayLabel = () => new Date().toLocaleDateString("en-IN", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
export const shortDay = (ymd: string) => new Date(ymd + "T00:00:00+05:30").toLocaleDateString("en-IN", { timeZone: TZ, weekday: "short" });

/** "15:00:00" -> "3:00 PM" */
export const to12h = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
export const hhmm = (t: string) => t.slice(0, 5);

export const PHONE_RE = /^[6-9]\d{9}$/;
export const cleanPhone = (s: string) => s.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "").slice(0, 10);
export const telHref = (p: string) => `tel:+91${p}`;
export const showPhone = (p: string | null | undefined) => (p ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : "");

export const mapsHref = (o: { lat: number | null; lng: number | null; house: string; street?: string | null; area_name?: string }) =>
  o.lat != null && o.lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${o.lat},${o.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([o.house, o.street, o.area_name].filter(Boolean).join(", "))}`;

/** Is ordering open right now (display only — the database re-checks in place_order).
 *  phase tells us whether we are before today's opening time or after closing time. */
export function orderingState(s: { is_open: boolean; closed_message: string; open_time: string; close_time: string } | null):
  { open: boolean; reason: "closed" | "hours" | null; phase: "before" | "after" | null } {
  if (!s) return { open: false, reason: null, phase: null };
  if (!s.is_open) return { open: false, reason: "closed", phase: null };
  const now = new Date().toLocaleTimeString("en-GB", { timeZone: TZ, hour12: false }).slice(0, 8).replace(/^24/, "00");
  if (now < s.open_time.slice(0, 8)) return { open: false, reason: "hours", phase: "before" };
  if (now > s.close_time.slice(0, 8)) return { open: false, reason: "hours", phase: "after" };
  return { open: true, reason: null, phase: null };
}

export const greetingKey = (): "morning" | "afternoon" | "evening" => {
  const h = Number(new Date().toLocaleTimeString("en-GB", { timeZone: TZ, hour12: false }).slice(0, 2)) % 24;
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
};

/** Shrink a photo before upload (saves data on cheap phones) */
export async function resizeImage(file: File, max = 800): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Image error"))), "image/jpeg", 0.8));
}
