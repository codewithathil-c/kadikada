import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, LocateFixed, MapPin, MessageCircle, Plus, Search } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useShop } from "@/lib/shop";
import { reverseGeocode, setGuestLocation, setSelectedAddress, useGuestLocation } from "@/lib/address";
import { inr } from "@/lib/format";
import { waLink } from "@/lib/schedule";
import { T } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { Alert, Input, Sheet, Spinner } from "@/components/ui/kit";
import type { LatLng } from "@/components/MapPin";
import type { Address } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
  addresses: Address[];
  selectedId?: string;
  onAddNew: (pin?: LatLng | null) => void;
}

export function LocationSheet({ open, onClose, addresses, selectedId, onAddNew }: Props) {
  const nav = useNavigate();
  const { session } = useAuth();
  const { areas, settings } = useShop();
  const guestLoc = useGuestLocation();
  const [q, setQ] = useState("");
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  const query = q.trim().toLowerCase();
  const activeAreas = areas.filter((a) => a.active);
  const filteredAddrs = addresses.filter((a) =>
    !query ||
    [a.label, a.house, a.street, a.landmark, a.delivery_areas?.name]
      .filter(Boolean)
      .some((s) => s!.toLowerCase().includes(query)),
  );
  const filteredAreas = activeAreas.filter((a) => !query || a.name.toLowerCase().includes(query));

  const turnOnLocation = () => {
    setLocError(null);
    if (!navigator.geolocation) {
      setLocError(T.location.gpsDenied);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const geo = await reverseGeocode(lat, lng);
        setSelectedAddress(null);
        setGuestLocation({ title: geo.title, subtitle: geo.subtitle, lat, lng });
        setLocating(false);
        onClose();
      },
      () => {
        setLocating(false);
        setLocError(T.location.gpsDenied);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleAddNew = () => {
    onClose();
    if (!session) {
      nav("/login");
      return;
    }
    onAddNew(guestLoc?.lat != null && guestLoc?.lng != null ? [guestLoc.lat, guestLoc.lng] : null);
  };

  const requestHref = settings?.whatsapp
    ? waLink(settings.whatsapp, "Hi! Can you deliver to my location?")
    : null;

  return (
    <Sheet open={open} onClose={onClose} title={T.location.title}>
      <div className="space-y-4">
        {/* Search bar */}
        <div className="relative">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={T.location.searchPh}
            aria-label={T.location.searchPh}
            className="pr-10"
          />
          <Search size={18} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
        </div>

        {/* 3 quick-action cards */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={turnOnLocation}
            disabled={locating}
            className="flex flex-col items-start gap-2 rounded-2xl border border-black/[0.08] bg-white p-3 text-left shadow-card transition hover:border-brand/40 active:scale-[0.98] disabled:opacity-60"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/[0.06] text-ink">
              {locating ? <Spinner /> : <LocateFixed size={16} />}
            </span>
            <span className="text-xs font-bold leading-tight text-ink">
              {locating ? T.location.locating : T.location.turnOn}
            </span>
          </button>

          <button
            type="button"
            onClick={handleAddNew}
            className="flex flex-col items-start gap-2 rounded-2xl border border-black/[0.08] bg-white p-3 text-left shadow-card transition hover:border-brand/40 active:scale-[0.98]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-brand text-brand">
              <Plus size={16} strokeWidth={3} />
            </span>
            <span className="text-xs font-bold leading-tight text-ink">{T.location.addNew}</span>
          </button>

          {requestHref ? (
            <a
              href={requestHref}
              target="_blank"
              rel="noreferrer"
              className="flex flex-col items-start gap-2 rounded-2xl border border-black/[0.08] bg-white p-3 text-left shadow-card transition hover:border-[#25D366]/60 active:scale-[0.98]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#25D366] text-white">
                <MessageCircle size={15} />
              </span>
              <span className="text-xs font-bold leading-tight text-ink">{T.location.request}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={handleAddNew}
              className="flex flex-col items-start gap-2 rounded-2xl border border-black/[0.08] bg-white p-3 text-left shadow-card transition hover:border-brand/40 active:scale-[0.98]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#25D366]/15 text-[#1b9e4b]">
                <MessageCircle size={15} />
              </span>
              <span className="text-xs font-bold leading-tight text-ink">{T.location.request}</span>
            </button>
          )}
        </div>

        {locError && <Alert tone="error">{locError}</Alert>}

        {/* Saved addresses */}
        {filteredAddrs.length > 0 && (
          <div className="space-y-2" role="radiogroup" aria-label={T.location.savedTitle}>
            <p className="text-xs font-bold uppercase tracking-wider text-muted">{T.location.savedTitle}</p>
            {filteredAddrs.map((a) => {
              const sel = a.id === selectedId && !guestLoc;
              return (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={sel}
                  onClick={() => {
                    setGuestLocation(null);
                    setSelectedAddress(a.id);
                    onClose();
                  }}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition",
                    sel ? "border-brand bg-brand-50" : "border-black/[0.07] bg-white hover:border-black/15",
                  )}
                >
                  <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", sel ? "border-brand bg-brand text-white" : "border-black/25")}>
                    {sel && <Check size={12} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{a.label || a.house}</span>
                    <span className="block truncate text-sm text-muted">
                      {[a.house, a.street, a.landmark, a.delivery_areas?.name].filter(Boolean).join(", ")}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-bold">{inr(a.delivery_areas?.charge)}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Delivery areas (for quick area selection or search) */}
        {(query || filteredAddrs.length === 0) && filteredAreas.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-muted">{T.location.areasTitle}</p>
            <div className="grid grid-cols-1 gap-1.5">
              {filteredAreas.map((area) => {
                const sel = guestLoc?.areaId === area.id;
                return (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => {
                      setSelectedAddress(null);
                      setGuestLocation({
                        title: area.name,
                        subtitle: `${area.name} · ${T.common.delivery} ${inr(area.charge)}`,
                        areaId: area.id,
                      });
                      onClose();
                    }}
                    className={cn(
                      "flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition",
                      sel ? "border-brand bg-brand-50 font-bold" : "border-black/[0.07] bg-white hover:bg-black/[0.02]",
                    )}
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <MapPin size={16} className="text-brand" />
                      {area.name}
                    </span>
                    <span className="text-xs font-bold text-muted">{inr(area.charge)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Empty state illustration when user has no saved addresses */}
        {addresses.length === 0 && !query && (
          <div className="flex flex-col items-center py-6 text-center">
            <div className="mb-3 flex h-24 w-24 items-center justify-center rounded-full bg-black/[0.04] text-4xl shadow-inner">
              🔍
            </div>
            <p className="text-sm font-semibold text-muted">{T.location.emptyTitle}</p>
            <p className="mt-0.5 text-base font-extrabold text-ink">{T.location.emptyHint}</p>
            {!session && <p className="mt-2 text-xs text-muted">{T.location.loginToSave}</p>}
          </div>
        )}

        {query && filteredAddrs.length === 0 && filteredAreas.length === 0 && (
          <p className="py-6 text-center text-sm text-muted">{T.location.noMatches}</p>
        )}
      </div>
    </Sheet>
  );
}
