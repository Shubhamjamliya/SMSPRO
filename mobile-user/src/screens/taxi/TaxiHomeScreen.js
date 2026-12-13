// Web Taxi Home (/taxi): pick pickup and drop, compare fares per vehicle, book, then follow the
// ride (finding → driver → trip → payment). The web page is one screen driven by ride status and
// polls the ride every few seconds; this does the same. Promo codes are typed (no suggestion
// list). SOS and support open the app-wide screens. Not ported: surge preview, in-ride chat,
// drop-off route line.
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Linking, View } from "react-native";
import { router } from "expo-router";
import { Phone } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import {
  Card, Divider, EmptyState, Field, KeyValue, Loader, Page, PrimaryButton, Section, SLATE, StatusPill, errorMessage, rupees, useAction,
} from "../../components/kit";
import LiveMap from "../../components/kit/LiveMap";
import SitePicker from "../../components/kit/SitePicker";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import { payAndVerify } from "../../lib/razorpay";
import taxi, { isActiveRide, rideTotal } from "../../api/taxi";

const hasPin = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng);
const point = (p) => ({ address: p.address || "Selected location", lat: p.lat, lng: p.lng });
const CANCELLABLE = ["requested", "searching", "assigned", "arriving", "arrived"];

const STATUS_TEXT = {
  requested: "Looking for nearby drivers",
  searching: "Looking for nearby drivers",
  assigned: "Driver is on the way",
  arriving: "Driver is arriving",
  arrived: "Driver has arrived",
  in_progress: "Trip in progress",
  awaiting_payment: "Trip ended. Payment due",
};

