// Foreground location sharing for QR Security (web hooks/useDutyTracker.js and useFamilySharing.js):
// watch GPS while active, send a point at most every `everyMs` (or after moving `everyM`), buffer
// points that fail and flush them with the next send. Sharing runs while the app is open, as on web.
import { useEffect, useState } from "react";
import * as Location from "expo-location";
import useLatest from "./useLatest";

const distanceM = (a, b) => {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

export function useLocationShare(active, send, { everyMs = 5000, everyM = 20, maxBuffer = 500 } = {}) {
  const [state, setState] = useState({ status: "idle", lastSentAt: null, accuracy: null, error: "", buffered: 0 });
  const sendRef = useLatest(send);

  useEffect(() => {
    if (!active) {
      setState((s) => ({ ...s, status: "idle", error: "" }));
      return undefined;
    }
    let cancelled = false;
    let sub = null;
    let last = null;
    let buffer = [];

    const push = async (point) => {
      const batch = [...buffer, point].slice(-maxBuffer);
      try {
        const res = await sendRef.current(batch);
        buffer = [];
        if (!cancelled) {
          setState((s) => ({ ...s, status: res?.onDuty === false ? "stopped" : "live", lastSentAt: new Date(), buffered: 0 }));
        }
      } catch {
        buffer = batch;
        if (!cancelled) setState((s) => ({ ...s, buffered: buffer.length }));
      }
    };

    (async () => {
      setState((s) => ({ ...s, status: "locating" }));
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (status !== "granted") {
        setState((s) => ({ ...s, status: "error", error: "Location permission is off. Allow location for SMSPRO in your phone settings." }));
        return;
      }
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: Math.min(everyMs, 5000), distanceInterval: 5 },
        (pos) => {
          const point = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy || 0),
            speed: pos.coords.speed,
            heading: pos.coords.heading,
            at: new Date(pos.timestamp || Date.now()).toISOString(),
          };
          if (!cancelled) setState((s) => ({ ...s, accuracy: point.accuracy, status: s.status === "locating" ? "live" : s.status, error: "" }));
          if (last && Date.now() - last.t < everyMs && distanceM(last, point) < everyM) return;
          last = { ...point, t: Date.now() };
          push(point);
        },
      );
      if (cancelled) sub?.remove();
    })().catch(() => {
      if (!cancelled) setState((s) => ({ ...s, status: "error", error: "Couldn't get your location right now." }));
    });

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [active, everyMs, everyM, maxBuffer]);

  return state;
}
