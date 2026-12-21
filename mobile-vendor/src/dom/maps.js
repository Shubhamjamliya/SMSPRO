// Google Maps on react-native-maps. <GoogleMap> and friends mirror @react-google-maps/api;
// <MapCanvas ref> is the box a screen hands to `new google.maps.Map(ref)`.
import { createContext, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import MapView, { Callout, Marker as NativeMarker, Polygon as NativePolygon, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { withAlpha } from "./css";
import { Box } from "./elements";
import { Autocomplete as Places, clickEvent, google, point, region } from "./google";

const INDIA = { lat: 20.5937, lng: 78.9629 };
const PLAIN = { provider: PROVIDER_GOOGLE, toolbarEnabled: false, showsCompass: false, showsMyLocationButton: false, rotateEnabled: true, style: StyleSheet.absoluteFill };
const colorOf = (c, opacity = 1) => withAlpha(String(c || "#000000"), opacity);
const polygonStyle = (o = {}) => ({ fillColor: colorOf(o.fillColor, o.fillOpacity ?? 0.2), strokeColor: colorOf(o.strokeColor, o.strokeOpacity ?? 1), strokeWidth: o.strokeWeight ?? 2 });

// One native map; calls made before it is ready run afterwards.
function useMapHandle() {
  const view = useRef(null);
  const ready = useRef(false);
  const queue = useRef([]);
  const handle = useMemo(() => {
    const run = (job) => { if (ready.current && view.current) job(view.current); else queue.current.push(job); };
    return {
      animate: (camera) => run((v) => v.animateCamera(camera, { duration: 350 })),
      fit: (points, p = 40) => run((v) => v.fitToCoordinates(points, { animated: true, edgePadding: typeof p === "number" ? { top: p, right: p, bottom: p, left: p } : { top: 40, right: 40, bottom: 40, left: 40, ...p } })),
    };
  }, []);
  const onMapReady = () => {
    ready.current = true;
    for (const job of queue.current.splice(0)) job(view.current);
  };
  return { view, handle, onMapReady };
}

export function MapCanvas({ ref, className, style }) {
  const { view, handle, onMapReady } = useMapHandle();
  const [map, setMap] = useState(null);
  const [, tick] = useState(0);
  const canvas = useMemo(() => ({ ...handle, attach: setMap, touch: () => tick((n) => n + 1), innerHTML: "", offsetHeight: 300, offsetWidth: 300 }), [handle]);
  useImperativeHandle(ref, () => canvas, [canvas]);
  return (
    <Box className={`relative overflow-hidden ${className || ""}`} style={style}>
      {map ? (
        <MapView {...PLAIN} ref={view} initialCamera={{ center: region(map.center), zoom: map.zoom, heading: 0, pitch: 0 }} onMapReady={onMapReady}
          onPress={(e) => map.emit("click", clickEvent(e.nativeEvent.coordinate))}
          onRegionChangeComplete={(r) => { map.center = { lat: r.latitude, lng: r.longitude }; map.zoom = Math.log2(360 / r.longitudeDelta); map.emit("idle"); }}>
          {[...map.shapes].map((s, i) => (s.kind === "polygon" ? (
            <NativePolygon key={`p${i}`} coordinates={s.path.map(region)} {...polygonStyle(s.options)} tappable onPress={(e) => s.emit("click", clickEvent(e.nativeEvent.coordinate))} />
          ) : s.kind === "polyline" ? (
            <Polyline key={`l${i}`} coordinates={s.path.map(region)} strokeColor={s.options.strokeColor || s.options.icons?.[0]?.icon?.strokeColor} strokeWidth={s.options.strokeWeight ?? 3} lineDashPattern={s.options.icons ? [10, 10] : undefined} />
          ) : (
            <Pin key={`m${i}`} shape={s} />
          )))}
        </MapView>
      ) : null}
    </Box>
  );
}
function Pin({ shape }) {
  const { position, draggable, title, label, info } = shape.options;
  if (!position) return null;
  return (
    <NativeMarker coordinate={region(position)} draggable={Boolean(draggable)} title={info ? undefined : title || (typeof label === "string" ? label : label?.text)}
      onPress={() => shape.emit("click", {})}
      onDragEnd={(e) => { shape.options.position = { lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude }; shape.emit("dragend", clickEvent(e.nativeEvent.coordinate)); }}>
      {info ? <Callout><View style={styles.callout}><Text style={styles.calloutText}>{info}</Text></View></Callout> : null}
    </NativeMarker>
  );
}

// ---------- @react-google-maps/api ----------

export const useJsApiLoader = () => ({ isLoaded: true, loadError: undefined });

export function GoogleMap({ center, zoom, defaultCenter, defaultZoom, onClick, onLoad, onDragStart, onIdle, options = {}, mapContainerClassName, mapContainerStyle, children }) {
  const { view, handle, onMapReady } = useMapHandle();
  const start = useRef({ center: point(center || defaultCenter || INDIA), zoom: zoom ?? defaultZoom ?? 14 });
  const [map] = useState(() => { const m = new google.maps.Map(null, start.current); m.canvas = { ...handle, touch() {} }; return m; });
  const load = useRef(onLoad);
  useEffect(() => { load.current?.(map); }, [map]);
  const lat = center ? Number(point(center).lat) : null;
  const lng = center ? Number(point(center).lng) : null;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (lat !== null) map.panTo({ lat, lng });
  }, [lat, lng, map]);
  const fixed = options.gestureHandling === "none";
  return (
    <Box className={`overflow-hidden ${mapContainerClassName || ""}`} style={mapContainerStyle}>
      <MapView {...PLAIN} ref={view} customMapStyle={options.styles} mapType={options.mapTypeId === "satellite" ? "satellite" : "standard"} scrollEnabled={!fixed} zoomEnabled={!fixed}
        initialCamera={{ center: region(start.current.center), zoom: start.current.zoom, heading: 0, pitch: 0 }} onMapReady={onMapReady}
        onPress={onClick ? (e) => onClick(clickEvent(e.nativeEvent.coordinate)) : undefined} onPanDrag={onDragStart ? () => onDragStart() : undefined}
        onRegionChangeComplete={(r) => { map.center = { lat: r.latitude, lng: r.longitude }; map.zoom = Math.log2(360 / r.longitudeDelta); onIdle?.(); }}>
        {children}
      </MapView>
    </Box>
  );
}
export function Marker({ position, draggable, onDragEnd, onClick, title, label }) {
  return <NativeMarker coordinate={region(position)} draggable={Boolean(draggable)} title={title || (typeof label === "string" ? label : undefined)} onPress={onClick ? () => onClick({}) : undefined} onDragEnd={onDragEnd ? (e) => onDragEnd(clickEvent(e.nativeEvent.coordinate)) : undefined} />;
}
export const MarkerF = Marker;
export function Polygon({ path, paths, options }) {
  const points = (path || paths || []).map(region);
  return points.length ? <NativePolygon coordinates={points} {...polygonStyle(options)} /> : null;
}
export function PolylineF({ path, options = {} }) {
  return path?.length > 1 ? <Polyline coordinates={path.map(region)} strokeColor={colorOf(options.strokeColor, options.strokeOpacity ?? 1)} strokeWidth={options.strokeWeight ?? 4} zIndex={options.zIndex} /> : null;
}
/** The screens draw the route themselves and pass the markers and lines as suppressed. */
export const DirectionsRenderer = () => null;
const OverlayContext = createContext(false);
export const useInMapOverlay = () => useContext(OverlayContext);
/** HTML at a point. `anchor` and `size` describe where the artwork touches the map. */
export function OverlayView({ position, children, anchor = CENTER, heading }) {
  return <NativeMarker coordinate={region(position)} anchor={anchor} rotation={heading || 0} flat={Boolean(heading)} tracksViewChanges={false}>{children}</NativeMarker>;
}
OverlayView.OVERLAY_MOUSE_TARGET = "overlayMouseTarget";
const CENTER = { x: 0.5, y: 0.5 };

