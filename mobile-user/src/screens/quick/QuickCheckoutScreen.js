// Grocery checkout (web quickCommerce/user/pages/CheckoutPage.jsx).
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronLeft, ChevronRight, Clipboard, Clock, MapPin, Minus, Plus, Share2, Sparkles, Tag } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import quick from "../../api/quick";
import { CouponSection, CouponSheet, useCoupons } from "../../components/quick/Coupons";
import ProductCard from "../../components/quick/ProductCard";
import SlideToPay from "../../components/quick/SlideToPay";
import { AppImage, Screen, Text, toast } from "../../components/ui";
import { WEB_ORIGIN } from "../../config";
import { useAppSettings } from "../../context/AppSettingsContext";
import { lineKeyOf, useQuick } from "../../context/QuickContext";
import { payAndVerify } from "../../lib/razorpay";
import { shadow, tw } from "../../theme/tokens";
import { labelText, useDelivery } from "./delivery";
import { BRAND, goBack, mapProduct, productIdOf, sellerIdOf } from "./lib";
import { PaymentOption, usePaymentMethods } from "./QuickCartScreen";

const EMPTY_BOX = require("../../../assets/images/quick/empty-box.webp");
const ORDER_ADDRESS = "/address-selector?from=/quick/checkout";
const rupees = (n) => Number(n || 0).toLocaleString("en-IN");

function CheckoutLine({ line, last }) {
  const { setQty, isSaved, toggleSaved } = useQuick();
  const stock = Number(line.stock ?? 0);
  const variant = line.selectedVariant?.name || line.variantName;
  const move = async () => {
    if (!isSaved(line)) await toggleSaved(line);
    setQty(line, 0);
  };
  return (
    <View style={[{ flexDirection: "row", gap: 12 }, !last && { paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: tw.slate100 }]}>
      <AppImage src={line.mainImage || line.image} width={80} placeholderType="none" style={{ width: 80, height: 80, borderRadius: 14, overflow: "hidden", backgroundColor: tw.slate50 }} />
      <View style={{ flex: 1 }}>
        <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.slate800, marginBottom: 4 }}>{line.name}</Text>
        <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: variant ? "600" : "400", color: variant ? "#E85D04" : tw.slate500, marginBottom: 8 }}>{variant || line.weight || line.unit || "1 unit"}</Text>
        <Pressable accessibilityRole="button" hitSlop={6} onPress={move}><Text style={{ fontSize: 12, lineHeight: 16, textDecorationLine: "underline", color: tw.slate500 }}>Move to wishlist</Text></Pressable>
      </View>
      <View style={{ alignItems: "flex-end", gap: 8 }}>
        <View style={styles.stepper}>
          <Pressable accessibilityRole="button" accessibilityLabel="Remove one" hitSlop={4} onPress={() => setQty(line, line.quantity - 1)} style={{ padding: 4 }}><Minus size={14} strokeWidth={3} color="#ffffff" /></Pressable>
          <Text style={{ minWidth: 20, textAlign: "center", fontSize: 16, lineHeight: 24, fontWeight: "700", color: "#ffffff" }}>{line.quantity}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Add one" hitSlop={4} disabled={line.quantity >= stock} onPress={() => setQty(line, line.quantity + 1)} style={{ padding: 4, opacity: line.quantity >= stock ? 0.4 : 1 }}><Plus size={14} strokeWidth={3} color="#ffffff" /></Pressable>
        </View>
        <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "800", color: tw.slate800 }}>₹{rupees(Number(line.price || 0) * line.quantity)}</Text>
        {line.quantity > 1 ? <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "600", color: tw.slate400 }}>₹{rupees(line.price)} each</Text> : null}
      </View>
    </View>
  );
}

