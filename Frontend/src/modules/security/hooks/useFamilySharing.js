import { useEffect, useRef } from "react";
import { securityApi } from "../services/api";

const SEND_EVERY_MS = 10_000;

/**
 * Family member side: while `active` (the member accepted and sharing is on)
 * and this page is open, report the phone's position to the server, which
 * relays it only to the family heads linked to this account.
 *
 * A browser page can't read GPS once it is closed or the screen is locked, so
 * the head sees "last seen" until the member opens the app again.
 */
export function useFamilySharing(active) {
  const lastSent = useRef(0);
  const wakeLock = useRef(null);

  useEffect(() => {
    if (!active || !("geolocation" in navigator)) return undefined;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastSent.current < SEND_EVERY_MS) return;
        lastSent.current = now;
        securityApi
          .sendFamilyLocation([
            {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracy: Math.round(pos.coords.accuracy),
              speed: pos.coords.speed,
              heading: pos.coords.heading,
              at: new Date(pos.timestamp || now).toISOString(),
            },
          ])
          .catch(() => {
            /* offline - the next fix will try again */
          });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
    );

    const requestWake = async () => {
      try {
        if ("wakeLock" in navigator && document.visibilityState === "visible") {
          wakeLock.current = await navigator.wakeLock.request("screen");
        }
      } catch {
        /* not supported or denied */
      }
    };
    requestWake();
    const onVisible = () => document.visibilityState === "visible" && requestWake();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      document.removeEventListener("visibilitychange", onVisible);
      wakeLock.current?.release?.().catch(() => {});
      wakeLock.current = null;
    };
  }, [active]);
}
