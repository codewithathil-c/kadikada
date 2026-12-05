import { useSyncExternalStore } from "react";

/** Which saved address is "current" (shown in the top bar, preselected at checkout). */
const KEY = "kadiveetta.addr";
const LOC_KEY = "kadiveetta.loc";

export interface GuestLocation {
  title: string;
  subtitle: string;
  areaId?: string;
  lat?: number;
  lng?: number;
}

const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const readLoc = (): GuestLocation | null => {
  try {
    const raw = localStorage.getItem(LOC_KEY);
    return raw ? (JSON.parse(raw) as GuestLocation) : null;
  } catch {
    return null;
  }
};

let current: string | null = read();
let currentLoc: GuestLocation | null = readLoc();
const subs = new Set<() => void>();
const locSubs = new Set<() => void>();

export const setSelectedAddress = (id: string | null) => {
  current = id;
  try { id ? localStorage.setItem(KEY, id) : localStorage.removeItem(KEY); } catch { /* private mode */ }
  subs.forEach((f) => f());
};
export const useSelectedAddress = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => current);

export const setGuestLocation = (loc: GuestLocation | null) => {
  currentLoc = loc;
  try { loc ? localStorage.setItem(LOC_KEY, JSON.stringify(loc)) : localStorage.removeItem(LOC_KEY); } catch { /* private mode */ }
  locSubs.forEach((f) => f());
};
export const useGuestLocation = () => useSyncExternalStore((cb) => { locSubs.add(cb); return () => locSubs.delete(cb); }, () => currentLoc);

/** Turn GPS coordinates into a short locality title + address subtitle via OpenStreetMap Nominatim. */
export async function reverseGeocode(lat: number, lng: number): Promise<{ title: string; subtitle: string }> {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error("geocode failed");
    const data = await res.json() as {
      display_name?: string;
      address?: { suburb?: string; village?: string; town?: string; city?: string; county?: string; state?: string; postcode?: string };
    };
    const a = data.address ?? {};
    const title = a.suburb || a.village || a.town || a.city || "Current location";
    const parts = [a.suburb || a.village, a.town || a.city || a.county, a.state, a.postcode].filter(Boolean);
    const subtitle = parts.length ? parts.join(", ") : data.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    return { title, subtitle };
  } catch {
    return { title: "Current location", subtitle: `${lat.toFixed(4)}, ${lng.toFixed(4)}` };
  }
}
