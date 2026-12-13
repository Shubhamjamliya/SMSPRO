// Web CartPage + CheckoutPage (/quick/cart, /quick/checkout). The server prices the cart (fees,
// GST, coupon) and the order; checkout sends those figures back like the web does. Not ported:
// coupon list picker (codes are typed), delivery time slots, saved-recipient flow.
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Minus, Plus, ShoppingCart } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import {
  Card, Chips, Divider, EmptyState, Field, KeyValue, Loader, Page, PrimaryButton, Section, SLATE, errorMessage, rupees, useAction, useModuleTheme,
} from "../../components/kit";
import SiteForm, { EMPTY_SITE, validateSite } from "../../components/kit/SiteForm";
import { useAuth } from "../../context/AuthContext";
import { payAndVerify } from "../../lib/razorpay";
import { getWallet } from "../../api/wallet";
import quick from "../../api/quick";
import useQuickCart, { clearQuickCoupon } from "./useQuickCart";

function BillCard({ bill }) {
  const row = (label, value) => (Number(value) > 0 ? <KeyValue label={label} value={rupees(value)} /> : null);
  return (
    <Card>
      {row("Item total", bill.subtotal)}
      {row("Packaging", bill.packagingFee)}
      {row("Delivery", bill.deliveryFee)}
      {row("Handling", bill.handlingFee)}
      {row("Platform fee", bill.platformFee)}
      {row("GST", bill.gst || bill.tax)}
      {Number(bill.discount) > 0 ? <KeyValue label={`Discount${bill.couponCode ? ` (${bill.couponCode})` : ""}`} value={`- ${rupees(bill.discount)}`} /> : null}
      <Divider />
      <KeyValue label="To pay" value={rupees(bill.total)} strong />
    </Card>
  );
}

function CouponCard({ cart }) {
  const [code, setCode] = useState("");
  const [busy, run] = useAction();
  const apply = () =>
    run(async () => {
      const r = await cart.applyCoupon(code);
      if (!r.ok) throw new Error(r.message);
      toast.success("Coupon applied.");
    });
  return (
    <Card>
      {cart.coupon ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Text style={{ flex: 1, fontWeight: "700", color: "#15803D" }}>
            {cart.coupon} applied · you save {rupees(cart.bill.discount)}
          </Text>
          <Text style={{ color: "#DC2626", fontWeight: "700" }} onPress={() => run(() => cart.applyCoupon(""))}>Remove</Text>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
          <Field placeholder="Coupon code" value={code} onChangeText={setCode} autoCapitalize="characters" style={{ flex: 1 }} />
          <PrimaryButton title="Apply" variant="outline" loading={busy} onPress={apply} />
        </View>
      )}
    </Card>
  );
}

export function QuickCartScreen() {
  const theme = useModuleTheme();
  const cart = useQuickCart();
  const footer = cart.items.length ? (
    <PrimaryButton title={`Checkout · ${rupees(cart.total)}`} onPress={() => router.push("/quick/checkout")} />
  ) : null;

  return (
    <Page title="Cart" backTo="/quick" footer={footer}>
      {cart.loading ? (
        <Loader />
      ) : cart.items.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="Your cart is empty"
          detail="Add groceries to get them delivered."
          action={<PrimaryButton title="Start shopping" onPress={() => router.replace("/quick")} />}
        />
      ) : (
        <>
          <Card>
            {cart.items.map((l, i) => {
              const key = `${cart.pidOf(l)}:${cart.keyOf(l)}`;
              const busy = cart.busyKey === key;
              return (
                <View key={key}>
                  {i > 0 ? <Divider /> : null}
                  <View style={styles.line}>
                    <AppImage placeholderType="none" src={l.mainImage || l.image} style={styles.img} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.name} numberOfLines={2}>{l.name}</Text>
                      {l.variantName ? <Text style={styles.sub}>{l.variantName}</Text> : null}
                      <Text style={styles.price}>{rupees(Number(l.price) * l.quantity)}</Text>
                    </View>
                    <View style={[styles.stepper, { borderColor: theme.accent }]}>
                      <Pressable hitSlop={6} disabled={busy} onPress={() => cart.setQty(l, l.quantity - 1)}>
                        <Minus size={16} color={theme.accent} />
                      </Pressable>
                      <Text style={[styles.qty, { color: theme.accent }]}>{l.quantity}</Text>
                      <Pressable hitSlop={6} disabled={busy} onPress={() => cart.setQty(l, l.quantity + 1)}>
                        <Plus size={16} color={theme.accent} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })}
          </Card>
          <Section title="Coupon">
            <CouponCard cart={cart} />
          </Section>
          <Section title="Bill details">
            <BillCard bill={cart.bill} />
          </Section>
        </>
      )}
    </Page>
  );
}

