// Data side of the tracking page (web pages/user/orders/OrderTracking.jsx): loading, live updates,
// payment retry, cancelling, rider instructions and rating. Food and grocery orders share it.
import * as Haptics from "expo-haptics";
import { useFocusEffect, useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { cancelOrder, getOrderDetails, getOrders, getRestaurantById, retryPayment, submitOrderRatings, updateOrderInstructions } from "../../api";
import quick from "../../api/quick";
import {
  extractOrder, extractOrderList, getRestaurantCoordsFromOrder, isAwaitingPayment, mapOrderToTrackingUiStatus,
  normalizeLookupId, normalizeQuickOrder, patchOrderFromSocketPayload, transformOrderForTracking,
} from "../../components/orders/orderUtils";
import { toast } from "../../components/ui";
import { useOrders } from "../../context/OrdersContext";
import { useNotificationEvent, useUserNotifications } from "../../context/UserNotificationContext";
import useLatest from "../../hooks/useLatest";
import { payForOrder } from "../../lib/razorpay";

const OFFLINE_POLL_MS = 20000;
const idsOf = (order) => [order?.orderId, order?.mongoId, order?._id, order?.id].map(normalizeLookupId).filter(Boolean);

async function findInOrderList(orderId) {
  for (let page = 1; page <= 3; page += 1) {
    const res = await getOrders({ page, limit: 50 });
    const match = extractOrderList(res).find((order) => idsOf(order).includes(orderId));
    if (match) return match;
    if (page >= (Number(res?.data?.pagination?.pages) || 1)) break;
  }
  return null;
}

// Minutes from a number, "12", "12 mins" or "1 hour 5 mins"; null when there is nothing usable.
function parseEta(value) {
  const text = String(value ?? "").trim();
  if (/^\d+(\.\d+)?$/.test(text)) return Math.max(1, Math.round(Number(text)));
  const hours = text.match(/(\d+)\s*(?:hour|hr)/i);
  const mins = text.match(/(\d+)\s*min/i);
  return (hours ? Number(hours[1]) * 60 : 0) + (mins ? Number(mins[1]) : 0) || null;
}

export default function useOrderTracking({ orderId, isQuick, confirmed, profile }) {
  const { getOrderById } = useOrders();
  const { isConnected, setOrderTrackingVisible } = useUserNotifications();
  const isFocused = useIsFocused();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [eta, setEta] = useState(null); // null until a real value arrives
  const [showConfirmation, setShowConfirmation] = useState(confirmed);
  const [notice, setNotice] = useState(null); // {title, message}
  const [busy, setBusy] = useState(null); // "payment" | "cancel" | "note" | "rating"
  const busyRef = useRef(false);
  const orderRef = useLatest(order);

  const apply = useCallback(
    (raw, coords, address) =>
      setOrder((prev) => transformOrderForTracking(isQuick ? normalizeQuickOrder(raw) : raw, prev, coords, address)),
    [isQuick],
  );

  const fetchOrder = useCallback(async () => {
    const ids = [...new Set([...idsOf(orderRef.current), orderId])];
    let lastError;
    for (const id of ids) {
      try {
        const found = extractOrder(isQuick ? await quick.getOrder(id) : await getOrderDetails(id, { force: true }));
        if (found) return found;
      } catch (err) {
        lastError = err;
        if (err?.status !== 400 && err?.status !== 404) throw err;
      }
    }
    const listed = isQuick ? null : await findInOrderList(orderId);
    if (listed) return listed;
    throw lastError || new Error("Order not found");
  }, [isQuick, orderId, orderRef]);

  const inFlightRef = useRef(null);
  const refresh = useCallback(() => {
    if (inFlightRef.current) return inFlightRef.current;
    const run = async () => {
      setRefreshing(true);
      try {
        const raw = await fetchOrder();
        let coords = null;
        let address = null;
        // The pickup point is only missing when the restaurant came back as a bare id.
        if (!isQuick && typeof raw.restaurantId === "string" && !getRestaurantCoordsFromOrder(raw) && !orderRef.current?.restaurantLocation?.coordinates) {
          const location = await getRestaurantById(raw.restaurantId).then((res) => res?.data?.restaurant?.location).catch(() => null);
          coords = location?.coordinates?.length >= 2 ? location.coordinates : null;
          address = location?.formattedAddress || location?.address || null;
        }
        apply(raw, coords, address);
        setError(null);
      } catch (err) {
        if (!orderRef.current) setError(err?.message || "Failed to fetch order details");
      } finally {
        inFlightRef.current = null;
        setRefreshing(false);
        setLoading(false);
      }
    };
    inFlightRef.current = run();
    return inFlightRef.current;
  }, [apply, fetchOrder, isQuick, orderRef]);

  // First load, starting from the copy saved at checkout when there is one.
  const getOrderByIdRef = useLatest(getOrderById);
  useEffect(() => {
    const saved = isQuick ? null : getOrderByIdRef.current(orderId);
    if (saved) {
      apply(saved);
      setLoading(false);
    }
    refresh();
  }, [orderId, isQuick, apply, refresh, getOrderByIdRef]);

  const status = order ? mapOrderToTrackingUiStatus(order) : "placed";
  const finished = status === "delivered" || status === "cancelled";

  // The shared banner for status updates stays quiet while this page shows them itself.
  useFocusEffect(
    useCallback(() => {
      setOrderTrackingVisible(true);
      return () => setOrderTrackingVisible(false);
    }, [setOrderTrackingVisible]),
  );

  // The socket does the live work; refetch on return to the app, and poll only while it is down.
  useEffect(() => {
    if (!isFocused || finished) return undefined;
    const sub = AppState.addEventListener("change", (state) => state === "active" && refresh());
    const timer = isConnected ? null : setInterval(() => AppState.currentState === "active" && refresh(), OFFLINE_POLL_MS);
    return () => {
      sub.remove();
      if (timer) clearInterval(timer);
    };
  }, [isFocused, finished, isConnected, refresh]);

  const matches = (payload) => {
    const keys = [payload?.orderId, payload?.orderMongoId, payload?._id].map(normalizeLookupId).filter(Boolean);
    const mine = [orderId, ...idsOf(orderRef.current)];
    return keys.some((key) => mine.includes(key));
  };

  useNotificationEvent("deliveryDropOtp", (payload) => {
    if (payload?.otp == null || !matches(payload)) return;
    setOrder((prev) => prev && {
      ...prev,
      deliveryVerification: {
        ...prev.deliveryVerification,
        dropOtp: { ...prev.deliveryVerification?.dropOtp, required: true, verified: false, code: String(payload.otp) },
      },
    });
  });

  const lastMessageRef = useRef("");
  useNotificationEvent("orderStatusNotification", (payload) => {
    if (!matches(payload)) return;
    setOrder((prev) => {
      if (!prev) return prev;
      const next = patchOrderFromSocketPayload(prev, payload);
      return payload.preparationTime != null ? { ...next, preparationTime: Number(payload.preparationTime) } : next;
    });
    refresh();
    if (!payload.message) return;
    const statusText = String(payload.orderStatus || payload.status || "");
    const key = `${statusText}:${payload.message}`;
    if (key === lastMessageRef.current) return;
    lastMessageRef.current = key;
    if (statusText.toLowerCase().includes("cancel")) {
      setNotice({ title: isQuick ? "Order Cancelled" : "Order Update", message: payload.message });
    } else {
      toast.success(payload.message, {
        id: "order-tracking-status-update",
        duration: 4000,
        description: payload.estimatedDeliveryTime ? `Estimated delivery in ${Math.round(payload.estimatedDeliveryTime / 60)} minutes` : undefined,
      });
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  });

  const updateEta = useCallback((value) => {
    const minutes = parseEta(value);
    if (minutes) setEta(minutes);
  }, []);
  const hasEta = eta !== null;
  useEffect(() => {
    if (!hasEta) return undefined;
    const timer = setInterval(() => setEta((prev) => Math.max(1, prev - 1)), 60000);
    return () => clearInterval(timer);
  }, [hasEta]);

  // "Order Confirmed!" splash: gone shortly after the order is on screen.
  const ready = !loading;
  useEffect(() => {
    if (!showConfirmation) return undefined;
    const timer = setTimeout(() => setShowConfirmation(false), ready ? 900 : 2500);
    return () => clearTimeout(timer);
  }, [showConfirmation, ready]);

  // One action at a time, so a double tap can never send a second request.
  const act = async (name, fallback, job) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(name);
    try {
      return (await job()) !== false;
    } catch (err) {
      toast.error(err?.message || fallback);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };
  const actionId = () => order?.mongoId || order?.orderId || orderId;

  const pay = () =>
    act("payment", "Could not start payment retry", async () => {
      if (!isAwaitingPayment(order)) {
        toast.error("This order is not awaiting payment");
        return false;
      }
      const res = await retryPayment(actionId());
      const razorpay = res?.data?.razorpay;
      if (!razorpay?.orderId || !razorpay?.key) throw new Error("Payment gateway is not ready");
      const result = await payForOrder({
        order: { _id: actionId() },
        razorpay,
        restaurantId: order.restaurantId?._id || order.restaurantId,
        prefill: { name: profile?.name, email: profile?.email, phone: profile?.phone || order.address?.phone },
      });
      if (result.status === "paid") {
        toast.success("Payment successful");
        setShowConfirmation(true);
      } else {
        toast.error(result.message || "Payment not completed. You can retry anytime.");
      }
      await refresh();
      return true;
    });

  const cancel = ({ reason, refundTo }) =>
    act("cancel", "Failed to cancel order", async () => {
      const body = { reason, ...(refundTo ? { refundTo } : {}) };
      const res = isQuick ? await quick.cancelOrder(actionId(), body) : await cancelOrder(actionId(), body);
      if (!res?.success) throw new Error(res?.message || "Failed to cancel order");
      const unpaid = ["cash", "cod"].includes(order?.payment?.method || order?.paymentMethod);
      setNotice({
        title: "Order Cancelled",
        message:
          res.message ||
          (unpaid
            ? "Order cancelled successfully. No refund required as payment was not made."
            : `Order cancelled successfully. Refund will be sent to ${refundTo === "wallet" ? "your wallet" : "your original payment method"}.`),
      });
      setOrder((prev) => prev && { ...prev, status: "cancelled" });
      await refresh();
      return true;
    });

  const saveNote = (note) =>
    act("note", "Failed to update instructions", async () => {
      if (isQuick) throw new Error("Delivery instructions update is not available for this order yet");
      const res = await updateOrderInstructions(actionId(), note);
      if (!res?.success) throw new Error(res?.message || "Failed to update instructions");
      setOrder((prev) => prev && { ...prev, note });
      toast.success("Delivery instructions updated");
      return true;
    });

  const rate = ({ restaurantRating, deliveryRating, restaurantText, deliveryText }) =>
    act("rating", "Failed to submit ratings.", async () => {
      const place = isQuick ? "seller" : "restaurant";
      const body = { [`${place}Rating`]: restaurantRating, [`${place}Comment`]: restaurantText || undefined };
      if (deliveryRating) Object.assign(body, { deliveryPartnerRating: deliveryRating, deliveryPartnerComment: deliveryText || undefined });
      if (isQuick) await quick.rateOrder(actionId(), body);
      else await submitOrderRatings(actionId(), body);
      setOrder((prev) => prev && {
        ...prev,
        ratings: {
          ...prev.ratings,
          restaurant: { rating: restaurantRating, comment: restaurantText },
          ...(deliveryRating ? { deliveryPartner: { rating: deliveryRating, comment: deliveryText } } : {}),
        },
      });
      toast.success("Thanks for rating your order!");
      return true;
    });

  return {
    order, status, loading, error, refreshing, refresh, eta, updateEta, busy, pay, cancel, saveNote, rate,
    showConfirmation, notice, closeNotice: () => setNotice(null),
  };
}
