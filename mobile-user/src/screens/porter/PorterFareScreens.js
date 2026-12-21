// Review and pay: web porter/user/pages/FareEstimate.jsx (with its goods sheet), PaymentSelection.jsx
// and PromoCode.jsx.
import { router } from "expo-router";
import { Banknote, Check, ChevronDown, ChevronRight, ChevronUp, PackageX, Smartphone, Tag, Wallet } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { porterApi } from "../../api/porter";
import { useAction } from "../../components/kit";
import { Btn, creamCard, CreamPage, PorterSheet, stepCard, StepBtn, StepPage, StepRoute } from "../../components/porter/ui";
import { Text, toast, useScopedFont } from "../../components/ui";
import { useCompanyName } from "../../context/AppSettingsContext";
import { usePorter } from "../../context/PorterContext";
import { goTo, useAppBack } from "../../navigation/back";
import { addressLine, B, fareRows, hasPoint, INK, ORANGE, PAYMENT_METHODS, personLine, rupee, tripTotal } from "./lib";
import { VehicleArt } from "./PorterVehicleScreen";
import { useTripPayment } from "./useTrip";

const ICONS = { cash: Banknote, wallet: Wallet, upi: Smartphone };
const methodLabel = (m, company) => (m.id === "wallet" ? `${company} Wallet` : m.label);
const plain = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const num = (value, fallback) => (Number(value) >= 0 && value != null ? Number(value) : fallback);
const place = (p) => ({ address: p.address, lat: p.lat, lng: p.lng });

const Radio = ({ on }) => (
  <View key={String(on)} style={[styles.radio, on && { borderColor: B, backgroundColor: B }]}>{on ? <Check size={14} color="#fff" strokeWidth={3} /> : null}</View>
);

// ---------- Goods type sheet ----------

