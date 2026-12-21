// @native
import { env } from "@/dom/env";
import { decodeToken } from "@/core/utils/token";
import { io } from "socket.io-client";

// One Socket.IO connection for the signed-in seller. The web opens a new one whenever it finds the
// old one offline; a phone goes offline each time the app is in the background, so here the same
// socket reconnects, with the newest access token, and joins its order rooms again.
let socket = null;
let owner = null;
let readToken = () => null;
const rooms = new Set();

function socketBaseUrl() {
  const url = env.VITE_SOCKET_URL;
  if (url) return url.replace(/\/$/, "");
  return String(env.VITE_API_BASE_URL || "").replace(/\/api(?:\/v\d+)?\/?$/, "");
}

const ownerOf = (token) => {
  const claims = decodeToken(token) || {};
  return `${claims.role || ""}:${claims.userId || claims.id || claims._id || claims.sub || token}`;
};

const join = (orderId) => {
  socket.emit("join_order", orderId);
  socket.emit("join-tracking", orderId);
};

export function getOrderSocket(getToken) {
  const read = typeof getToken === "function" ? getToken : () => getToken;
  const token = read();
  if (!token) return null;
  if (socket && owner !== ownerOf(token)) disconnectOrderSocket();
  readToken = read;

  if (!socket) {
    owner = ownerOf(token);
    socket = io(socketBaseUrl(), {
      auth: (done) => done({ token: readToken() }),
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 1000,
      forceNew: true,
    });
    const mine = socket;
    mine.on("connect", () => rooms.forEach(join));
    // Refused (an expired token, say): socket.io does not retry by itself; the token may be new by then.
    mine.on("connect_error", () => { if (!mine.active) setTimeout(() => { if (socket === mine && !mine.active) mine.connect(); }, 10000); });
  } else if (!socket.active) {
    socket.connect();
  }
  return socket;
}

export function disconnectOrderSocket() {
  socket?.disconnect();
  socket = null;
  owner = null;
  rooms.clear();
}

export function joinOrderRoom(orderId, getToken) {
  const s = getOrderSocket(getToken);
  if (!s || !orderId || rooms.has(orderId)) return;
  rooms.add(orderId);
  if (s.connected) join(orderId);
}

const listen = (events) => (getToken, handler) => {
  const s = getOrderSocket(getToken);
  if (!s || typeof handler !== "function") return () => {};
  events.forEach((name) => s.on(name, handler));
  return () => events.forEach((name) => s.off(name, handler));
};

export const onOrderStatusUpdate = listen(["order:status:update", "order_status_update"]);
export const onSellerOrderNew = listen(["order:new"]);
export const onOrderCancelled = listen(["order_cancelled", "order:cancelled"]);
