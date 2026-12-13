import { io } from "socket.io-client";
import { SOCKET_URL } from "../config";
import { getAccessToken } from "../api/client";

let socket = null;

export function connectSocket() {
  if (socket?.connected) return socket;
  socket = io(SOCKET_URL, {
    path: "/socket.io",
    transports: ["websocket"],
    auth: { token: getAccessToken() },
    reconnection: true,
  });
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

export const getSocket = () => socket;
