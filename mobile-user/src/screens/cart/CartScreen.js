// Food cart and checkout (Frontend/src/modules/Food/pages/user/cart/Cart.jsx).
import { useAudioPlayer } from "expo-audio";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { ArrowLeft, Share2, Sparkles, Utensils } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { createOrder } from "../../api";
import AddonsSection from "../../components/cart/AddonsSection";
import AddressSection from "../../components/cart/AddressSection";
import BillSummary from "../../components/cart/BillSummary";
import CartItems from "../../components/cart/CartItems";
import { C, cs } from "../../components/cart/cartStyles";
import CouponSection, { CouponSheet } from "../../components/cart/CouponSection";
import DeliveryTimeSection from "../../components/cart/DeliveryTimeSection";
import NoteSection from "../../components/cart/NoteSection";
import OrderSuccess from "../../components/cart/OrderSuccess";
import PaymentBar from "../../components/cart/PaymentBar";
import PaymentSheet from "../../components/cart/PaymentSheet";
import ShareDialog from "../../components/cart/ShareDialog";
import { Screen, Text, toast } from "../../components/ui";
import { WEB_ORIGIN } from "../../config";
import { useAuth } from "../../context/AuthContext";
import { useCart } from "../../context/CartContext";
import { useOrders } from "../../context/OrdersContext";
import { useProfile } from "../../context/ProfileContext";
import useLatest from "../../hooks/useLatest";
import { payForOrder } from "../../lib/razorpay";
import { useAppBack } from "../../navigation/back";
import { store } from "../../storage";
import {
  MAX_ADDON_QUANTITY,
  RUPEE,
  buildTimeSlots,
  formatFullAddress,
  getMaxDeliveryTime,
  localDateString,
  sanitizeRecipientPhone,
  toOrderAddress,
} from "./cartUtils";
import { useAddons, useCartRestaurant, useCheckoutPricing, useDeliveryAddress } from "./useCheckout";

const orderSound = require("../../../assets/sounds/zomato_sms.mp3");
const RECIPIENT_KEY = "food-cart-recipient-details-v1";
const NOTE_KEY = "food-cart-order-note-v1";
const NO_SCHEDULE = { on: false, date: "", time: "" };