function GoodsSheet({ visible, catalog, loading, picked, onPick, onClose, onDone }) {
  const [open, setOpen] = useState(false);
  const { goodsTypes = [], restrictedItems = [] } = catalog || {};
  const items = restrictedItems.map((r) => r?.name || r);
  const half = Math.ceil(items.length / 2);
  return (
    <PorterSheet visible={visible} onClose={onClose} title="Select Goods Type">
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }}>
        <View style={styles.restricted}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: "row", gap: 10 }}>
            <View style={styles.restrictedIcon}>
              <PackageX size={18} color="#DC2626" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "700", color: INK }}>Restricted Items</Text>
              <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 11, lineHeight: 16.5, color: "#78716C" }}>{items.length ? `${items.slice(0, 3).join(", ")} & …` : "Items not allowed for delivery"}</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: B }}>{open ? "Hide" : "Show"}</Text>
              {open ? <ChevronUp size={14} color={B} /> : <ChevronDown size={14} color={B} />}
            </View>
          </Pressable>
          {open ? (
            <View style={styles.restrictedList}>
              {[items.slice(0, half), items.slice(half)].map((col, i) => (
                <View key={i} style={{ flex: 1, gap: 6 }}>
                  {col.map((item) => (
                    <View key={item} style={{ flexDirection: "row", gap: 6 }}>
                      <View style={{ width: 4, height: 4, borderRadius: 2, marginTop: 6, backgroundColor: "#78716C" }} />
                      <Text style={{ flex: 1, fontSize: 11, lineHeight: 15, color: "#44403C" }}>{item}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          ) : null}
        </View>
        <Text style={[styles.caps, { marginTop: 16, marginBottom: 8 }]}>Goods type</Text>
        {loading ? (
          <ActivityIndicator color={B} style={{ paddingVertical: 32 }} />
        ) : goodsTypes.length ? (
          goodsTypes.map((g) => {
            const active = g.id === picked;
            return (
              <Pressable key={g.id} accessibilityRole="radio" accessibilityState={{ checked: active }} onPress={() => onPick(g.id)} style={[styles.goods, active && { borderColor: B, backgroundColor: "#F3F7FF" }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700", color: INK }}>{g.name}</Text>
                  {g.description ? <Text style={{ marginTop: 2, fontSize: 11, color: "#6B7280" }}>{g.description}</Text> : null}
                </View>
                <Radio on={active} />
              </Pressable>
            );
          })
        ) : (
          <Text style={{ paddingVertical: 32, textAlign: "center", color: "#62748e" }}>No goods types configured yet.</Text>
        )}
      </ScrollView>
      <View style={styles.sheetFoot}>
        <StepBtn title="Done" disabled={!picked} onPress={onDone} color={picked ? B : "#9CA3AF"} />
      </View>
    </PorterSheet>
  );
}

// ---------- Review booking ----------

const LinkRow = ({ icon: Icon, title, subtitle, onPress }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={styles.linkRow}>
    <View style={styles.linkIcon}>
      <Icon size={16} color={B} strokeWidth={2.2} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "700", color: INK }}>{title}</Text>
      <Text style={{ fontSize: 11, lineHeight: 16.5, color: "#6B7280" }}>{subtitle}</Text>
    </View>
    <ChevronRight size={16} color="#C0C7D4" />
  </Pressable>
);

export function PorterFareScreen() {
  const company = useCompanyName();
  const { pickup, delivery, parcel, vehicleId, apiQuote: quote, paymentMethodId, ready, update, startTrip } = usePorter();
  const [goodsOpen, setGoodsOpen] = useState(false);
  const [catalog, setCatalog] = useState(null);
  const [goodsLoading, setGoodsLoading] = useState(false);
  const [picked, setPicked] = useState(null);
  const [booking, run] = useAction();
  const [paying, pay] = useTripPayment();
  // A trip that was created but not paid yet: paying again must not create a second one.
  const unpaidRef = useRef({ key: "", trip: null });

  const method = PAYMENT_METHODS.find((m) => m.id === paymentMethodId) || PAYMENT_METHODS[0];
  const vehicle = quote?.vehicle || {};
  const hasFare = quote?.fareEstimateTotal != null || quote?.fare?.total != null;
  const canBook = hasPoint(pickup) && hasPoint(delivery) && Boolean(vehicle.id || vehicleId) && hasFare;
  const km = Number(quote?.distanceKm || 0);
  const mins = Number(quote?.durationMin || 0);
  const weight = Number(parcel.weightKg || 0);
  const free = num(quote?.freeLoadingMinutes ?? quote?.pricing?.freeLoadingMinutes ?? vehicle.freeLoadingMinutes, 60);
  const extra = num(quote?.extraLoadingPerMinCharge ?? quote?.pricing?.extraLoadingPerMinCharge ?? vehicle.extraLoadingPerMinCharge, 3);
  const bold = { fontSize: 12, fontWeight: "700", color: INK };
  const notes = [
    "Fare doesn't include labour charges for loading & unloading.",
    <>Fare includes <Text style={bold}>{plain(free)} mins</Text> free loading/unloading time.</>,
    <><Text style={bold}>₹ {plain(extra)}/min</Text> for additional loading/unloading time.</>,
    "Fare may change if route or location changes.",
    "Parking charges to be paid by customer.",
    "Fare includes toll and permit charges, if any.",
    "We don't allow overloading.",
  ];

  useEffect(() => {
    if (ready && !canBook) goTo(hasPoint(pickup) && hasPoint(delivery) ? "/porter/vehicle" : "/porter/book");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when opened without a quote
  }, [ready]);

  const openGoods = async () => {
    setPicked(parcel.goodsTypeId || null);
    setGoodsOpen(true);
    if (catalog) return;
    setGoodsLoading(true);
    try {
      setCatalog(await porterApi.getGoodsCatalog());
    } catch (err) {
      toast.error(err.message || "Failed to load goods types");
    } finally {
      setGoodsLoading(false);
    }
  };

  const chooseGoods = () => {
    const goods = catalog.goodsTypes.find((g) => g.id === picked);
    update({ parcel: { ...parcel, goodsTypeId: goods.id, goodsTypeName: goods.name } });
    setGoodsOpen(false);
    toast.success(`${goods.name} selected`);
  };

  const book = () =>
    run(async () => {
      const body = {
        pickup: place(pickup),
        drop: place(delivery),
        vehicleId: vehicle.id || vehicleId,
        parcel: { description: parcel.goodsTypeName || "", weightKg: weight, size: "", goodsTypeId: parcel.goodsTypeId, goodsTypeName: parcel.goodsTypeName || "" },
        paymentMethod: method.id,
      };
      const key = JSON.stringify(body);
      let trip = unpaidRef.current.key === key ? unpaidRef.current.trip : null;
      if (!trip) {
        trip = await porterApi.createTrip(body);
        if (!trip?.id) throw new Error("Trip was not created");
      }
      if (method.id === "cash") {
        toast.success("Booking confirmed");
      } else {
        unpaidRef.current = { key, trip };
        if (!(await pay(trip, method.id))) return;
      }
      startTrip(trip.id);
      router.dismissTo("/porter");
      router.push("/porter/finding-partner");
    }, { errorFallback: "Could not book. Please try again." });

  if (!ready || !canBook) return null;
  const busy = booking || paying;
  const chosen = Boolean(parcel.goodsTypeId);

  return (
    <StepPage
      title="Review Booking"
      subtitle="Review fare and confirm booking"
      footer={<StepBtn busy={busy} title={busy ? "Please wait…" : !chosen ? "Choose Goods Type" : method.id === "cash" ? "Confirm Booking" : "Make Payment"} onPress={chosen ? book : openGoods} />}
    >
      <View style={[stepCard, { borderRadius: 20, padding: 16 }]}>
        <StepRoute rows={[pickup, delivery].map((p) => [personLine(p), addressLine(p)])} />
        {km > 0 || mins > 0 ? (
          <View style={styles.tags}>
            {[km > 0 && `${km.toFixed(1)} km`, mins > 0 && `~${Math.max(1, Math.round(mins))} mins`].filter(Boolean).map((text) => (
              <View key={text} style={styles.tag}>
                <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "600", color: "#475569" }}>{text}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View style={[stepCard, styles.vehicle]}>
        <View style={styles.vehicleArt}>
          <VehicleArt vehicle={vehicle} width={56} height={40} icon={28} />
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontWeight: "700", color: INK }}>{vehicle.name || "Selected vehicle"}</Text>
          <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 18, color: "#6B7280" }}>
            {[weight > 0 ? `${weight} kg load` : "Standard load", vehicle.maxWeight && `up to ${vehicle.maxWeight} kg`, parcel.goodsTypeName].filter(Boolean).join(" · ")}
          </Text>
        </View>
      </View>

      <View style={[stepCard, { marginTop: 12 }]}>
        <LinkRow icon={Tag} title="Apply Coupon" subtitle="Optional discount" onPress={() => router.push("/porter/promo")} />
        <View style={{ height: 1, marginHorizontal: 16, backgroundColor: "#F1F5F9" }} />
        <LinkRow icon={ICONS[method.id]} title={methodLabel(method, company)} subtitle={method.subtitle} onPress={() => router.push("/porter/payment")} />
      </View>

      <View style={[stepCard, { marginTop: 12, padding: 16 }]}>
        <Text style={styles.cardTitle}>Fare Summary</Text>
        <View style={{ gap: 10 }}>
          {fareRows(quote).map((r) => (
            <View key={r.label} style={styles.between}>
              <Text style={{ fontSize: 13, lineHeight: 19.5, color: "#6B7280" }}>{r.label}</Text>
              <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "600", color: INK }}>{rupee(r.value)}</Text>
            </View>
          ))}
          <View style={[styles.between, styles.total]}>
            <Text style={{ fontWeight: "700", color: INK }}>Amount Payable</Text>
            <Text style={{ fontSize: 18, lineHeight: 27, fontWeight: "800", letterSpacing: -0.45, color: INK }}>{rupee(tripTotal({ ...quote, fare: { total: quote.fareEstimateTotal ?? quote.fare?.total } }))}</Text>
          </View>
        </View>
      </View>

      {chosen ? (
        <View style={[stepCard, styles.between, { marginTop: 12, padding: 16 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "700", letterSpacing: 0.28, color: "#6B7280" }}>GOODS TYPE</Text>
            <Text numberOfLines={1} style={{ marginTop: 2, fontWeight: "700", color: INK }}>{parcel.goodsTypeName || "Selected"}</Text>
          </View>
          <Pressable accessibilityRole="button" disabled={busy} onPress={openGoods} style={styles.change}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: B }}>Change</Text>
          </Pressable>
        </View>
      ) : null}

      <Text style={[styles.cardTitle, { marginTop: 16, marginBottom: 8 }]}>Read before Booking</Text>
      <View style={styles.notes}>
        {notes.map((text, i) => (
          <View key={i} style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 6, backgroundColor: "#94A3B8" }} />
            <Text style={{ flex: 1, fontSize: 12, lineHeight: 19.5, color: "#6B7280" }}>{text}</Text>
          </View>
        ))}
      </View>
      <GoodsSheet visible={goodsOpen} catalog={catalog} loading={goodsLoading} picked={picked} onPick={setPicked} onClose={() => setGoodsOpen(false)} onDone={chooseGoods} />
    </StepPage>
  );
}

