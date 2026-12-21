// Port of the feed tab of Frontend/src/modules/DeliveryV2/pages/DeliveryHomeV2.jsx: module
// switcher, driver card with online toggle, live map, request feed, and the trip sheets for
// food / quick / return pickups, taxi rides and porter parcels, plus SOS, cash-limit and
// one-day-pass modals. GPS tracking (watch + 15s heartbeat) runs while online.
import { Image } from "expo-image";
import * as Location from "expo-location";
import { router } from "expo-router";
import { AlertTriangle, Bell, Bike, CheckCircle2, ChevronDown, Clock, Contact, LocateFixed, Minus, Navigation2, Package, Play, Plus, RefreshCw, ShieldCheck, Truck, Zap } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getCurrentOrder, getEmergencyHelp, getInbox, getProfile, getSubscriptionEligibility, getWallet, updateAvailability, updateLocation } from "../../api/delivery";
import { porterPartnerApi, taxiPartnerApi } from "../../api/partners";
import DriverFeedPanel from "../../components/feed/DriverFeedPanel";
import DriverModuleSwitcher from "../../components/feed/DriverModuleSwitcher";
import { SLATE, Sheet, Text, errorMessage, toast } from "../../components/kit";
import LiveMap from "../../components/map/LiveMap";
import { WalletTopupSheet } from "../../components/pocket";
import ActionSlider from "../../components/trip/ActionSlider";
import DeliveryVerificationSheet from "../../components/trip/DeliveryVerificationSheet";
import OrderSummary from "../../components/trip/OrderSummary";
import PickupActionSheet from "../../components/trip/PickupActionSheet";
import { PorterDropSheet, PorterLoadingSheet } from "../../components/trip/PorterSheets";
import TaxiRideSheet from "../../components/trip/TaxiRideSheet";
import { TripSheet } from "../../components/trip/TripParts";
import { useAuth } from "../../context/AuthContext";
import { useDriver } from "../../context/DriverContext";
import { useProximityCheck } from "../../hooks/useProximityCheck";
import assetUrl from "../../lib/assetUrl";
import { getFeedRequestId } from "../../lib/delivery/feedRequestFormatters";
import { calculateETA, calculateHeading, getHaversineDistance } from "../../lib/delivery/geo";
import { enrichReturnDeliveryOrder, getPrimaryPickupLocation, getReturnPickupStopLabels, isReturnPickupTrip, normalizePickupPoints } from "../../lib/delivery/orderRouting";
import { buildPorterActiveOrder, isPorterActiveOrder, mapPorterTripStatusToTripStatus } from "../../lib/delivery/porterTripFlow";
import { buildTaxiActiveOrder, getTaxiRideId, isTaxiActiveOrder, mapTaxiRideStatusToTripStatus } from "../../lib/delivery/taxiRideFlow";
import { flattenDriverEnrollments, getAuthorizedServicesFromUser, getModuleShortLabel } from "../../lib/driverModules";
import { orderManager } from "../../lib/orderManager";
import { KEYS, store } from "../../storage";
import { useDeliveryStore } from "../../store/deliveryStore";
import { colors } from "../../theme/tokens";

const DARK = "rgba(17,24,39,0.94)";

// GeoJSON / {latitude, longitude} / flat keys -> {lat, lng}
const getLoc = (ref, keysLat, keysLng) => {
  if (!ref) return null;
  if (ref.location) {
    if (Array.isArray(ref.location.coordinates) && ref.location.coordinates.length >= 2) return { lat: ref.location.coordinates[1], lng: ref.location.coordinates[0] };
    return { lat: ref.location.latitude || ref.location.lat, lng: ref.location.longitude || ref.location.lng };
  }
  for (const k of keysLat) if (ref[k] != null) return { lat: ref[k], lng: ref[keysLng[keysLat.indexOf(k)]] };
  return null;
};

/** Seed the single-vehicle driver model + module enrollments from the profile. */
function seedFromProfile(profile) {
  if (!profile) return;
  const s = useDeliveryStore.getState();
  const type = profile.vehicleType || profile.vehicle?.type || "";
  const number = profile.vehicleNumber || profile.vehicle?.number || "";
  const brand = profile.vehicleBrand || profile.vehicle?.brand || "";
  const model = profile.vehicleModel || profile.vehicle?.model || "";
  const typeLabel = type ? type[0].toUpperCase() + type.slice(1) : "Vehicle";
  const name = profile.vehicleName || [brand, model].filter(Boolean).join(" ") || typeLabel;
  const id = String(profile._id || profile.id || number || type || "primary-vehicle");
  const authorized = getAuthorizedServicesFromUser(profile);
  const services = authorized.length ? authorized : ["food"];
  s.setDriverVehicles([
    {
      id,
      vehicleId: id,
      registrationNumber: number || (type === "bicycle" ? "Bicycle" : ""),
      verificationStatus: ["approved", "Approved"].includes(profile.status) || authorized.length ? "Approved" : profile.status || "Approved",
      name,
      supportedServices: services,
      master: { name, supportedServices: services },
      type,
      brand,
      model,
    },
  ]);
  const enrollments = flattenDriverEnrollments(profile);
  if (enrollments.length) s.setModuleEnrollments(enrollments);
  else if (authorized.length) s.setModuleEnrollments(authorized.map((module) => ({ module, status: "approved" })));
}

/** Map the server's food order state to the trip status machine. */
function syncFoodStatus(order, updateTripStatus) {
  const ret = isReturnPickupTrip(order);
  const st = order.deliveryState?.status || order.deliveryStatus || order.orderState?.status || order.orderStatus || order.status;
  const phase = order.deliveryState?.currentPhase;
  const s = String(st || "");
  if (["delivered", "completed", "returned", "refund_completed"].includes(s.toLowerCase())) updateTripStatus("COMPLETED");
  else if (phase === "at_drop" || ["reached_drop", "REACHED_DROP"].includes(s)) updateTripStatus("REACHED_DROP");
  else if (["picked_up", "PICKED_UP", "delivering"].includes(s) || phase === "en_route_to_delivery") updateTripStatus("PICKED_UP");
  else if (phase === "at_pickup" || ["reached_pickup", "REACHED_PICKUP", "accepted"].includes(s)) updateTripStatus(ret && s === "accepted" ? "PICKING_UP" : "REACHED_PICKUP");
  else if (["confirmed", "preparing", "ready_for_pickup", "return_in_transit", "return_pickup_assigned"].includes(s)) updateTripStatus("PICKING_UP");
}