const AutocompleteContext = createContext(null);
export const useAutocompleteInput = () => useContext(AutocompleteContext);
/** Wraps an <Input>; suggestions open under it. */
export function Autocomplete({ onLoad, onPlaceChanged, children }) {
  const changed = useRef(onPlaceChanged);
  useEffect(() => { changed.current = onPlaceChanged; });
  const load = useRef(onLoad);
  const attach = useMemo(() => (input) => {
    const places = new Places(input, {});
    places.addListener("place_changed", () => changed.current?.());
    load.current?.(places);
    return () => places.release();
  }, []);
  return <AutocompleteContext.Provider value={attach}>{children}</AutocompleteContext.Provider>;
}

/** The Google Maps "embed" frames: a still map with a pin. */
export function MapPreview({ lat, lng, address }) {
  const [at, setAt] = useState(Number(lat) && Number(lng) ? { lat: Number(lat), lng: Number(lng) } : null);
  useEffect(() => {
    if (Number(lat) && Number(lng)) { setAt({ lat: Number(lat), lng: Number(lng) }); return undefined; }
    let live = true;
    if (address) new google.maps.Geocoder().geocode({ address }, (r) => { if (live && r[0]) setAt(r[0].geometry.location.toJSON()); });
    return () => { live = false; };
  }, [lat, lng, address]);
  if (!at) return <View style={styles.empty} />;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <MapView {...PLAIN} liteMode region={{ ...region(at), latitudeDelta: 0.008, longitudeDelta: 0.008 }}><NativeMarker coordinate={region(at)} /></MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { ...StyleSheet.absoluteFill, backgroundColor: "#e5e7eb" },
  callout: { maxWidth: 240, padding: 4 },
  calloutText: { fontSize: 12, color: "#111827" },
});
