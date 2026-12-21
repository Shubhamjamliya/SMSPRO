// Location sharing for QR Security while its page is open (web hooks/useDutyTracker.js and
// useFamilySharing.js). Sends a position at most every `everyMs` (sooner after `everyM` metres) and
// keeps the screen awake, because the phone stops GPS when it locks. With `bufferKey`, positions
// that could not be sent are kept on the phone and go out in one batch later, so a trip has no gaps.
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { subscribeSocketConnection } from "../lib/socket";
import { store } from "../storage";
import useLatest from "./useLatest";

const MAX_BUFFER = 500;
const FLUSH_MS = 30_000;
const IDLE = { status: "idle", lastSentAt: null, accuracy: null, error: "", buffered: 0 };

const distanceM = (a, b) => {
  const toRad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(toRad(b.lat - a.lat) / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(toRad(b.lng - a.lng) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
};

export default function useLocationShare(active, send, { everyMs, everyM = Infinity, bufferKey = "" }) {
  const [state, setState] = useState(IDLE);
  const sendRef = useLatest(send);

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    let sub = null;
    let last = null;
    let sending = false;
    let buffer = [];
    const tag = `location-share-${bufferKey || "family"}`;
    const patch = (next) => !cancelled && setState((s) => ({ ...s, ...next }));

    // One request at a time; whatever arrives meanwhile goes with the next one.
    const flush = async () => {
      if (sending || !buffer.length) return;
      sending = true;
      const batch = buffer;
      buffer = [];
      try {
        const res = await sendRef.current(batch);
        patch({ status: res?.onDuty === false ? "stopped" : "live", lastSentAt: new Date(), buffered: 0 });
      } catch {
        if (bufferKey) buffer = [...batch, ...buffer].slice(-MAX_BUFFER);
        patch({ buffered: buffer.length });
      }
      sending = false;
      if (bufferKey) store.set(bufferKey, buffer);
    };

    const onPosition = (pos) => {
      if (cancelled) return;
      const point = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: Math.round(pos.coords.accuracy || 0),
        speed: pos.coords.speed,
        heading: pos.coords.heading,
        at: new Date(pos.timestamp || Date.now()).toISOString(),
      };
      setState((s) => ({ ...s, accuracy: point.accuracy, status: s.status === "stopped" ? s.status : "live", error: "" }));
      if (last && Date.now() - last.t < everyMs && distanceM(last, point) < everyM) return;
      last = { ...point, t: Date.now() };
      buffer = bufferKey ? [...buffer, point].slice(-MAX_BUFFER) : [point];
      flush();
    };

    const start = async (ask) => {
      if (bufferKey) buffer = [...((await store.get(bufferKey)) || []), ...buffer];
      patch({ ...IDLE, status: "locating", buffered: buffer.length });
      flush();
      const { status } = await (ask ? Location.requestForegroundPermissionsAsync() : Location.getForegroundPermissionsAsync());
      if (cancelled) return;
      if (status !== "granted") {
        patch({ status: "error", error: "Location permission is off. Allow location for this app in your phone settings." });
        return;
      }
      const watch = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: Math.min(everyMs, 5000), distanceInterval: 0 }, onPosition);
      if (cancelled) watch.remove();
      else sub = watch;
    };
    const failed = () => patch({ status: "error", error: "Couldn't get your location right now." });
    start(true).catch(failed);

    activateKeepAwakeAsync(tag).catch(() => {});
    const timer = bufferKey ? setInterval(flush, FLUSH_MS) : null;
    const offSocket = bufferKey ? subscribeSocketConnection((on) => on && flush()) : null;
    const appState = AppState.addEventListener("change", (next) => {
      if (next !== "active") return;
      // Back from the phone's settings, perhaps with the permission now allowed.
      if (sub) flush();
      else start(false).catch(failed);
    });

    return () => {
      cancelled = true;
      sub?.remove();
      clearInterval(timer);
      offSocket?.();
      appState.remove();
      deactivateKeepAwake(tag).catch(() => {});
    };
  }, [active, everyMs, everyM, bufferKey, sendRef]);

  return active ? state : IDLE;
}
