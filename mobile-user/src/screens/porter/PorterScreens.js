// Porter (web /porter/*): Home, Book (pickup + drop), Parcel details, Vehicle selection,
// Fare estimate + payment (cash / wallet / Razorpay), Finding partner, Partner assigned, live tracking,
// Shipments history + details, Cancel, Rate, SOS, Invoice. The web's separate
// finding-partner / partner-assigned / tracking pages are one live-tracking screen driven by trip.status.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  Banknote,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  MapPin,
  Package,
  Phone,
  ShieldAlert,
  Star,
  Truck,
  Wallet,
} from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import { Text, toast } from "../../components/ui";
import {
  Card,
  Chips,
  EmptyState,
  Field,
  KeyValue,
  ListRow,
  Loader,
  Page,
  Pill,
  PrimaryButton,
  Section,
  SLATE,
  StatusPill,
  Tabs,
  formatDate,
  rupees,
  useLoad,
  useModuleTheme,
} from "../../components/kit";
import SitePicker from "../../components/kit/SitePicker";
import LiveMap from "../../components/kit/LiveMap";
import { useAuth } from "../../context/AuthContext";
import { usePorter } from "../../context/PorterContext";
import { useAppLocation } from "../../context/LocationContext";
import { payAndVerify } from "../../lib/razorpay";
import {
  CANCEL_REASONS,
  DROP_OTP_STATUSES,
  OTP_VISIBLE_STATUSES,
  PAYMENT_METHODS,
  TRACKING_TIMELINE,
  ASSIGNED_STATUSES,
  formatTripStatusLabel,
  isTripActive,
  isTripCancelled,
  isTripDelivered,
  partnerFromTrip,
  porterApi,
  tripBucket,
  trackingStageIndex,
} from "../../api/porter";

const BLUE = "#1257F5";
const NAVY = "#0B1736";

const placeFrom = (p) => ({ address: p?.address || "Address", lat: Number(p?.lat), lng: Number(p?.lng) });

// ---------- Home ----------

export function PorterHomeScreen() {
  const { user, isAuthenticated } = useAuth();
  const { location } = useAppLocation();
  const { pickup, setPickup, activeTripId } = usePorter();
  const { data: active } = useLoad(async () => (activeTripId ? porterApi.getTrip(activeTripId).catch(() => null) : null), [activeTripId], { silent: true });

  // Start the pickup at the app's current location until the user sets one.
  useEffect(() => {
    if (!pickup && Number.isFinite(location?.latitude) && location?.city && location.city !== "Current Location") {
      setPickup({ address: location.address || location.formattedAddress || location.city, lat: location.latitude, lng: location.longitude });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location?.latitude]);

  const live = active && isTripActive(active.status);
  return (
    <Page
      title="Porter"
      subtitle={isAuthenticated ? `Hello, ${user?.name || "there"}` : "Send anything, anywhere"}
      backTo="/"
      right={
        <Pressable onPress={() => router.push("/porter/shipments")} style={styles.headBtn}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: SLATE[700] }}>My shipments</Text>
        </Pressable>
      }
    >
      {live ? (
        <Card onPress={() => router.push("/porter/track")} style={{ marginBottom: 14, borderColor: BLUE }}>
          <View style={styles.inline}>
            <Truck size={18} color={BLUE} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Delivery in progress</Text>
              <Text style={styles.small}>{formatTripStatusLabel(active.status)} · tap to track</Text>
            </View>
          </View>
        </Card>
      ) : null}
      <Card onPress={() => router.push("/porter/book")} style={{ borderColor: BLUE }}>
        <Text style={styles.eyebrow}>PICKUP</Text>
        <Text style={[styles.title, { marginTop: 4 }]} numberOfLines={2}>{pickup?.address || "Set pickup location"}</Text>
      </Card>
      <PrimaryButton style={{ marginTop: 12 }} tone={BLUE} title="Book a delivery" onPress={() => router.push(isAuthenticated ? "/porter/book" : { pathname: "/login", params: { from: "/porter/book" } })} />
      <Section title="How it works">
        {[
          ["Set pickup & drop", "Choose where we collect and deliver."],
          ["Pick a vehicle", "Bike, auto, mini truck — priced up front."],
          ["Track live", "Share the OTP only when the partner arrives."],
        ].map(([t, d], i) => (
          <View key={t} style={[styles.inline, { marginBottom: 10, alignItems: "flex-start" }]}>
            <View style={styles.step}><Text style={{ fontSize: 12, fontWeight: "800", color: BLUE }}>{i + 1}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t}</Text>
              <Text style={styles.small}>{d}</Text>
            </View>
          </View>
        ))}
      </Section>
    </Page>
  );
}

// ---------- Book: pickup + drop ----------

