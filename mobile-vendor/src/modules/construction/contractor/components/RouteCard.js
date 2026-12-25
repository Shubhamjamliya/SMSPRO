// @native
import { navigator, window } from "@/dom/browser";
import { Button, Div, P, Span } from "@/dom/elements";
import { MapCanvas } from "@/dom/maps";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/dom/toast";
import { LocateFixed, Loader2, Route } from "@/dom/lucide";
import { getGoogleMapsApiKey } from "@/modules/Food/utils/googleMapsApiKey";
import { loadGoogleMaps } from "@/core/services/googleMapsLoader";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";

/** Google's encoded polyline into points the map can draw. */
const decodePolyline = (encoded) => {
  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let result = 0;
    let shift = 0;
    let byte;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (index < encoded.length) {
    lat += next();
    lng += next();
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
};

const distanceText = (km) => {
  if (km < 0.1) return "Under 100 m";
  return km < 1 ? `${Math.round(km * 100) * 10} m` : `${Math.round(km * 10) / 10} km`;
};

/** The road route from the map's own key, for when the server could not work it out. */
const browserRoute = async (maps, origin, destination) => {
  const result = await new maps.DirectionsService().route({ origin, destination, travelMode: "DRIVING" });
  const best = result.routes[0];
  return {
    path: best.overview_path,
    distanceKm: best.legs[0].distance.value / 1000,
    durationMinutes: Math.max(1, Math.round(best.legs[0].duration.value / 60)),
  };
};

function RouteMap({ route, onRoad, visible }) {
  const el = useRef(null);
  const mapRef = useRef(null);
  const boundsRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const drawn = [];
    (async () => {
      try {
        const key = await getGoogleMapsApiKey();
        if (!key) throw new Error("no key");
        await loadGoogleMaps(key);
        if (cancelled || !el.current) return;
        const { maps } = window.google;
        const map = new maps.Map(el.current, { mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false });
        let path = route.polyline ? decodePolyline(route.polyline) : null;
        if (!path) {
          const found = await browserRoute(maps, route.origin, route.destination).catch(() => null);
          if (cancelled) return;
          if (found) {
            path = found.path;
            onRoad(found);
          }
        }
        const byRoad = Boolean(path);
        path = path || [route.origin, route.destination];
        drawn.push(
          new maps.Marker({ map, position: route.origin, label: "You" }),
          new maps.Marker({ map, position: route.destination, title: "Customer" }),
          // A straight dashed line when there is no road route, so it is not mistaken for one.
          new maps.Polyline(byRoad
            ? { map, path, strokeColor: "#f97316", strokeWeight: 5 }
            : { map, path, strokeOpacity: 0, icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 1, strokeColor: "#f97316", scale: 3 }, offset: "0", repeat: "14px" }] }),
        );
        const bounds = new maps.LatLngBounds();
        [route.origin, route.destination, ...path].forEach((p) => bounds.extend(p));
        map.fitBounds(bounds, 40);
        mapRef.current = map;
        boundsRef.current = bounds;
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      drawn.forEach((item) => item.setMap(null));
    };
  }, [route, onRoad]);

  // A map that was hidden has no size to draw into; when it comes back, redraw it to fit.
  useEffect(() => {
    if (!visible || !mapRef.current || !window.google?.maps) return;
    window.google.maps.event?.trigger?.(mapRef.current, "resize");
    if (boundsRef.current) mapRef.current.fitBounds(boundsRef.current, 40);
  }, [visible]);

  if (failed) return <P className="mt-3 text-[12.5px] text-gray-500">The map could not load.</P>;
  return <MapCanvas ref={el} className="mt-3 h-64 w-full overflow-hidden rounded-xl border border-gray-200 bg-gray-100" />;
}

/**
 * How far the customer is, by road. Before the job is theirs only the distance is shown; after
 * accepting, the map and route appear (the server decides which, not this component).
 */
export default function RouteCard({ requestId, visible = true }) {
  const [route, setRoute] = useState(null);
  const [loading, setLoading] = useState(true);
  // Road figures found in the browser, replacing the server's straight-line ones.
  const [road, setRoad] = useState(null);

  const load = useCallback(async (params) => {
    setLoading(true);
    setRoad(null);
    try {
      setRoute(await contractorApi.getRequestRoute(requestId, params));
    } catch {
      // The page works without this; keep whatever was already shown.
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    load();
  }, [load]);

  const fromHere = () => {
    if (!navigator.geolocation) return toast.error("This phone cannot share its location");
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => load({ lat: coords.latitude, lng: coords.longitude }),
      () => {
        setLoading(false);
        toast.error("Allow location access to measure from where you are");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  if (!route) {
    return loading ? <Div className="mt-4 h-16 animate-pulse rounded-xl bg-gray-100" /> : null;
  }
  if (!route.available) {
    return route.reason === "no_base_location" ? (
      <P className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-800">
        Set your location in your profile to see how far this customer is.
      </P>
    ) : null;
  }

  const km = road?.distanceKm ?? route.distanceKm;
  const minutes = road?.durationMinutes ?? route.durationMinutes;

  return (
    <Div className="mt-4 rounded-xl border border-gray-200 p-4">
      <Div className="flex items-center justify-between gap-3">
        <Div className="flex items-center gap-2.5">
          <Route className="h-5 w-5 shrink-0 text-orange-500" />
          <Div>
            <P className="text-[17px] font-bold text-gray-900">
              {distanceText(km)}
              {minutes ? <Span className="text-[13px] font-semibold text-gray-500"> · about {minutes} min</Span> : null}
            </P>
            <P className="text-[11.5px] text-gray-500">
              {route.byRoad || road ? "By road" : "Straight line (road distance not available)"} · from {route.from === "current" ? "where you are now" : "your base location"}
            </P>
          </Div>
        </Div>
        {route.destination ? (
          <Button type="button" onClick={fromHere} disabled={loading} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-orange-300 px-3 py-1.5 text-[12px] font-bold text-orange-600 disabled:opacity-50">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LocateFixed className="h-3.5 w-3.5" />} From here
          </Button>
        ) : null}
      </Div>
      {route.destination ? <RouteMap route={route} onRoad={setRoad} visible={visible} /> : null}
    </Div>
  );
}
