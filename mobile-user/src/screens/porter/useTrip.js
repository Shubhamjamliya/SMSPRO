// A porter trip kept fresh while its screen is open (the web polls the same way; socket events
// only make it quicker), plus paying for it.
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { AppState } from "react-native";
import { porterApi } from "../../api/porter";
import { useAction } from "../../components/kit";
import { toast } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useCompanyName } from "../../context/AppSettingsContext";
import useLatest from "../../hooks/useLatest";
import { payAndVerify } from "../../lib/razorpay";
import { subscribeToOrder } from "../../lib/socket";
import { isSettled } from "./lib";

const ENDED = /^(completed|cancelled)/;

export default function useTrip(tripId, { every = 4000, onTrip } = {}) {
  const [state, setState] = useState({ trip: null, loading: Boolean(tripId), error: null });
  const seqRef = useRef(0);
  const onTripRef = useLatest(onTrip);

  const apply = useCallback((next) => {
    if (!next?.id) return;
    // Payment answers can leave out the OTPs and the names: keep the ones already known.
    setState(({ trip }) => ({
      loading: false,
      error: null,
      trip: { ...next, dropOtp: next.dropOtp || trip?.dropOtp, deliveryOtp: next.deliveryOtp || trip?.deliveryOtp, vehicle: next.vehicle || trip?.vehicle, driver: next.driver || trip?.driver },
    }));
  }, []);

  const load = useCallback(async () => {
    const id = ++seqRef.current;
    try {
      const next = await porterApi.getTrip(tripId);
      if (id !== seqRef.current) return null;
      apply(next);
      onTripRef.current?.(next);
      return next;
    } catch (error) {
      if (id === seqRef.current) setState((s) => ({ ...s, loading: false, error }));
      return null;
    }
  }, [tripId, apply, onTripRef]);

  useFocusEffect(
    useCallback(() => {
      if (!tripId) return undefined;
      let alive = true;
      let timer = null;
      const tick = async () => {
        clearTimeout(timer);
        const next = AppState.currentState === "active" ? await load() : null;
        if (alive && every && !ENDED.test(next?.status || "")) timer = setTimeout(tick, every);
      };
      tick();
      const unsubscribe = subscribeToOrder([tripId], {
        parcel_status_update: (d) => String(d?.tripId || "") === String(tripId) && tick(),
      });
      return () => {
        alive = false;
        seqRef.current += 1;
        clearTimeout(timer);
        unsubscribe();
      };
    }, [tripId, every, load]),
  );

  return { ...state, reload: load, apply };
}

/** pay(trip, "wallet" | "upi") resolves to the paid trip, or null when it was not paid. */
export function useTripPayment() {
  const { user } = useAuth();
  const company = useCompanyName();
  const [busy, run] = useAction();

  const pay = (trip, method) =>
    run(async () => {
      if (method === "wallet") {
        const paid = await porterApi.payWithWallet(trip.id);
        toast.success("Paid with wallet");
        return paid;
      }
      const data = await porterApi.createRazorpayOrder(trip.id);
      const rz = data?.razorpay || data;
      const outcome = await payAndVerify({
        razorpay: {
          key: rz?.keyId || rz?.key,
          orderId: rz?.orderId || rz?.order_id,
          amount: rz?.amount,
          currency: rz?.currency,
          name: `${company} Porter`,
          notes: { type: "porter_trip", tripId: String(trip.id) },
        },
        description: `Porter fare · ${trip.tripNumber || ""}`,
        prefill: { name: user?.name, email: user?.email, phone: user?.phone },
        verify: (p) => porterApi.verifyRazorpayPayment(trip.id, p),
      });
      if (outcome.status === "paid") {
        toast.success("Payment successful");
        return outcome.result;
      }
      // The gateway can report a dismissal after the money went through, so ask the server.
      const fresh = await porterApi.getTrip(trip.id).catch(() => null);
      if (isSettled(fresh)) return fresh;
      toast.error(outcome.cancelled ? "Payment not completed." : outcome.message);
      return null;
    }, { errorFallback: "Payment failed" });

  return [busy, pay];
}