function BookingFlow({ onBooked }) {
  const { location } = useAppLocation();
  const [pickup, setPickup] = useState(null);
  const [drop, setDrop] = useState(null);
  const [quotes, setQuotes] = useState(null);
  const [vehicleId, setVehicleId] = useState(null);
  const [code, setCode] = useState("");
  const [coupon, setCoupon] = useState(null);
  const [busy, run] = useAction();
  const [couponBusy, runCoupon] = useAction();

  // Default pickup to the current location until the user picks one.
  const pickupPoint = hasPin(pickup)
    ? pickup
    : Number.isFinite(Number(location?.latitude))
      ? { address: location?.formattedAddress || location?.address || "Current location", lat: Number(location.latitude), lng: Number(location.longitude) }
      : null;

  const reset = () => {
    setQuotes(null);
    setCoupon(null);
  };

  const getFares = () =>
    run(async () => {
      if (!hasPin(pickupPoint)) throw new Error("Choose your pickup point.");
      if (!hasPin(drop)) throw new Error("Choose where you are going.");
      const vehicles = await taxi.getVehicleTypes();
      if (!vehicles.length) throw new Error("No vehicles available right now.");
      const body = { pickup: point(pickupPoint), drop: point(drop) };
      const results = await Promise.all(
        vehicles.map(async (v) => {
          const id = String(v.id || v._id);
          try {
            const quote = await taxi.quote({ ...body, vehicleTypeId: id });
            return { id, name: v.name, description: v.description, quote, fare: Number(quote?.fareEstimateTotal ?? quote?.fare?.total ?? 0), ok: true };
          } catch (e) {
            return { id, name: v.name, ok: false, message: errorMessage(e, "Unavailable") };
          }
        }),
      );
      const ok = results.filter((r) => r.ok);
      if (!ok.length) throw new Error(results[0]?.message || "No vehicles available for this route.");
      setQuotes(results);
      setVehicleId(ok.sort((a, b) => a.fare - b.fare)[0].id);
    });

  const book = () =>
    run(async () => {
      const chosen = quotes.find((q) => q.id === vehicleId);
      const ride = await taxi.createRide({
        pickup: point(pickupPoint),
        drop: point(drop),
        vehicleTypeId: vehicleId,
        paymentMethod: "cash",
        couponCode: coupon?.code || undefined,
        ...(chosen?.quote?.distanceKm ? { distanceKm: chosen.quote.distanceKm, durationMin: chosen.quote.durationMin } : {}),
      }).catch(async (e) => {
        // A ride may already be running (e.g. a retry): resume it.
        if (String(e?.response?.data?.message || "").toLowerCase().includes("already have an active ride")) {
          const existing = await taxi.getActiveRide();
          if (existing) return existing;
        }
        throw e;
      });
      toast.success(`Ride ${ride?.rideNumber || ""} requested`);
      onBooked(ride);
    });

  const chosen = quotes?.find((q) => q.id === vehicleId);
  const payable = coupon && Number.isFinite(Number(coupon.finalTotal)) ? Number(coupon.finalTotal) : chosen?.fare;

  const applyCoupon = () =>
    runCoupon(async () => {
      const c = code.trim().toUpperCase();
      if (!c) throw new Error("Enter a promo code.");
      const preview = await taxi.previewCoupon({
        code: c,
        fareTotal: chosen.fare,
        platformFee: Number(chosen.quote?.fare?.platformFee || 0),
        vehicleTypeId: vehicleId,
        zoneId: chosen.quote?.zoneId || undefined,
      });
      setCoupon({ ...preview, code: preview?.code || c });
    }, { success: "Promo applied." });

  return (
    <>
      <Section title="Pickup" style={{ marginTop: 0 }}>
        <SitePicker value={pickupPoint} onPick={(p) => { setPickup(p); reset(); }} label="Search pickup point" height={160} />
      </Section>
      <Section title="Where to?">
        <SitePicker value={drop} onPick={(p) => { setDrop(p); reset(); }} label="Search destination" height={160} />
      </Section>
      {quotes ? (
        <Section title="Choose a ride">
          <View style={{ gap: 10 }}>
            {quotes.map((q) => (
              <Card key={q.id} onPress={q.ok ? () => { setVehicleId(q.id); setCoupon(null); } : undefined} style={q.id === vehicleId ? { borderColor: "#FF6A00", borderWidth: 2 } : q.ok ? null : { opacity: 0.5 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "800", color: SLATE[900] }}>{q.name}</Text>
                    <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>
                      {q.ok ? `${Number(q.quote?.distanceKm || 0).toFixed(1)} km · ${Math.round(q.quote?.durationMin || 0)} min` : q.message}
                    </Text>
                  </View>
                  {q.ok ? <Text style={{ fontSize: 16, fontWeight: "800", color: SLATE[900] }}>{rupees(q.fare)}</Text> : null}
                </View>
              </Card>
            ))}
          </View>
          <Card style={{ marginTop: 12 }}>
            {coupon ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Text style={{ flex: 1, fontWeight: "700", color: "#15803D" }}>
                  {coupon.code} applied · you save {rupees(coupon.discountAmount)}
                </Text>
                <Text style={{ color: "#DC2626", fontWeight: "700" }} onPress={() => setCoupon(null)}>Remove</Text>
              </View>
            ) : (
              <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
                <Field placeholder="Promo code" value={code} onChangeText={setCode} autoCapitalize="characters" style={{ flex: 1 }} />
                <PrimaryButton title="Apply" variant="outline" loading={couponBusy} disabled={!chosen?.ok} onPress={applyCoupon} />
              </View>
            )}
          </Card>
          <View style={{ marginTop: 16 }}>
            <PrimaryButton title={`Book ${chosen?.name || "ride"} · ${rupees(payable)}`} loading={busy} onPress={book} />
            <Text style={{ fontSize: 11, color: SLATE[500], textAlign: "center", marginTop: 8 }}>Pay the driver in cash, or pay in the app when the trip ends.</Text>
          </View>
        </Section>
      ) : (
        <View style={{ marginTop: 18 }}>
          <PrimaryButton title="See fares" loading={busy} disabled={!hasPin(drop)} onPress={getFares} />
        </View>
      )}
    </>
  );
}

