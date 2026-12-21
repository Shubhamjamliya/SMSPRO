// Port of Frontend/src/modules/DeliveryV2/context/DeliveryRealtimeContext.jsx together with
// Frontend/src/modules/Food/hooks/useDeliveryNotifications.js: the delivery socket (offers,
// status updates, forced offline), the offer queue with dedupe, the looping alert ring, the
// incoming offer sheet, and live location emits.
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import * as Haptics from "expo-haptics";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { io } from "socket.io-client";
import { getAccessToken } from "../api/client";
import { getAvailableOrders, getCurrentOrder, rejectOrder } from "../api/delivery";
import NewOrderModal from "../components/feed/NewOrderModal";
import { errorMessage } from "../components/kit";
import { SOCKET_URL } from "../config";
import { enrichReturnDeliveryOrder, formatDeliveryAddressText, getDeliveryDocumentId, isReturnPickupTrip, normalizePickupPoints } from "../lib/delivery/orderRouting";
import { normalizeDriverModuleKey } from "../lib/driverModules";
import { orderManager } from "../lib/orderManager";
import { useDeliveryStore } from "../store/deliveryStore";
import { useAuth } from "./AuthContext";
import { registerForPushNotifications, subscribeNotificationTaps, subscribePushTokenRefresh } from "../lib/push";

const DriverContext = createContext(null);
const ALERT_SOUND = require("../../assets/sounds/alert.mp3");

const FOOD_OFFERABLE = ["confirmed", "preparing", "ready_for_pickup"];
const RETURN_OFFERABLE = ["return_approved", "return_pickup_assigned", "return_in_transit"];
const TAXI_OFFERABLE = ["requested", "searching"];
const PORTER_OFFERABLE = ["quoted", "searching"];

const offerKeys = (o = {}) =>
  [o?.orderMongoId, o?._id, o?.id, o?.orderId, o?.rideId, o?.tripId, o?.returnId, o?.dispatchLeg?.legId]
    .map((v) => (v == null ? "" : String(v).trim()))
    .filter(Boolean);

// Includes the dispatch attempt so taxi/porter retries can pop up again.
const dedupeKeys = (o = {}) => {
  const attempt = o?.dispatchAttempt ?? o?.attemptNumber ?? o?.dispatch?.currentAttempt;
  const base = offerKeys(o);
  return attempt == null || attempt === "" ? base : base.map((k) => `${k}::a${attempt}`);
};

const offerModule = (o = {}) =>
  isReturnPickupTrip(o) ? "quick-commerce" : normalizeDriverModuleKey(o?.module || o?.sourceType || o?.orderType || o?.serviceType || "food");

const isTaxiOrPorter = (o = {}) => {
  const m = String(o?.module || o?.jobType || "").toLowerCase();
  return ["taxi", "ride", "porter", "parcel"].includes(m) || Boolean(o?.rideId) || Boolean(o?.tripId);
};

// useDeliveryNotifications.isActionableDeliveryOffer
function isActionable(o = {}) {
  const dispatch = String(o?.dispatch?.status || o?.dispatchStatus || "").trim().toLowerCase();
  const status = String(o?.orderStatus || o?.status || "").trim().toLowerCase();
  if (isTaxiOrPorter(o)) {
    if (["accepted", "completed", "cancelled"].includes(dispatch)) return false;
    if (status && /cancel|claimed|accepted|arriving|arrived|in_progress|completed|awaiting_payment/.test(status)) return false;
    return offerKeys(o).length > 0;
  }
  if (isReturnPickupTrip(o)) {
    if (dispatch === "accepted" || dispatch === "completed") return false;
    return Boolean(o?.returnId || o?.orderMongoId || o?.orderId);
  }
  if (status && !FOOD_OFFERABLE.includes(status) && !RETURN_OFFERABLE.includes(status)) return false;
  if (dispatch && !["unassigned", "assigned"].includes(dispatch)) return false;
  return offerKeys(o).length > 0;
}