function EmptyCart({ onBack }) {
  return (
    <Screen background="#f6f6f6">
      <View style={[styles.header, { justifyContent: "flex-start" }]}>
        <Pressable accessibilityLabel="Back" onPress={onBack} style={styles.round} hitSlop={8}>
          <ArrowLeft size={16} color={C.g700} />
        </Pressable>
        <View>
          <Text style={styles.eyebrow}>Checkout</Text>
          <Text style={[cs.t14, cs.black, { color: C.ink }]}>Your cart</Text>
        </View>
      </View>
      <View style={styles.empty}>
        <View style={styles.emptyIcon}>
          <Utensils size={48} color={C.orange} />
        </View>
        <Text heading style={styles.emptyTitle}>Your cart is empty</Text>
        <Text style={styles.emptyText}>
          Looks like you haven’t added anything yet. Browse restaurants and build your perfect meal.
        </Text>
        <Pressable onPress={() => router.dismissTo("/food")} style={styles.browse}>
          <Text style={[cs.t14, cs.black, { color: "#fff" }]}>Browse Restaurants</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

// Text the customer typed at checkout survives leaving the screen, like the web's localStorage.
function useSavedDraft() {
  const { userProfile } = useProfile();
  const [draft, setDraft] = useState({ ready: false, note: "", noteOpen: false, name: "", phone: "" });
  useEffect(() => {
    let active = true;
    Promise.all([store.get(RECIPIENT_KEY), store.get(NOTE_KEY)]).then(([recipient, saved]) => {
      if (!active) return;
      setDraft({
        ready: true,
        name: recipient?.name || "",
        phone: sanitizeRecipientPhone(recipient?.phone),
        note: String(saved?.note || ""),
        noteOpen: Boolean(saved?.note?.trim()),
      });
    });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!draft.ready) return;
    store.set(RECIPIENT_KEY, { name: draft.name, phone: draft.phone });
    store.set(NOTE_KEY, { note: draft.note });
  }, [draft]);
  return {
    ...draft,
    recipientName: draft.name.trim() || userProfile?.name || "Your Name",
    recipientPhone: draft.phone || userProfile?.phone || "",
    update: (next) => setDraft((prev) => ({ ...prev, ...next })),
  };
}

export default function CartScreen() {
  const goBack = useAppBack();
  const { isAuthenticated } = useAuth();
  const { cart, ready, updateQuantity, setLineAddons, clearCart } = useCart();
  const { userProfile, vegMode } = useProfile();
  const { upsertOrder } = useOrders();

  const delivery = useDeliveryAddress();
  const { address, hasAddress, zoneId } = delivery;
  const restaurant = useCartRestaurant(cart[0]?.restaurantId, cart[0]?.restaurant);
  const restaurantId = cart.length > 0 ? restaurant?._id || restaurant?.restaurantId || cart[0].restaurantId || null : null;
  const restaurantName = restaurant?.name || cart[0]?.restaurant || "Restaurant";
  const allAddons = useAddons(cart.length > 0 ? restaurant : null);
  const checkout = useCheckoutPricing({ restaurant, restaurantId, address, hasAddress });
  const { totals, pricing, coupon, wallet } = checkout;

  const draft = useSavedDraft();
  const [cutlery, setCutlery] = useState(true);
  const [schedule, setSchedule] = useState(NO_SCHEDULE);
  const [billOpen, setBillOpen] = useState(true);
  const [addressOpen, setAddressOpen] = useState(false);
  const [editingRecipient, setEditingRecipient] = useState(false);
  const [method, setMethod] = useState("cash");
  const [sheet, setSheet] = useState(null); // "payment" | "coupons" | "share"
  const [busyAddon, setBusyAddon] = useState(null);
  const [placing, setPlacing] = useState(false);
  const placingRef = useRef(false);
  const [placed, setPlaced] = useState(null); // {id, address} once the order is in

  const player = useLatest(useAudioPlayer(orderSound));
  useEffect(() => {
    if (!placed) return;
    const audio = player.current;
    try {
      audio.seekTo(0);
      audio.play();
    } catch {
      // sound is optional
    }
  }, [placed, player]);

  const codAllowed = userProfile?.isCodAllowed !== false;
  const payMethod = !codAllowed && method === "cash" ? "razorpay" : method;

  const slots = useMemo(
    () => (schedule.on ? buildTimeSlots(restaurant, schedule.date) : []),
    [schedule.on, schedule.date, restaurant],
  );
  const slotTime = slots.some((s) => s.value === schedule.time) ? schedule.time : slots[0]?.value || "";

  const changeQuantity = async (item, quantity) => {
    const result = await updateQuantity(item.id, quantity);
    if (result?.ok === false) toast.error(result.error);
  };

  // Extras hang on the first dish; the carousel shows that line's quantities.
  const target = cart[0];
  const addons = vegMode ? allAddons.filter((a) => a.foodType !== "Non-Veg") : allAddons;
  const addonQuantity = (id) => Number(target?.addons?.find((a) => String(a.addonId) === id)?.quantity) || 0;
  const changeAddon = async (addon, delta) => {
    if (!isAuthenticated) {
      askLogin();
      return;
    }
    const id = String(addon.id || addon._id);
    const quantity = addonQuantity(id) + delta;
    if (quantity > MAX_ADDON_QUANTITY) {
      toast.error(`You can add at most ${MAX_ADDON_QUANTITY} ${addon.name}`);
      return;
    }
    const rest = target.addons.map((a) => ({ addonId: String(a.addonId), quantity: Number(a.quantity) || 1 }));
    const index = rest.findIndex((a) => a.addonId === id);
    if (index < 0) rest.push({ addonId: id, quantity });
    else if (quantity <= 0) rest.splice(index, 1);
    else rest[index].quantity = quantity;
    setBusyAddon(id);
    const result = await setLineAddons(target.id, rest);
    setBusyAddon(null);
    if (!result.ok) toast.error(result.error);
    else if (quantity <= 0) toast.success(`${addon.name} removed`);
  };

  const askLogin = () => {
    toast.error("Please login to place an order");
    router.push({ pathname: "/login", params: { from: "/food/cart" } });
  };
  const openMap = () => router.push("/address-selector");
  const handleBack = () => {
    const slug = restaurant?.slug || restaurantId;
    if (slug) router.dismissTo(`/food/restaurants/${slug}`);
    else goBack();
  };

  // ---- share ----
  const share = {
    title: `My Cart at ${restaurantName}`,
    url: `${WEB_ORIGIN}/cart`,
    text: `Check out what I'm ordering from ${restaurantName}! ${WEB_ORIGIN}/cart`,
  };
  const shareTo = (app) => {
    const text = encodeURIComponent(share.text);
    const links = {
      whatsapp: `https://wa.me/?text=${text}`,
      telegram: `https://t.me/share/url?url=${encodeURIComponent(share.url)}&text=${text}`,
      email: `mailto:?subject=${encodeURIComponent(share.title)}&body=${text}`,
    };
    setSheet(null);
    Linking.openURL(links[app]).catch(() => toast.error("Could not open this app"));
  };
  const shareSystem = async () => {
    setSheet(null);
    await Share.share({ title: share.title, message: share.text }).catch(() => {});
  };
  const copyLink = async () => {
    setSheet(null);
    await Clipboard.setStringAsync(share.url);
    toast.success("Link copied to clipboard!");
  };

  // ---- order ----
  const finish = (order) => {
    setPlaced({ id: order?._id || order?.orderId || order?.id, address });
    if (order) upsertOrder(order);
    clearCart();
    draft.update({ note: "", noteOpen: false });
  };

  const submitOrder = async () => {
    const finalId = restaurant?.restaurantId || restaurant?._id;
    if (!finalId) throw new Error("Restaurant information is missing. Please refresh the page and try again.");
    if (payMethod === "wallet" && wallet < totals.total) {
      throw new Error(`Insufficient wallet balance. Required: ${RUPEE}${totals.total.toFixed(0)}, Available: ${RUPEE}${wallet.toFixed(0)}`);
    }
    const price = pricing || (await checkout.request(checkout.couponCode || undefined, checkout.speedCode));
    if (!price) throw new Error("Could not calculate your bill. Please try again.");
    const orderAddress = toOrderAddress(address, { recipientName: draft.recipientName, recipientPhone: draft.recipientPhone });
    const code = coupon?.code || checkout.couponCode || undefined;
    const res = await createOrder({
      orderType: "food",
      useCart: true,
      items: [],
      address: orderAddress,
      customerName: draft.recipientName,
      customerPhone: orderAddress.phone,
      restaurantId: finalId,
      restaurantName: restaurant.name || undefined,
      pricing: { ...price, couponCode: price.couponCode || code || null },
      couponCode: code,
      deliveryFleet: checkout.speedCode || undefined,
      note: draft.note,
      sendCutlery: cutlery,
      paymentMethod: payMethod,
      zoneId: zoneId || undefined,
      scheduledAt: schedule.on ? new Date(`${schedule.date}T${slotTime}:00`).toISOString() : undefined,
    });
    const { order, razorpay } = res?.data || {};

    if (payMethod !== "razorpay") {
      toast.success(payMethod === "cash" ? "Order placed with Cash on Delivery" : "Order placed with Wallet payment");
      finish(order);
      if (payMethod === "wallet") checkout.refreshWallet();
      return;
    }
    if (!razorpay?.orderId || !razorpay?.key) {
      throw new Error(razorpay ? "Razorpay payment gateway is not configured. Please contact support." : "Failed to initialize payment");
    }
    const result = await payForOrder({
      order,
      razorpay,
      restaurantId,
      userId: userProfile?.id || userProfile?._id,
      prefill: { name: draft.recipientName, email: userProfile?.email, phone: orderAddress.phone },
    });
    if (result.status === "paid") {
      finish(order);
      return;
    }
    // The unpaid order stays open; its page offers "Retry payment".
    (result.status === "failed" ? toast.error : toast.info)(result.message);
    upsertOrder(order);
    clearCart();
    router.replace({ pathname: "/food/orders/[orderId]", params: { orderId: String(order._id || order.orderId), awaitPayment: "true" } });
  };

  const handleSubmit = async () => {
    if (placingRef.current) return;
    if (!isAuthenticated) {
      askLogin();
      return;
    }
    if (!hasAddress) {
      toast.error("Please choose a delivery location to continue");
      openMap();
      return;
    }
    if (schedule.on) {
      if (!schedule.date || !slotTime) {
        toast.error("Please select both date and time to schedule your order");
        return;
      }
      if (new Date(`${schedule.date}T${slotTime}:00`) < new Date()) {
        toast.error("Scheduled time must be in the future");
        return;
      }
    }
    placingRef.current = true;
    setPlacing(true);
    try {
      await submitOrder();
    } catch (err) {
      Alert.alert("Order not placed", err?.message || "Failed to create order. Please try again.");
    } finally {
      placingRef.current = false;
      setPlacing(false);
    }
  };

  const success = (
    <OrderSuccess
      visible={Boolean(placed)}
      addressCity={placed?.address?.city || "Your Location"}
      addressText={formatFullAddress(placed?.address) || "Delivery Address"}
      onTrack={() => {
        const id = String(placed.id);
        setPlaced(null);
        router.replace({ pathname: "/food/orders/[orderId]", params: { orderId: id, confirmed: "true" } });
      }}
    />
  );

  if (cart.length === 0) {
    if (placed) return <Screen background="#fff">{success}</Screen>;
    if (!ready || placing) {
      return (
        <Screen background="#f6f6f6" style={{ justifyContent: "center" }}>
          <ActivityIndicator color={C.orange} />
        </Screen>
      );
    }
    return <EmptyCart onBack={goBack} />;
  }

  const eta = getMaxDeliveryTime(cart, restaurant);
  return (
    <Screen background="#f6f6f6">
      <View style={styles.header}>
        <Pressable accessibilityLabel="Back" onPress={handleBack} style={styles.round} hitSlop={8}>
          <ArrowLeft size={16} color={C.g800} />
        </Pressable>
        <View style={cs.flex}>
          <Text style={styles.eyebrow}>Secure checkout</Text>
          <Text numberOfLines={1} style={[cs.t14, { fontWeight: "800", color: C.ink }]}>{restaurantName}</Text>
          <Text numberOfLines={1} style={[cs.t11, { color: C.g500, fontWeight: "500", marginTop: 2 }]}>
            {`${eta} delivery • ${formatFullAddress(address) || address?.city || "Select address"}`}
          </Text>
        </View>
        <Pressable accessibilityLabel="Share cart" onPress={() => setSheet("share")} style={styles.round} hitSlop={8}>
          <Share2 size={16} color={C.g700} />
        </Pressable>
      </View>

      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
          {totals.otherPlatformSavings > 0 ? (
            <View style={styles.banner}>
              <Sparkles size={14} color={C.orange} />
              <Text style={[cs.t12, { fontWeight: "800", color: "#c2410c" }]}>
                {`You're saving ${RUPEE}${Math.round(totals.otherPlatformSavings)} compared to other platforms!`}
              </Text>
            </View>
          ) : null}
          <View style={styles.content}>
            <CartItems cart={cart} onChange={changeQuantity} onAddItems={handleBack} />
            <DeliveryTimeSection
              eta={checkout.speed ? `${checkout.speed.etaMinutesMin}-${checkout.speed.etaMinutesMax} min` : eta}
              speedOptions={checkout.speedOptions}
              loadingSpeeds={checkout.loadingSpeeds}
              speedCode={checkout.speedCode}
              onSelectSpeed={checkout.setSpeedCode}
              schedule={{ ...schedule, time: slotTime }}
              slots={slots}
              onChangeSchedule={(next) =>
                setSchedule((prev) => {
                  if (next.on === false) return NO_SCHEDULE;
                  if (next.on) return { on: true, date: localDateString(new Date()), time: "" };
                  return { ...prev, ...next };
                })
              }
            />
            <NoteSection
              note={draft.note}
              onChangeNote={(note) => draft.update({ note })}
              open={draft.noteOpen}
              onToggle={() => draft.update({ noteOpen: !draft.noteOpen })}
              cutlery={cutlery}
              onToggleCutlery={() => setCutlery((v) => !v)}
            />
            <AddonsSection addons={addons} quantityOf={addonQuantity} busyId={busyAddon} onChange={changeAddon} />
            <CouponSection
              coupon={coupon}
              discount={totals.discount}
              deliverySavedLabel={totals.deliveryFee === 0 ? `You saved ${RUPEE}${totals.deliverySaved.toFixed(2)} on delivery` : null}
              coupons={checkout.coupons}
              loading={checkout.loadingCoupons}
              subtotal={totals.subtotal}
              orderCount={checkout.orderCount}
              onRemove={checkout.removeCoupon}
              onOpen={() => setSheet("coupons")}
              onApply={checkout.applyCoupon}
            />
            <AddressSection
              delivery={delivery}
              recipient={draft}
              name={draft.recipientName}
              phone={draft.recipientPhone}
              onChangeRecipient={draft.update}
              open={addressOpen}
              onToggle={() => {
                setAddressOpen((v) => !v);
                setEditingRecipient(false);
              }}
              editing={editingRecipient}
              onToggleEditing={() => setEditingRecipient((v) => !v)}
              onOpenMap={openMap}
            />
            <BillSummary totals={totals} speedLabel={checkout.speed?.label} open={billOpen} onToggle={() => setBillOpen((v) => !v)} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <PaymentBar
        method={payMethod}
        wallet={wallet}
        totals={totals}
        busy={placing}
        disabled={placing || checkout.updating || (payMethod === "wallet" && wallet < totals.total)}
        label={hasAddress ? "Proceed to Checkout" : "Select Address"}
        onChangeMethod={() => setSheet("payment")}
        onSubmit={handleSubmit}
      />

      <PaymentSheet
        visible={sheet === "payment"}
        onClose={() => setSheet(null)}
        selected={payMethod}
        onSelect={setMethod}
        walletBalance={wallet}
        total={totals.total}
        isCodHidden={!codAllowed}
      />
      <CouponSheet
        visible={sheet === "coupons"}
        onClose={() => setSheet(null)}
        coupons={checkout.coupons}
        subtotal={totals.subtotal}
        orderCount={checkout.orderCount}
        appliedCode={checkout.couponCode}
        applyingCode={checkout.applyingCode}
        onApply={checkout.applyCoupon}
      />
      <ShareDialog visible={sheet === "share"} onClose={() => setSheet(null)} onSystemShare={shareSystem} onTarget={shareTo} onCopy={copyLink} />
      {success}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderColor: "rgba(0,0,0,0.05)",
    boxShadow: "0px 1px 3px rgba(0,0,0,0.1)",
    zIndex: 1,
  },
  round: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.g100, alignItems: "center", justifyContent: "center" },
  eyebrow: { fontSize: 11, lineHeight: 14, fontWeight: "900", letterSpacing: 2, color: C.orange, textTransform: "uppercase" },
  banner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff7ed", paddingHorizontal: 12, paddingVertical: 8 },
  content: { paddingHorizontal: 12, paddingVertical: 10, gap: 10 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  emptyIcon: { width: 112, height: 112, borderRadius: 32, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", marginBottom: 20, boxShadow: "0px 12px 36px rgba(15,23,42,0.08)" },
  emptyTitle: { fontSize: 24, lineHeight: 32, fontWeight: "900", color: C.ink },
  emptyText: { fontSize: 14, lineHeight: 24, fontWeight: "500", color: C.g500, textAlign: "center", marginTop: 8 },
  browse: { marginTop: 28, height: 48, alignSelf: "stretch", borderRadius: 16, backgroundColor: C.orange, alignItems: "center", justifyContent: "center", boxShadow: "0px 10px 15px -3px rgba(255,105,0,0.25)" },
});