function RideView({ ride, onChange, onGone }) {
  const { user } = useAuth();
  const [busy, run] = useAction();
  const status = String(ride.status || "").toLowerCase();
  const driver = ride.driver;
  const driverPos = ride.lastDriverLocation
    ? { lat: Number(ride.lastDriverLocation.lat ?? ride.lastDriverLocation.coordinates?.[1]), lng: Number(ride.lastDriverLocation.lng ?? ride.lastDriverLocation.coordinates?.[0]) }
    : null;

  const cancel = () =>
    Alert.alert("Cancel ride?", "A cancellation fee may apply once a driver is on the way.", [
      { text: "Keep ride", style: "cancel" },
      {
        text: "Cancel ride",
        style: "destructive",
        onPress: () =>
          run(async () => {
            await taxi.cancelRide(ride.id, { reason: "Cancelled by rider" });
            onGone("Ride cancelled.");
          }),
      },
    ]);

  const payWallet = () =>
    run(async () => {
      onChange(await taxi.payWithWallet(ride.id));
      toast.success("Paid with wallet.");
    });

  const payOnline = () =>
    run(async () => {
      const razorpay = await taxi.createRazorpayOrder(ride.id);
      const outcome = await payAndVerify({
        razorpay,
        prefill: { name: user?.name, phone: user?.phone },
        description: `Taxi fare · ${ride.rideNumber || ""}`,
        verify: (p) => taxi.verifyRazorpay(ride.id, p),
      });
      if (outcome.status === "paid") {
        onChange(outcome.result);
        toast.success("Payment successful.");
      } else {
        toast(outcome.cancelled ? "Payment not completed." : outcome.message);
      }
    });

  const paid = ride.payment?.status === "paid" || ride.payment?.status === "success";

  return (
    <>
      <LiveMap
        height={220}
        follow={false}
        trail={[ride.pickup, ride.drop].filter(Boolean).map((p) => ({ lat: Number(p.lat ?? p.location?.coordinates?.[1]), lng: Number(p.lng ?? p.location?.coordinates?.[0]) }))}
        position={driverPos && Number.isFinite(driverPos.lat) ? driverPos : undefined}
      />
      <Card style={{ marginTop: 12 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text style={{ fontSize: 16, fontWeight: "800", color: SLATE[900], flex: 1 }}>{STATUS_TEXT[status] || status}</Text>
          <StatusPill status={status} />
        </View>
        {ride.rideNumber ? <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 4 }}>Ride {ride.rideNumber}</Text> : null}
      </Card>

      {driver ? (
        <Section title="Your driver">
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "800", color: SLATE[900] }}>{driver.name || "Driver"}</Text>
                <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>
                  {[ride.vehicleType?.name, driver.vehicleNumber || driver.vehicle?.number].filter(Boolean).join(" · ")}
                </Text>
              </View>
              {driver.phone ? (
                <PrimaryButton title="Call" left={<Phone size={16} color="#fff" />} onPress={() => Linking.openURL(`tel:${driver.phone}`)} />
              ) : null}
            </View>
          </Card>
        </Section>
      ) : null}

      {ride.rideOtp && ["assigned", "arriving", "arrived"].includes(status) ? (
        <Section title="Share this PIN with your driver">
          <Card>
            <Text style={{ fontSize: 30, fontWeight: "800", letterSpacing: 8, textAlign: "center", color: SLATE[900] }}>{ride.rideOtp}</Text>
          </Card>
        </Section>
      ) : null}

      <Section title="Trip">
        <Card>
          <KeyValue label="Pickup" value={ride.pickup?.address || "-"} />
          <KeyValue label="Drop" value={ride.drop?.address || "-"} />
          <Divider />
          <KeyValue label={status === "awaiting_payment" || paid ? "Fare" : "Estimated fare"} value={rupees(rideTotal(ride))} strong />
        </Card>
      </Section>

      <View style={{ gap: 10, marginTop: 18 }}>
        {status === "awaiting_payment" && !paid ? (
          <>
            <PrimaryButton title={`Pay ${rupees(rideTotal(ride))} online`} loading={busy} onPress={payOnline} />
            <PrimaryButton title="Pay with wallet" variant="outline" disabled={busy} onPress={payWallet} />
            <Text style={{ fontSize: 12, color: SLATE[500], textAlign: "center" }}>Or hand the driver cash.</Text>
          </>
        ) : null}
        {CANCELLABLE.includes(status) ? <PrimaryButton title="Cancel ride" variant="outline" tone="#DC2626" disabled={busy} onPress={cancel} /> : null}
        <View style={{ flexDirection: "row", gap: 10 }}>
          <PrimaryButton title="SOS" tone="#DC2626" style={{ flex: 1 }} onPress={() => router.push("/profile/report-safety-emergency")} />
          <PrimaryButton title="Support" variant="outline" style={{ flex: 1 }} onPress={() => router.push("/support")} />
        </View>
      </View>
    </>
  );
}

