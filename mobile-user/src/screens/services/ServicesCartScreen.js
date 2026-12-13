// Web Cart / Checkout (/services/cart): cart lines, visit address, slot and payment, then books.
// Simplified from the web checkout: no promo codes, loyalty points or wallet split yet; the
// server still prices the booking (taxes, minimum-cart charge) from basePrice.
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Minus, Plus, ShoppingCart } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import {
  Card, Chips, Divider, EmptyState, KeyValue, Loader, Page, PrimaryButton, Section, SLATE, errorMessage, rupees, useModuleTheme,
} from "../../components/kit";
import SiteForm, { EMPTY_SITE, validateSite } from "../../components/kit/SiteForm";
import { useAuth } from "../../context/AuthContext";
import { payAndVerify } from "../../lib/razorpay";
import hs, { itemId } from "../../api/homeservice";
import useHsCart from "./useHsCart";
import { SLOTS, dayOptions } from "./slots";

const idOf = (v) => v?._id || v?.id || v;

export default function ServicesCartScreen() {
  const theme = useModuleTheme();
  const { user } = useAuth();
  const cart = useHsCart();
  const days = useMemo(dayOptions, []);
  const [site, setSite] = useState(EMPTY_SITE);
  const [when, setWhen] = useState("instant");
  const [day, setDay] = useState(days[0].value);
  const [slot, setSlot] = useState(SLOTS[0].value);
  const [pay, setPay] = useState("online");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const err = validateSite(site);
    if (err) return toast.error(err);
    const first = cart.items[0];
    if (!first) return;
    const picked = SLOTS.find((s) => s.value === slot) || SLOTS[0];
    const instant = when === "instant";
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
      paymentMethod: pay === "home" ? "pay_at_home" : "online",
      amount: cart.total,
      basePrice: cart.total,
      discount: 0,
      tax: 0,
      visitationFee: 0,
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
      title={`${pay === "home" ? "Book" : "Pay & book"} · ${rupees(cart.total)}`}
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

          <Section title="Bill">
            <Card>
              <KeyValue label="Item total" value={rupees(cart.total)} />
              <KeyValue label="Taxes & fees" value="Calculated at booking" />
              <Divider />
              <KeyValue label="To pay" value={rupees(cart.total)} strong />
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
});