// Simulated rider movement per 150ms tick (~480 km/h: fast enough to test a trip in under a minute).
const SIM_STEP_M = 20;

export default function FeedScreen() {
  const insets = useSafeAreaInsets();
  const { user, setUser } = useAuth();
  const driver = useDriver();
  const { incomingOrder, isMinimized, setIsMinimized, offerQueue, offersLoading, offersError, refreshOffers, acceptIncoming, rejectIncoming, emitLocation, getSocket, orderStatusUpdate, clearOrderStatusUpdate, forcedOfflineEvent, clearForcedOfflineEvent, enqueueOffer, isConnected, inboxTick } = driver;

  const isOnline = useDeliveryStore((s) => s.isOnline);
  const setOnline = useDeliveryStore((s) => s.setOnline);
  const activeOrder = useDeliveryStore((s) => s.activeOrder);
  const tripStatus = useDeliveryStore((s) => s.tripStatus);
  const activeModule = useDeliveryStore((s) => s.activeModule);
  const riderLocation = useDeliveryStore((s) => s.riderLocation);
  const setRiderLocation = useDeliveryStore((s) => s.setRiderLocation);
  const setActiveOrder = useDeliveryStore((s) => s.setActiveOrder);
  const updateTripStatus = useDeliveryStore((s) => s.updateTripStatus);
  const clearActiveOrder = useDeliveryStore((s) => s.clearActiveOrder);
  const resolveActiveModule = useDeliveryStore((s) => s.resolveActiveModule);
  const activeVehicle = useDeliveryStore((s) => s.getActiveVehicle());
  const workModule = activeModule || resolveActiveModule();
  const isTaxiModule = String(workModule || "").toLowerCase() === "taxi";
  const isTaxiTrip = isTaxiActiveOrder(activeOrder);
  const isPorterTrip = isPorterActiveOrder(activeOrder);
  const { isWithinRange, distanceToTarget } = useProximityCheck();

  const [profile, setProfile] = useState(user);
  const [expanded, setExpanded] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [feedBusyId, setFeedBusyId] = useState(null);
  const [zoom, setZoom] = useState(15);
  const [avgSpeed, setAvgSpeed] = useState(8);
  const [routeEtaMin, setRouteEtaMin] = useState(null);
  const [showVerification, setShowVerification] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [emergency, setEmergency] = useState({});
  const [cashLimitOpen, setCashLimitOpen] = useState(false);
  const [pass, setPass] = useState(null);
  const [topupOpen, setTopupOpen] = useState(false);
  const [walletGate, setWalletGate] = useState({ pocketBalance: 0, minWalletToReceiveOrders: 0, canReceiveOrders: true, walletShortfall: 0 });
  const [unread, setUnread] = useState(0);
  const [locationDenied, setLocationDenied] = useState(false);
  const [isSimMode, setIsSimMode] = useState(false);
  const [simPath, setSimPath] = useState([]);
  const [simIndex, setSimIndex] = useState(0);
  const simLocked = isSimMode && simPath.length > 1;  const simModeRef = useRef(false);
  const sim = useRef({ index: 0, progress: 0, lastSent: 0 });
  const mapRef = useRef(null);
  const lastSentAt = useRef(0);
  const lastCoord = useRef(null);
  const speeds = useRef([]);
  const autoArrived = useRef({});
  const routePolyline = useRef(null);

  // Profile → vehicle + enrollments; emergency numbers.
  const loadProfile = useCallback(() => getProfile()
    .then(async (p) => {
      if (!p) return;
      setProfile(p);
      setUser(p);
      await store.set(KEYS.user("delivery"), p);
      seedFromProfile(p);
    })
    .catch(() => {}), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (user) seedFromProfile(user);
    loadProfile();
    getEmergencyHelp().then((d) => setEmergency(d || {})).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshWalletGate = useCallback(async () => {
    try {
      const w = (await getWallet())?.wallet || {};
      setWalletGate({
        pocketBalance: Number(w.pocketBalance) || 0,
        minWalletToReceiveOrders: Number(w.minWalletToReceiveOrders) || 0,
        canReceiveOrders: w.canReceiveOrders !== false,
        walletShortfall: Number(w.walletShortfall) || 0,
      });
    } catch {
      // Non-blocking.
    }
  }, []);
  useEffect(() => {
    refreshWalletGate();
  }, [refreshWalletGate]);

  const loadUnread = useCallback(() => getInbox({ limit: 20 }).then((d) => setUnread(Number(d?.unreadCount || 0))).catch(() => {}), []);
  useEffect(() => {
    loadUnread();
  }, [inboxTick, loadUnread]);

  // Manual refresh: header button and pull-down on the request list.
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const refreshAll = useCallback(async () => {
    setManualRefreshing(true);
    try {
      await Promise.all([loadProfile(), refreshWalletGate(), loadUnread(), isOnline && !activeOrder ? refreshOffers() : null]);
    } finally {
      setManualRefreshing(false);
    }
  }, [loadProfile, refreshWalletGate, loadUnread, isOnline, activeOrder, refreshOffers]);

  useEffect(() => {
    if (!forcedOfflineEvent) return;
    if (forcedOfflineEvent.reason === "CASH_LIMIT_EXCEEDED") {
      setOnline(false);
      setCashLimitOpen(true);
    }
    clearForcedOfflineEvent();
  }, [forcedOfflineEvent, setOnline, clearForcedOfflineEvent]);

  // Restore an in-progress taxi / porter / delivery trip on open.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [taxi, porter] = await Promise.allSettled([taxiPartnerApi.getActiveRide(), porterPartnerApi.getActiveTrip()]);
        if (cancelled) return;
        const ride = taxi.status === "fulfilled" ? taxi.value : null;
        if (ride?.id || ride?._id) {
          setActiveOrder(buildTaxiActiveOrder(ride));
          updateTripStatus(mapTaxiRideStatusToTripStatus(ride.status));
          return;
        }
        const trip = porter.status === "fulfilled" ? porter.value : null;
        if (trip?.id || trip?._id) {
          setActiveOrder(buildPorterActiveOrder(trip));
          updateTripStatus(mapPorterTripStatusToTripStatus(trip.status));
          return;
        }
        const res = await getCurrentOrder();
        if (cancelled) return;
        const raw = res?.activeOrder || res;
        const server = raw && (raw._id || raw.orderId) ? raw : null;
        if (server) {
          const resLoc = getLoc(server.restaurantId, ["latitude", "lat"], ["longitude", "lng"]) || getLoc(server, ["restaurant_lat", "restaurantLat", "latitude"], ["restaurant_lng", "restaurantLng", "longitude"]);
          const cusLoc = getLoc(server.deliveryAddress, ["latitude", "lat"], ["longitude", "lng"]) || getLoc(server, ["customer_lat", "customerLat", "latitude"], ["customer_lng", "customerLng", "longitude"]);
          const synced = enrichReturnDeliveryOrder({ ...server, pickupPoints: normalizePickupPoints(server), restaurantLocation: getPrimaryPickupLocation(server) || resLoc, customerLocation: cusLoc });
          setActiveOrder(synced);
          syncFoodStatus(synced, updateTripStatus);
        } else {
          const current = useDeliveryStore.getState().activeOrder;
          if (!isTaxiActiveOrder(current) && !isPorterActiveOrder(current)) clearActiveOrder();
        }
      } catch {
        const current = useDeliveryStore.getState().activeOrder;
        if (!isTaxiActiveOrder(current) && !isPorterActiveOrder(current)) clearActiveOrder();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setActiveOrder, updateTripStatus, clearActiveOrder]);

  // Online with no trip: pick up a waiting offer (web hydrateAvailableOrder).
  useEffect(() => {
    if (!isOnline || activeOrder) return;
    refreshOffers();
  }, [isOnline, activeOrder, isConnected, refreshOffers, enqueueOffer]);

  // Cancelled order → reset trip.
  useEffect(() => {
    if (!orderStatusUpdate) return;
    if (orderStatusUpdate.status === "cancelled" && activeOrder) {
      const keys = [activeOrder._id, activeOrder.id, activeOrder.orderId, activeOrder.rideId, activeOrder.tripId].filter(Boolean).map(String);
      const upd = [orderStatusUpdate.orderId, orderStatusUpdate.orderMongoId, orderStatusUpdate._id, orderStatusUpdate.rideId, orderStatusUpdate.tripId].filter(Boolean).map(String);
      if (!upd.length || upd.some((k) => keys.includes(k))) {
        toast.error("Order cancelled");
        orderManager.resetTrip();
      }
    }
    clearOrderStatusUpdate();
  }, [orderStatusUpdate, activeOrder, clearOrderStatusUpdate]);

  // Taxi / porter live payment updates over the order socket rooms.
  useEffect(() => {
    if (!(isTaxiTrip || isPorterTrip) || !activeOrder) return undefined;
    const socket = getSocket();
    if (!socket) return undefined;
    const id = isTaxiTrip ? getTaxiRideId(activeOrder) : activeOrder.tripId || activeOrder.id || activeOrder._id;
    const ids = [id, activeOrder.orderId, activeOrder.rideNumber, activeOrder.tripNumber].filter(Boolean).map(String);
    const join = () => ids.forEach((x) => {
      socket.emit("join-tracking", x);
      socket.emit("join_order", x);
    });
    if (socket.connected) join();
    socket.on("connect", join);
    const onEvent = (payload) => {
      const module = String(payload?.module || "").toLowerCase();
      if (isTaxiTrip && module === "taxi" && ids.includes(String(payload.rideId || payload.rideNumber || ""))) orderManager.taxiRefreshPayment().catch(() => {});
      if (isPorterTrip && module === "porter" && ids.includes(String(payload.tripId || payload.tripNumber || ""))) orderManager.porterRefreshPayment().catch(() => {});
    };
    const events = isTaxiTrip ? ["ride_payment_update", "ride_status_update"] : ["parcel_payment_update", "parcel_awaiting_payment", "parcel_status_update"];
    events.forEach((e) => socket.on(e, onEvent));
    return () => {
      socket.off("connect", join);
      events.forEach((e) => socket.off(e, onEvent));
      ids.forEach((x) => {
        socket.emit("leave-tracking", x);
        socket.emit("leave_order", x);
      });
    };
  }, [isTaxiTrip, isPorterTrip, activeOrder?.id, activeOrder?._id, activeOrder?.rideId, activeOrder?.tripId, getSocket]); // eslint-disable-line react-hooks/exhaustive-deps

  // Porter loading / awaiting payment: poll the active trip every 3s.
  useEffect(() => {
    if (!isPorterTrip || !["LOADING", "AWAITING_PAYMENT"].includes(tripStatus)) return undefined;
    let cancelled = false;
    let timer = null;
    const tick = async () => {
      try {
        const trip = await porterPartnerApi.getActiveTrip();
        if (cancelled) return;
        if (!trip?.id && !trip?._id) {
          if (tripStatus === "AWAITING_PAYMENT") {
            setIsMinimized(false);
            updateTripStatus("COMPLETED");
          }
          return;
        }
        const current = useDeliveryStore.getState().activeOrder;
        setActiveOrder(buildPorterActiveOrder(trip, current?.tripId || current?.id, current));
        const next = mapPorterTripStatusToTripStatus(trip.status);
        if (next && next !== tripStatus) updateTripStatus(next);
        if (["LOADING", "AWAITING_PAYMENT"].includes(next || tripStatus)) timer = setTimeout(tick, 3000);
      } catch {
        if (!cancelled) timer = setTimeout(tick, 3000);
      }
    };
    tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isPorterTrip, tripStatus, activeOrder?.tripId, activeOrder?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (tripStatus === "COMPLETED" && activeOrder) setIsMinimized(false);
  }, [tripStatus, activeOrder, setIsMinimized]);
  useEffect(() => {
    setIsMinimized(false);
  }, [tripStatus, showVerification]); // eslint-disable-line react-hooks/exhaustive-deps

  // ETA: road route duration when known, else distance / rolling speed. Derived during render: an
  // effect here re-rendered once more on every position update and, with fast updates, chained renders.
  const eta = useMemo(
    () => (Number.isFinite(distanceToTarget) ? routeEtaMin || calculateETA(distanceToTarget, avgSpeed) : null),
    [distanceToTarget, routeEtaMin, avgSpeed],
  );

  // Live GPS while online: store position, auto-arrive within 100m, sync every 25m / 7s.
  const tripRef = useRef({});
  useEffect(() => {
    tripRef.current = { activeOrder, tripStatus, distanceToTarget, eta };
    simModeRef.current = isSimMode;
  });

  // Simulation (web DeliveryHomeV2 sim mode): glide the rider along the fetched road route, ticking
  // every 150ms because a feed render on a phone takes longer than the web's 50ms, and sync the
  // position every 2s so the customer sees it.
  // A new trip phase drops the replayed path so the next route is fetched and replayed.
  const lastRoutePath = useRef([]);
  useEffect(() => {
    lastRoutePath.current = [];
  }, [tripStatus, activeOrder?._id, activeOrder?.id]);
  useEffect(() => {
    sim.current = { index: 0, progress: 0, lastSent: 0 };
    setSimIndex(0);
    setSimPath(isSimMode && lastRoutePath.current.length > 1 ? lastRoutePath.current : []);
  }, [tripStatus, isSimMode, activeOrder?._id, activeOrder?.id]);

  useEffect(() => {
    if (!isSimMode || simPath.length < 2) return undefined;
    const timer = setInterval(() => {
      const s = sim.current;
      if (s.index >= simPath.length - 1) return;
      // Constant ground speed (SIM_STEP_M per tick): the web adds a fixed share of each segment,
      // so the rider jumped across the long straight segments of a sparse route.
      const from = simPath[s.index];
      const to = simPath[s.index + 1];
      const segM = from && to ? getHaversineDistance(from.lat, from.lng, to.lat, to.lng) : 0;
      s.progress += segM > 0 ? SIM_STEP_M / segM : 1;
      if (s.progress >= 1) {
        s.index += 1;
        s.progress = 0;
        setSimIndex(s.index);
        if (s.index >= simPath.length - 1) return;
      }
      const a = simPath[s.index];
      const b = simPath[s.index + 1];
      const lat = a.lat + (b.lat - a.lat) * s.progress;
      const lng = a.lng + (b.lng - a.lng) * s.progress;
      const heading = calculateHeading(a.lat, a.lng, b.lat, b.lng);
      setRiderLocation({ lat, lng, heading });
      const now = Date.now();
      if (now - s.lastSent >= 2000) {
        s.lastSent = now;
        const { activeOrder: order, eta: currentEta } = tripRef.current;
        updateLocation(lat, lng, true, { heading }).catch(() => {});
        const orderId = order?.rideId || order?._id || order?.id || order?.orderId;
        if (orderId) emitLocation({ lat, lng, heading, orderId, userId: order?.userId || null, status: "on_the_way", polyline: routePolyline.current, eta: currentEta });
      }
    }, 150);
    return () => clearInterval(timer);
  }, [isSimMode, simPath, setRiderLocation, emitLocation]);

  const toggleSim = () => {
    const next = !isSimMode;
    setIsSimMode(next);
    if (!next) return;
    toast("Simulation mode active");
    if (!useDeliveryStore.getState().riderLocation && activeOrder) {
      const t = activeOrder.restaurantLocation || activeOrder.customerLocation;
      if (t) setRiderLocation({ lat: parseFloat(t.lat || t.latitude) + 0.001, lng: parseFloat(t.lng || t.longitude) + 0.001, heading: 0 });
    }
  };
  useEffect(() => {
    if (!isOnline) return undefined;
    let sub = null;
    let cancelled = false;
    (async () => {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (perm.status !== "granted") {
        setLocationDenied(true);
        return;
      }
      setLocationDenied(false);
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 5 }, (pos) => {
        // Simulation drives the position; real GPS would overwrite the test location.
        if (simModeRef.current) return;
        const { latitude: lat, longitude: lng, heading, speed, accuracy } = pos.coords;
        const now = Date.now();
        setRiderLocation({ lat, lng, heading: heading || 0 });
        if (speed && speed > 0) {
          speeds.current = [...speeds.current.slice(-4), speed];
          setAvgSpeed(speeds.current.reduce((a, b) => a + b, 0) / speeds.current.length);
        }
        const { activeOrder: order, tripStatus: status, distanceToTarget: dist, eta: currentEta } = tripRef.current;
        if (!__DEV__ && Number.isFinite(dist) && dist <= 100 && !autoArrived.current[status]) {
          if (status === "PICKING_UP") {
            autoArrived.current[status] = true;
            orderManager.reachPickup().catch(() => (autoArrived.current[status] = false));
          } else if (status === "PICKED_UP" && !isTaxiActiveOrder(order) && !isPorterActiveOrder(order)) {
            autoArrived.current[status] = true;
            orderManager.reachDrop().catch(() => (autoArrived.current[status] = false));
          }
        }
        if (dist > 200) autoArrived.current[status] = false;
        const moved = lastCoord.current ? getHaversineDistance(lat, lng, lastCoord.current.lat, lastCoord.current.lng) : 1000;
        if (moved >= 25 || now - lastSentAt.current >= 7000) {
          lastSentAt.current = now;
          lastCoord.current = { lat, lng };
          updateLocation(lat, lng, true, { heading: heading || 0, speed: speed || 0, accuracy }).catch(() => {});
          const orderId = order?.rideId || order?._id || order?.id || order?.orderId;
          if (orderId) {
            emitLocation({ lat, lng, heading: heading || 0, speed: speed || 0, accuracy, orderId, userId: order?.userId || null, status: "on_the_way", polyline: routePolyline.current, eta: currentEta });
          }
        }
      });
    })();
    const heartbeat = setInterval(() => {
      if (Date.now() - lastSentAt.current >= 15000 && lastCoord.current) {
        lastSentAt.current = Date.now();
        updateLocation(lastCoord.current.lat, lastCoord.current.lng, true, { heading: 0, speed: 0, accuracy: null }).catch(() => {});
      }
    }, 10000);
    return () => {
      cancelled = true;
      sub?.remove();
      clearInterval(heartbeat);
    };
  }, [isOnline, setRiderLocation, emitLocation]);

  // One fix even while offline so the map is centred on the rider.
  useEffect(() => {
    Location.getForegroundPermissionsAsync()
      .then((p) => (p.status === "granted" ? Location.getLastKnownPositionAsync() : null))
      .then((pos) => {
        if (pos && !useDeliveryStore.getState().riderLocation) setRiderLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude, heading: pos.coords.heading || 0 });
      })
      .catch(() => {});
  }, [setRiderLocation]);

  const goOnline = useCallback(async (confirmPass = false) => {
    const state = useDeliveryStore.getState();
    if (!state.resolveActiveVehicleId()) {
      seedFromProfile(profile || user);
      if (!useDeliveryStore.getState().resolveActiveVehicleId()) {
        toast.error("Add a vehicle to your profile before going online");
        router.push("/profile/details");
        return false;
      }
    }
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") {
      setLocationDenied(true);
      toast.error("Location permission denied. Please allow location access.");
      return false;
    }
    await updateAvailability(true, { confirmPass, activeModule: useDeliveryStore.getState().resolveActiveModule() || undefined });
    setOnline(true);
    if (!walletGate.canReceiveOrders && walletGate.minWalletToReceiveOrders > 0) {
      toast(`You're online, but add ₹${walletGate.walletShortfall.toFixed(0)} to receive orders.`);
    }
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
      .then((pos) => {
        setRiderLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude, heading: pos.coords.heading || 0 });
        updateLocation(pos.coords.latitude, pos.coords.longitude, true).catch(() => {});
      })
      .catch(() => {});
    return true;
  }, [profile, user, setOnline, walletGate, setRiderLocation]);

  const toggleOnline = useCallback(async () => {
    if (toggling) return;
    setToggling(true);
    try {
      if (useDeliveryStore.getState().isOnline) {
        await updateAvailability(false);
        setOnline(false);
      } else {
        await goOnline(false);
      }
    } catch (err) {
      const msg = err?.data?.message || err?.message || "";
      if (msg === "CASH_LIMIT_EXCEEDED") setCashLimitOpen(true);
      else if (msg === "PASS_REQUIRED") {
        try {
          setPass(await getSubscriptionEligibility());
        } catch {
          toast.error("Could not load subscription details");
        }
      } else toast.error(msg || "Failed to update status");
    } finally {
      setToggling(false);
    }
  }, [toggling, goOnline, setOnline]);

  const confirmPass = async () => {
    setToggling(true);
    try {
      await goOnline(true);
      setPass(null);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to go online"));
    } finally {
      setToggling(false);
    }
  };

  const feedAccept = async (order) => {
    setFeedBusyId(getFeedRequestId(order));
    try {
      await acceptIncoming(order);
    } finally {
      setFeedBusyId(null);
    }
  };
  const feedDecline = async (order) => {
    setFeedBusyId(getFeedRequestId(order));
    try {
      await rejectIncoming(order);
    } finally {
      setFeedBusyId(null);
    }
  };

  const center = () => {
    const loc = useDeliveryStore.getState().riderLocation;
    if (loc) mapRef.current?.panTo({ lat: parseFloat(loc.lat), lng: parseFloat(loc.lng) });
  };

  const photo = assetUrl(profile?.profileImage?.url || (typeof profile?.profilePhoto === "string" && profile.profilePhoto) || profile?.documents?.photo);
  const vehicleLabel = activeVehicle?.master?.name || activeVehicle?.name || activeVehicle?.type || "Vehicle";
  const vehicleReg = activeVehicle?.registrationNumber || (activeVehicle?.type ? activeVehicle.type[0].toUpperCase() + activeVehicle.type.slice(1) : "");
  const kmLabel = Number.isFinite(distanceToTarget) ? (distanceToTarget / 1000).toFixed(1) : "--";
  const etaLabel = eta ? String(eta) : "--";
  const emergencyOptions = [
    { title: "Medical Emergency", subtitle: "Call an ambulance", phone: emergency.medicalEmergency, color: "#DC2626" },
    { title: "Accident Helpline", subtitle: "Report an accident", phone: emergency.accidentHelpline, color: "#DC2626" },
    { title: "Contact Police", subtitle: "Nearest police support", phone: emergency.contactPolice, color: "#2563EB" },
    { title: "Insurance", subtitle: "Policy & claim help", phone: emergency.insurance, color: "#16A34A" },
  ];
  const showTripSheet = activeOrder && !isMinimized && tripStatus !== "COMPLETED";
  const returnTrip = isReturnPickupTrip(activeOrder);

  const renderTripSheet = () => {
    const minimize = () => setIsMinimized(true);
    if (isTaxiTrip) {
      if (!["PICKING_UP", "REACHED_PICKUP", "PICKED_UP", "REACHED_DROP", "AWAITING_PAYMENT"].includes(tripStatus)) return null;
      return (
        <TaxiRideSheet
          order={activeOrder}
          status={tripStatus}
          isWithinRange={isWithinRange}
          distanceToTarget={distanceToTarget}
          eta={eta}
          onArrivedPickup={orderManager.taxiArrivePickup}
          onStartTrip={orderManager.taxiStartTrip}
          onReachDrop={orderManager.taxiReachDrop}
          onCompleteTrip={orderManager.taxiCompleteTrip}
          onCreateQr={orderManager.taxiCreateCollectQr}
          onCollectCash={orderManager.taxiCollectCash}
          onRefreshPayment={orderManager.taxiRefreshPayment}
          onMinimize={minimize}
        />
      );
    }
    if (tripStatus === "PICKING_UP" || tripStatus === "REACHED_PICKUP") {
      return (
        <PickupActionSheet
          order={activeOrder}
          status={tripStatus}
          isWithinRange={isWithinRange}
          distanceToTarget={distanceToTarget}
          eta={eta}
          onReachedPickup={orderManager.reachPickup}
          onPickedUp={(bill, extra) => orderManager.pickUpOrder(bill, extra)}
          onMinimize={minimize}
        />
      );
    }
    if (tripStatus === "LOADING" && isPorterTrip) return <PorterLoadingSheet trip={activeOrder} onLoaded={orderManager.confirmParcelLoaded} onMinimize={minimize} />;
    if (["PICKED_UP", "REACHED_DROP", "AWAITING_PAYMENT"].includes(tripStatus)) {
      if (isPorterTrip) {
        return (
          <PorterDropSheet
            order={activeOrder}
            status={tripStatus}
            isWithinRange={isWithinRange}
            distanceToTarget={distanceToTarget}
            eta={eta}
            onReachDrop={orderManager.reachDrop}
            onCollectCash={orderManager.porterCollectCash}
            onCreateQr={orderManager.porterCreateCollectQr}
            onRefreshPayment={orderManager.porterRefreshPayment}
            onCompleteTrip={(otp) => orderManager.completeDelivery(otp)}
            onMinimize={minimize}
          />
        );
      }
      if (tripStatus === "PICKED_UP") {
        const labels = getReturnPickupStopLabels();
        return (
          <TripSheet onMinimize={minimize}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 24 }}>
              <Image source={{ uri: assetUrl(activeOrder?.user?.logo || activeOrder?.user?.profileImage) || "https://cdn-icons-png.flaticon.com/512/1275/1275302.png" }} style={{ width: 64, height: 64, borderRadius: 16, borderWidth: 1, borderColor: SLATE[100] }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 22, fontWeight: "700" }}>{returnTrip ? labels.dropLabel.toUpperCase() : "HANDOVER DROP"}</Text>
                {returnTrip ? (
                  <>
                    <Text style={{ fontSize: 14, fontWeight: "700", marginTop: 4 }}>{activeOrder?.dropPoint?.sourceName || activeOrder?.storeName || activeOrder?.sellerName || "Seller"}</Text>
                    <Text style={{ fontSize: 12, color: SLATE[500] }} numberOfLines={2}>{activeOrder?.dropPoint?.address || activeOrder?.storeAddress || activeOrder?.restaurantAddress || "Seller address"}</Text>
                  </>
                ) : (
                  <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }} numberOfLines={2}>{activeOrder?.customerAddress || ""}</Text>
                )}
                <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1.5, marginTop: 6, color: isWithinRange ? "#16A34A" : "#EF4444" }}>
                  {isWithinRange ? "READY - SWIPE TO ARRIVE √" : `${kmLabel} KM • ${etaLabel} MIN ARRIVAL`}
                </Text>
              </View>
            </View>
            {activeOrder?.note ? (
              <View style={{ backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FEE2E2", borderRadius: 24, padding: 16, marginBottom: 20, flexDirection: "row", gap: 12 }}>
                <Package size={20} color="#EF4444" />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 10, fontWeight: "900", color: "#DC2626", letterSpacing: 2 }}>DROP MESSAGE</Text>
                  <Text style={{ fontSize: 14, fontWeight: "700", marginTop: 4 }}>{`"${activeOrder.note}"`}</Text>
                </View>
              </View>
            ) : null}
            <ActionSlider label="Slide to Arrive" successLabel="Arrived ✓" disabled={!isWithinRange} onConfirm={orderManager.reachDrop} />
          </TripSheet>
        );
      }
      return (
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <Pressable onPress={() => setShowVerification(true)} style={styles.verifyBtn}>
            <CheckCircle2 size={24} color="#fff" />
            <Text style={{ color: "#fff", fontWeight: "700", letterSpacing: 2 }}>VERIFY & COMPLETE</Text>
          </Pressable>
        </View>
      );
    }
    return null;
  };

  return (
    <View style={{ flex: 1, backgroundColor: SLATE[100] }}>
      <LiveMap
        ref={mapRef}
        zoom={zoom}
        onMapPress={() => {
          if (activeOrder || incomingOrder) setIsMinimized(true);
        }}
        onRoute={(r) => {
          routePolyline.current = r?.encoded || null;
          setRouteEtaMin(r?.durationSec ? Math.max(1, Math.round(r.durationSec / 60)) : null);
        }}
        onPath={(path) => {
          lastRoutePath.current = path;
          if (!simModeRef.current || sim.current.index > 0 || sim.current.progress > 0) return;
          setSimPath(path);
        }}
        simPath={simPath}
        simIndex={simIndex}
        simLocked={simLocked}
      />

      <View style={[styles.header, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <DriverModuleSwitcher onSwitched={refreshOffers} />
        {!walletGate.canReceiveOrders && walletGate.minWalletToReceiveOrders > 0 ? (
          <Pressable onPress={() => setTopupOpen(true)} style={styles.walletBanner}>
            <Text style={{ fontSize: 12, fontWeight: "900", color: "#78350F" }}>Add ₹{walletGate.walletShortfall.toFixed(0)} to receive orders</Text>
            <Text style={{ fontSize: 11, fontWeight: "500", color: "rgba(146,64,14,0.8)", marginTop: 2 }}>Keep ₹{walletGate.minWalletToReceiveOrders.toFixed(0)} in wallet. Tap to deposit.</Text>
          </Pressable>
        ) : null}

        <View style={styles.card}>
          <Pressable onPress={() => setExpanded((v) => !v)} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10 }}>
            <Pressable onPress={() => router.push("/profile")} style={styles.avatar} accessibilityLabel="Open profile">
              {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Text style={{ color: colors.primary, fontWeight: "700" }}>{(profile?.name || "D")[0].toUpperCase()}</Text>}
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: "#fff", fontSize: 14, fontWeight: "600" }} numberOfLines={1}>{profile?.name || (isTaxiModule ? "Taxi Partner" : "Delivery Partner")}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: isOnline ? "#34D399" : SLATE[400] }} />
                <Text style={{ color: "rgba(255,255,255,0.55)", fontSize: 11 }} numberOfLines={1}>
                  {activeOrder ? "On an active trip" : isOnline ? `Online · ${getModuleShortLabel(workModule || "food")} requests` : "Offline · go online to earn"}
                </Text>
              </View>
            </View>
            <Pressable onPress={toggleOnline} disabled={toggling} style={[styles.toggle, { backgroundColor: isOnline ? "#10B981" : SLATE[500] }]} accessibilityRole="switch" accessibilityState={{ checked: isOnline }}>
              {toggling ? (
                <ActivityIndicator size="small" color="#fff" style={{ flex: 1 }} />
              ) : (
                <>
                  <Text style={[styles.toggleText, isOnline ? { left: 6, right: 30 } : { left: 30, right: 6 }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>{isOnline ? "ONLINE" : "OFFLINE"}</Text>
                  <View style={[styles.knob, { transform: [{ translateX: isOnline ? 46 : 0 }] }]} />
                </>
              )}
            </Pressable>
            <Pressable onPress={refreshAll} disabled={manualRefreshing} style={styles.bell} accessibilityLabel="Refresh">
              {manualRefreshing ? <ActivityIndicator size="small" color="#fff" /> : <RefreshCw size={16} color="#fff" />}
            </Pressable>
            <Pressable onPress={() => router.push("/notifications")} style={styles.bell} accessibilityLabel="Notifications">
              <Bell size={16} color="#fff" />
              {unread > 0 ? <View style={styles.dot} /> : null}
            </Pressable>
            <ChevronDown size={20} color="rgba(255,255,255,0.5)" style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }} />
          </Pressable>

          {expanded ? (
            <>
              {!activeOrder && activeVehicle ? (
                <View style={{ paddingHorizontal: 12, paddingBottom: 10 }}>
                  <Pressable onPress={() => router.push("/profile/details")} style={styles.vehicle}>
                    <View style={styles.vehicleIcon}>{activeVehicle.type === "bicycle" ? <Bike size={16} color="#fff" /> : <Truck size={16} color="#fff" />}</View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: "#fff", fontSize: 12, fontWeight: "600" }} numberOfLines={1}>{vehicleLabel}</Text>
                      <Text style={{ color: "rgba(255,255,255,0.45)", fontSize: 10 }} numberOfLines={1}>{vehicleReg || "Tap to change vehicle"}</Text>
                    </View>
                    <Text style={{ color: "rgba(255,255,255,0.4)", fontSize: 10, fontWeight: "600" }}>Change</Text>
                  </Pressable>
                </View>
              ) : null}
              {activeOrder ? (
                <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingBottom: 10 }}>
                  <View style={[styles.metric, { backgroundColor: colors.primary }]}>
                    <View>
                      <Text style={styles.metricLabel}>DISTANCE</Text>
                      <Text style={styles.metricValue}>{kmLabel}<Text style={styles.metricUnit}> km</Text></Text>
                    </View>
                    <Navigation2 size={16} color="rgba(255,255,255,0.9)" style={{ transform: [{ rotate: "45deg" }] }} />
                  </View>
                  <View style={[styles.metric, { backgroundColor: "#10B981" }]}>
                    <View>
                      <Text style={styles.metricLabel}>ETA</Text>
                      <Text style={styles.metricValue}>{etaLabel}<Text style={styles.metricUnit}> min</Text></Text>
                    </View>
                    <Clock size={16} color="rgba(255,255,255,0.9)" />
                  </View>
                </View>
              ) : null}
              <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.05)", backgroundColor: "rgba(255,255,255,0.05)", paddingVertical: 10 }}>
                <Pressable onPress={() => setSosOpen(true)} style={styles.footerBtn}>
                  <AlertTriangle size={14} color="#F87171" />
                  <Text style={{ color: "#F87171", fontSize: 11, fontWeight: "700", letterSpacing: 0.6 }}>SOS</Text>
                </Pressable>
                <View style={{ width: 1, height: 16, backgroundColor: "rgba(255,255,255,0.1)" }} />
                <Pressable onPress={() => router.push("/help/id-card")} style={styles.footerBtn}>
                  <Contact size={14} color={SLATE[300]} />
                  <Text style={{ color: SLATE[300], fontSize: 11, fontWeight: "700", letterSpacing: 0.6 }}>ID CARD</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </View>

        {isSimMode ? (
          <View style={styles.simBanner}>
            <View style={styles.simIcon}>
              <Play size={14} color="#fff" fill="#fff" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: "#F87171", fontSize: 10, fontWeight: "700", letterSpacing: 0.6 }}>SIMULATION ON</Text>
              <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 11 }} numberOfLines={1}>{activeOrder ? "Following route for testing" : "Accept an order to follow its route"}</Text>
            </View>
            <Pressable onPress={() => setIsSimMode(false)} style={styles.simStop}>
              <Text style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>STOP</Text>
            </Pressable>
          </View>
        ) : null}

        {isOnline && locationDenied ? (
          <Pressable onPress={() => Linking.openSettings()} style={[styles.walletBanner, { borderColor: "#FECACA", backgroundColor: "#FEF2F2" }]}>
            <Text style={{ fontSize: 12, fontWeight: "900", color: "#991B1B" }}>Location is off</Text>
            <Text style={{ fontSize: 11, color: "#B91C1C", marginTop: 2 }}>Allow location so customers can track you and you get nearby orders. Tap to open settings.</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.mapControls}>
        <View style={{ borderRadius: 16, backgroundColor: "#fff", borderWidth: 1, borderColor: SLATE[200], overflow: "hidden" }}>
          <Pressable onPress={() => setZoom((z) => Math.min(20, z + 1))} style={styles.zoomBtn} accessibilityLabel="Zoom in">
            <Plus size={20} color={SLATE[900]} />
          </Pressable>
          <View style={{ height: 1, backgroundColor: SLATE[100] }} />
          <Pressable onPress={() => setZoom((z) => Math.max(8, z - 1))} style={styles.zoomBtn} accessibilityLabel="Zoom out">
            <Minus size={20} color={SLATE[900]} />
          </Pressable>
        </View>
        <Pressable onPress={center} style={styles.centerBtn} accessibilityLabel="Center on my location">
          <LocateFixed size={20} color={SLATE[900]} />
        </Pressable>
        <Pressable onPress={toggleSim} style={[styles.centerBtn, isSimMode && { backgroundColor: "#EF4444", borderColor: "#F87171" }]} accessibilityLabel="Toggle simulation" accessibilityState={{ checked: isSimMode }}>
          <Play size={16} color={isSimMode ? "#fff" : "#059669"} fill={isSimMode ? "#fff" : "#059669"} style={{ marginLeft: 2 }} />
        </Pressable>
      </View>

      {!activeOrder ? (
        <View style={styles.bottom}>
          <DriverFeedPanel
            isOnline={isOnline}
            offers={offerQueue}
            loading={offersLoading}
            error={offersError}
            onRetry={refreshOffers}
            refreshing={manualRefreshing}
            onRefresh={refreshAll}
            onGoOnline={toggleOnline}
            onAccept={feedAccept}
            onDecline={feedDecline}
            onOpenOffer={() => setIsMinimized(false)}
            busyOrderId={feedBusyId}
            variant={isTaxiModule ? "taxi" : "default"}
          />
        </View>
      ) : null}

      {showTripSheet ? <View style={styles.bottom}>{renderTripSheet()}</View> : null}
      {activeOrder && showVerification && tripStatus !== "COMPLETED" ? (
        <DeliveryVerificationSheet
          order={activeOrder}
          onClose={() => setShowVerification(false)}
          onComplete={async (...args) => {
            const res = await orderManager.completeDelivery(...args);
            setShowVerification(false);
            return res;
          }}
        />
      ) : null}
      {tripStatus === "COMPLETED" && activeOrder ? (
        <OrderSummary
          order={activeOrder}
          onDone={() => {
            orderManager.resetTrip();
            refreshWalletGate();
          }}
        />
      ) : null}

      {isMinimized && tripStatus !== "COMPLETED" && (activeOrder || incomingOrder) ? (
        <View style={[styles.bottom, { paddingHorizontal: 16, paddingBottom: 12 }]}>
          <Pressable onPress={() => setIsMinimized(false)} style={styles.minimized}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1.5, color: isTaxiTrip ? colors.primary : isPorterTrip ? "#2F6BFF" : SLATE[400] }}>
                {isTaxiTrip ? "RIDE IN PROGRESS" : isPorterTrip ? "PARCEL TRIP IN PROGRESS" : activeOrder ? "ORDER ACTION PENDING" : "NEW REQUEST WAITING"}
              </Text>
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#fff" }}>
                {isTaxiTrip ? "Tap to open ride panel" : isPorterTrip ? "Tap to open parcel panel" : activeOrder ? "Tap to open delivery panel" : "Tap to review the offer"}
              </Text>
            </View>
            <View style={{ backgroundColor: colors.primary, padding: 8, borderRadius: 12 }}>
              <Plus size={20} color="#fff" />
            </View>
          </Pressable>
        </View>
      ) : null}

      <Sheet visible={sosOpen} onClose={() => setSosOpen(false)} title="EMERGENCY HELP">
        <View style={{ gap: 12, paddingBottom: 8 }}>
          {emergencyOptions.map((o) => (
            <Pressable
              key={o.title}
              onPress={() => {
                const num = String(o.phone || "").replace(/\D/g, "");
                if (num) Linking.openURL(`tel:${num}`);
                else toast.error("Number not configured");
              }}
              style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 16, padding: 16, backgroundColor: SLATE[50], borderRadius: 16 }, pressed && { backgroundColor: SLATE[100] }]}
            >
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}>
                <AlertTriangle size={22} color={o.color} />
              </View>
              <View>
                <Text style={{ fontWeight: "700" }}>{o.title}</Text>
                <Text style={{ fontSize: 12, color: SLATE[500] }}>{o.subtitle}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </Sheet>

      <Modal visible={Boolean(pass)} transparent animationType="fade" onRequestClose={() => setPass(null)}>
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialog}>
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 8, backgroundColor: "#EF4444" }} />
            <View style={[styles.dialogIcon, { backgroundColor: "#FEF2F2" }]}>
              <Zap size={40} color="#DC2626" />
            </View>
            <Text style={styles.dialogTitle}>Go Online &{"\n"}Activate Pass?</Text>
            <Text style={styles.dialogText}>
              Going online will activate your One-Day Pass.{"\n\n"}
              <Text style={{ fontWeight: "900" }}>₹{pass?.deductionAmount || 20}</Text> will be deducted from your Subscription Wallet.
            </Text>
            <View style={{ alignSelf: "stretch", backgroundColor: SLATE[50], borderRadius: 24, padding: 18, gap: 10, marginBottom: 24, borderWidth: 1, borderColor: SLATE[100] }}>
              {["Receive delivery requests", "Stay active for today", "One-time deduction only"].map((t) => (
                <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#22C55E", alignItems: "center", justifyContent: "center" }}>
                    <CheckCircle2 size={12} color="#fff" />
                  </View>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: SLATE[600] }}>{t}</Text>
                </View>
              ))}
            </View>
            <Pressable onPress={confirmPass} disabled={toggling} style={styles.dialogBtn}>
              {toggling ? <ActivityIndicator color="#fff" /> : <ShieldCheck size={22} color="#fff" />}
              <Text style={{ color: "#fff", fontWeight: "900", fontSize: 16 }}>Go Online</Text>
            </Pressable>
            <Pressable onPress={() => setPass(null)} disabled={toggling} style={{ paddingVertical: 10 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[400], letterSpacing: 2 }}>CANCEL</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={cashLimitOpen} transparent animationType="fade" onRequestClose={() => setCashLimitOpen(false)}>
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialog}>
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 8, backgroundColor: "#F43F5E" }} />
            <View style={[styles.dialogIcon, { backgroundColor: "#FFF1F2" }]}>
              <AlertTriangle size={40} color="#E11D48" />
            </View>
            <Text style={styles.dialogTitle}>Cash Limit Reached</Text>
            <Text style={styles.dialogText}>Please deposit your pending cash amount before going online to receive new orders.</Text>
            <Pressable
              onPress={() => {
                setCashLimitOpen(false);
                router.push("/pocket");
              }}
              style={styles.dialogBtn}
            >
              <Text style={{ color: "#fff", fontWeight: "900", fontSize: 16 }}>Acknowledge</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <WalletTopupSheet
        open={topupOpen}
        onClose={() => setTopupOpen(false)}
        pocketBalance={walletGate.pocketBalance}
        minWalletToReceiveOrders={walletGate.minWalletToReceiveOrders}
        shortfall={walletGate.walletShortfall}
        onSuccess={refreshWalletGate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: 12, gap: 8, zIndex: 20 },
  walletBanner: { borderRadius: 16, borderWidth: 1, borderColor: "#FDE68A", backgroundColor: "#FFFBEB", paddingHorizontal: 12, paddingVertical: 10 },
  card: { borderRadius: 16, backgroundColor: DARK, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", overflow: "hidden", boxShadow: "0px 10px 24px rgba(0,0,0,0.2)" },
  avatar: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", overflow: "hidden", backgroundColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center" },
  toggle: { width: 82, height: 32, borderRadius: 16, padding: 4, justifyContent: "center" },
  toggleText: { position: "absolute", textAlign: "center", fontSize: 9, fontWeight: "700", color: "#fff", letterSpacing: 0.5 },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: "#fff" },
  bell: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.1)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", top: 7, right: 7, width: 8, height: 8, borderRadius: 4, backgroundColor: "#EF4444", borderWidth: 1, borderColor: "#111827" },
  vehicle: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", paddingHorizontal: 10, paddingVertical: 8 },
  vehicleIcon: { width: 32, height: 32, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center" },
  metric: { flex: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  metricLabel: { fontSize: 10, fontWeight: "600", color: "rgba(255,255,255,0.8)", letterSpacing: 0.6 },
  metricValue: { fontSize: 18, fontWeight: "700", color: "#fff", marginTop: 2 },
  metricUnit: { fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.8)" },
  footerBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  simBanner: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "rgba(2,6,23,0.9)", borderRadius: 16, padding: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" },
  simIcon: { width: 32, height: 32, borderRadius: 8, backgroundColor: "#EF4444", alignItems: "center", justifyContent: "center" },
  simStop: { backgroundColor: "rgba(255,255,255,0.1)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  mapControls: { position: "absolute", right: 12, top: "42%", gap: 10, zIndex: 10 },
  zoomBtn: { padding: 12 },
  centerBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: "#fff", borderWidth: 1, borderColor: SLATE[200], alignItems: "center", justifyContent: "center" },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 30 },
  verifyBtn: { backgroundColor: "#22C55E", borderRadius: 16, paddingVertical: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, boxShadow: "0px 10px 20px rgba(34,197,94,0.3)" },
  minimized: { borderRadius: 16, paddingVertical: 14, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "rgba(15,23,42,0.95)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" },
  dialogBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", padding: 16 },
  dialog: { width: "100%", maxWidth: 384, backgroundColor: "#fff", borderRadius: 40, padding: 32, alignItems: "center", overflow: "hidden" },
  dialogIcon: { width: 80, height: 80, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: 20 },
  dialogTitle: { fontSize: 24, fontWeight: "900", textAlign: "center", marginBottom: 8 },
  dialogText: { fontSize: 14, color: SLATE[500], textAlign: "center", lineHeight: 21, marginBottom: 24 },
  dialogBtn: { alignSelf: "stretch", height: 56, borderRadius: 24, backgroundColor: SLATE[900], flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 6 },
});
