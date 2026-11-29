import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
import L from "leaflet";

const icon = L.divIcon({ html: "📍", className: "text-3xl", iconSize: [30, 30], iconAnchor: [15, 30] });
export type LatLng = [number, number];

function Picker({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick([e.latlng.lat, e.latlng.lng]) });
  return null;
}
export function MapPin({ value, onChange }: { value: LatLng; onChange: (p: LatLng) => void }) {
  return (
    <MapContainer center={value} zoom={13} className="h-56 w-full rounded-lg z-0">
      <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Marker position={value} icon={icon} draggable eventHandlers={{ dragend: (e) => { const l = e.target.getLatLng(); onChange([l.lat, l.lng]); } }} />
      <Picker onPick={onChange} />
    </MapContainer>
  );
}