// ---------- Payment method ----------

export function PorterPaymentScreen() {
  const company = useCompanyName();
  const { apiQuote, paymentMethodId, update } = usePorter();
  const back = useAppBack();
  const today = new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return (
    <StepPage title="Payment method" subtitle="Choose how you want to pay">
      <View style={[stepCard, { marginBottom: 16, padding: 16 }]}>
        <Text style={[styles.caps, { marginBottom: 12 }]}>Payment summary</Text>
        <View style={styles.between}>
          <Text style={{ fontSize: 13, color: "#6B7280" }}>Amount due</Text>
          <Text style={{ fontSize: 18, lineHeight: 27, fontWeight: "800", letterSpacing: -0.45, color: INK }}>{rupee(apiQuote?.fareEstimateTotal ?? apiQuote?.fare?.total ?? 0)}</Text>
        </View>
        <View style={[styles.between, { marginTop: 10 }]}>
          <Text style={{ fontSize: 13, lineHeight: 19.5, color: "#6B7280" }}>Booking date</Text>
          <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "600", color: INK }}>{today}</Text>
        </View>
      </View>
      <View style={{ gap: 10 }}>
        {PAYMENT_METHODS.map((m) => {
          const active = m.id === paymentMethodId;
          const Icon = ICONS[m.id];
          return (
            <Pressable key={m.id} accessibilityRole="radio" accessibilityState={{ checked: active }} onPress={() => update({ paymentMethodId: m.id })} style={[styles.method, active && { borderColor: B, backgroundColor: "#F3F7FF" }]}>
              <View key={String(active)} style={[styles.methodIcon, active && { backgroundColor: B }]}>
                <Icon size={20} color={active ? "#fff" : B} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ fontWeight: "700", color: INK }}>{methodLabel(m, company)}</Text>
                  {m.recommended ? (
                    <View style={styles.recommended}>
                      <Text style={{ fontSize: 9, lineHeight: 13.5, fontWeight: "700", letterSpacing: 0.23, color: "#fff" }}>RECOMMENDED</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 18, color: "#6B7280" }}>{m.subtitle}</Text>
              </View>
              <Radio on={active} />
            </Pressable>
          );
        })}
      </View>
      <Text style={{ marginTop: 16, paddingHorizontal: 4, fontSize: 11, lineHeight: 17.9, color: "#94A3B8" }}>
        Cash is collected on delivery. Online methods are confirmed when the trip is booked.
      </Text>
      <StepBtn title="Confirm payment method" onPress={back} style={{ marginTop: 24 }} />
    </StepPage>
  );
}

