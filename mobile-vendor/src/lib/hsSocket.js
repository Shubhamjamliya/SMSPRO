// Home-service socket (web homeService/context/SocketContext.jsx): the /home-service namespace,
// authenticated with the provider's token, joined to the provider's own room. New job requests
// arrive as `new_booking_request`; `booking_taken` / `booking_cancelled` withdraw one.
import { useEffect } from "react";
import { io } from "socket.io-client";
import { SOCKET_URL } from "../config";
import { getAccessToken } from "../api/client";

let socket = null;
let joinedId = null;

function connect(providerId) {
  if (socket && joinedId === providerId) return socket;
  socket?.disconnect();
  joinedId = providerId;
  socket = io(`${SOCKET_URL}/home-service`, {
    path: "/socket.io/",
    transports: ["websocket"],
    auth: { token: getAccessToken() },
    reconnection: true,
  });
  socket.on("connect", () => socket.emit("join_vendor_room", providerId));
  return socket;
}

export function disconnectHsSocket() {
  socket?.disconnect();
  socket = null;
  joinedId = null;
}

/** Subscribe to provider socket events while mounted; `handlers` is {event: fn}. */
export function useHsSocket(providerId, handlers) {
  useEffect(() => {
    if (!providerId) return undefined;
    const s = connect(providerId);
    const entries = Object.entries(handlers || {});
    entries.forEach(([event, fn]) => s.on(event, fn));
    return () => entries.forEach(([event, fn]) => s.off(event, fn));
  }, [providerId, handlers]);
}
