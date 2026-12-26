import React, { useEffect, useMemo, useRef, useState } from "react";
import { getGoogleMapsApiKey } from "@food/utils/googleMapsApiKey";
import { loadGoogleMaps } from "@core/services/googleMapsLoader";

const INDIA = { lat: 22.5, lng: 79 };
const TYPE_LABEL = { self: "Personal", vehicle: "Vehicle", person: "Family", item: "Item" };

/** Popup body built from text nodes, so scan data is never parsed as HTML. */
function popupContent(p) {
  const box = document.createElement("div");
  box.className = "text-xs";
  const line = (text, className) => {
    const el = document.createElement("p");
    el.textContent = text;
    if (className) el.className = className;
    box.appendChild(el);
  };
  line(p.code, "font-mono font-semibold");
  if (p.asset) line(`${TYPE_LABEL[p.asset.type] || p.asset.type} · ${p.asset.label}`);
  line(new Date(p.at).toLocaleString());
  line(`${p.device || ""}${p.signedIn ? " · signed in" : ""}`);
  if (p.address) line(p.address, "text-gray-600");
  if (p.suspicious) line(`⚠ ${p.reason || "Suspicious"}`, "font-semibold text-red-700");
  const link = document.createElement("a");
  link.href = `https://maps.google.com/?q=${p.lat},${p.lng}`;
  link.target = "_blank";
  link.rel = "noreferrer";
  link.className = "underline";
  link.textContent = "Open in Google Maps";
  box.appendChild(link);
  return box;
}

/** Every located scan as a dot; suspicious ones in red. */
export default function ScanMap({ points }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const infoRef = useRef(null);
  const markersRef = useRef([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const ordered = useMemo(() => [...points].sort((a, b) => Number(a.suspicious) - Number(b.suspicious)), [points]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const key = await getGoogleMapsApiKey();
        if (!key) throw new Error("no key");
        await loadGoogleMaps(key);
        if (cancelled || !elRef.current || !window.google?.maps) return;
        mapRef.current = new window.google.maps.Map(elRef.current, {
          center: INDIA,
          zoom: 5,
          mapTypeControl: false,
          streetViewControl: false,
          clickableIcons: false,
        });
        infoRef.current = new window.google.maps.InfoWindow();
        setReady(true);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const google = window.google;
    const map = mapRef.current;
    if (!ready || !google?.maps || !map) return undefined;

    markersRef.current = ordered.map((p, i) => {
      const marker = new google.maps.Marker({
        map,
        position: { lat: p.lat, lng: p.lng },
        zIndex: i,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: p.suspicious ? 9 : 6,
          fillColor: p.suspicious ? "#EF4444" : "#C9A04A",
          fillOpacity: 0.85,
          strokeColor: p.suspicious ? "#B91C1C" : "#1C1A17",
          strokeWeight: 2,
        },
      });
      marker.addListener("click", () => {
        infoRef.current.setContent(popupContent(p));
        infoRef.current.open({ map, anchor: marker });
      });
      return marker;
    });

    if (ordered.length === 1) {
      map.setCenter({ lat: ordered[0].lat, lng: ordered[0].lng });
      map.setZoom(14);
    } else if (ordered.length > 1) {
      const bounds = new google.maps.LatLngBounds();
      ordered.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
      map.fitBounds(bounds, 40);
      google.maps.event.addListenerOnce(map, "idle", () => {
        if (map.getZoom() > 15) map.setZoom(15);
      });
    }

    return () => {
      infoRef.current?.close();
      markersRef.current.forEach((m) => {
        google.maps.event.clearInstanceListeners(m);
        m.setMap(null);
      });
      markersRef.current = [];
    };
  }, [ready, ordered]);

  if (failed) {
    return (
      <div className="flex h-[560px] items-center justify-center rounded-2xl border border-gray-200 bg-gray-50 text-sm text-gray-500">
        Map unavailable. Check VITE_GOOGLE_MAPS_API_KEY.
      </div>
    );
  }

  return <div ref={elRef} className="h-[560px] overflow-hidden rounded-2xl border border-gray-200 bg-gray-100" />;
}