export function QuickCheckoutScreen() {
  const { user } = useAuth();
  const cart = useQuickCart();
  const [site, setSite] = useState(EMPTY_SITE);
  const [pay, setPay] = useState("online");
  const [wallet, setWallet] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getWallet()
      .then((res) => setWallet(Number(res?.data?.wallet?.balance || 0)))
      .catch(() => setWallet(0));
  }, []);

  const submit = async () => {
    const err = validateSite(site);
    if (err) return toast.error(err);
    const total = Number(cart.total);
    if (pay === "wallet" && wallet < total) return toast.error(`Insufficient wallet balance (${rupees(wallet)}).`);
    const sellers = new Set(cart.items.map((l) => String(l.sellerId?._id || l.sellerId || l.quickStoreId || "")).filter(Boolean));
    if (sellers.size > 1) return toast.error("Your cart has items from more than one store. Keep one store's items to check out.");

    const hasPin = Number.isFinite(site.lat) && Number.isFinite(site.lng);
    const street = site.address.trim();
    const address = {
      type: "Other",
      label: "Other",
      name: site.name.trim(),
      phone: site.phone.trim(),
      street,
      address: street,
      additionalDetails: site.landmark.trim(),
      landmark: site.landmark.trim(),
      city: site.city.trim(),
      state: site.state.trim() || site.city.trim(),
      zipCode: site.pincode.trim(),
      ...(hasPin ? { location: { lat: site.lat, lng: site.lng } } : {}),
    };
    const bill = cart.bill;

    setBusy(true);
    try {
      const res = await quick.placeOrder({
        items: cart.items.map((l) => ({
          productId: cart.pidOf(l),
          quantity: l.quantity,
          price: Number(l.price),
          variantName: l.variantName || "",
          variantKey: cart.keyOf(l),
          variantSku: l.variantSku || "",
        })),
        address,
        paymentMode: pay === "online" ? "ONLINE" : pay === "wallet" ? "WALLET" : "COD",
        discountTotal: Number(bill.discount || 0),
        taxTotal: Number(bill.gst || bill.tax || 0),
        platformFee: Number(bill.platformFee || 0),
        deliveryFee: Number(bill.deliveryFee || 0),
        timeSlot: "now",
        ...(bill.couponCode ? { couponCode: bill.couponCode, coupon: bill.couponCode } : {}),
      });
      if (!res?.success) throw new Error(res?.message || "Could not place your order.");

      const order = res.result || {};
      const intentId = res.paymentIntentId || order.paymentIntentId || "";
      let orderKey = order.orderId || order.orderNumber || order._id || "";

      if (res.razorpay) {
        const outcome = await payAndVerify({
          razorpay: res.razorpay,
          prefill: { name: user?.name || site.name, phone: site.phone },
          verify: (p) =>
            quick.verifyPayment(intentId || orderKey, {
              razorpay_order_id: p.razorpayOrderId,
              razorpay_payment_id: p.razorpayPaymentId,
              razorpay_signature: p.razorpaySignature,
              paymentIntentId: intentId || undefined,
            }),
        });
        if (outcome.status !== "paid") {
          toast(outcome.cancelled ? "Payment not completed. Your order was not placed." : outcome.message);
          return;
        }
        const created = outcome.result?.result || {};
        orderKey = created.orderId || created._id || orderKey;
      }
      toast.success("Order placed.");
      clearQuickCoupon();
      await cart.reload("");
      router.replace(orderKey ? `/quick/orders/${orderKey}` : "/quick/orders");
    } catch (e) {
      toast.error(errorMessage(e, "Could not place your order."));
    } finally {
      setBusy(false);
    }
  };

  const footer = cart.items.length ? <PrimaryButton title={`Place order · ${rupees(cart.total)}`} loading={busy} onPress={submit} /> : null;

  return (
    <Page title="Checkout" backTo="/quick/cart" footer={footer}>
      {cart.loading ? (
        <Loader />
      ) : cart.items.length === 0 ? (
        <EmptyState title="Your cart is empty" action={<PrimaryButton title="Start shopping" onPress={() => router.replace("/quick")} />} />
      ) : (
        <>
          <Section title="Delivery address" style={{ marginTop: 0 }}>
            <SiteForm value={site} onChange={setSite} disabled={busy} locationLabel="Where should we deliver?" />
          </Section>
          <Section title="Payment">
            <Chips
              value={pay}
              onChange={setPay}
              options={[
                { value: "online", label: "Pay online" },
                { value: "wallet", label: `Wallet (${rupees(wallet)})` },
                { value: "cod", label: "Cash on delivery" },
              ]}
            />
          </Section>
          <Section title="Bill details">
            <BillCard bill={cart.bill} />
          </Section>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 },
  img: { width: 56, height: 56, borderRadius: 10, backgroundColor: SLATE[100] },
  name: { fontSize: 14, fontWeight: "700", color: SLATE[900] },
  sub: { fontSize: 11, color: SLATE[500], marginTop: 2 },
  price: { fontSize: 14, fontWeight: "800", color: SLATE[900], marginTop: 4 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: "#fff" },
  qty: { fontSize: 14, fontWeight: "800", minWidth: 14, textAlign: "center" },
});
