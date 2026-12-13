// Web Cart / Checkout (/services/cart): cart lines, visit address, slot, promo code, loyalty
// points, wallet and payment, then books. Totals follow the web Checkout: instant markup per
// category, minimum-cart charge per category, loyalty before wallet (wallet capped at the admin
// percentage), pending penalty added last. The server re-prices the promo from `promoCode`.
// Not ported: gift vouchers, dynamic-field pricing, plan checkout.
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Switch, View } from "react-native";
import { router } from "expo-router";
import { Minus, Plus, ShoppingCart } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import {
  Card, Chips, Divider, EmptyState, Field, KeyValue, Loader, Page, PrimaryButton, Section, SLATE, errorMessage, rupees, useAction,
  useModuleTheme,
} from "../../components/kit";
import SiteForm, { EMPTY_SITE, validateSite } from "../../components/kit/SiteForm";
import { useAuth } from "../../context/AuthContext";
import { payAndVerify } from "../../lib/razorpay";
import hs, { itemId } from "../../api/homeservice";
import useHsCart from "./useHsCart";
import { SLOTS, dayOptions } from "./slots";

const idOf = (v) => v?._id || v?.id || v;
const round2 = (n) => Math.round(n * 100) / 100;
const lineTotal = (l) => Number(l.unitPrice ?? l.price ?? 0) * (l.serviceCount || 1);
const lineMrp = (l) => Number(l.originalPrice || l.card?.originalPrice || l.unitPrice || l.price || 0) * (l.serviceCount || 1);
const categoryKey = (l) => (l.categoryId && typeof l.categoryId === "object" && l.categoryId._id ? String(l.categoryId._id) : l.categoryTitle || l.category || "Other");

// Same arithmetic as the web Checkout bill (see the comment at the top).
function computeBill(items, { instant, cfg, promo, useLoyalty, useWallet }) {
  const itemTotal = items.reduce((n, l) => n + lineTotal(l), 0);
  const originalTotal = items.reduce((n, l) => n + Math.max(lineMrp(l), lineTotal(l)), 0);
  const groups = {};
  items.forEach((l) => {
    const k = categoryKey(l);
    const cat = l.categoryId && typeof l.categoryId === "object" ? l.categoryId : {};
    groups[k] = groups[k] || { total: 0, min: Number(cat.minCartAmount) || 0, charge: Number(cat.minCartServiceCharge) || 0 };
    groups[k].total += lineTotal(l);
  });
  const groupList = Object.values(groups);
  const minCartCharge = round2(groupList.reduce((n, g) => n + (g.min > 0 && g.total < g.min ? g.charge : 0), 0));
  const instantCharge = instant && cfg.instantEnabled ? cfg.instantMarkup * groupList.length : 0;
  const promoDiscount = Number(promo?.discountAmount || 0);
  const beforeLoyalty = Math.max(0, itemTotal - promoDiscount + instantCharge + minCartCharge);
  const rate = cfg.loyaltyRate || 1;
  const pointsUsable = Math.min(cfg.loyaltyPoints, Math.ceil(beforeLoyalty / rate));
  const loyaltyDiscount = useLoyalty ? pointsUsable * rate : 0;
  const afterLoyalty = Math.max(0, beforeLoyalty - loyaltyDiscount);
  const walletMax = Math.min(cfg.walletBalance, round2(afterLoyalty * (cfg.walletPercent / 100)));
  const walletDiscount = useWallet ? walletMax : 0;
  const total = round2(Math.max(0, afterLoyalty - walletDiscount) + cfg.penalty);
  return {
    itemTotal, savings: Math.max(0, originalTotal - itemTotal), minCartCharge, instantCharge, promoDiscount,
    pointsUsable, loyaltyDiscount, walletMax, walletDiscount, total, categoryCount: groupList.length,
  };
}

const DEFAULT_CFG = { instantEnabled: true, instantMarkup: 99, loyaltyPoints: 0, loyaltyRate: 1, walletBalance: 0, walletPercent: 30, penalty: 0 };

