import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Hand, Loader2, MapPin, Shapes, Trash2, Undo2, X, LocateFixed } from "lucide-react";
import { getGoogleMapsApiKey } from "@food/utils/googleMapsApiKey";
import { loadGoogleMaps } from "@core/services/googleMapsLoader";

/**
 * Draw a service zone on the map.
 *
 * Controlled: `value` is a GeoJSON Polygon (or null) and `onChange` gets the same
 * shape back. GeoJSON order is [lng, lat] while Google works in {lat, lng}, and
 * getting that backwards puts Indore in the Indian Ocean — the two converters below
 * are the only places the swap happens, deliberately.
 *
 * The drawing is hand-rolled on plain click listeners rather than Google's
 * DrawingManager, which was REMOVED from the Maps JavaScript API in v3.65. Clicks
 * collect vertices, "Finish" closes the ring, and the result becomes an editable
 * google.maps.Polygon like any other.
 *
 * `center`/`radiusKm` are drawn as a circle overlay when the radius option is on, so
 * the admin can see the area a radius actually covers next to the drawn shape.
 */

const DEFAULT_CENTER = { lat: 22.7196, lng: 75.8577 }; // Indore
const SHAPE_STYLE = {
  fillColor: "#FF6A00",
  fillOpacity: 0.18,
  strokeColor: "#FF6A00",
  strokeWeight: 2,
};

const toLatLngPath = (polygon) => {
  const ring = polygon?.coordinates?.[0];
  if (!Array.isArray(ring)) return [];
  // Drop the repeated closing point — Google closes the shape itself.
  const points = ring.slice(0, -1).length >= 3 ? ring.slice(0, -1) : ring;
  return points.map(([lng, lat]) => ({ lat: Number(lat), lng: Number(lng) }));
};

/** Accepts Google LatLng objects (from a live polygon) or plain {lat,lng} drafts. */
const toGeoJson = (path) => {
  if (!path || path.length < 3) return null;
  const ring = path.map((p) => [
    Number(typeof p.lng === "function" ? p.lng() : p.lng),
    Number(typeof p.lat === "function" ? p.lat() : p.lat),
  ]);
  ring.push([...ring[0]]);
  return { type: "Polygon", coordinates: [ring] };
};