export function PorterBookScreen() {
  const { pickup, setPickup, delivery, setDelivery } = usePorter();
  const [step, setStep] = useState(pickup ? "drop" : "pickup");
  const ready = Number.isFinite(pickup?.lat) && Number.isFinite(delivery?.lat);
  return (
    <Page
      title="Book delivery"
      backTo="/porter"
      footer={<PrimaryButton tone={BLUE} disabled={!ready} title="Continue" onPress={() => router.push("/porter/parcel")} />}
    >
      <Tabs
        value={step}
        onChange={setStep}
        tabs={[
          { value: "pickup", label: "Pickup" },
          { value: "drop", label: "Drop" },
        ]}
      />
      <View style={{ marginTop: 14 }}>
        {step === "pickup" ? (
          <SitePicker
            label="Search pickup address"
            value={{ address: pickup?.address, lat: pickup?.lat, lng: pickup?.lng }}
            onPick={(p) => {
              setPickup({ address: p.address, lat: p.lat, lng: p.lng });
            }}
          />
        ) : (
          <SitePicker
            label="Search drop address"
            value={{ address: delivery?.address, lat: delivery?.lat, lng: delivery?.lng }}
            onPick={(p) => setDelivery({ address: p.address, lat: p.lat, lng: p.lng })}
          />
        )}
      </View>
      <Card style={{ marginTop: 14 }}>
        <Text style={styles.eyebrow}>PICKUP</Text>
        <Text style={styles.body}>{pickup?.address || "Not set"}</Text>
        <Text style={[styles.eyebrow, { marginTop: 10 }]}>DROP</Text>
        <Text style={styles.body}>{delivery?.address || "Not set"}</Text>
      </Card>
    </Page>
  );
}

// ---------- Parcel details ----------

export function PorterParcelScreen() {
  const { parcel, updateParcel } = usePorter();
  const { data, loading } = useLoad(() => porterApi.getGoodsCatalog(), []);
  const goods = data?.goodsTypes || [];
  const can = parcel.goodsTypeId && parcel.receiverName.trim() && parcel.receiverPhone.replace(/\D/g, "").length >= 10;
  return (
    <Page
      title="Parcel details"
      backTo="/porter/book"
      footer={<PrimaryButton tone={BLUE} disabled={!can} title="Choose vehicle" onPress={() => router.push("/porter/vehicle")} />}
    >
      <Text style={styles.label}>What are you sending? *</Text>
      {loading ? (
        <Loader />
      ) : (
        <Chips
          value={parcel.goodsTypeId}
          onChange={(id) => updateParcel({ goodsTypeId: id, goodsTypeName: goods.find((g) => (g.id || g._id) === id)?.name || "" })}
          options={goods.map((g) => ({ value: g.id || g._id, label: g.name }))}
        />
      )}
      {data?.restrictedItems?.length ? (
        <Text style={[styles.small, { marginTop: 8 }]}>Not allowed: {data.restrictedItems.map((r) => r.name || r).join(", ")}</Text>
      ) : null}
      <Field label="Parcel name" placeholder="e.g. Office docs" value={parcel.parcelName} onChangeText={(v) => updateParcel({ parcelName: v })} />
      <Field label="Description (optional)" value={parcel.parcelDescription} onChangeText={(v) => updateParcel({ parcelDescription: v })} multiline />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Field style={{ flex: 1 }} label="Weight (kg)" keyboardType="decimal-pad" value={String(parcel.weightKg || "")} onChangeText={(v) => updateParcel({ weightKg: Number(v.replace(/[^\d.]/g, "")) || 0 })} />
        <Field style={{ flex: 1 }} label="Quantity" keyboardType="number-pad" value={String(parcel.quantity || "")} onChangeText={(v) => updateParcel({ quantity: Number(v.replace(/\D/g, "")) || 1 })} />
      </View>
      <Field label="Receiver's name *" value={parcel.receiverName} onChangeText={(v) => updateParcel({ receiverName: v })} />
      <Field label="Receiver's phone *" keyboardType="phone-pad" value={parcel.receiverPhone} onChangeText={(v) => updateParcel({ receiverPhone: v.replace(/\D/g, "").slice(0, 10) })} />
      <Field label="Instructions (optional)" value={parcel.instructions} onChangeText={(v) => updateParcel({ instructions: v })} />
    </Page>
  );
}

// ---------- Vehicle selection ----------

