import type { Settings, Slot } from "./types";

const TZ = "Asia/Kolkata";
/** YYYY-MM-DD in India time, `offset` days from today */
export const ymdIST = (offset = 0) => {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
};
/** "HH:MM:SS" now in India time */
export const nowTimeIST = () => new Date().toLocaleTimeString("en-GB", { timeZone: TZ, hour12: false }).slice(0, 8).replace(/^24/, "00");
/** a Date for "today at HH:MM" India time */
export const todayAt = (t: string) => new Date(`${ymdIST()}T${t.slice(0, 8)}+05:30`);

export const t12 = (t: string) => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
/** "4:30–6:30 PM" */
export const slotWindow = (s: { start_time?: string | null; end_time?: string | null; slot_start?: string | null; slot_end?: string | null }) => {
  const a = s.start_time ?? s.slot_start, b = s.end_time ?? s.slot_end;
  if (!a || !b) return "";
  const A = t12(a), B = t12(b);
  return A.slice(-2) === B.slice(-2) ? `${A.slice(0, -3)}–${B}` : `${A}–${B}`;
};
export const fmtLeft = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
};

export const customerSlots = (slots: Slot[]) => slots.filter((s) => s.active && s.kind !== "hotel").sort((a, b) => a.sort - b.sort);
export const isClosedFor = (slot: Slot, ymd: string) => ymd < ymdIST() || (ymd === ymdIST() && nowTimeIST() >= slot.cutoff_time.slice(0, 8));

/** The soonest delivery a customer can still order for: today's slot if before its cutoff, else the next day. */
export function nextDelivery(slots: Slot[]): { date: string; slot: Slot; cutoffLeftMs: number | null } | null {
  const list = customerSlots(slots);
  if (!list.length) return null;
  const today = ymdIST();
  const open = list.find((s) => !isClosedFor(s, today));
  if (open) return { date: today, slot: open, cutoffLeftMs: todayAt(open.cutoff_time).getTime() - Date.now() };
  return { date: ymdIST(1), slot: list[0], cutoffLeftMs: null };
}

/** Every (date, slot) a customer may choose at checkout. */
export function deliveryChoices(slots: Slot[], settings: Pick<Settings, "max_days_ahead"> | null, staff = false) {
  const list = staff ? slots.filter((s) => s.active).sort((a, b) => a.sort - b.sort) : customerSlots(slots);
  const days = Math.max(0, settings?.max_days_ahead ?? 7);
  const out: { date: string; slot: Slot; closed: boolean }[] = [];
  for (let i = 0; i <= days; i++) {
    const d = ymdIST(i);
    for (const s of list) { const closed = isClosedFor(s, d); if (!closed || staff) out.push({ date: d, slot: s, closed }); }
  }
  return out;
}
export const dayName = (ymd: string, labels: { today: string; tomorrow: string }) =>
  ymd === ymdIST() ? labels.today : ymd === ymdIST(1) ? labels.tomorrow
    : new Date(ymd + "T00:00:00+05:30").toLocaleDateString("en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });

export const waLink = (phone: string | null | undefined, text: string) => `https://wa.me/${phone ? "91" + phone : ""}?text=${encodeURIComponent(text)}`;
export const upiUri = (o: { pa: string; pn?: string | null; am: number; tn: string }) =>
  `upi://pay?pa=${encodeURIComponent(o.pa)}&pn=${encodeURIComponent(o.pn || "kadiveetta")}&am=${o.am.toFixed(2)}&cu=INR&tn=${encodeURIComponent(o.tn)}`;
