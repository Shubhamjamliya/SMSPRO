// Porter booking draft (web porter/user/context/BookingContext.jsx): pickup, drop, parcel, vehicle,
// payment method and the server quote. Mirrored to storage so a restart does not lose a half-made
// booking, and removed on logout because it holds addresses and phone numbers.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { store } from "../storage";
import { useAuth } from "./AuthContext";

const DRAFT_KEY = "draft:porter";
export const CONTACTS_KEY = "porter:emergency-contacts";
const EMPTY = { pickup: null, delivery: null, parcel: {}, vehicleId: null, paymentMethodId: "cash", apiQuote: null, activeTripId: null };

const PorterContext = createContext(null);

export function PorterProvider({ children }) {
  const { onLogout } = useAuth();
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState(EMPTY);

  useEffect(() => {
    let alive = true;
    store.get(DRAFT_KEY).then((saved) => {
      if (!alive) return;
      if (saved) setDraft({ ...EMPTY, ...saved });
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (ready) store.set(DRAFT_KEY, draft);
  }, [ready, draft]);

  useEffect(
    () =>
      onLogout(() => {
        setDraft(EMPTY);
        store.removeMany([DRAFT_KEY, CONTACTS_KEY]);
      }),
    [onLogout],
  );

  const update = useCallback((patch) => setDraft((d) => ({ ...d, ...patch })), []);
  /** Forget the booking form and follow this trip from now on. */
  const startTrip = useCallback((tripId) => setDraft({ ...EMPTY, activeTripId: tripId }), []);
  const resetBooking = useCallback(() => setDraft(EMPTY), []);

  const value = useMemo(() => ({ ...draft, ready, update, startTrip, resetBooking }), [draft, ready, update, startTrip, resetBooking]);
  return <PorterContext.Provider value={value}>{children}</PorterContext.Provider>;
}

export function usePorter() {
  const ctx = useContext(PorterContext);
  if (!ctx) throw new Error("usePorter must be used inside the Porter layout");
  return ctx;
}