function stillOfferable(update = {}) {
  const status = String(update.orderStatus || update.status || "").toLowerCase();
  if (!status) return true;
  if (isReturnPickupTrip(update)) return RETURN_OFFERABLE.includes(status);
  const m = offerModule(update);
  if (m === "taxi" || update.rideId) return TAXI_OFFERABLE.includes(status);
  if (m === "porter" || m === "parcel" || update.tripId) return PORTER_OFFERABLE.includes(status);
  return FOOD_OFFERABLE.includes(status);
}

function driverCanReceive(order) {
  const store = useDeliveryStore.getState();
  const available = store.getAvailableModules?.() || [];
  if (!available.length) return true;
  const m = offerModule(order);
  if (!available.includes(m)) return false;
  const active = store.activeModule ? normalizeDriverModuleKey(store.activeModule) : null;
  return !active || active === m;
}

const normalizeOffer = (order) =>
  order
    ? enrichReturnDeliveryOrder({
        ...order,
        pickupPoints: normalizePickupPoints(order),
        customerLocation: order.customerLocation || order.deliveryAddress?.location || null,
        customerAddress: formatDeliveryAddressText(order.deliveryAddress, order.customerAddress || order.customer_address || ""),
      })
    : null;

// /orders/available returns buildPaginatedResult's { data: [...], meta }; reading only docs/items
// here made every reload empty, so offers missed by the socket (app closed) never popped up.
const listOf = (payload) => {
  if (Array.isArray(payload)) return payload;
  for (const key of ["data", "docs", "items", "orders"]) {
    if (Array.isArray(payload?.[key])) return payload[key];
  }
  return [];
};

const rideToOffer = (ride) => ({
  ...ride,
  module: "taxi",
  jobType: "ride",
  id: ride?.rideId || ride?.id,
  rideId: ride?.rideId || ride?.id,
  orderId: ride?.rideNumber || ride?.rideId || ride?.orderId,
  orderMongoId: ride?.rideId || ride?.orderMongoId,
  total: ride?.fareEstimateTotal || ride?.fare?.total,
  deliveryAddress: ride?.drop,
});

const offerableFromList = (o) => {
  const dispatch = String(o?.dispatch?.status || "").toLowerCase();
  const status = String(o?.orderStatus || o?.status || "").toLowerCase();
  return ["unassigned", "assigned"].includes(dispatch) && [...FOOD_OFFERABLE, "return_approved", "return_pickup_assigned"].includes(status);
};

/** Looping offer alert (web alert.mp3 loop + native ring). */
function useAlertRing() {
  const player = useRef(null);
  const ringing = useRef(false);
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "duckOthers" }).catch(() => {});
    return () => {
      player.current?.remove?.();
      player.current = null;
    };
  }, []);
  // Idempotent: calling start while already ringing must not restart the clip from 0.
  const start = useCallback(() => {
    if (ringing.current) return;
    ringing.current = true;
    try {
      if (!player.current) {
        player.current = createAudioPlayer(ALERT_SOUND);
        player.current.loop = true;
        player.current.volume = 1;
      } else {
        player.current.seekTo(0).catch(() => {});
      }
      player.current.play();
    } catch (err) {
      console.warn("[ring] alert sound failed:", err?.message || err);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  }, []);
  const stop = useCallback(() => {
    if (!ringing.current) return;
    ringing.current = false;
    try {
      player.current?.pause();
    } catch {
      // ignore
    }
  }, []);
  // Stable identity: effects depending on the ring must not re-run every render.
  return useMemo(() => ({ start, stop }), [start, stop]);
}