export function PorterVehicleScreen() {
  const { pickup, delivery, parcel, vehicleId, setVehicleId, setApiQuote } = usePorter();
  const { data, loading, error, refreshing, refresh } = useLoad(
    () =>
      porterApi.getAvailableVehicles({
        pickup: { lat: pickup.lat, lng: pickup.lng, address: pickup.address || "" },
        drop: { lat: delivery.lat, lng: delivery.lng, address: delivery.address || "" },
        parcel: { weightKg: Number(parcel.weightKg || 0), description: parcel.parcelDescription || "" },
      }),
    [pickup?.lat, delivery?.lat, parcel.weightKg],
    { silent: true },
  );
  const vehicles = data?.vehicles || [];
  const chosen = vehicles.find((v) => (v.vehicle?.id || v.id) === vehicleId) || null;

  const pick = (row) => {
    const v = row.vehicle || row;
    setVehicleId(v.id);
    setApiQuote({
      vehicle: v,
      fare: row.fare,
      fareEstimateTotal: row.fareEstimateTotal ?? row.fare?.total ?? row.total,
      distanceKm: row.distanceKm,
      durationMin: row.durationMin,
      zoneId: row.zoneId,
      pricing: row.pricing || null,
    });
  };

  return (
    <Page
      title="Choose a vehicle"
      subtitle={data?.searchRadiusKm ? `Partners within ${data.searchRadiusKm} km of pickup` : undefined}
      backTo="/porter/parcel"
      refreshing={refreshing}
      onRefresh={refresh}
      footer={<PrimaryButton tone={BLUE} disabled={!chosen} title="See fare" onPress={() => router.push("/porter/fare")} />}
    >
      {loading ? (
        <Loader />
      ) : vehicles.length ? (
        vehicles.map((row) => {
          const v = row.vehicle || row;
          const active = v.id === vehicleId;
          const total = row.fareEstimateTotal ?? row.fare?.total ?? row.total;
          return (
            <Card key={v.id} onPress={() => pick(row)} style={[{ marginBottom: 10 }, active && { borderColor: BLUE, borderWidth: 2 }]}>
              <View style={styles.inline}>
                <View style={[styles.icon, { backgroundColor: "#EAF1FF" }]}>
                  <Truck size={20} color={BLUE} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{v.name}</Text>
                  <Text style={styles.small}>
                    {[v.capacityKg ? `Up to ${v.capacityKg} kg` : null, row.etaMin ? `${row.etaMin} min away` : null, row.distanceKm ? `${Number(row.distanceKm).toFixed(1)} km` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </View>
                {total != null ? <Text style={{ fontSize: 16, fontWeight: "800", color: NAVY }}>{rupees(total)}</Text> : null}
              </View>
            </Card>
          );
        })
      ) : (
        <EmptyState
          icon={Truck}
          title="No vehicles nearby"
          detail={error?.message || `No vehicles with online partners within ${data?.searchRadiusKm ?? 5} km of pickup. Try again in a few minutes.`}
          action={<PrimaryButton variant="outline" title="Try again" onPress={refresh} />}
        />
      )}
    </Page>
  );
}

// ---------- Fare estimate + payment ----------

export function PorterFareScreen() {
  const { user } = useAuth();
  const { pickup, delivery, parcel, vehicleId, apiQuote, paymentMethodId, setPaymentMethodId, setActiveTripId, resetBooking } = usePorter();
  const [busy, setBusy] = useState(false);
  const fare = apiQuote?.fare || {};
  const total = Number(apiQuote?.fareEstimateTotal ?? fare.total ?? 0);
  const rows = [
    ["Base fare", fare.base],
    ["Distance charge", fare.distance],
    ["Weight charge", fare.weight],
    ["Platform fee", fare.platformFee],
  ].filter(([, v]) => Number(v) > 0);

  const buildBody = () => ({
    pickup: placeFrom(pickup),
    drop: placeFrom(delivery),
    vehicleId: apiQuote?.vehicle?.id || vehicleId,
    parcel: {
      description: parcel.parcelDescription || parcel.parcelName || parcel.goodsTypeName || "",
      weightKg: Number(parcel.weightKg) || 0,
      quantity: Number(parcel.quantity) || 1,
      goodsTypeId: parcel.goodsTypeId || null,
      goodsTypeName: parcel.goodsTypeName || "",
    },
    receiver: { name: parcel.receiverName, phone: parcel.receiverPhone },
    instructions: parcel.instructions || undefined,
    paymentMethod: ["cash", "wallet", "upi"].includes(paymentMethodId) ? paymentMethodId : "cash",
  });

  const started = (trip) => {
    setActiveTripId(trip?.id || trip?._id);
    resetBooking();
    router.replace("/porter/track");
  };

  const book = async () => {
    setBusy(true);
    try {
      const trip = await porterApi.createTrip(buildBody());
      const id = trip?.id || trip?._id;
      if (!id) throw new Error("Trip was not created");
      if (paymentMethodId === "cash") {
        toast.success("Booking confirmed");
        started(trip);
        return;
      }
      if (paymentMethodId === "wallet") {
        const paid = await porterApi.payWithWallet(id);
        toast.success("Paid with wallet");
        started(paid || trip);
        return;
      }
      const data = await porterApi.createRazorpayOrder(id);
      const rz = data?.razorpay || data;
      const outcome = await payAndVerify({
        razorpay: { key: rz.keyId || rz.key, orderId: rz.orderId || rz.order_id, amount: rz.amount, currency: rz.currency || "INR", name: "SMSPRO Porter", notes: { type: "porter_trip", tripId: String(id) } },
        description: `Porter fare · ${trip.tripNumber || ""}`,
        prefill: { name: user?.name, email: user?.email, phone: user?.phone },
        verify: (p) => porterApi.verifyRazorpayPayment(id, p),
      });
      if (outcome.status === "paid") {
        toast.success("Payment successful");
        started(outcome.result || trip);
      } else {
        toast(outcome.cancelled ? "Payment not completed. Open My shipments to pay again." : outcome.message);
      }
    } catch (e) {
      toast.error(e?.message || "Payment failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title="Fare estimate"
      backTo="/porter/vehicle"
      footer={<PrimaryButton tone={BLUE} loading={busy} disabled={!total} title={paymentMethodId === "cash" ? `Confirm booking · ${rupees(total)}` : `Pay ${rupees(total)}`} onPress={book} />}
    >
      <Card>
        <Text style={styles.title}>{apiQuote?.vehicle?.name || "Vehicle"}</Text>
        <Text style={styles.small}>
          {apiQuote?.distanceKm ? `${Number(apiQuote.distanceKm).toFixed(1)} km` : ""}
          {apiQuote?.durationMin ? ` · ${Math.round(apiQuote.durationMin)} min` : ""}
        </Text>
        <View style={{ borderTopWidth: 1, borderTopColor: SLATE[100], marginTop: 10, paddingTop: 6 }}>
          {rows.map(([l, v]) => (
            <KeyValue key={l} label={l} value={rupees(v)} />
          ))}
          <KeyValue strong label="Total" value={rupees(total)} />
        </View>
        {apiQuote?.freeLoadingMinutes != null ? (
          <Text style={styles.small}>{apiQuote.freeLoadingMinutes} min free loading time. Extra time is charged per minute.</Text>
        ) : null}
      </Card>
      <Card style={{ marginTop: 12 }}>
        <Text style={styles.eyebrow}>ROUTE</Text>
        <View style={[styles.inline, { alignItems: "flex-start", marginTop: 6 }]}><MapPin size={14} color="#16A34A" /><Text style={[styles.body, { flex: 1 }]}>{pickup?.address}</Text></View>
        <View style={[styles.inline, { alignItems: "flex-start", marginTop: 6 }]}><MapPin size={14} color="#DC2626" /><Text style={[styles.body, { flex: 1 }]}>{delivery?.address}</Text></View>
        <Text style={[styles.small, { marginTop: 8 }]}>Parcel: {parcel.goodsTypeName || parcel.parcelName || "—"} · Receiver: {parcel.receiverName} ({parcel.receiverPhone})</Text>
      </Card>
      <Section title="Payment">
        {PAYMENT_METHODS.map((m) => {
          const active = m.id === paymentMethodId;
          const Icon = m.id === "cash" ? Banknote : Wallet;
          return (
            <Card key={m.id} onPress={() => setPaymentMethodId(m.id)} style={[{ marginBottom: 8 }, active && { borderColor: BLUE, borderWidth: 2 }]}>
              <View style={styles.inline}>
                <Icon size={18} color={active ? BLUE : SLATE[500]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{m.label}</Text>
                  <Text style={styles.small}>{m.subtitle}</Text>
                </View>
                {active ? <Check size={18} color={BLUE} /> : null}
              </View>
            </Card>
          );
        })}
      </Section>
    </Page>
  );
}

// ---------- Live tracking (finding partner -> assigned -> in transit -> delivered) ----------

export function PorterTrackScreen() {
  const params = useLocalSearchParams();
  const { activeTripId, setActiveTripId } = usePorter();
  const tripId = params.id || activeTripId;
  const [paying, setPaying] = useState(false);
  const { user } = useAuth();
  const { data: trip, loading, reload, refreshing, refresh } = useLoad(() => (tripId ? porterApi.getTrip(tripId) : null), [tripId]);

  useEffect(() => {
    if (!tripId) return undefined;
    const t = setInterval(reload, 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId]);

  const status = trip?.status;
  const partner = useMemo(() => partnerFromTrip(trip), [trip]);
  const cancelled = isTripCancelled(status);
  const delivered = isTripDelivered(status);
  const searching = status === "quoted" || status === "searching" || (!ASSIGNED_STATUSES.has(status) && !cancelled);
  const stage = trackingStageIndex(status);
  const loc = trip?.lastDriverLocation;
  const pos = partner && Number.isFinite(loc?.lat) ? { lat: loc.lat, lng: loc.lng } : null;

  const payExtra = async () => {
    setPaying(true);
    try {
      await porterApi.payExtraLoadingWithWallet(tripId);
      toast.success("Extra charge paid");
      reload();
    } catch (e) {
      toast.error(e?.message || "Could not pay. Check your wallet balance.");
    } finally {
      setPaying(false);
    }
  };

  const payOnline = async () => {
    setPaying(true);
    try {
      const data = await porterApi.createRazorpayOrder(tripId);
      const rz = data?.razorpay || data;
      const outcome = await payAndVerify({
        razorpay: { key: rz.keyId || rz.key, orderId: rz.orderId || rz.order_id, amount: rz.amount, currency: rz.currency || "INR", name: "SMSPRO Porter", notes: { type: "porter_trip", tripId: String(tripId) } },
        prefill: { name: user?.name, email: user?.email, phone: user?.phone },
        verify: (p) => porterApi.verifyRazorpayPayment(tripId, p),
      });
      if (outcome.status === "paid") toast.success("Payment successful");
      reload();
    } catch (e) {
      toast.error(e?.message || "Payment failed");
    } finally {
      setPaying(false);
    }
  };

  if (!tripId) {
    return (
      <Page title="Track parcel" backTo="/porter">
        <EmptyState icon={Package} title="No delivery in progress" action={<PrimaryButton tone={BLUE} title="Book a delivery" onPress={() => router.replace("/porter/book")} />} />
      </Page>
    );
  }
  if (loading) return <Page title="Track parcel" backTo="/porter"><Loader /></Page>;
  if (!trip) return <Page title="Track parcel" backTo="/porter"><EmptyState title="We could not find this delivery" /></Page>;

  const pickupOtp = OTP_VISIBLE_STATUSES.has(status) ? trip.deliveryOtp || "" : "";
  const dropOtp = DROP_OTP_STATUSES.has(status) ? trip.dropOtp || "" : "";
  const canCancel = isTripActive(status) && !["in_transit", "at_drop", "awaiting_payment"].includes(status);

  return (
    <Page
      title={cancelled ? "Booking cancelled" : delivered ? "Delivered" : searching ? "Finding a partner" : "Track parcel"}
      subtitle={trip.tripNumber}
      backTo="/porter"
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        !cancelled && !delivered ? (
          <Pressable onPress={() => router.push("/porter/sos")} style={[styles.headBtn, { backgroundColor: "#FEE2E2" }]}>
            <ShieldAlert size={15} color="#B91C1C" />
          </Pressable>
        ) : null
      }
    >
      {cancelled ? (
        <Card style={{ borderColor: "#FECACA", backgroundColor: "#FEF2F2" }}>
          <Text style={[styles.title, { color: "#991B1B" }]}>Booking cancelled</Text>
          <Text style={[styles.small, { color: "#B91C1C" }]}>{trip.cancelReason || "This booking was cancelled."}</Text>
          <PrimaryButton tone={BLUE} style={{ marginTop: 12 }} title="Book again" onPress={() => router.replace("/porter/book")} />
        </Card>
      ) : searching ? (
        <Card style={{ alignItems: "center", padding: 24 }}>
          <Loader style={{ paddingVertical: 8 }} />
          <Text style={[styles.title, { marginTop: 8 }]}>Looking for a delivery partner</Text>
          <Text style={[styles.small, { textAlign: "center" }]}>Nearby partners are being asked. This usually takes a minute.</Text>
          <PrimaryButton variant="outline" style={{ marginTop: 14, height: 40 }} title="Search again" onPress={async () => { try { await porterApi.requestSearch(tripId); toast.success("Searching again"); reload(); } catch (e) { toast.error(e?.message || "Could not search"); } }} />
        </Card>
      ) : (
        <>
          <LiveMap trail={[]} position={pos} follow height={220} color={BLUE} />
          <Card style={{ marginTop: 12 }}>
            {TRACKING_TIMELINE.map((s, i) => {
              const done = i < stage || delivered;
              const current = i === stage && !delivered;
              return (
                <View key={s.id} style={[styles.inline, { paddingVertical: 6 }]}>
                  <View style={[styles.dot, done && { backgroundColor: BLUE }, current && { borderColor: BLUE, borderWidth: 2, backgroundColor: "#fff" }]}>
                    {done ? <Check size={11} color="#fff" /> : null}
                  </View>
                  <Text style={{ fontSize: 13.5, fontWeight: current ? "800" : "600", color: done || current ? NAVY : SLATE[400] }}>{s.label}</Text>
                </View>
              );
            })}
          </Card>
        </>
      )}

      {partner && !cancelled ? (
        <Card style={{ marginTop: 12 }}>
          <Text style={styles.eyebrow}>YOUR PARTNER</Text>
          <View style={[styles.inline, { marginTop: 8 }]}>
            <View style={[styles.icon, { backgroundColor: "#EAF1FF" }]}><Truck size={20} color={BLUE} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{partner.name}</Text>
              <Text style={styles.small}>{partner.vehicle} · {partner.vehicleNumber} · ★ {partner.rating.toFixed(1)}</Text>
            </View>
            {partner.phone ? (
              <Pressable onPress={() => Linking.openURL(`tel:${partner.phone}`)} style={styles.call}>
                <Phone size={13} color="#fff" />
                <Text style={{ color: "#fff", fontSize: 12, fontWeight: "700" }}>Call</Text>
              </Pressable>
            ) : null}
          </View>
        </Card>
      ) : null}

      {pickupOtp ? (
        <Card style={{ marginTop: 12, alignItems: "center", borderColor: BLUE, borderWidth: 2 }}>
          <View style={styles.inline}><KeyRound size={15} color={BLUE} /><Text style={styles.title}>Pickup OTP</Text></View>
          <Text style={styles.otp}>{pickupOtp}</Text>
          <Text style={[styles.small, { textAlign: "center" }]}>Share it only when the partner reaches your pickup.</Text>
          <Pressable onPress={async () => { await Clipboard.setStringAsync(pickupOtp); toast.success("Copied"); }} style={[styles.inline, { marginTop: 6 }]}>
            <Copy size={13} color={BLUE} /><Text style={{ fontSize: 12, fontWeight: "700", color: BLUE }}>Copy</Text>
          </Pressable>
        </Card>
      ) : null}
      {dropOtp ? (
        <Card style={{ marginTop: 12, alignItems: "center", borderColor: "#16A34A", borderWidth: 2 }}>
          <View style={styles.inline}><KeyRound size={15} color="#16A34A" /><Text style={styles.title}>Drop OTP (for the receiver)</Text></View>
          <Text style={styles.otp}>{dropOtp}</Text>
        </Card>
      ) : null}

      {status === "awaiting_payment" ? (
        <Card style={{ marginTop: 12, borderColor: "#FCD34D", backgroundColor: "#FFFBEB" }}>
          <Text style={styles.title}>Extra loading charge</Text>
          <Text style={styles.small}>The loading took longer than the free time. Pay the extra charge so the delivery can finish.</Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
            <PrimaryButton variant="outline" style={{ flex: 1, height: 42 }} loading={paying} title="Pay from wallet" onPress={payExtra} />
          </View>
        </Card>
      ) : null}
      {trip.payment?.status === "pending" && trip.paymentMethod === "upi" && !cancelled ? (
        <PrimaryButton tone={BLUE} style={{ marginTop: 12 }} loading={paying} title="Complete payment" onPress={payOnline} />
      ) : null}

      <Card style={{ marginTop: 12 }}>
        <View style={[styles.inline, { alignItems: "flex-start" }]}><MapPin size={14} color="#16A34A" /><Text style={[styles.body, { flex: 1 }]}>{trip.pickup?.address}</Text></View>
        <View style={[styles.inline, { alignItems: "flex-start", marginTop: 6 }]}><MapPin size={14} color="#DC2626" /><Text style={[styles.body, { flex: 1 }]}>{trip.drop?.address}</Text></View>
        <KeyValue label="Fare" value={rupees(trip.fare?.total ?? trip.fareEstimateTotal)} />
      </Card>

      {delivered ? (
        <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
          <PrimaryButton variant="outline" style={{ flex: 1 }} title="Invoice" onPress={() => router.push(`/porter/invoice/${tripId}`)} />
          <PrimaryButton tone={BLUE} style={{ flex: 1 }} title="Rate delivery" onPress={() => router.push({ pathname: "/porter/rate", params: { id: tripId } })} />
        </View>
      ) : canCancel ? (
        <PrimaryButton variant="outline" style={{ marginTop: 14 }} title="Cancel booking" onPress={() => router.push({ pathname: "/porter/cancel", params: { id: tripId } })} />
      ) : null}
      {(delivered || cancelled) ? (
        <PrimaryButton variant="outline" style={{ marginTop: 10 }} title="Back to Porter" onPress={() => { setActiveTripId(null); router.dismissTo("/porter"); }} />
      ) : null}
    </Page>
  );
}

// ---------- Shipments ----------

export function PorterShipmentsScreen() {
  const [bucket, setBucket] = useState("all");
  const { data, loading, refreshing, refresh } = useLoad(() => porterApi.listTrips({ page: 1, limit: 50 }), []);
  const rows = (data?.records || []).filter((t) => bucket === "all" || tripBucket(t.status) === bucket);
  return (
    <Page title="My shipments" backTo="/porter" refreshing={refreshing} onRefresh={refresh}>
      <Tabs
        value={bucket}
        onChange={setBucket}
        tabs={[
          { value: "all", label: "All" },
          { value: "active", label: "Active" },
          { value: "delivered", label: "Delivered" },
          { value: "cancelled", label: "Cancelled" },
        ]}
      />
      <View style={{ marginTop: 12 }}>
        {loading ? (
          <Loader />
        ) : rows.length ? (
          rows.map((t) => (
            <ListRow
              key={t.id}
              icon={Package}
              title={t.tripNumber || t.id}
              subtitle={`${t.pickup?.address || ""} → ${t.drop?.address || ""}`}
              right={<Text style={{ fontSize: 14, fontWeight: "800", color: NAVY }}>{rupees(t.fare?.total ?? t.fareEstimateTotal)}</Text>}
              onPress={() => router.push(`/porter/shipment/${t.id}`)}
              badges={<><StatusPill status={t.status} label={formatTripStatusLabel(t.status)} /><Pill>{formatDate(t.createdAt)}</Pill></>}
            />
          ))
        ) : (
          <EmptyState icon={Package} title="No shipments here" action={<PrimaryButton tone={BLUE} title="Book a delivery" onPress={() => router.push("/porter/book")} />} />
        )}
      </View>
    </Page>
  );
}

export function PorterShipmentScreen() {
  const { id } = useLocalSearchParams();
  const { data: t, loading, refreshing, refresh } = useLoad(() => porterApi.getTrip(id), [id]);
  if (loading) return <Page title="Shipment" backTo="/porter/shipments"><Loader /></Page>;
  if (!t) return <Page title="Shipment" backTo="/porter/shipments"><EmptyState title="Shipment not found" /></Page>;
  const active = isTripActive(t.status);
  return (
    <Page title="Shipment details" subtitle={t.tripNumber} backTo="/porter/shipments" refreshing={refreshing} onRefresh={refresh}>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={styles.title}>{formatTripStatusLabel(t.status)}</Text>
          <StatusPill status={t.status} label={formatTripStatusLabel(t.status)} />
        </View>
        <Text style={styles.small}>Booked {formatDate(t.createdAt, true)}</Text>
      </Card>
      <Card style={{ marginTop: 12 }}>
        <View style={[styles.inline, { alignItems: "flex-start" }]}><MapPin size={14} color="#16A34A" /><Text style={[styles.body, { flex: 1 }]}>{t.pickup?.address}</Text></View>
        <View style={[styles.inline, { alignItems: "flex-start", marginTop: 6 }]}><MapPin size={14} color="#DC2626" /><Text style={[styles.body, { flex: 1 }]}>{t.drop?.address}</Text></View>
      </Card>
      <Card style={{ marginTop: 12 }}>
        <KeyValue label="Vehicle" value={t.vehicle?.name || "—"} />
        <KeyValue label="Parcel" value={t.parcel?.goodsTypeName || t.parcel?.description || "—"} />
        <KeyValue label="Payment" value={String(t.paymentMethod || "").toUpperCase()} />
        <KeyValue strong label="Fare" value={rupees(t.fare?.total ?? t.fareEstimateTotal)} />
      </Card>
      {t.driver ? (
        <Card style={{ marginTop: 12 }}>
          <Text style={styles.eyebrow}>PARTNER</Text>
          <Text style={styles.title}>{t.driver.name}</Text>
          <Text style={styles.small}>{t.driver.vehicleNumber}</Text>
        </Card>
      ) : null}
      <View style={{ gap: 8, marginTop: 14 }}>
        {active ? <PrimaryButton tone={BLUE} title="Track" onPress={() => router.push({ pathname: "/porter/track", params: { id: t.id } })} /> : null}
        {isTripDelivered(t.status) ? <PrimaryButton variant="outline" title="Invoice" onPress={() => router.push(`/porter/invoice/${t.id}`)} /> : null}
        {isTripDelivered(t.status) ? <PrimaryButton variant="outline" title="Rate delivery" onPress={() => router.push({ pathname: "/porter/rate", params: { id: t.id } })} /> : null}
        <PrimaryButton variant="outline" title="Help & support" onPress={() => router.push("/profile/support")} />
      </View>
    </Page>
  );
}

export function PorterInvoiceScreen() {
  const { id } = useLocalSearchParams();
  const { data: t, loading } = useLoad(() => porterApi.getTrip(id), [id]);
  if (loading) return <Page title="Invoice" backTo="/porter/shipments"><Loader /></Page>;
  if (!t) return <Page title="Invoice" backTo="/porter/shipments"><EmptyState title="Invoice not available" /></Page>;
  const fare = t.fare || {};
  return (
    <Page title="Invoice" subtitle={t.tripNumber} backTo="/porter/shipments">
      <Card>
        <Text style={styles.eyebrow}>TRIP</Text>
        <KeyValue label="Date" value={formatDate(t.createdAt, true)} />
        <KeyValue label="From" value={t.pickup?.address} />
        <KeyValue label="To" value={t.drop?.address} />
        <KeyValue label="Vehicle" value={t.vehicle?.name || "—"} />
      </Card>
      <Card style={{ marginTop: 12 }}>
        <Text style={styles.eyebrow}>CHARGES</Text>
        {[["Base fare", fare.base], ["Distance charge", fare.distance], ["Weight charge", fare.weight], ["Extra loading", fare.extraLoading], ["Platform fee", fare.platformFee], ["Tax", fare.tax]]
          .filter(([, v]) => Number(v) > 0)
          .map(([l, v]) => <KeyValue key={l} label={l} value={rupees(v)} />)}
        <KeyValue strong label="Total" value={rupees(fare.total ?? t.fareEstimateTotal)} />
        <KeyValue label="Paid by" value={String(t.paymentMethod || "").toUpperCase()} />
      </Card>
    </Page>
  );
}

// ---------- Cancel / Rate / SOS ----------

export function PorterCancelScreen() {
  const { id } = useLocalSearchParams();
  const { activeTripId, setActiveTripId } = usePorter();
  const tripId = id || activeTripId;
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Page
      title="Cancel booking"
      backTo="/porter/track"
      footer={
        <PrimaryButton
          tone="#DC2626"
          disabled={!reason}
          loading={busy}
          title="Cancel booking"
          onPress={async () => {
            setBusy(true);
            try {
              await porterApi.cancelTrip(tripId, { reason });
              toast.success("Booking cancelled");
              setActiveTripId(null);
              router.dismissTo("/porter");
            } catch (e) {
              toast.error(e?.message || "Could not cancel");
            } finally {
              setBusy(false);
            }
          }}
        />
      }
    >
      <Text style={styles.small}>Tell us why — it helps us improve.</Text>
      {CANCEL_REASONS.map((r) => (
        <Card key={r} onPress={() => setReason(r)} style={[{ marginTop: 8 }, reason === r && { borderColor: BLUE, borderWidth: 2 }]}>
          <Text style={{ fontSize: 14, fontWeight: reason === r ? "800" : "600", color: NAVY }}>{r}</Text>
        </Card>
      ))}
    </Page>
  );
}

export function PorterRateScreen() {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  return (
    <Page
      title="Rate delivery"
      backTo="/porter/shipments"
      footer={
        <PrimaryButton
          tone={BLUE}
          disabled={!rating}
          title="Submit"
          onPress={() => {
            toast.success("Thanks for your feedback!");
            router.dismissTo("/porter/shipments");
          }}
        />
      }
    >
      <Text style={styles.title}>How was your delivery?</Text>
      <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => setRating(n)}>
            <Star size={38} color={n <= rating ? "#F59E0B" : SLATE[200]} fill={n <= rating ? "#F59E0B" : "transparent"} />
          </Pressable>
        ))}
      </View>
      <Field label="Comments (optional)" value={comment} onChangeText={setComment} multiline />
    </Page>
  );
}

