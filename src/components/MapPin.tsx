import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from "react-leaflet";
import L from "leaflet";
import { useEffect } from "react";
import { T } from "@/lib/strings";
import { Button } from "@/components/ui/button";

const icon = L.divIcon({ html: "📍", className: "text-3xl leading-none", iconSize: [30, 30], iconAnchor: [15, 30] });
export type LatLng = [number, number];
const DEFAULT_CENTER: LatLng = [9.9312, 76.2673];

function Picker({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick([e.latlng.lat, e.latlng.lng]) });
  return null;
}
function Recenter({ to }: { to: LatLng | null }) {
  const map = useMap();
  useEffect(() => { if (to) map.setView(to, Math.max(map.getZoom(), 16)); }, [to?.[0], to?.[1]]);
  return null;
}

export function MapPin({ value, onChange }: { value: LatLng | null; onChange: (p: LatLng) => void }) {
  const locate = () => navigator.geolocation?.getCurrentPosition((p) => onChange([p.coords.latitude, p.coords.longitude]), () => {}, { enableHighAccuracy: true, timeout: 10000 });
  return (
    <div className="space-y-2">
      <MapContainer center={value ?? DEFAULT_CENTER} zoom={value ? 16 : 13} className="z-0 h-56 w-full rounded-lg">
        <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {value && <Marker position={value} icon={icon} draggable eventHandlers={{ dragend: (e) => { const l = e.target.getLatLng(); onChange([l.lat, l.lng]); } }} />}
        <Picker onPick={onChange} />
        <Recenter to={value} />
      </MapContainer>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-black/60">{value ? T.addr.pinSet : T.addr.pinHint}</p>
        <Button type="button" variant="outline" size="sm" onClick={locate}>{T.addr.useMyLocation}</Button>
      </div>
    </div>
  );
}
