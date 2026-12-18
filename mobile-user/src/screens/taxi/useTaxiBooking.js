// State of a taxi booking (web modules/taxi/user/pages/Home.jsx): stops, fares per vehicle, the
// running ride (polled every 3 s plus socket events while the page is on screen) and payment.
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import taxi, { isActiveRide } from "../../api/taxi";
import { toast } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import useLatest from "../../hooks/useLatest";
import { payAndVerify } from "../../lib/razorpay";
import { subscribeToOrder } from "../../lib/socket";
import { clockTime } from "../../lib/time";
import { etaMinutes, haversineMeters, phaseOf, routeKey, toPoint } from "./lib";

const POLL_MS = 3000;
const ROAD_METRICS_FRESH_MS = 12000;
const OUT_OF_ZONE = "Location is out of service zone";
const NO_METRICS = { meters: null, minutes: null };

const mapVehicle = (v) => ({ id: String(v.id || v._id), name: v.name || v.label || "Cab", iconUrl: v.icon || v.iconUrl || null });

export default function useTaxiBooking() {
  const { user, isAuthenticated } = useAuth();
  const { location } = useAppLocation();
  const [pickupPick, setPickupPick] = useState(null);
  const [dropText, setDropText] = useState("");
  const [drop, setDrop] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [quotes, setQuotes] = useState({});
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [distanceKm, setDistanceKm] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [coupon, setCoupon] = useState(null);
  const [ride, setRide] = useState(null);
  const [driver, setDriver] = useState(null);
  const [metrics, setMetrics] = useState(NO_METRICS);
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [hydrating, setHydrating] = useState(isAuthenticated);
  const [busy, setBusy] = useState(null); // "book" | "cancel" | "pay"
  const busyRef = useRef(false);
  const roadAtRef = useRef(0);
  const quoteSeqRef = useRef(0);
  const routeRef = useRef(null); // { key, distanceKm, durationMin }

  const here = toPoint(location);
  const pickup = pickupPick || (here ? { ...here, address: location.formattedAddress || location.address || "Current location" } : null);
  const phase = (ride && phaseOf(ride.status)) || "vehicles";
  const live = Boolean(ride);
  const rideId = ride?.id;
  const key = routeKey(pickup, drop);
  const routeReady = Boolean(key);
  const userKey = isAuthenticated ? "in" : "out";

  // One action at a time; a second tap while one runs is ignored.
  const run = async (name, fn) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(name);
    try {
      await fn();
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };

  const applyRide = useCallback((next) => {
    if (!next?.id) return;
    setRide((prev) => {
      if (phaseOf(prev?.status) !== phaseOf(next.status)) roadAtRef.current = 0;
      return next;
    });
    const at = toPoint(next.lastDriverLocation);
    if (at) setDriver((prev) => ({ ...at, heading: prev?.heading || 0 }));
    const from = toPoint(next.pickup);
    const to = toPoint(next.drop);
    if (from) setPickupPick({ ...from, address: next.pickup.address });
    if (to) {
      setDrop({ ...to, address: next.drop.address });
      setDropText(next.drop.address || "");
    }
  }, []);

  const reset = useCallback(() => {
    quoteSeqRef.current += 1;
    routeRef.current = null;
    roadAtRef.current = 0;
    setOpen(false);
    setMinimized(false);
    setRide(null);
    setDriver(null);
    setMetrics(NO_METRICS);
    setDrop(null);
    setDropText("");
    setQuotes({});
    setQuotesLoading(false);
    setDistanceKm(null);
    setSelectedId(null);
    setCoupon(null);
  }, []);

  useEffect(() => {
    let alive = true;
    taxi
      .getVehicleTypes()
      .then((list) => alive && setVehicles(list.map(mapVehicle)))
      .catch((err) => alive && toast.error(err.message || "Failed to load vehicles"));
    return () => {
      alive = false;
    };
  }, []);

  // A ride that is already running takes over the page.
  useEffect(() => {
    if (userKey === "out") return undefined;
    let alive = true;
    taxi
      .getActiveRide()
      .then((active) => {
        if (!alive || !active?.id) return;
        applyRide(active);
        setOpen(true);
      })
      .catch(() => {})
      .finally(() => alive && setHydrating(false));
    return () => {
      alive = false;
    };
  }, [userKey, applyRide]);

  const askLogin = () => {
    toast("Login required", { description: "Please sign in to book a taxi ride." });
    router.push({ pathname: "/login", params: { from: "/taxi" } });
  };

  const loadQuotes = async () => {
    if (!routeReady || !vehicles.length) return;
    if (!isAuthenticated) {
      askLogin();
      return;
    }
    const seq = ++quoteSeqRef.current;
    const stops = { pickup, drop };
    let route = routeRef.current?.key === key ? routeRef.current : null;
    setOpen(true);
    setMinimized(false);
    setCoupon(null);
    setQuotesLoading(true);

    const quoteOne = async (vehicle) => {
      try {
        const quote = await taxi.quote({ ...stops, vehicleTypeId: vehicle.id, ...(route ? { distanceKm: route.distanceKm, durationMin: route.durationMin } : {}) });
        const durationMin = Number(quote?.durationMin || 0);
        return {
          ok: true,
          fare: Number(quote?.fareEstimateTotal ?? quote?.fare?.total ?? 0),
          distanceKm: Number(quote?.distanceKm || 0),
          durationMin,
          dropAt: clockTime(new Date(Date.now() + Math.max(1, durationMin) * 60000)).replace(/^0/, "").toLowerCase(),
          quote,
        };
      } catch (err) {
        if (err.message === OUT_OF_ZONE) throw err;
        return { ok: false, message: err.message || "Unavailable" };
      }
    };

    try {
      const byId = {};
      // The first answer carries the road distance; the others reuse it, so Google is asked once.
      const rest = [...vehicles];
      while (!route && rest.length) {
        const vehicle = rest.shift();
        const result = await quoteOne(vehicle);
        byId[vehicle.id] = result;
        if (result.ok && result.distanceKm > 0) route = { key, distanceKm: result.distanceKm, durationMin: result.durationMin };
      }
      await Promise.all(rest.map(async (vehicle) => (byId[vehicle.id] = await quoteOne(vehicle))));
      if (seq !== quoteSeqRef.current) return;
      routeRef.current = route;
      setDistanceKm(route?.distanceKm || null);
      setQuotes(byId);
      const cheapest = Object.entries(byId).filter(([, q]) => q.ok).sort((a, b) => a[1].fare - b[1].fare)[0];
      setSelectedId(cheapest?.[0] || null);
    } catch (err) {
      if (seq !== quoteSeqRef.current) return;
      toast.error(err.message);
      reset();
    } finally {
      if (seq === quoteSeqRef.current) setQuotesLoading(false);
    }
  };
  const loadQuotesRef = useLatest(loadQuotes);

  // Both stops set: show the rides straight away.
  useEffect(() => {
    if (key && !hydrating && !live && vehicles.length) loadQuotesRef.current();
  }, [key, hydrating, live, vehicles.length, loadQuotesRef]);

  const ended = useCallback(
    (status) => {
      reset();
      if (status === "completed") {
        toast.success("Trip completed");
        router.push("/taxi/rides");
      } else {
        toast("Ride cancelled");
      }
    },
    [reset],
  );

  // Follow the running ride while this page is on screen.
  const paying = phase === "payment";
  useFocusEffect(
    useCallback(() => {
      if (!rideId) return undefined;
      let alive = true;
      let loading = false;
      const refresh = async () => {
        if (loading) return;
        loading = true;
        try {
          const next = await (paying ? taxi.getPaymentStatus(rideId) : taxi.getRide(rideId));
          if (!alive || !next?.id) return;
          if (!isActiveRide(next)) {
            ended(next.status);
            return;
          }
          applyRide(next);
          if (!paying && phaseOf(next.status) === "payment") {
            setMinimized(false);
            setOpen(true);
          }
        } catch {
          // Try again on the next tick.
        } finally {
          loading = false;
        }
      };
      refresh();
      const timer = setInterval(refresh, POLL_MS);

      const onLocation = (d) => {
        if (![d?.orderId, d?.rideId].some((id) => String(id || "") === rideId)) return;
        const at = toPoint({ lat: d.lat ?? d.boy_lat, lng: d.lng ?? d.boy_lng });
        if (!at) return;
        setDriver({ ...at, heading: Number(d.heading || 0) });
        const minutes = d.etaMinutes ?? d.eta;
        if (minutes == null && d.roadDistanceKm == null) return;
        roadAtRef.current = Date.now();
        setMetrics((m) => ({
          minutes: minutes != null ? Math.max(1, Math.round(Number(minutes))) : m.minutes,
          meters: d.roadDistanceKm != null ? Number(d.roadDistanceKm) * 1000 : m.meters,
        }));
      };
      const onChange = (d) => String(d?.rideId || "") === rideId && refresh();
      const unsubscribe = subscribeToOrder([rideId], {
        "location-update": onLocation,
        ride_location_update: onLocation,
        ride_status_update: onChange,
        ride_payment_update: onChange,
      });
      return () => {
        alive = false;
        clearInterval(timer);
        unsubscribe();
      };
    }, [rideId, paying, applyRide, ended]),
  );

  // Straight-line distance until the road distance is known.
  const target = phase === "trip" ? ride?.drop : ride?.pickup;
  const targetKey = routeKey(driver, toPoint(target));
  useEffect(() => {
    if (!targetKey || Date.now() - roadAtRef.current < ROAD_METRICS_FRESH_MS) return;
    const [aLat, aLng, bLat, bLng] = targetKey.split(",").map(Number);
    const meters = haversineMeters({ lat: aLat, lng: aLng }, { lat: bLat, lng: bLng });
    setMetrics({ meters, minutes: etaMinutes(meters) });
  }, [targetKey]);

  const onRoadMetrics = useCallback(({ distanceMeters, durationSec }) => {
    roadAtRef.current = Date.now();
    setMetrics({ meters: distanceMeters ?? null, minutes: durationSec != null ? Math.max(1, Math.ceil(durationSec / 60)) : null });
  }, []);

  const book = () =>
    run("book", async () => {
      const quote = quotes[selectedId];
      if (!quote?.ok) return;
      try {
        const created = await taxi.createRide({
          pickup,
          drop,
          vehicleTypeId: selectedId,
          paymentMethod: "cash",
          couponCode: coupon?.code || undefined,
          ...(quote.distanceKm ? { distanceKm: distanceKm || quote.distanceKm, durationMin: routeRef.current?.durationMin || quote.durationMin } : {}),
        });
        applyRide(created);
        setCoupon(null);
        toast.success(`Ride ${created?.rideNumber || ""} requested`);
      } catch (err) {
        // The first request may have gone through even though its answer was lost: pick that ride up.
        if (err.isNetworkError || /already have an active ride/i.test(err.message || "")) {
          const existing = await taxi.getActiveRide().catch(() => null);
          if (existing?.id) {
            applyRide(existing);
            toast("Continuing your active ride");
            return;
          }
        }
        toast.error(err.message || "Booking failed");
      }
    });

  const cancel = () =>
    run("cancel", async () => {
      try {
        await taxi.cancelRide(rideId, { reason: "Cancelled by rider" });
        reset();
        toast.success("Ride cancelled");
      } catch (err) {
        toast.error(err.message || "Could not cancel ride");
      }
    });

  const payWallet = () =>
    run("pay", async () => {
      try {
        applyRide(await taxi.payWithWallet(rideId));
        toast.success("Paid with wallet");
      } catch (err) {
        toast.error(err.message || "Wallet payment failed");
      }
    });

  const payOnline = () =>
    run("pay", async () => {
      try {
        const razorpay = await taxi.createRazorpayOrder(rideId);
        const outcome = await payAndVerify({
          razorpay,
          prefill: { name: user?.name, email: user?.email, phone: user?.phone },
          description: `Taxi fare · ${ride.rideNumber || ""}`,
          verify: (p) => taxi.verifyRazorpay(rideId, p),
        });
        if (outcome.status === "paid") {
          applyRide(outcome.result);
          toast.success("Payment successful");
        } else if (!outcome.cancelled) {
          toast.error(outcome.message || "Payment failed");
        }
      } catch (err) {
        toast.error(err.message || "Could not start payment");
      }
    });

  return {
    location,
    pickup,
    pickupChosen: Boolean(pickupPick),
    setPickup: setPickupPick,
    drop,
    dropText,
    setDropText,
    setDrop,
    routeReady,
    vehicles,
    quotes,
    quotesLoading,
    distanceKm,
    selectedId,
    selectVehicle: (id) => {
      setSelectedId(id);
      setCoupon(null);
    },
    coupon,
    setCoupon,
    ride,
    phase,
    live,
    driver,
    metrics,
    onRoadMetrics,
    open,
    minimized,
    minimize: () => setMinimized(true),
    reopen: () => {
      setOpen(true);
      setMinimized(false);
    },
    close: () => setOpen(false),
    reset,
    showRides: loadQuotes,
    busy,
    book,
    cancel,
    payWallet,
    payOnline,
  };
}
