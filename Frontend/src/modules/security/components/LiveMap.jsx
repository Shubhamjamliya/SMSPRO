import React, { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { getGoogleMapsApiKey } from "@food/utils/googleMapsApiKey";
import { loadGoogleMaps } from "@core/services/googleMapsLoader";

const INDIA = { lat: 22.5, lng: 79 };
const ARROW = "M12 2 L19 20 L12 16 L5 20 Z";

const toLatLng = (p) => ({ lat: p.lat, lng: p.lng });

/**
 * Live driver map (Google Maps): the trail so far, the start point, and a
 * marker at the latest fix. `follow` keeps the marker in view as new positions
 * arrive. Change `recenterKey` to fit the view again.
 */
export default function LiveMap({ trail = [], position = null, heading = null, follow = true, height = 320, recenterKey = 0 }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const drawn = useRef({});
  const fitted = useRef(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const points = trail.map(toLatLng);
  const pos = position ? toLatLng(position) : points[points.length - 1] || null;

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
          zoom: 4,
          disableDefaultUI: true,
          zoomControl: true,
          gestureHandling: "greedy",
          clickableIcons: false,
        });
        setReady(true);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      Object.values(drawn.current).forEach((o) => o?.setMap(null));
      drawn.current = {};
    };
  }, []);

  useEffect(() => {
    fitted.current = false;
  }, [recenterKey]);

  // Redraw on every change; the map itself is created once.
  useEffect(() => {
    const google = window.google;
    const map = mapRef.current;
    if (!ready || !google?.maps || !map) return;
    const d = drawn.current;

    if (points.length > 1) {
      d.halo ||= new google.maps.Polyline({ map, strokeColor: "#ffffff", strokeOpacity: 0.9, strokeWeight: 8, zIndex: 1 });
      d.line ||= new google.maps.Polyline({ map, strokeColor: "#1C1A17", strokeOpacity: 0.9, strokeWeight: 4.5, zIndex: 2 });
      d.halo.setPath(points);
      d.line.setPath(points);
      d.start ||= new google.maps.Marker({
        map,
        zIndex: 3,
        clickable: false,
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 6, fillColor: "#16A34A", fillOpacity: 1, strokeColor: "#ffffff", strokeWeight: 2.5 },
      });
      d.start.setPosition(points[0]);
    } else {
      ["halo", "line", "start"].forEach((k) => {
        d[k]?.setMap(null);
        delete d[k];
      });
    }

    if (pos) {
      d.dot ||= new google.maps.Marker({
        map,
        zIndex: 4,
        clickable: false,
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 11, fillColor: "#1C1A17", fillOpacity: 1, strokeColor: "#ffffff", strokeWeight: 3 },
      });
      d.arrow ||= new google.maps.Marker({ map, zIndex: 5, clickable: false });
      d.dot.setPosition(pos);
      d.arrow.setPosition(pos);
      d.arrow.setIcon({
        path: ARROW,
        fillColor: "#E8C27A",
        fillOpacity: 1,
        strokeWeight: 0,
        scale: 0.6,
        anchor: new google.maps.Point(12, 12),
        rotation: Number.isFinite(heading) ? heading : 0,
      });
    } else {
      ["dot", "arrow"].forEach((k) => {
        d[k]?.setMap(null);
        delete d[k];
      });
    }

    if (!fitted.current) {
      if (points.length > 1) {
        const bounds = new google.maps.LatLngBounds();
        points.forEach((p) => bounds.extend(p));
        map.fitBounds(bounds, 40);
        google.maps.event.addListenerOnce(map, "idle", () => {
          if (map.getZoom() > 16) map.setZoom(16);
        });
        fitted.current = true;
      } else if (pos) {
        map.setCenter(pos);
        map.setZoom(16);
        fitted.current = true;
      }
    } else if (follow && pos) {
      map.panTo(pos);
    }
  });

  if (failed) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-[22px] bg-[#EEE7DC] p-4 text-center" style={{ height }}>
        <MapPin size={22} className="text-[#6B635A]" />
        {pos ? (
          <a href={`https://maps.google.com/?q=${pos.lat},${pos.lng}`} target="_blank" rel="noreferrer" className="text-[14px] font-bold underline">
            Open the location in Google Maps
          </a>
        ) : (
          <p className="text-[13px] text-[#6B635A]">Map unavailable.</p>
        )}
      </div>
    );
  }

  return <div ref={elRef} className="relative overflow-hidden rounded-[22px] bg-[#EEE7DC]" style={{ height }} />;
}