export default function ServicesCartScreen() {
  const theme = useModuleTheme();
  const { user } = useAuth();
  const cart = useHsCart();
  const days = useMemo(() => dayOptions(), []);
  const [site, setSite] = useState(EMPTY_SITE);
  const [when, setWhen] = useState("instant");
  const [day, setDay] = useState(days[0].value);
  const [slot, setSlot] = useState(SLOTS[0].value);
  const [pay, setPay] = useState("online");
  const [busy, setBusy] = useState(false);
  const [cfg, setCfg] = useState(DEFAULT_CFG);
  const [code, setCode] = useState("");
  const [promo, setPromo] = useState(null);
  const [promoBusy, runPromo] = useAction();
  const [useLoyalty, setUseLoyalty] = useState(false);
  const [useWallet, setUseWallet] = useState(false);

  useEffect(() => {
    hs.getCheckoutData()
      .then((res) => {
        const s = res?.settings || {};
        const u = res?.user || {};
        setCfg({
          instantEnabled: s.isInstantBookingEnabled ?? true,
          instantMarkup: Number(s.instantBookingMarkup ?? 99),
          loyaltyPoints: Number(u.loyaltyPoints || 0),
          loyaltyRate: Number(s.loyaltyPointsRedemptionRate || 1),
          walletBalance: Number(u.wallet?.balance || 0),
          walletPercent: s.maxWalletUsagePercentage !== undefined ? Number(s.maxWalletUsagePercentage) : 30,
          penalty: Math.max(0, Number(u.wallet?.penalty) || 0),
        });
      })
      .catch(() => {});
  }, []);

  const instant = when === "instant";
  const bill = computeBill(cart.items, { instant, cfg, promo, useLoyalty, useWallet });

  // A promo was priced against the old cart; drop it when the cart changes.
  const cartSig = cart.items.map((l) => `${itemId(l)}x${l.serviceCount}`).join(",");
  useEffect(() => {
    setPromo(null);
  }, [cartSig]);

  const applyPromo = () =>
    runPromo(async () => {
      const c = code.trim().toUpperCase();
      if (!c) throw new Error("Enter a promo code.");
      const serviceIds = cart.items.map((l) => idOf(l.serviceId)).filter(Boolean);
      const lineVariants = cart.items.flatMap((l) =>
        (l.selectedVariants || []).filter((v) => v?.variantId).map((v) => ({ serviceId: String(idOf(l.serviceId)), variantId: String(v.variantId) })),
      );
      const res = await hs.applyPromo({
        code: c,
        serviceId: serviceIds[0],
        serviceIds,
        lineVariants,
        basePrice: bill.itemTotal,
        quantity: cart.items[0]?.serviceCount || 1,
        lat: Number.isFinite(site.lat) ? site.lat : undefined,
        lng: Number.isFinite(site.lng) ? site.lng : undefined,
      });
      if (!res?.success) throw new Error(res?.message || "This code can't be applied.");
      setPromo({ ...res.data, code: c });
      toast.success(res.message || "Promo code applied.");
    });

  const submit = async () => {
    const err = validateSite(site);
    if (err) return toast.error(err);
    const first = cart.items[0];
    if (!first) return;
    const picked = SLOTS.find((s) => s.value === slot) || SLOTS[0];
    const bookedItems = cart.items.map((l) => ({
      brandName: l.sectionTitle || "",
      brandIcon: l.sectionIcon || null,
      serviceId: idOf(l.serviceId),
      categoryId: idOf(l.categoryId) || null,
      categoryTitle: l.categoryTitle || l.category || "",
      selectedVariants: Array.isArray(l.selectedVariants) ? l.selectedVariants : [],
      card: {
        title: l.card?.title || l.title,
        subtitle: l.card?.subtitle || l.description || "",
        price: l.card?.price || l.price || 0,
        originalPrice: l.card?.originalPrice || l.originalPrice || null,
        duration: l.card?.duration || "",
        description: l.card?.description || l.description || "",
        imageUrl: l.card?.imageUrl || l.icon || "",
        features: l.card?.features || [],
      },
      quantity: l.serviceCount || 1,
    }));
    const categories = new Set(cart.items.map((l) => String(idOf(l.categoryId) || l.category)));
    const body = {
      bookingType: instant ? "instant" : "scheduled",
      serviceId: idOf(first.serviceId),
      address: {
        type: "home",
        addressLine1: site.address || site.area,
        addressLine2: site.landmark || "",
        city: site.city,
        state: site.state || site.city,
        pincode: site.pincode || "000000",
        lat: site.lat ?? undefined,
        lng: site.lng ?? undefined,
      },
      scheduledDate: (instant ? new Date() : new Date(day)).toISOString(),
      scheduledTime: instant ? "ASAP" : picked.label,
      timeSlot: instant ? { start: "Now", end: "4 hours" } : { start: picked.start, end: picked.end },
      paymentMethod: pay === "home" ? "pay_at_home" : bill.total === 0 ? "plan_benefit" : "online",
      amount: bill.total,
      redeemLoyaltyPoints: useLoyalty,
      applyWallet: bill.walletDiscount > 0,
      walletAmountRequested: bill.walletDiscount,
      basePrice: bill.itemTotal + bill.savings,
      discount: bill.savings,
      tax: 0,
      visitationFee: 0,
      promoCode: promo?.code || null,
      voucherCode: null,
      serviceCategory: first.categoryTitle || first.category || "General",
      categoryIcon: first.categoryIcon || first.icon || null,
      brandName: first.sectionTitle || "",
      brandIcon: first.sectionIcon || null,
      isConsultation: first.isConsultation || false,
      bookedItems,
      dynamicFields: (first.dynamicFields || []).map((d) => ({ fieldId: d.fieldId || null, name: d.name, label: d.label, value: d.value })),
    };

    setBusy(true);
    try {
      const group = categories.size > 1;
      const res = await (group ? hs.createBookingGroup(body) : hs.createBooking(body));
      const bookings = res?.bookings || (res?.data ? [res.data] : []);
      const primary = bookings[0] || res?.data;
      const groupId = res?.bookingGroupId || primary?.bookingGroupId || null;
      const bookingId = primary?._id || primary?.id;
      if (!bookingId) throw new Error("Booking was not created. Please try again.");

      if (pay === "home") {
        await hs.confirmPayAtHome(bookingId, groupId).catch(() => {});
      } else if (Number(primary?.finalAmount) > 0) {
        const razorpay = await hs.createPaymentOrder(bookingId, groupId);
        const outcome = await payAndVerify({
          razorpay,
          prefill: { name: user?.name || site.name, phone: site.phone },
          verify: (p) => hs.verifyPayment(p),
        });
        if (outcome.status !== "paid") toast(outcome.cancelled ? "Payment not completed. You can pay from My bookings." : outcome.message);
      }
      await hs.clearCart().catch(() => {});
      toast.success("Booking placed. We're finding a professional for you.");
      router.replace(`/services/booking/${bookingId}`);
    } catch (e) {
      toast.error(errorMessage(e, "Could not place your booking."));
    } finally {
      setBusy(false);
    }
  };

  const footer = cart.items.length ? (
    <PrimaryButton
      title={`${pay === "home" || bill.total === 0 ? "Book" : "Pay & book"} · ${rupees(bill.total)}`}
      onPress={submit}
      loading={busy}
    />
  ) : null;

  return (
    <Page title="Cart" backTo="/services" footer={footer}>
      {cart.loading ? (
        <Loader />
      ) : cart.items.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="Your cart is empty"
          detail="Add a service to book a professional."
          action={<PrimaryButton title="Browse services" onPress={() => router.replace("/services")} />}
        />
      ) : (
        <>
          <Card>
            {cart.items.map((l, i) => (
              <View key={itemId(l)}>
                {i > 0 ? <Divider /> : null}
                <View style={styles.line}>
                  <AppImage placeholderType="none" src={l.icon || l.card?.imageUrl} style={styles.img} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.title} numberOfLines={2}>{l.title}</Text>
                    <Text style={styles.sub}>{l.categoryTitle || l.category}</Text>
                    <Text style={styles.price}>{rupees(Number(l.unitPrice ?? l.price) * (l.serviceCount || 1))}</Text>
                  </View>
                  <View style={[styles.stepper, { borderColor: theme.primary }]}>
                    <Pressable hitSlop={6} disabled={cart.busyId === itemId(l)} onPress={() => cart.setCount(l, (l.serviceCount || 1) - 1)}>
                      <Minus size={16} color={theme.primary} />
                    </Pressable>
                    <Text style={[styles.qty, { color: theme.primary }]}>{l.serviceCount || 1}</Text>
                    <Pressable hitSlop={6} disabled={cart.busyId === itemId(l)} onPress={() => cart.setCount(l, (l.serviceCount || 1) + 1)}>
                      <Plus size={16} color={theme.primary} />
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </Card>

          <Section title="Visit address">
            <Card>
              <SiteForm value={site} onChange={setSite} locationLabel="Where should the professional come?" />
            </Card>
          </Section>

          <Section title="When">
            <Chips
              value={when}
              onChange={setWhen}
              options={[{ value: "instant", label: "As soon as possible" }, { value: "scheduled", label: "Schedule" }]}
            />
            {when === "scheduled" ? (
              <View style={{ gap: 10, marginTop: 12 }}>
                <Chips value={day} onChange={setDay} options={days} />
                <Chips value={slot} onChange={setSlot} options={SLOTS} />
              </View>
            ) : null}
          </Section>

          <Section title="Payment">
            <Chips
              value={pay}
              onChange={setPay}
              options={[{ value: "online", label: "Pay online" }, { value: "home", label: "Pay after service" }]}
            />
          </Section>

          <Section title="Offers & savings">
            <Card>
              {promo ? (
                <View style={styles.toggleRow}>
                  <Text style={{ flex: 1, fontWeight: "700", color: "#15803D" }}>
                    {promo.code} applied · you save {rupees(bill.promoDiscount)}
                  </Text>
                  <Text style={{ color: "#DC2626", fontWeight: "700" }} onPress={() => setPromo(null)}>Remove</Text>
                </View>
              ) : (
                <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
                  <Field placeholder="Promo code" value={code} onChangeText={setCode} autoCapitalize="characters" style={{ flex: 1 }} />
                  <PrimaryButton title="Apply" variant="outline" loading={promoBusy} onPress={applyPromo} />
                </View>
              )}
              {cfg.loyaltyPoints > 0 ? (
                <View style={[styles.toggleRow, { marginTop: 12 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700", color: SLATE[900] }}>Use loyalty points</Text>
                    <Text style={styles.sub}>{cfg.loyaltyPoints} points · 1 point = {rupees(cfg.loyaltyRate)}</Text>
                  </View>
                  <Switch value={useLoyalty} onValueChange={setUseLoyalty} />
                </View>
              ) : null}
              {cfg.walletBalance > 0 ? (
                <View style={[styles.toggleRow, { marginTop: 12 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700", color: SLATE[900] }}>Use wallet</Text>
                    <Text style={styles.sub}>Balance {rupees(cfg.walletBalance)} · up to {cfg.walletPercent}% of the bill ({rupees(bill.walletMax)})</Text>
                  </View>
                  <Switch value={useWallet} onValueChange={setUseWallet} />
                </View>
              ) : null}
            </Card>
          </Section>

          <Section title="Bill">
            <Card>
              <KeyValue label="Item total" value={rupees(bill.itemTotal)} />
              {bill.savings > 0 ? <KeyValue label="You saved" value={rupees(bill.savings)} /> : null}
              {bill.instantCharge > 0 ? <KeyValue label="Instant booking" value={rupees(bill.instantCharge)} /> : null}
              {bill.minCartCharge > 0 ? <KeyValue label="Small cart charge" value={rupees(bill.minCartCharge)} /> : null}
              {bill.promoDiscount > 0 ? <KeyValue label="Promo" value={`- ${rupees(bill.promoDiscount)}`} /> : null}
              {bill.loyaltyDiscount > 0 ? <KeyValue label={`Loyalty (${bill.pointsUsable} pts)`} value={`- ${rupees(bill.loyaltyDiscount)}`} /> : null}
              {bill.walletDiscount > 0 ? <KeyValue label="Wallet" value={`- ${rupees(bill.walletDiscount)}`} /> : null}
              {cfg.penalty > 0 ? <KeyValue label="Pending cancellation fee" value={rupees(cfg.penalty)} /> : null}
              <Divider />
              <KeyValue label="To pay" value={rupees(bill.total)} strong />
            </Card>
          </Section>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 12 },
  img: { width: 56, height: 56, borderRadius: 10 },
  title: { fontSize: 14, fontWeight: "700", color: SLATE[900] },
  sub: { fontSize: 12, color: SLATE[500], marginTop: 2 },
  price: { fontSize: 13, fontWeight: "700", color: SLATE[900], marginTop: 4 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: "#fff" },
  qty: { fontSize: 13, fontWeight: "800", minWidth: 12, textAlign: "center" },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
});