export default function ZoneMapEditor({
  value,
  onChange,
  center,
  radiusKm,
  radiusEnabled,
  onCenterChange,
  disabled = false,
}) {
  const mapNodeRef = useRef(null);
  const mapRef = useRef(null);
  const polygonRef = useRef(null);
  const circleRef = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onCenterChangeRef = useRef(onCenterChange);
  onCenterChangeRef.current = onCenterChange;

  // The map's click listener is registered once, so it would close over the first
  // render's state forever. Everything it touches is read through a ref.
  const modeRef = useRef("pan");
  const draftPointsRef = useRef([]);
  const draftLineRef = useRef(null);
  const draftFillRef = useRef(null);

  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [mode, setMode] = useState("pan");
  const [message, setMessage] = useState("");
  const [draftCount, setDraftCount] = useState(0);

  /** Push the live polygon back up; bound to every vertex edit, not just the draw. */
  const emit = useCallback(() => {
    const poly = polygonRef.current;
    if (!poly) return onChangeRef.current?.(null);
    onChangeRef.current?.(toGeoJson(poly.getPath().getArray()));
  }, []);

  const attachPolygon = useCallback((google, poly) => {
    polygonRef.current?.setMap(null);
    polygonRef.current = poly;
    poly.setEditable(true);
    const path = poly.getPath();
    // Every one of these fires on a different kind of edit; miss one and the saved
    // shape silently stops matching what is on screen.
    ["set_at", "insert_at", "remove_at"].forEach((event) =>
      google.maps.event.addListener(path, event, emit));
    emit();
  }, [emit]);

  // ---- the in-progress outline
  const clearDraft = useCallback(() => {
    draftPointsRef.current = [];
    draftLineRef.current?.setMap(null);
    draftLineRef.current = null;
    draftFillRef.current?.setMap(null);
    draftFillRef.current = null;
    setDraftCount(0);
  }, []);

  /** Redraw the dashed guide line, plus a translucent fill once a shape exists. */
  const paintDraft = useCallback(() => {
    const google = window.google;
    const map = mapRef.current;
    if (!google?.maps || !map) return;
    const points = draftPointsRef.current;

    if (!draftLineRef.current) {
      draftLineRef.current = new google.maps.Polyline({
        map,
        path: points,
        strokeColor: "#FF6A00",
        strokeWeight: 2,
        strokeOpacity: 0.9,
        clickable: false,
      });
    } else {
      draftLineRef.current.setPath(points);
    }

    if (points.length >= 3) {
      if (!draftFillRef.current) {
        draftFillRef.current = new google.maps.Polygon({
          map,
          paths: points,
          ...SHAPE_STYLE,
          strokeOpacity: 0,
          clickable: false,
        });
      } else {
        draftFillRef.current.setPaths(points);
      }
    }
    setDraftCount(points.length);
  }, []);

  // ---- load the map once
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const apiKey = await getGoogleMapsApiKey();
        if (apiKey) await loadGoogleMaps(apiKey);
        if (!window.google?.maps) throw new Error("Google Maps did not load");
        if (cancelled) return;

        const google = window.google;
        const start = value ? toLatLngPath(value)[0] : null;
        const map = new google.maps.Map(mapNodeRef.current, {
          center: start || (center?.lat != null ? center : DEFAULT_CENTER),
          zoom: start ? 12 : 11,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });
        mapRef.current = map;

        if (value) {
          attachPolygon(google, new google.maps.Polygon({
            paths: toLatLngPath(value),
            map,
            ...SHAPE_STYLE,
          }));
          const bounds = new google.maps.LatLngBounds();
          toLatLngPath(value).forEach((p) => bounds.extend(p));
          map.fitBounds(bounds);
        }

        map.addListener("click", (e) => {
          const point = { lat: e.latLng.lat(), lng: e.latLng.lng() };
          if (modeRef.current === "draw") {
            draftPointsRef.current = [...draftPointsRef.current, point];
            paintDraft();
            return;
          }
          onCenterChangeRef.current?.(point);
        });

        setStatus("ready");
      } catch (error) {
        if (!cancelled) {
          setStatus("error");
          setMessage(error?.message || "Could not load the map");
        }
      }
    })();

    return () => {
      cancelled = true;
      polygonRef.current?.setMap(null);
      circleRef.current?.setMap(null);
      draftLineRef.current?.setMap(null);
      draftFillRef.current?.setMap(null);
    };
    // Deliberately once: re-running would tear down a shape the admin is editing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- keep the radius circle in step with the form
  useEffect(() => {
    const google = window.google;
    if (!google?.maps || !mapRef.current) return;
    circleRef.current?.setMap(null);
    circleRef.current = null;
    if (!radiusEnabled || !(Number(radiusKm) > 0) || center?.lat == null || center?.lng == null) return;
    circleRef.current = new google.maps.Circle({
      map: mapRef.current,
      center: { lat: Number(center.lat), lng: Number(center.lng) },
      radius: Number(radiusKm) * 1000,
      fillColor: "#2563eb",
      fillOpacity: 0.1,
      strokeColor: "#2563eb",
      strokeWeight: 1.5,
    });
  }, [radiusEnabled, radiusKm, center?.lat, center?.lng]);

  const startDrawing = () => {
    clearDraft();
    modeRef.current = "draw";
    setMode("draw");
    setMessage("");
    // Two corners placed quickly read as a double-click; zooming mid-outline would
    // throw the admin off. Normal zoom comes back as soon as drawing ends.
    mapRef.current?.setOptions({ disableDoubleClickZoom: true });
  };

  const stopDrawing = () => {
    clearDraft();
    modeRef.current = "pan";
    setMode("pan");
    mapRef.current?.setOptions({ disableDoubleClickZoom: false });
  };

  const undoPoint = () => {
    draftPointsRef.current = draftPointsRef.current.slice(0, -1);
    if (!draftPointsRef.current.length) {
      draftLineRef.current?.setMap(null);
      draftLineRef.current = null;
    }
    if (draftPointsRef.current.length < 3) {
      draftFillRef.current?.setMap(null);
      draftFillRef.current = null;
    }
    paintDraft();
  };

  const finishDrawing = () => {
    const google = window.google;
    const points = draftPointsRef.current;
    if (!google?.maps || points.length < 3) return;
    const poly = new google.maps.Polygon({
      paths: points,
      map: mapRef.current,
      ...SHAPE_STYLE,
    });
    clearDraft();
    modeRef.current = "pan";
    setMode("pan");
    mapRef.current?.setOptions({ disableDoubleClickZoom: false });
    attachPolygon(google, poly);
  };

  const clearShape = () => {
    polygonRef.current?.setMap(null);
    polygonRef.current = null;
    onChangeRef.current?.(null);
  };

  const hasShape = Boolean(value?.coordinates?.length);
  const drawing = mode === "draw";
  const buttonBase =
    "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50";
  const idleButton = "border-gray-200 text-gray-600 hover:bg-gray-50";

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {drawing ? (
          <>
            <button
              type="button"
              disabled={disabled || draftCount < 3}
              onClick={finishDrawing}
              className={`${buttonBase} border-emerald-500 bg-emerald-50 text-emerald-700 hover:bg-emerald-100`}
            >
              <Check className="h-3.5 w-3.5" /> Finish outline
            </button>
            <button
              type="button"
              disabled={disabled || !draftCount}
              onClick={undoPoint}
              className={`${buttonBase} ${idleButton}`}
            >
              <Undo2 className="h-3.5 w-3.5" /> Undo point
            </button>
            <button type="button" disabled={disabled} onClick={stopDrawing} className={`${buttonBase} ${idleButton}`}>
              <X className="h-3.5 w-3.5" /> Cancel
            </button>
            <span className="ml-auto text-xs font-medium text-[#FF6A00]">
              {draftCount < 3
                ? `Click the map to add corners — ${3 - draftCount} more needed`
                : `${draftCount} corners. Click to add more, then Finish.`}
            </span>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled
              className={`${buttonBase} border-[#FF6A00] bg-[#FFF3EB] text-[#FF6A00]`}
            >
              <Hand className="h-3.5 w-3.5" /> Move
            </button>
            <button
              type="button"
              disabled={disabled || status !== "ready"}
              onClick={startDrawing}
              className={`${buttonBase} ${idleButton}`}
            >
              <Shapes className="h-3.5 w-3.5" /> {hasShape ? "Redraw outline" : "Draw outline"}
            </button>
            {hasShape ? (
              <button
                type="button"
                disabled={disabled}
                onClick={clearShape}
                className={`${buttonBase} border-gray-200 text-gray-600 hover:bg-rose-50 hover:text-rose-600`}
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear outline
              </button>
            ) : null}
            <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-gray-500">
              <LocateFixed className="h-3.5 w-3.5" /> Click the map to set the centre point
            </span>
          </>
        )}
      </div>

      <div className="relative overflow-hidden rounded-xl border border-gray-200">
        <div ref={mapNodeRef} className="h-[380px] w-full bg-gray-100" />
        {status !== "ready" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gray-50/90 text-sm text-gray-500">
            {status === "loading" ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" /> Loading the map…
              </>
            ) : (
              <>
                <MapPin className="h-5 w-5 text-rose-500" />
                <span className="px-6 text-center text-xs">{message}</span>
                <span className="px-6 text-center text-[11px] text-gray-400">
                  You can still save this zone using a centre point and radius below.
                </span>
              </>
            )}
          </div>
        ) : null}
      </div>

      <p className="mt-1.5 text-xs text-gray-500">
        {drawing
          ? "Drawing: each click drops a corner. The shape closes itself when you press Finish."
          : hasShape
            ? `${value.coordinates[0].length - 1} points. Drag a point to adjust the outline.`
            : "No outline drawn. Either draw one, or switch on the radius below and set a centre."}
      </p>
    </div>
  );
}
