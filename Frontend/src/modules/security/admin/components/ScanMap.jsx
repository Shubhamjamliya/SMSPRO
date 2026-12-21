import React, { useEffect, useMemo } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const INDIA = [22.5, 79];
const TYPE_LABEL = { self: "Personal", vehicle: "Vehicle", person: "Family", item: "Item" };

function Fit({ points }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 1) map.setView([points[0].lat, points[0].lng], 14);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 15 });
  }, [map, points]);
  return null;
}

/** Every located scan as a dot; suspicious ones in red. */
export default function ScanMap({ points }) {
  const ordered = useMemo(() => [...points].sort((a, b) => Number(a.suspicious) - Number(b.suspicious)), [points]);
  return (
    <div className="h-[560px] overflow-hidden rounded-2xl border border-gray-200">
      <MapContainer center={INDIA} zoom={5} className="h-full w-full" scrollWheelZoom>
        <TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Fit points={points} />
        {ordered.map((p) => (
          <CircleMarker
            key={p.id}
            center={[p.lat, p.lng]}
            radius={p.suspicious ? 9 : 6}
            pathOptions={{ color: p.suspicious ? "#B91C1C" : "#1C1A17", fillColor: p.suspicious ? "#EF4444" : "#C9A04A", fillOpacity: 0.85, weight: 2 }}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-mono font-semibold">{p.code}</p>
                {p.asset ? (
                  <p>
                    {TYPE_LABEL[p.asset.type]} · {p.asset.label}
                  </p>
                ) : null}
                <p>{new Date(p.at).toLocaleString()}</p>
                <p>
                  {p.device}
                  {p.signedIn ? " · signed in" : ""}
                </p>
                {p.address ? <p className="text-gray-600">{p.address}</p> : null}
                {p.suspicious ? <p className="font-semibold text-red-700">⚠ {p.reason}</p> : null}
                <a href={`https://maps.google.com/?q=${p.lat},${p.lng}`} target="_blank" rel="noreferrer">
                  Open in Google Maps
                </a>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
