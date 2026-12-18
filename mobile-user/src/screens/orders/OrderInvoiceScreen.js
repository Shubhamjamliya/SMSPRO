// Order invoice (web Food/pages/user/orders/OrderInvoice.jsx). The web prints "$" although every
// order is in rupees; the app shows ₹.
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Download, FileText, Printer } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { getOrderDetails } from "../../api";
import { useLoad } from "../../components/kit";
import { buildOrderInvoiceHtml, printHtml, sharePdf } from "../../components/orders/invoicePdf";
import { AppImage, Screen, Text, toast } from "../../components/ui";
import { useCompanyName } from "../../context/AppSettingsContext";
import { useAppBack } from "../../navigation/back";
import { withProtected } from "../../navigation/Protected";
import { shadow, tw } from "../../theme/tokens";

const ORANGE = "#FF6A00";
const num = (...values) => Number(values.find((v) => v !== undefined && v !== null)) || 0;
const money = (n) => `₹${n.toFixed(2)}`;

function invoiceOf(order, company) {
  const pricing = order.pricing || {};
  const address = order.address || order.deliveryAddress || {};
  const discount = num(order.couponDiscount, pricing.couponDiscount, order.discount, pricing.discount);
  const coupon = order.couponCode || pricing.couponCode || "";
  const method = order.paymentMethod?.type || (typeof order.paymentMethod === "string" ? order.paymentMethod : "") || order.payment?.method || "Card";
  const id = order.orderId || order.id || order._id;
  return {
    id,
    company,
    platform: order.orderType === "quick" || /^QC/i.test(id) ? "Quick Commerce Platform" : "Food Delivery Platform",
    status: String(order.orderStatus || order.status || "placed").replace(/_/g, " ").toUpperCase(),
    billTo: [address.street, address.additionalDetails, [address.city, [address.state, address.zipCode].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean),
    facts: [
      ["Invoice #", id],
      ["Date", new Date(order.createdAt).toLocaleString("en-US", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })],
      ["Payment", String(method).toUpperCase()],
    ],
    items: (order.items || []).map((item, i) => ({
      key: String(item.id || item.itemId || item._id || "") + i,
      name: item.name,
      variant: item.variantName,
      image: item.image,
      quantity: Number(item.quantity) || 1,
      price: money(num(item.price)),
      total: money(num(item.price) * (Number(item.quantity) || 1)),
    })),
    totals: [
      ["Subtotal:", money(num(order.subtotal, pricing.subtotal))],
      (discount > 0 || coupon) && [`Coupon${coupon ? ` (${coupon})` : ""}:`, `-${money(discount)}`, "#008236"],
      ["Delivery Fee:", money(num(order.deliveryFee, pricing.deliveryFee))],
      ["Tax:", money(num(order.tax, pricing.tax, pricing.gst))],
    ].filter(Boolean),
    total: money(num(order.total, pricing.total)),
  };
}