export function DriverProvider({ children }) {
  const { user } = useAuth();
  const partnerId = String(user?._id || user?.id || "") || null;
  const activeOrder = useDeliveryStore((s) => s.activeOrder);
  const activeModule = useDeliveryStore((s) => s.activeModule);
  const activeVehicleId = useDeliveryStore((s) => s.activeVehicleId);

  const [queue, setQueue] = useState([]);
  const [isMinimized, setIsMinimized] = useState(false);
  const [offersLoading, setOffersLoading] = useState(true);
  const [offersError, setOffersError] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [orderStatusUpdate, setOrderStatusUpdate] = useState(null);
  const [forcedOfflineEvent, setForcedOfflineEvent] = useState(null);
  const [inboxTick, setInboxTick] = useState(0);
  const socketRef = useRef(null);
  const seen = useRef(new Set());
  const queueRef = useRef([]);
  const ring = useAlertRing();

  const commit = useCallback((updater) => {
    setQueue((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      queueRef.current = next;
      return next;
    });
  }, []);

  const enqueueOffer = useCallback((raw) => {
    const order = normalizeOffer(raw);
    if (!order || !driverCanReceive(order)) return;
    const keys = offerKeys(order);
    const dKeys = dedupeKeys(order);
    if (!keys.length) return;
    for (const s of [...seen.current]) {
      if (keys.some((id) => s === id || String(s).startsWith(`${id}::a`)) && !dKeys.includes(s)) seen.current.delete(s);
    }
    if (dKeys.some((k) => seen.current.has(k))) return;
    dKeys.forEach((k) => seen.current.add(k));
    commit((prev) => [...prev.filter((o) => !offerKeys(o).some((k) => keys.includes(k))), order]);
    setIsMinimized(false);
  }, [commit]);

  const refreshOffers = useCallback(async () => {
    setOffersLoading(true);
    setOffersError(null);
    try {
      listOf(await getAvailableOrders({ limit: 20, page: 1 })).filter(offerableFromList).forEach(enqueueOffer);
    } catch (err) {
      setOffersError(errorMessage(err, "Failed to load nearby requests"));
    } finally {
      setOffersLoading(false);
    }
  }, [enqueueOffer]);

  // Reconcile after (re)connect or returning to the app (web recoverDeliveryState).
  const recover = useCallback(async () => {
    try {
      const current = await getCurrentOrder().catch(() => null);
      if (current && (current._id || current.orderId || current.activeOrder)) {
        setOrderStatusUpdate({ ...(current.activeOrder || current), recoverySource: "delivery_reconnect" });
        return;
      }
      if (useDeliveryStore.getState().activeOrder) return;
      // Same filter as refreshOffers: a fresh offer is usually still "confirmed", which the old
      // preparing/ready-only check skipped, so offers missed while backgrounded never popped up.
      listOf(await getAvailableOrders({ limit: 20, page: 1 })).filter(offerableFromList).forEach(enqueueOffer);
    } catch {
      // Best effort.
    }
  }, [enqueueOffer]);

  // Socket connection (server on the API origin, default namespace, rooms per partner).
  useEffect(() => {
    if (!partnerId) return undefined;
    const token = getAccessToken() || "";
    const socket = io(SOCKET_URL, {
      path: "/socket.io/",
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      auth: { token },
      query: { ...(token ? { token } : {}), ...(activeVehicleId ? { activeVehicleId } : {}) },
    });
    socketRef.current = socket;

    const join = () => {
      socket.emit("join-delivery", partnerId);
      socket.emit("resync");
      recover();
    };
    const onOffer = (data) => {
      if (!isActionable(data)) return;
      enqueueOffer(data);
    };
    const dropIfMatches = (data) => {
      const keys = offerKeys(data || {});
      if (!keys.length) return;
      commit((prev) => prev.filter((o) => !offerKeys(o).some((k) => keys.includes(k))));
    };

    socket.on("connect", () => {
      setIsConnected(true);
      join();
    });
    socket.on("disconnect", (reason) => {
      setIsConnected(false);
      if (reason === "io server disconnect") socket.connect();
    });
    socket.on("connect_error", () => setIsConnected(false));
    socket.on("new_order", onOffer);
    socket.on("new_order_available", onOffer);
    socket.on("new_ride_available", (ride) => onOffer(rideToOffer(ride)));
    socket.on("new_parcel_available", (trip) =>
      onOffer({
        ...trip,
        module: "porter",
        jobType: "parcel",
        id: trip?.tripId || trip?.id,
        orderId: trip?.tripNumber || trip?.tripId,
        orderMongoId: trip?.tripId,
        tripId: trip?.tripId,
        total: trip?.fareEstimateTotal || trip?.fare?.total,
        deliveryAddress: trip?.drop,
      }),
    );
    socket.on("order_status_update", (d) => setOrderStatusUpdate(d || null));
    socket.on("preparation_time_update", (d) => setOrderStatusUpdate(d || null));
    socket.on("order_cancelled", (d) => {
      dropIfMatches(d);
      setOrderStatusUpdate({ ...(d || {}), status: "cancelled" });
    });
    socket.on("ride_cancelled", (d) => {
      dropIfMatches({ ...d, rideId: d?.rideId, orderMongoId: d?.rideId || d?.orderMongoId });
      setOrderStatusUpdate({ ...(d || {}), status: "cancelled" });
    });
    socket.on("order_deleted", (d) => setOrderStatusUpdate({ ...(d || {}), status: "deleted" }));
    socket.on("order_reassigned_elsewhere", dropIfMatches);
    socket.on("order_claimed", dropIfMatches);
    socket.on("ride_claimed", (d) => dropIfMatches({ ...d, rideId: d?.rideId, orderMongoId: d?.rideId || d?.orderMongoId }));
    socket.on("forced_offline", (d) => setForcedOfflineEvent(d || { reason: "UNKNOWN" }));
    socket.on("admin_notification", () => setInboxTick((t) => t + 1));

    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") return;
      if (!socket.connected) socket.connect();
      recover();
    });

    return () => {
      sub.remove();
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      setIsConnected(false);
    };
  }, [partnerId, activeVehicleId, enqueueOffer, recover, commit]);

  // Tapped offer push: the socket event was likely missed while backgrounded/closed, so restore
  // the popup from the push data (taxi) or the available-orders list (food / returns).
  const openOfferFromPush = useCallback((data = {}) => {
    const type = String(data.type || data.event_type || "").toLowerCase();
    if (String(data.ring) !== "true" && !/new_order|new_ride|new_parcel/.test(type)) return;
    const expiresAt = Date.parse(data.expires_at || "");
    if (Number.isFinite(expiresAt) && expiresAt <= Date.now()) return;
    setIsMinimized(false);
    if (data.offer) {
      try {
        const raw = JSON.parse(data.offer);
        const offer = data.module === "taxi" || raw?.rideId ? rideToOffer(raw) : raw;
        if (isActionable(offer)) enqueueOffer(offer);
      } catch {
        // Bad payload; fall through to the list reload.
      }
    }
    recover();
  }, [enqueueOffer, recover]);

  // FCM token for offers while the app is closed.
  useEffect(() => {
    registerForPushNotifications();
    const offRefresh = subscribePushTokenRefresh();
    const offTaps = subscribeNotificationTaps(openOfferFromPush);
    return () => {
      offRefresh();
      offTaps();
    };
  }, [openOfferFromPush]);

  // Module switch: drop offers for other modules and reload.
  useEffect(() => {
    commit((prev) => prev.filter(driverCanReceive));
    refreshOffers();
  }, [activeModule, refreshOffers, commit]);

  // Accepted trip: remove it from the queue.
  useEffect(() => {
    if (!activeOrder) return;
    const keys = offerKeys(activeOrder);
    commit((prev) => prev.filter((o) => !offerKeys(o).some((k) => keys.includes(k))));
  }, [activeOrder, commit]);

  // Status updates close offers that are no longer actionable, or refresh them.
  useEffect(() => {
    const update = orderStatusUpdate;
    if (!update || update.recoverySource) return;
    const keys = offerKeys(update);
    if (!keys.length) return;
    if (!stillOfferable(update)) {
      commit((prev) => prev.filter((o) => !offerKeys(o).some((k) => keys.includes(k))));
    } else {
      commit((prev) =>
        prev.map((o) =>
          offerKeys(o).some((k) => keys.includes(k))
            ? { ...o, ...update, status: update.orderStatus || update.status || o.status, orderStatus: update.orderStatus || update.status || o.orderStatus }
            : o,
        ),
      );
    }
  }, [orderStatusUpdate, commit]);

  const incomingOrder = activeOrder ? null : queue[0] || null;
  const incomingKey = incomingOrder ? dedupeKeys(incomingOrder).join("|") : "";

  // Ring while an offer is waiting.
  useEffect(() => {
    if (incomingKey) ring.start();
    else ring.stop();
    return undefined;
  }, [incomingKey, ring]);

  const clearIncoming = useCallback((orderLike) => {
    const target = orderLike || queueRef.current[0];
    const keys = offerKeys(target || {});
    [...keys, ...dedupeKeys(target || {})].forEach((k) => seen.current.delete(k));
    for (const id of keys) for (const s of [...seen.current]) if (s === id || String(s).startsWith(`${id}::a`)) seen.current.delete(s);
    commit((prev) => (orderLike ? prev.filter((o) => !offerKeys(o).some((k) => keys.includes(k))) : prev.slice(1)));
  }, [commit]);

  const acceptIncoming = useCallback(async (order) => {
    const target = order || queueRef.current[0];
    if (!target) return false;
    ring.stop();
    try {
      await orderManager.acceptOrder(target);
      clearIncoming(target);
      setIsMinimized(false);
      return true;
    } catch {
      return false;
    }
  }, [clearIncoming, ring]);

  const rejectIncoming = useCallback(async (order) => {
    const target = order || queueRef.current[0];
    if (!target) return false;
    const id = getDeliveryDocumentId(target);
    if (id && !isTaxiOrPorter(target)) {
      await rejectOrder(id, {
        ...(target?.dispatchLeg?.legId ? { legId: target.dispatchLeg.legId } : {}),
        ...(String(target?.documentType || "").includes("return") ? { documentType: "seller_return" } : {}),
      }).catch(() => {});
    }
    clearIncoming(target);
    setIsMinimized(false);
    return true;
  }, [clearIncoming]);

  const emitLocation = useCallback((payload) => {
    const s = socketRef.current;
    if (s?.connected) {
      s.emit("update-location", payload);
      return true;
    }
    return false;
  }, []);

  const getSocket = useCallback(() => socketRef.current, []);

  const value = useMemo(
    () => ({
      isConnected,
      incomingOrder,
      offerQueue: queue,
      offersLoading,
      offersError,
      refreshOffers,
      isMinimized,
      setIsMinimized,
      acceptIncoming,
      rejectIncoming,
      clearIncoming,
      enqueueOffer,
      emitLocation,
      getSocket,
      orderStatusUpdate,
      clearOrderStatusUpdate: () => setOrderStatusUpdate(null),
      forcedOfflineEvent,
      clearForcedOfflineEvent: () => setForcedOfflineEvent(null),
      inboxTick,
    }),
    [isConnected, incomingOrder, queue, offersLoading, offersError, refreshOffers, isMinimized, acceptIncoming, rejectIncoming, clearIncoming, enqueueOffer, emitLocation, getSocket, orderStatusUpdate, forcedOfflineEvent, inboxTick],
  );

  return (
    <DriverContext.Provider value={value}>
      {children}
      {!isMinimized && incomingOrder ? (
        <NewOrderModal
          key={incomingKey || "incoming"}
          order={incomingOrder}
          onAccept={(o) => acceptIncoming(o)}
          onReject={() => rejectIncoming(incomingOrder)}
          onMinimize={() => setIsMinimized(true)}
        />
      ) : null}
    </DriverContext.Provider>
  );
}

export const useDriver = () => {
  const ctx = useContext(DriverContext);
  if (!ctx) throw new Error("useDriver must be used inside DriverProvider");
  return ctx;
};

/** Online flag for screens that only need it (persisted in the delivery store). */
export function useDriverState() {
  const isOnline = useDeliveryStore((s) => s.isOnline);
  return { isOnline };
}

