// Grocery cart (web quickCommerce/user/pages/CartPage.jsx). The server prices the cart.
import { Image } from "expo-image";
import { router } from "expo-router";
import { ArrowLeft, Banknote, Check, ChevronRight, CreditCard, MapPin, Minus, Plus, ShoppingBag, Timer, Trash2, Wallet } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CouponSection, CouponSheet, savingsOf, useCoupons } from "../../components/quick/Coupons";
import { AppImage, Dialog, Screen, Text, toast } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useProfile } from "../../context/ProfileContext";
import { lineKeyOf, useQuick } from "../../context/QuickContext";
import { shadow, tw } from "../../theme/tokens";
import { labelText, useDelivery, useWalletBalance } from "./delivery";
import { BRAND, goBack } from "./lib";

const EMPTY_BOX = require("../../../assets/images/quick/empty-box.webp");
const plural = (n) => `${n} item${n === 1 ? "" : "s"}`;
const ROSE = "#ff2056";

export function usePaymentMethods(total, codAllowed) {
  const { isAuthenticated } = useAuth();
  const balance = useWalletBalance();
  const [chosen, setChosen] = useState("cash");
  const methods = [
    { id: "online", label: "Pay Online", Icon: CreditCard, sub: "UPI / Cards / NetBanking" },
    isAuthenticated && { id: "wallet", label: "Wallet", Icon: Wallet, sub: `Balance: ₹${balance.toLocaleString("en-IN")}`, disabled: balance < total },
    codAllowed && { id: "cash", label: "Cash on Delivery", Icon: Banknote, sub: "Pay after delivery" },
  ].filter(Boolean);
  return { methods, balance, selected: methods.find((m) => m.id === chosen) || methods[0], select: setChosen };
}

export function PaymentOption({ method, selected, onPress, dot }) {
  const { Icon, label, sub, disabled } = method;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.pay, { borderRadius: dot ? 14 : 24 }, selected && { borderColor: BRAND, backgroundColor: "#FFF3EB" }, disabled && { borderColor: tw.slate100, backgroundColor: tw.slate50, opacity: 0.6 }]}
    >
      <View style={[styles.payIcon, selected && { backgroundColor: "#FFE8DB" }]}><Icon size={18} color={selected ? BRAND : tw.slate600} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: selected ? BRAND : tw.slate800 }}>{label}</Text>
        <Text style={{ fontSize: 12, lineHeight: 16, color: tw.slate500 }}>{sub}</Text>
      </View>
      <View style={[styles.radio, selected && { borderColor: BRAND, backgroundColor: dot ? "#ffffff" : BRAND }]}>
        {selected ? dot ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: BRAND }} /> : <Check size={12} color="#ffffff" /> : null}
      </View>
    </Pressable>
  );
}

