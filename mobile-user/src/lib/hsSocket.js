// Home Services live tracking over the backend's `/home-service` Socket.IO namespace (web
// BookingTrack: emit `join_tracking` with the booking id, listen for `live_location_update` and
// `booking_updated`). One short-lived connection per tracked booking; screens also poll, so a
// failed connection only loses smoothness, not data.
import { io } from "socket.io-client";
import { getAccessToken } from "../api/client";
import { SOCKET_URL } from "../config";

const connect = () =>
  io(`${SOCKET_URL}/home-service`, {
    path: "/socket.io",
    transports: ["websocket"],
    reconnection: true,
    auth: (cb) => cb({ token: getAccessToken() || "" }),
  });

/** Every event in `handlers` ({ event: fn }) for the signed-in customer; returns the stop function. */
export function listen(handlers) {
  if (!getAccessToken()) return () => {};
  const sock = connect();
  Object.entries(handlers).forEach(([event, fn]) => sock.on(event, fn));
  return () => {
    sock.removeAllListeners();
    sock.disconnect();
  };
}

export function trackBooking(bookingId, { onLocation, onUpdate } = {}) {
  if (!bookingId || !getAccessToken()) return () => {};
  const sock = connect();
  sock.on("connect", () => sock.emit("join_tracking", String(bookingId)));
  sock.on("live_location_update", (data) => {
    const lat = parseFloat(data?.lat);
    const lng = parseFloat(data?.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) onLocation?.({ lat, lng, heading: data?.heading });
  });
  sock.on("booking_updated", () => onUpdate?.());
  return () => {
    sock.removeAllListeners();
    sock.disconnect();
  };
}