export default function TaxiHomeScreen() {
  const [ride, setRide] = useState(undefined); // undefined = loading, null = none
  const rideRef = useRef(null);

  const apply = useCallback((next) => {
    rideRef.current = next && isActiveRide(next) ? next : null;
    setRide(rideRef.current);
  }, []);

  useEffect(() => {
    let alive = true;
    taxi
      .getActiveRide()
      .then((r) => alive && apply(r))
      .catch(() => alive && apply(null));
    return () => {
      alive = false;
    };
  }, [apply]);

  // Poll the running ride; when it leaves the active set the trip is over.
  useEffect(() => {
    const t = setInterval(async () => {
      const current = rideRef.current;
      if (!current) return;
      try {
        const fresh = await taxi.getRide(current.id);
        if (!fresh) return;
        if (isActiveRide(fresh)) {
          apply(fresh);
        } else {
          apply(null);
          if (fresh.status === "completed") {
            toast.success("Trip completed.");
            router.push("/taxi/rides");
          } else {
            toast("This ride was cancelled.");
          }
        }
      } catch {
        /* transient poll error */
      }
    }, 5000);
    return () => clearInterval(t);
  }, [apply]);

  return (
    <Page title="Taxi" backTo="/" right={<Text style={{ color: SLATE[900], fontWeight: "700" }} onPress={() => router.push("/taxi/rides")}>My rides</Text>}>
      {ride === undefined ? (
        <Loader />
      ) : ride ? (
        <RideView ride={ride} onChange={apply} onGone={(msg) => { apply(null); toast.success(msg); }} />
      ) : (
        <BookingFlow onBooked={apply} />
      )}
    </Page>
  );
}

export function TaxiRidesScreen() {
  const [rides, setRides] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    try {
      setRides(await taxi.listRides({ limit: 50 }));
    } catch {
      setRides([]);
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <Page title="My rides" backTo="/taxi" refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }}>
      {rides === null ? (
        <Loader />
      ) : rides.length === 0 ? (
        <EmptyState title="No rides yet" detail="Your completed trips will show up here." action={<PrimaryButton title="Book a ride" onPress={() => router.replace("/taxi")} />} />
      ) : (
        <View style={{ gap: 10 }}>
          {rides.map((r) => (
            <Card key={r.id}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <Text style={{ fontWeight: "800", color: SLATE[900], flex: 1 }}>{r.rideNumber || "Ride"}</Text>
                <StatusPill status={r.status} />
              </View>
              <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 6 }} numberOfLines={1}>{r.pickup?.address}</Text>
              <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 2 }} numberOfLines={1}>→ {r.drop?.address}</Text>
              <Text style={{ fontWeight: "800", color: SLATE[900], marginTop: 8 }}>{rupees(rideTotal(r))}</Text>
            </Card>
          ))}
        </View>
      )}
    </Page>
  );
}