const SOS_OPTIONS = [
  { id: "call_police", label: "Call police", action: "tel:100" },
  { id: "call_ambulance", label: "Call ambulance", action: "tel:108" },
  { id: "call_support", label: "Call SMSPRO support", action: null },
  { id: "share", label: "Share my trip with a contact", action: null },
];

export function PorterSosScreen() {
  const [sent, setSent] = useState(false);
  return (
    <Page title="Emergency" backTo="/porter/track">
      <Card style={{ backgroundColor: "#FEF2F2", borderColor: "#FECACA" }}>
        <View style={styles.inline}>
          <ShieldAlert size={20} color="#B91C1C" />
          <Text style={[styles.title, { color: "#991B1B" }]}>{sent ? "Alert sent to our team" : "Need help?"}</Text>
        </View>
        <Text style={[styles.small, { color: "#B91C1C" }]}>If you are in danger, call the police right away.</Text>
      </Card>
      {SOS_OPTIONS.map((o) => (
        <Card
          key={o.id}
          onPress={() => (o.action ? Linking.openURL(o.action) : (o.id === "call_support" ? router.push("/profile/support") : (setSent(true), toast.success("Our team has been alerted"))))}
          style={{ marginTop: 10 }}
        >
          <Text style={styles.title}>{o.label}</Text>
        </Card>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 14.5, fontWeight: "800", color: NAVY },
  small: { fontSize: 12, color: SLATE[500], marginTop: 3 },
  body: { fontSize: 13, color: SLATE[700], lineHeight: 19 },
  label: { fontSize: 12.5, fontWeight: "700", color: SLATE[700], marginBottom: 8 },
  eyebrow: { fontSize: 10.5, fontWeight: "800", letterSpacing: 0.8, color: SLATE[400] },
  inline: { flexDirection: "row", alignItems: "center", gap: 8 },
  headBtn: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: SLATE[100], borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  step: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#EAF1FF", alignItems: "center", justifyContent: "center" },
  dot: { width: 20, height: 20, borderRadius: 10, backgroundColor: SLATE[200], alignItems: "center", justifyContent: "center" },
  call: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: NAVY, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  otp: { fontSize: 34, fontWeight: "800", letterSpacing: 10, color: NAVY, marginTop: 6 },
});