// ---------- Promo codes ----------

// The web lists five sample codes whose discount the server never applies. Until Porter codes work
// on the server, every code is turned down here and the full fare is shown.
export function PorterPromoScreen() {
  const font = useScopedFont("700");
  const back = useAppBack();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  return (
    <CreamPage title="Promo codes" subtitle="Save on your parcel delivery" footer={<Btn title="Continue without promo" onPress={back} />}>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
        <View style={styles.promo}>
          <Tag size={16} color="#99a1af" />
          <TextInput
            value={code}
            onChangeText={(v) => {
              setCode(v.toUpperCase());
              setError("");
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="Enter promo code"
            placeholderTextColor="#99a1af"
            style={[{ flex: 1, height: 46, padding: 0, fontSize: 14, color: "#101828" }, font]}
          />
        </View>
        <Btn title="Apply" disabled={!code.trim()} onPress={() => setError("Invalid promo code")} style={{ paddingHorizontal: 24 }} />
      </View>
      {error ? <Text style={{ marginBottom: 12, fontSize: 12, fontWeight: "600", color: ORANGE }}>{error}</Text> : null}
      <View style={[creamCard, { alignItems: "center", paddingHorizontal: 24, paddingVertical: 32 }]}>
        <Text style={{ fontWeight: "700", color: "#101828" }}>No promo codes right now</Text>
        <Text style={{ marginTop: 4, fontSize: 12, textAlign: "center", color: "#6a7282" }}>New offers on parcel delivery will show up here.</Text>
      </View>
    </CreamPage>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  caps: { fontSize: 12, lineHeight: 18, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", color: "#94A3B8" },
  cardTitle: { marginBottom: 12, fontSize: 13, lineHeight: 19.5, fontWeight: "700", color: INK },
  tags: { marginTop: 12, flexDirection: "row", gap: 8, borderTopWidth: 1, borderTopColor: "#F1F5F9", paddingTop: 12 },
  tag: { borderRadius: 999, backgroundColor: "#F3F5F8", paddingHorizontal: 10, paddingVertical: 4 },
  vehicle: { marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  vehicleArt: { width: 64, height: 56, borderRadius: 14, backgroundColor: "#F3F7FF", alignItems: "center", justifyContent: "center" },
  linkRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 14 },
  linkIcon: { width: 36, height: 36, borderRadius: 14, backgroundColor: "#EEF3FF", alignItems: "center", justifyContent: "center" },
  total: { borderTopWidth: 1, borderTopColor: "#F1F5F9", paddingTop: 10 },
  change: { borderRadius: 10, backgroundColor: "#EEF3FF", paddingHorizontal: 12, paddingVertical: 6 },
  notes: { gap: 8, borderRadius: 18, borderWidth: 1, borderColor: "#E8EEF7", backgroundColor: "#fff", paddingHorizontal: 16, paddingVertical: 14 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: "#D1D5DB", backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  restricted: { borderRadius: 24, backgroundColor: "#FFF8E8", paddingHorizontal: 14, paddingVertical: 12 },
  restrictedIcon: { width: 36, height: 36, borderRadius: 14, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
  restrictedList: { flexDirection: "row", gap: 12, marginTop: 12, borderTopWidth: 1, borderTopColor: "#F5E6C8", paddingTop: 12 },
  goods: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8, borderRadius: 24, borderWidth: 2, borderColor: "transparent", backgroundColor: "#F8FAFC", paddingHorizontal: 14, paddingVertical: 12 },
  sheetFoot: { borderTopWidth: 1, borderTopColor: "#E8EEF7", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  method: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 2, borderColor: "#fff", backgroundColor: "#fff", padding: 14, boxShadow: "0px 6px 18px rgba(15,40,90,0.05)" },
  methodIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: "#EEF3FF", alignItems: "center", justifyContent: "center" },
  recommended: { borderRadius: 999, backgroundColor: B, paddingHorizontal: 8, paddingVertical: 2 },
  promo: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 24, borderWidth: 1, borderColor: "#e5e7eb", backgroundColor: "#fff", paddingHorizontal: 12 },
});