function CartLine({ line }) {
  const { setQty } = useQuick();
  const stock = Number(line.stock ?? Infinity);
  const variant = line.selectedVariant?.name || line.variantName;
  return (
    <View style={[styles.card, { flexDirection: "row", gap: 16, padding: 16 }]}>
      <View style={styles.lineImage}><AppImage src={line.mainImage || line.image} width={96} contentFit="contain" placeholderType="none" style={{ width: "100%", height: "100%", backgroundColor: "transparent" }} /></View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text heading numberOfLines={2} style={{ fontSize: 16, lineHeight: 24, fontWeight: "600", color: tw.slate900 }}>{line.name}</Text>
            <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, fontWeight: variant ? "600" : "500", color: variant ? "#00786f" : tw.slate500 }}>{variant || line.weight || line.unit || "1 unit"}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${line.name}`}
            onPress={() => {
              setQty(line, 0);
              toast.info(`${line.name} removed from cart`);
            }}
            style={styles.trash}
          >
            <Trash2 size={16} color={tw.slate500} />
          </Pressable>
        </View>
        <View style={{ marginTop: 16, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
          <View>
            <Text style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", color: tw.slate900 }}>₹{Number(line.price || 0) * line.quantity}</Text>
            {line.quantity > 1 ? <Text style={{ fontSize: 12, lineHeight: 16, color: tw.slate400 }}>₹{line.price} each</Text> : null}
          </View>
          <View style={styles.stepper}>
            <Pressable accessibilityRole="button" accessibilityLabel="Remove one" onPress={() => setQty(line, line.quantity - 1)} style={styles.step}><Minus size={14} strokeWidth={3} color={tw.slate700} /></Pressable>
            <Text style={{ minWidth: 18, textAlign: "center", fontSize: 14, fontWeight: "700", color: tw.slate900 }}>{line.quantity}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Add one" disabled={line.quantity >= stock} onPress={() => setQty(line, line.quantity + 1)} style={[styles.step, line.quantity >= stock && { opacity: 0.4 }]}><Plus size={14} strokeWidth={3} color={tw.slate700} /></Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

function AddressCard({ delivery }) {
  const { setDefaultAddress } = useProfile();
  const { saved, addresses, text, label } = delivery;
  const active = saved ? labelText(label) : null;
  const choose = (address) => {
    setDefaultAddress(address.id);
    toast.success(`Delivery location set to ${labelText(address.label)}`);
  };
  return (
    <View style={[styles.card, { padding: 20, marginBottom: 16 }]}>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <View style={{ padding: 10, borderRadius: 14, backgroundColor: "#FFF3EB", marginRight: 16 }}><MapPin size={20} color={BRAND} /></View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <Text heading style={{ fontSize: 14, lineHeight: 18, fontWeight: "800", color: tw.slate900 }}>Delivery at Location</Text>
            <View style={styles.tag}><Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 0.25, color: BRAND }}>{(active || "Current location").toUpperCase()}</Text></View>
          </View>
          <Text numberOfLines={2} style={{ marginTop: 4, paddingRight: 8, fontSize: 12, lineHeight: 16, color: tw.slate500 }}>{text || "Add delivery address"}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Change delivery address" onPress={() => router.push("/address-selector?from=/quick/cart")} style={styles.arrow}>
          <ChevronRight size={16} strokeWidth={2.5} color={BRAND} />
        </Pressable>
      </View>
      {addresses.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
          {["Home", "Work", "Other"].map((name) => {
            const match = addresses.find((a) => labelText(a.label) === name);
            const on = active === name;
            return (
              <Pressable key={name} accessibilityRole="button" disabled={!match} onPress={() => choose(match)} style={[styles.pill, on ? { backgroundColor: BRAND } : !match && { opacity: 0.5, backgroundColor: tw.slate50 }]}>
                <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: on ? "#ffffff" : match ? tw.slate700 : tw.gray400 }}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {active ? (
        <View style={styles.savedBox}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text heading style={{ fontSize: 14, lineHeight: 20, fontWeight: "800", color: tw.slate900 }}>{active}</Text>
            <View style={{ borderRadius: 4, backgroundColor: BRAND, paddingHorizontal: 8, paddingVertical: 2 }}><Text style={{ fontSize: 9, lineHeight: 13, fontWeight: "800", color: "#ffffff" }}>SELECTED</Text></View>
          </View>
          <Text numberOfLines={2} style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: tw.slate500 }}>{text}</Text>
        </View>
      ) : null}
    </View>
  );
}

const Kicker = ({ children }) => <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 2.1, color: tw.slate400 }}>{children}</Text>;
const Title = ({ children }) => <Text heading style={{ marginTop: 4, fontSize: 18, lineHeight: 28, fontWeight: "700", color: tw.slate900 }}>{children}</Text>;

function EmptyCart() {
  return (
    <View style={{ padding: 16, paddingTop: 24 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 20 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={goBack} style={[styles.back, { width: 40, height: 40 }]}><ArrowLeft size={18} color={tw.slate700} /></Pressable>
        <View>
          <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "700", color: tw.slate900 }}>Your Cart</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: tw.slate500 }}>Add items to get started</Text>
        </View>
      </View>
      <View style={[styles.card, { borderRadius: 28, alignItems: "center", paddingHorizontal: 24, paddingVertical: 40 }]}>
        <Image source={EMPTY_BOX} style={{ width: 160, height: 160, margin: 8, marginBottom: 32 }} contentFit="contain" />
        <Text heading style={{ fontSize: 24, lineHeight: 32, fontWeight: "700", color: tw.slate900 }}>Your cart is empty</Text>
        <Text style={{ marginTop: 12, textAlign: "center", fontSize: 14, lineHeight: 24, color: tw.slate500 }}>Pick a few essentials and they&apos;ll show up here.</Text>
        <Pressable accessibilityRole="button" onPress={() => router.replace("/quick/categories")} style={[styles.primary, { marginTop: 28, alignSelf: "stretch" }]}><Text style={{ fontSize: 14, fontWeight: "700", color: "#ffffff" }}>Start Shopping</Text></Pressable>
      </View>
    </View>
  );
}

export default function QuickCartScreen() {
  const insets = useSafeAreaInsets();
  const { items, bill, count, subtotal, loading, clear } = useQuick();
  const delivery = useDelivery();
  const coupons = useCoupons();
  const [asking, setAsking] = useState(false);
  const total = Number(bill.total) || subtotal;
  const discount = Number(bill.discount) || 0;
  const { methods, selected, select } = usePaymentMethods(total, delivery.codAllowed);

  if (!items.length) {
    return (
      <Screen background="#f7f7f7">
        {loading ? (
          <View style={[styles.card, { margin: 16, marginTop: 24, borderRadius: 28, alignItems: "center", paddingVertical: 64 }]}>
            <ActivityIndicator size="large" color={BRAND} />
            <Text heading style={{ marginTop: 20, fontSize: 20, lineHeight: 28, fontWeight: "700", color: tw.slate900 }}>Loading your cart</Text>
            <Text style={{ marginTop: 8, fontSize: 14, color: tw.slate500 }}>Pulling in your saved items...</Text>
          </View>
        ) : <EmptyCart />}
      </Screen>
    );
  }

  const checkout = () => router.push({ pathname: "/quick/checkout", params: { pay: selected?.id } });
  const clearAll = async () => {
    setAsking(false);
    if ((await clear()).ok) toast.info("Cart cleared");
  };
  const rows = [
    ["Items total", subtotal],
    ["Delivery fee", bill.deliveryFee],
    Number(bill.packagingFee) > 0 && ["Packing fee", bill.packagingFee],
    ["Platform fee", bill.platformFee],
    ["GST", bill.gst || bill.tax],
  ].filter(Boolean);
  const capped = coupons.applied && savingsOf(coupons.applied, subtotal).capped;

  return (
    <Screen background="#f5f5f5">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={6} onPress={goBack} style={styles.back}><ArrowLeft size={16} color={tw.slate700} /></Pressable>
          <View style={{ flex: 1 }}>
            <Text heading style={{ fontSize: 16, lineHeight: 20, fontWeight: "800", color: tw.slate900 }}>Your Cart</Text>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", color: tw.slate500 }}>{plural(count)}</Text>
          </View>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setAsking(true)}><Text style={{ fontSize: 12, fontWeight: "700", color: ROSE }}>Clear all</Text></Pressable>
        </View>

        <View style={styles.delivery}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 1, color: BRAND }}>DELIVERY IN 10 MINUTES</Text>
            <Text heading style={{ marginTop: 2, fontSize: 14, lineHeight: 20, fontWeight: "700", color: tw.slate900 }}>Shipment from your nearby store</Text>
            <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 16, color: tw.slate600 }}>Fast doorstep delivery with live seller-side processing.</Text>
          </View>
          <View style={styles.timer}><Timer size={20} color={BRAND} /></View>
        </View>

        <AddressCard delivery={delivery} />
        <View style={{ gap: 12, marginBottom: 16 }}>{items.map((line) => <CartLine key={lineKeyOf(line)} line={line} />)}</View>
        <CouponSection coupons={coupons} discount={discount} />

        <View style={[styles.card, styles.block]}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View><Kicker>BILL DETAILS</Kicker><Title>Price breakdown</Title></View>
            <View style={[styles.tag, { paddingHorizontal: 12, paddingVertical: 4 }]}><Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: BRAND }}>{plural(count)}</Text></View>
          </View>
          <View style={{ marginTop: 20, gap: 12 }}>
            {rows.map(([label, value]) => (
              <View key={label} style={styles.between}>
                <Text style={{ fontSize: 14, lineHeight: 20, color: tw.slate600 }}>{label}</Text>
                <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: tw.slate900 }}>₹{Number(value) || 0}</Text>
              </View>
            ))}
            {coupons.code && discount > 0 ? (
              <View style={{ borderRadius: 14, backgroundColor: "#FFF3EB", paddingHorizontal: 12, paddingVertical: 8 }}>
                <View style={styles.between}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: BRAND }}>Coupon ({coupons.code})</Text>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: BRAND }}>-₹{discount}</Text>
                </View>
                <Text style={{ marginTop: 4, fontSize: 10, lineHeight: 15, fontWeight: "600", color: "#9A3412" }}>
                  {capped
                    ? `${coupons.applied.discountValue}% exceeded max ₹${coupons.applied.maxDiscount}, so max discount applied. GST on items after discount.`
                    : "GST is calculated on items after coupon discount."}
                </Text>
              </View>
            ) : null}
            <View style={[styles.between, styles.total]}>
              <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.slate900 }}>To pay</Text>
              <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.slate900 }}>₹{total}</Text>
            </View>
          </View>
        </View>

        <View style={[styles.card, styles.block]}>
          <Kicker>PAYMENT</Kicker>
          <Title>Choose how you want to pay</Title>
          <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 24, color: tw.slate500 }}>We&apos;ll carry this choice into checkout so you don&apos;t have to pick it again.</Text>
          <View style={{ marginTop: 16, gap: 8 }}>{methods.map((m) => <PaymentOption key={m.id} method={m} selected={m === selected} onPress={() => select(m.id)} />)}</View>
        </View>

        <Pressable accessibilityRole="button" onPress={checkout} style={[styles.card, styles.block, { flexDirection: "row", gap: 16 }]}>
          <View style={{ flex: 1 }}>
            <Kicker>CHECKOUT</Kicker>
            <Title>Address, payment and seller confirmation</Title>
            <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 24, color: tw.slate500 }}>Review delivery details on the next screen and place the order to push it into the matched seller dashboard.</Text>
          </View>
          <View style={styles.goArrow}><ChevronRight size={18} color={BRAND} /></View>
        </Pressable>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: 16 + insets.bottom }]}>
        <View>
          <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", letterSpacing: 0.3, color: tw.slate400 }}>TO PAY</Text>
          <Text style={{ fontSize: 24, lineHeight: 32, fontWeight: "700", color: tw.slate900 }}>₹{total}</Text>
          <Text style={{ fontSize: 12, lineHeight: 16, color: tw.slate500 }}>{selected?.label || "Includes delivery charges"}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={checkout} style={styles.primary}>
          <ShoppingBag size={18} color="#ffffff" />
          <Text style={{ fontSize: 14, fontWeight: "500", color: "#ffffff" }}>Proceed to Checkout</Text>
        </Pressable>
      </View>

      <CouponSheet coupons={coupons} />
      <Dialog visible={asking} onClose={() => setAsking(false)} style={{ maxWidth: 384, borderRadius: 24, borderWidth: 0, padding: 20, backgroundColor: "#ffffff" }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, alignSelf: "center", alignItems: "center", justifyContent: "center", backgroundColor: "#fff1f2", marginBottom: 12 }}><Trash2 size={20} color={ROSE} /></View>
        <Text heading style={{ textAlign: "center", fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.slate900 }}>Clear your cart?</Text>
        <Text style={{ marginTop: 4, textAlign: "center", fontSize: 12, lineHeight: 16, color: tw.slate500 }}>All {plural(count)} will be removed. This can&apos;t be undone.</Text>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 20 }}>
          <Pressable accessibilityRole="button" onPress={() => setAsking(false)} style={[styles.dialogButton, { borderWidth: 1, borderColor: tw.slate200 }]}><Text style={{ fontSize: 12, fontWeight: "700", color: tw.slate700 }}>Cancel</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={clearAll} style={[styles.dialogButton, { backgroundColor: ROSE }]}><Text style={{ fontSize: 12, fontWeight: "700", color: "#ffffff" }}>Clear all</Text></Pressable>
        </View>
      </Dialog>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, backgroundColor: "#ffffff", ...shadow.sm },
  block: { marginTop: 16, padding: 20 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { width: 36, height: 36, borderRadius: 20, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", ...shadow.sm },
  delivery: { flexDirection: "row", gap: 12, marginBottom: 14, borderRadius: 24, backgroundColor: "#FFF3EB", padding: 14 },
  timer: { width: 44, height: 44, borderRadius: 24, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", ...shadow.sm },
  tag: { borderRadius: 999, backgroundColor: "#FFF3EB", paddingHorizontal: 8, paddingVertical: 2 },
  arrow: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#FFF3EB", alignItems: "center", justifyContent: "center" },
  pill: { borderRadius: 999, backgroundColor: tw.slate100, paddingHorizontal: 16, paddingVertical: 6 },
  savedBox: { marginTop: 16, borderRadius: 24, borderWidth: 2, borderColor: BRAND, backgroundColor: "rgba(255,243,235,0.1)", padding: 16 },
  lineImage: { width: 96, height: 96, borderRadius: 24, overflow: "hidden", backgroundColor: tw.slate50, padding: 8 },
  trash: { width: 36, height: 36, borderRadius: 18, backgroundColor: tw.slate100, alignItems: "center", justifyContent: "center" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 999, backgroundColor: tw.slate100, paddingHorizontal: 8, paddingVertical: 4 },
  step: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", ...shadow.sm },
  total: { borderTopWidth: 1, borderStyle: "dashed", borderColor: tw.slate200, paddingTop: 12 },
  pay: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 2, borderColor: tw.slate200, backgroundColor: "#ffffff", padding: 12 },
  payIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: tw.slate100, alignItems: "center", justifyContent: "center" },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: tw.slate300, alignItems: "center", justifyContent: "center" },
  goArrow: { marginTop: 4, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,106,0,0.1)", alignItems: "center", justifyContent: "center" },
  bar: { gap: 12, borderTopWidth: 1, borderTopColor: tw.slate200, backgroundColor: "#ffffff", paddingHorizontal: 16, paddingTop: 16, boxShadow: "0px -8px 24px rgba(15,23,42,0.08)" },
  primary: { height: 48, borderRadius: 24, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", backgroundColor: BRAND },
  dialogButton: { flex: 1, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
