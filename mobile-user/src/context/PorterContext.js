// Porter booking draft (web porter/user/context/BookingContext.jsx): pickup, drop, parcel, vehicle,
// payment method and the server quote. Kept in memory for the booking flow and mirrored to storage
// so a restart does not lose a half-made booking.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { store } from "../storage";

const DRAFT_KEY = "draft:porter";

export const DEFAULT_PARCEL = {
  parcelName: "",
  parcelDescription: "",
  weightKg: 0,
  quantity: 1,
  instructions: "",
  receiverName: "",
  receiverPhone: "",
  goodsTypeId: null,
  goodsTypeName: "",
};

const PorterContext = createContext(null);

export function PorterProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [pickup, setPickup] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [parcel, setParcel] = useState(DEFAULT_PARCEL);
  const [vehicleId, setVehicleId] = useState("auto");
  const [paymentMethodId, setPaymentMethodId] = useState("cash");
  const [apiQuote, setApiQuote] = useState(null);
  const [activeTripId, setActiveTripId] = useState(null);

  useEffect(() => {
    store.get(DRAFT_KEY).then((d) => {
      if (d) {
        setPickup(d.pickup || null);
        setDelivery(d.delivery || null);
        setParcel(d.parcel || DEFAULT_PARCEL);
        setVehicleId(d.vehicleId || "auto");
        setPaymentMethodId(d.paymentMethodId || "cash");
        setApiQuote(d.apiQuote || null);
        setActiveTripId(d.activeTripId || null);
      }
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (!ready) return;
    store.set(DRAFT_KEY, { pickup, delivery, parcel, vehicleId, paymentMethodId, apiQuote, activeTripId });
  }, [ready, pickup, delivery, parcel, vehicleId, paymentMethodId, apiQuote, activeTripId]);

  const updateParcel = useCallback((patch) => setParcel((p) => ({ ...p, ...patch })), []);
  const resetBooking = useCallback(() => {
    setPickup(null);
    setDelivery(null);
    setParcel(DEFAULT_PARCEL);
    setVehicleId("auto");
    setApiQuote(null);
  }, []);

  const baseFare = apiQuote?.fareEstimateTotal != null ? Number(apiQuote.fareEstimateTotal) : Number(apiQuote?.fare?.total || 0);
  const value = useMemo(
    () => ({
      ready, pickup, setPickup, delivery, setDelivery, parcel, setParcel, updateParcel,
      vehicleId, setVehicleId, paymentMethodId, setPaymentMethodId, apiQuote, setApiQuote,
      activeTripId, setActiveTripId, baseFare, total: baseFare, resetBooking,
    }),
    [ready, pickup, delivery, parcel, updateParcel, vehicleId, paymentMethodId, apiQuote, activeTripId, baseFare, resetBooking],
  );
  return <PorterContext.Provider value={value}>{children}</PorterContext.Provider>;
}

export function usePorter() {
  const ctx = useContext(PorterContext);
  if (!ctx) throw new Error("usePorter must be used inside the Porter layout");
  return ctx;
}