function EmptyCheckout() {
  return (
    <Screen background="#ffffff" style={{ alignItems: "center", justifyContent: "center", padding: 24 }}>
      <View style={styles.emptyRing}>
        <View style={styles.emptyBox}><Image source={EMPTY_BOX} style={{ width: 144, height: 144 }} contentFit="contain" /></View>
      </View>
      <Text heading style={{ fontSize: 30, lineHeight: 36, fontWeight: "800", letterSpacing: -0.75, color: tw.slate800, marginBottom: 12 }}>Your Cart is Empty</Text>
      <Text style={{ textAlign: "center", fontSize: 16, lineHeight: 26, fontWeight: "500", color: tw.slate500, marginBottom: 32 }}>It feels lighter than air!{"\n"}Explore our aisles and fill it with goodies.</Text>
      <Pressable accessibilityRole="button" onPress={() => router.replace("/quick/categories")} style={{ alignSelf: "stretch" }}>
        <LinearGradient colors={[BRAND, "#E85D04"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.emptyButton}>
          <Text style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", color: "#ffffff" }}>Start Shopping</Text>
          <ChevronRight size={20} color="#ffffff" />
        </LinearGradient>
      </Pressable>
      <View style={{ flexDirection: "row", gap: 24, marginTop: 32 }}>
        {[[Clock, "FAST DELIVERY"], [Tag, "DAILY DEALS"], [Sparkles, "FRESH ITEMS"]].map(([Icon, text]) => (
          <View key={text} style={{ alignItems: "center", gap: 8 }}>
            <View style={{ padding: 12, borderRadius: 24, backgroundColor: tw.slate50 }}><Icon size={20} color={tw.slate400} /></View>
            <Text style={{ fontSize: 12, fontWeight: "700", letterSpacing: 0.6, color: tw.slate400 }}>{text}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const BillRow = ({ label, value, was }) => (
  <View style={styles.billRow}>
    <Text style={styles.billLabel}>{label}</Text>
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
      {was ? <Text style={{ fontSize: 14, fontWeight: "700", textDecorationLine: "line-through", color: tw.slate400 }}>₹{was}</Text> : null}
      <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "800", color: tw.slate800 }}>₹{value}</Text>
    </View>
  </View>
);

export default function QuickCheckoutScreen() {
  const { pay } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { companyName } = useAppSettings();
  const { items, bill, count, subtotal, loading, coupon, clear, reload, wishlist } = useQuick();
  const delivery = useDelivery();
  const coupons = useCoupons();
  const total = Number(bill.total) || 0;
  const discount = Number(bill.discount) || 0;
  const { methods, balance, selected, select } = usePaymentMethods(total, delivery.codAllowed);
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [saved, setSaved] = useState([]);
  const placingRef = useRef(false);

  useEffect(() => {
    if (pay) select(pay);
  }, [pay, select]);
  useEffect(() => {
    let active = true;
    quick.getWishlist().then((res) => active && setSaved((res?.result?.products || []).map(mapProduct)), () => {});
    return () => {
      active = false;
    };
  }, [wishlist.length]);

  if (placed) return <Screen background="#f5f1e8" style={{ alignItems: "center", justifyContent: "center" }}><ActivityIndicator size="large" color={BRAND} /></Screen>;
  if (!items.length) {
    if (!loading) return <EmptyCheckout />;
    return (
      <Screen background="#ffffff" style={{ alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="large" color={BRAND} />
        <Text heading style={{ marginTop: 20, fontSize: 24, lineHeight: 32, fontWeight: "800", color: tw.slate800 }}>Loading checkout</Text>
        <Text style={{ marginTop: 8, fontSize: 14, fontWeight: "500", color: tw.slate500 }}>Restoring your cart before checkout...</Text>
      </Screen>
    );
  }

  const placeOrder = async () => {
    if (placingRef.current) return;
    const address = delivery.forOrder();
    if (!address) {
      toast.error("Please add a delivery address before placing your order");
      router.push(ORDER_ADDRESS);
      return;
    }
    if (selected.id === "wallet" && balance < total) {
      toast.error(`Insufficient wallet balance. Required: ₹${rupees(total)}, Available: ₹${rupees(balance)}`);
      return;
    }
    if (new Set(items.map(sellerIdOf).filter(Boolean)).size > 1) {
      toast.error("Your cart contains items from multiple sellers. Keep items from one seller to checkout.");
      return;
    }
    placingRef.current = true;
    setPlacing(true);
    try {
      const res = await quick.placeOrder({
        items: items.map((l) => ({
          productId: productIdOf(l),
          quantity: Math.max(1, Number(l.quantity || 1)),
          price: Number(l.price || 0),
          variantName: l.selectedVariant?.name || l.variantName || "",
          variantKey: String(l.variantKey || l.selectedVariant?._id || ""),
          variantSku: String(l.variantSku || l.selectedVariant?.sku || ""),
        })),
        address,
        paymentMode: { online: "ONLINE", wallet: "WALLET", cash: "COD" }[selected.id],
        discountTotal: discount,
        taxTotal: Number(bill.gst || bill.tax) || 0,
        platformFee: Number(bill.platformFee) || 0,
        deliveryFee: Number(bill.deliveryFee) || 0,
        timeSlot: "now",
        ...(coupon ? { couponCode: coupon, coupon } : {}),
      });
      if (!res?.success) throw new Error(res?.message || "Failed to place order. Please try again.");
      let order = res.result || {};
      const intentId = res.paymentIntentId || order.paymentIntentId || "";
      if (res.razorpay) {
        // The order itself is created only once the payment is verified.
        const outcome = await payAndVerify({
          razorpay: res.razorpay,
          description: "Order Payment",
          prefill: { name: delivery.name, phone: delivery.phone },
          verify: (p) =>
            quick.verifyPayment(intentId || order.orderId || order._id, {
              razorpay_order_id: p.razorpayOrderId,
              razorpay_payment_id: p.razorpayPaymentId,
              razorpay_signature: p.razorpaySignature,
              paymentIntentId: intentId || undefined,
            }),
        });
        if (outcome.status !== "paid") {
          toast.error(outcome.cancelled ? "Payment cancelled" : outcome.message || "Payment failed or cancelled. Your order was not placed.");
          return;
        }
        order = { ...order, ...outcome.result?.result };
      }
      setPlaced(true);
      await clear();
      toast.success("Order placed successfully.");
      const key = order.orderId || order.orderNumber || order.id || order._id;
      router.dismissTo("/quick");
      router.push(key ? `/quick/orders/${key}?confirmed=true` : "/quick/orders");
    } catch (err) {
      toast.error(err?.message || "Failed to place order. Please try again.");
      reload();
    } finally {
      placingRef.current = false;
      setPlacing(false);
    }
  };

  const share = () => Share.share({ message: `Hey! Check out ${companyName || "App"} for quick grocery delivery in minutes! 🛒\n${WEB_ORIGIN}` }).catch(() => {});
  const listTotal = items.reduce((sum, l) => sum + Number(l.originalPrice || l.mrp || l.price || 0) * l.quantity, 0);
  const km = Number(bill.distanceKm) || 0;
  const ready = total > 0;

  return (
    <Screen edges={[]} background="#f5f1e8" statusBarStyle="light">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
        <LinearGradient colors={[BRAND, "#FF8A3D", "#E85D04"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.header, { paddingTop: 24 + insets.top }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={goBack} style={[styles.headerButton, { width: 40, height: 40, borderRadius: 24 }]}><ChevronLeft size={24} color="#ffffff" /></Pressable>
          <View style={{ alignItems: "center" }}>
            <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "800", letterSpacing: -0.4, color: "#ffffff" }}>CHECKOUT</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "#FFF3EB" }} />
              <Text style={{ fontSize: 10.5, lineHeight: 16, fontWeight: "700", letterSpacing: 1, color: "rgba(255,237,212,0.9)" }}>{count} {count === 1 ? "ITEM" : "ITEMS"} IN CART</Text>
            </View>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Share" onPress={share} style={[styles.headerButton, { height: 36, paddingHorizontal: 12, borderRadius: 14 }]}><Share2 size={16} color="#ffffff" /></Pressable>
        </LinearGradient>

        <View style={{ marginTop: -32, paddingHorizontal: 16, gap: 12 }}>
          <View style={[styles.card, { marginTop: 8, flexDirection: "row", gap: 10 }]}>
            <View style={styles.pin}><MapPin size={18} color={BRAND} /></View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "800", color: tw.slate800 }}>Delivery Address</Text>
                {delivery.text ? (
                  <View style={{ borderRadius: 999, backgroundColor: "#FFE8DB", paddingHorizontal: 8, paddingVertical: 2 }}>
                    <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.5, color: "#9A3412" }}>{(delivery.saved ? labelText(delivery.label) : "Current location").toUpperCase()}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, fontWeight: "600", color: tw.slate700 }}>{delivery.name} • {delivery.phone}</Text>
              <Text numberOfLines={2} style={{ marginTop: 4, fontSize: 12, lineHeight: 19, color: tw.slate500 }}>{delivery.text || "No delivery address selected. Please add one."}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => router.push(ORDER_ADDRESS)} style={styles.change}><Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", letterSpacing: 1.2, color: BRAND }}>CHANGE</Text></Pressable>
          </View>

          <View style={[styles.card, { flexDirection: "row", alignItems: "center", gap: 12 }]}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "#FFF3EB", alignItems: "center", justifyContent: "center" }}><Clock size={24} color={BRAND} /></View>
            <View>
              <Text heading style={styles.cardTitle}>Delivery in 12-15 mins</Text>
              <Text style={{ fontSize: 14, lineHeight: 20, color: tw.slate500 }}>Shipment of {count} items</Text>
            </View>
          </View>

          <View style={[styles.card, { gap: 16 }]}>{items.map((line, i) => <CheckoutLine key={lineKeyOf(line)} line={line} last={i === items.length - 1} />)}</View>

          {saved.length ? (
            <View style={styles.card}>
              <Text heading style={[styles.cardTitle, { marginBottom: 16 }]}>Your wishlist</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 16, paddingHorizontal: 16, paddingBottom: 16 }}>
                {saved.map((p) => <ProductCard key={`${p.id}:${p.variantId || ""}`} product={p} width={140} />)}
              </ScrollView>
            </View>
          ) : null}

          <CouponSection coupons={coupons} discount={discount} preview={3} />

          <View style={[styles.card, { marginTop: 4 }]}>
            <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "800", color: tw.slate800, marginBottom: 16 }}>Payment Method</Text>
            <View style={{ gap: 8 }}>{methods.map((m) => <PaymentOption dot key={m.id} method={m} selected={m === selected} onPress={() => select(m.id)} />)}</View>
          </View>

          <View style={[styles.card, { marginTop: 4, borderRadius: 32, padding: 24 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 24 }}>
              <View style={{ width: 40, height: 40, borderRadius: 24, backgroundColor: "#FFF3EB", alignItems: "center", justifyContent: "center" }}><Clipboard size={20} color={BRAND} /></View>
              <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "800", letterSpacing: -0.5, color: tw.slate800 }}>ORDER SUMMARY</Text>
            </View>
            <View style={{ gap: 16 }}>
              <BillRow label="ITEM TOTAL" value={subtotal} was={listTotal > subtotal ? listTotal : null} />
              <BillRow label="DELIVERY FEE" value={Number(bill.deliveryFee) || 0} />
              {Number(bill.packagingFee) > 0 ? <BillRow label="PACKING FEE" value={bill.packagingFee} /> : null}
              <View style={[styles.billRow, { marginTop: -12 }]}>
                <Text style={styles.billNote}>Distance: {km.toFixed(2)} km{km ? ` (billed ${km.toFixed(2)} km)` : ""}</Text>
                <Text style={[styles.billNote, { letterSpacing: 0.65 }]}>SERVER</Text>
              </View>
              <BillRow label="PLATFORM FEE" value={Number(bill.platformFee) || 0} />
              <BillRow label="GST" value={Number(bill.gst || bill.tax) || 0} />
              {coupon && discount > 0 ? (
                <View style={styles.couponRow}>
                  <Tag size={14} color={BRAND} />
                  <Text style={{ flex: 1, fontSize: 12, fontWeight: "800", letterSpacing: 0.6, color: BRAND }}>{coupon}</Text>
                  <Text style={{ fontSize: 16, fontWeight: "800", color: BRAND }}>-₹{discount}</Text>
                </View>
              ) : null}
              <View style={styles.toPay}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 18, lineHeight: 28, fontWeight: "800", letterSpacing: -0.45, color: tw.slate800 }}>TO PAY</Text>
                  <Text style={{ fontSize: 12, lineHeight: 18, fontWeight: "700", letterSpacing: 2.4, color: tw.slate400 }}>SAFE & SECURE PAYMENT</Text>
                </View>
                <Text style={{ fontSize: ready ? 30 : 18, lineHeight: 36, fontWeight: "800", letterSpacing: -1.5, color: BRAND }}>{ready ? `₹${total}` : "Calculating..."}</Text>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: 16 + insets.bottom }]}>
        {selected?.id === "online" ? (
          <SlideToPay amount={total} busy={placing || !ready} onSuccess={placeOrder} />
        ) : (
          <Pressable accessibilityRole="button" accessibilityState={{ busy: placing }} disabled={placing || !ready || selected?.disabled} onPress={placeOrder} style={[styles.place, (placing || !ready || selected?.disabled) && { opacity: 0.6 }]}>
            <Text style={{ fontSize: 18, lineHeight: 28, fontWeight: "800", letterSpacing: 0.45, color: "#ffffff" }}>{placing ? "Placing Order..." : `Place Order | ₹${total}`}</Text>
          </Pressable>
        )}
      </View>
      <CouponSheet coupons={coupons} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 48, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  headerButton: { backgroundColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center" },
  card: { borderRadius: 24, borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff", padding: 16, ...shadow.sm },
  cardTitle: { fontSize: 18, lineHeight: 28, fontWeight: "800", color: tw.slate800 },
  pin: { width: 36, height: 36, borderRadius: 14, marginTop: 2, backgroundColor: "#FFF3EB", alignItems: "center", justifyContent: "center" },
  change: { alignSelf: "flex-start", borderRadius: 14, borderWidth: 1, borderColor: "#ffedd4", backgroundColor: "#FFF3EB", paddingHorizontal: 16, paddingVertical: 8 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 10, backgroundColor: BRAND, paddingHorizontal: 8, paddingVertical: 4 },
  billRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8 },
  billLabel: { fontSize: 13, lineHeight: 20, fontWeight: "700", letterSpacing: 0.65, color: tw.slate500 },
  billNote: { fontSize: 13, lineHeight: 20, fontWeight: "600", color: tw.slate400, flexShrink: 1 },
  couponRow: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, borderWidth: 1, borderColor: "#ffedd4", backgroundColor: "#FFF3EB", paddingHorizontal: 12, paddingVertical: 8 },
  toPay: { flexDirection: "row", alignItems: "center", marginTop: 16, paddingTop: 24, borderTopWidth: 2, borderStyle: "dashed", borderColor: tw.slate100 },
  footer: { borderTopWidth: 1, borderColor: tw.slate200, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: "#ffffff", paddingHorizontal: 16, paddingTop: 16, boxShadow: "0px -10px 40px rgba(0,0,0,0.1)" },
  place: { borderRadius: 24, paddingVertical: 16, alignItems: "center", backgroundColor: BRAND },
  emptyRing: { width: 224, height: 224, borderRadius: 112, borderWidth: 2, borderStyle: "dashed", borderColor: tw.slate200, alignItems: "center", justifyContent: "center", marginBottom: 32 },
  emptyBox: { borderRadius: 32, borderWidth: 1, borderColor: "#ffedd4", backgroundColor: "#ffffff", padding: 24, boxShadow: "0px 20px 50px rgba(0,0,0,0.1)" },
  emptyButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 24, paddingVertical: 16 },
});