function OrderInvoiceScreen() {
  const { orderId } = useLocalSearchParams();
  const company = useCompanyName();
  const goBack = useAppBack();
  const [busy, setBusy] = useState(false);
  const { data: order, loading } = useLoad(async () => (await getOrderDetails(orderId))?.data?.order || null, [orderId]);
  if (!order) {
    return (
      <Screen background="#f5f5f5" style={{ alignItems: "center", paddingTop: 80 }}>
        {loading ? (
          <>
            <ActivityIndicator size="large" color={ORANGE} style={{ marginBottom: 16 }} />
            <Text style={{ fontSize: 16, color: tw.gray500 }}>Generating invoice...</Text>
          </>
        ) : (
          <>
            <Text heading style={{ fontSize: 18, fontWeight: "700", marginBottom: 16 }}>Order Not Found</Text>
            <Pressable accessibilityRole="button" onPress={() => router.dismissTo("/food/orders")} style={[styles.button, { backgroundColor: ORANGE }]}><Text style={styles.white}>Back to Orders</Text></Pressable>
          </>
        )}
      </Screen>
    );
  }
  const inv = invoiceOf(order, company);
  const run = (job) => async () => {
    if (busy) return;
    setBusy(true);
    await job(buildOrderInvoiceHtml(inv)).catch(() => toast.error("Could not create the invoice"));
    setBusy(false);
  };
  return (
    <Screen background="#ffffff">
      <LinearGradient colors={["rgba(254,252,232,0.3)", "#ffffff", "rgba(254,242,242,0.2)"]} style={StyleSheet.absoluteFill} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 16, paddingBottom: 40 }}>
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8} onPress={goBack} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}><ArrowLeft size={16} color={tw.gray900} /></Pressable>
            <View>
              <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", color: tw.gray900 }}>Invoice</Text>
              <Text style={{ fontSize: 14, lineHeight: 20, color: tw.gray500 }}>Order {inv.id}</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Print" disabled={busy} onPress={run(printHtml)} style={[styles.button, styles.outline]}><Printer size={12} color={tw.gray900} /></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Download PDF" disabled={busy} onPress={run((html) => sharePdf(html, `Invoice_${inv.id}.pdf`))} style={[styles.button, { backgroundColor: ORANGE }]}><Download size={12} color="#ffffff" /><Text style={styles.white}>PDF</Text></Pressable>
          </View>
        </View>

        <View style={styles.card}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <FileText size={24} color={ORANGE} />
            <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "700", color: ORANGE }}>INVOICE</Text>
          </View>
          <Text style={styles.muted}>{inv.company}</Text>
          <Text style={styles.muted}>{inv.platform}</Text>
          <View style={styles.badge}><Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: "#ffffff" }}>{inv.status}</Text></View>

          <Text heading style={styles.heading}>Bill To:</Text>
          {inv.billTo.map((line) => <Text key={line} style={styles.text}>{line}</Text>)}
          <Text heading style={styles.heading}>Invoice Details:</Text>
          {inv.facts.map(([label, value]) => <Text key={label} style={styles.text}><Text style={[styles.text, { fontWeight: "700" }]}>{label}:</Text> {value}</Text>)}

          <Text heading style={[styles.heading, { marginBottom: 12 }]}>Order Items:</Text>
          <View style={[styles.line, { paddingHorizontal: 8, paddingBottom: 8 }]}><Text style={[styles.text, { flex: 1, fontWeight: "700" }]}>Item</Text><Text style={[styles.text, { fontWeight: "700" }]}>Total</Text></View>
          {inv.items.map((item) => (
            <View key={item.key} style={styles.item}>
              <AppImage src={item.image} width={32} style={{ width: 32, height: 32, borderRadius: 4, overflow: "hidden" }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.text, { fontWeight: "500" }]}>{item.name}</Text>
                {item.variant ? <Text style={[styles.text, { color: tw.gray500 }]}>{item.variant}</Text> : null}
                <Text style={styles.muted}>Qty: {item.quantity} · {item.price}</Text>
              </View>
              <Text style={[styles.text, { fontWeight: "500" }]}>{item.total}</Text>
            </View>
          ))}
          <View style={{ marginTop: 16 }}>
            {inv.totals.map(([label, value, color = tw.gray900]) => <View key={label} style={[styles.line, { paddingVertical: 4 }]}><Text style={[styles.text, { color }]}>{label}</Text><Text style={[styles.text, { color }]}>{value}</Text></View>)}
            <View style={[styles.line, { marginTop: 8, borderTopWidth: 2, borderTopColor: ORANGE, paddingTop: 8 }]}><Text style={styles.total}>Total:</Text><Text style={styles.total}>{inv.total}</Text></View>
          </View>
          <View style={{ marginTop: 24, borderTopWidth: 1, borderTopColor: tw.gray200, paddingTop: 16, gap: 4 }}>
            <Text style={[styles.muted, { textAlign: "center" }]}>Thank you for your order!</Text>
            <Text style={[styles.muted, { textAlign: "center" }]}>For any queries, please contact our support team.</Text>
          </View>
        </View>

        <View style={{ gap: 8 }}>
          {order.status === "scheduled" ? null : <Pressable accessibilityRole="button" onPress={() => router.push(`/food/orders/${orderId}`)} style={[styles.button, styles.outline]}><Text style={styles.dark}>Track Order</Text></Pressable>}
          <Pressable accessibilityRole="button" onPress={() => router.dismissTo("/food/orders")} style={[styles.button, styles.outline]}><Text style={styles.dark}>Back to Orders</Text></Pressable>
        </View>
      </ScrollView>
    </Screen>
  );
}
export default withProtected(OrderInvoiceScreen);

const styles = StyleSheet.create({
  button: { height: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 8, paddingHorizontal: 16 },
  outline: { borderWidth: 1, borderColor: tw.gray200, backgroundColor: "#ffffff" },
  white: { fontSize: 12, fontWeight: "500", color: "#ffffff" },
  dark: { fontSize: 14, fontWeight: "500", color: tw.gray900 },
  card: { borderRadius: 14, borderWidth: 1, borderColor: tw.gray200, backgroundColor: tw.slate50, paddingHorizontal: 16, paddingVertical: 40, ...shadow.sm },
  badge: { alignSelf: "flex-start", marginTop: 12, borderRadius: 999, backgroundColor: ORANGE, paddingHorizontal: 12, paddingVertical: 6 },
  heading: { marginTop: 16, marginBottom: 8, fontSize: 14, lineHeight: 20, fontWeight: "700", color: tw.gray900 },
  text: { fontSize: 12, lineHeight: 16, color: tw.gray900 },
  muted: { fontSize: 12, lineHeight: 16, color: tw.gray500 },
  line: { flexDirection: "row", justifyContent: "space-between" },
  item: { flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1, borderBottomColor: tw.gray200, paddingHorizontal: 8, paddingVertical: 8 },
  total: { fontSize: 16, lineHeight: 24, color: tw.gray900 },
});
