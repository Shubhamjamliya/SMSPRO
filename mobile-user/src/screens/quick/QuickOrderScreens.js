// Grocery orders, order page and transactions (web OrdersPage, OrderDetailPage, OrderTransactionsPage).
import { router } from "expo-router";
import { ArrowDownLeft, ArrowUpRight, CheckCircle, ChevronLeft, ChevronRight, Package, ReceiptIndianRupee } from "lucide-react-native";
import { memo, useEffect } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from "react-native";
import quick from "../../api/quick";
import { useLoad } from "../../components/kit";
import { DeliveryCode, ReturnSection } from "../../components/quick/OrderExtras";
import { NAV_CLEARANCE } from "../../components/shell/floating";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { AppImage, Screen, Text } from "../../components/ui";
import { subscribeToOrder } from "../../lib/socket";
import { clockTime as time } from "../../lib/time";
import { tw } from "../../theme/tokens";
import OrderTrackingScreen from "../orders/OrderTrackingScreen";
import { BRAND, goBack } from "./lib";

const keyOf = (o) => String(o?.orderId || o?.orderNumber || o?.id || o?._id || "").trim();
const isQuick = (o) => {
  const type = o.orderType || o.module || "quick";
  return type === "quick" || /^QC/.test(keyOf(o)) || (!/^(FOD|ORD)/.test(keyOf(o)) && type !== "food");
};

// Web shared/utils/orderStatus.js getLegacyStatusFromOrder.
function bucketOf(o) {
  const has = (word) => [o.orderStatus, o.status, o.workflowStatus, o.deliveryState?.status].some((s) => String(s || "").toLowerCase().includes(word));
  if (o.deliveredAt || o.deliveryState?.deliveredAt || [o.orderStatus, o.status, o.deliveryState?.status].some((s) => String(s || "").toLowerCase() === "delivered")) return "Delivered";
  if (has("cancel")) return "Cancelled";
  if (Number(o.workflowVersion) >= 2 && o.workflowStatus) {
    const step = String(o.workflowStatus).toUpperCase();
    if (step === "OUT_FOR_DELIVERY") return "Out for delivery";
    return ["SELLER_ACCEPTED", "DELIVERY_SEARCH", "DELIVERY_ASSIGNED", "PICKUP_READY"].includes(step) ? "Confirmed" : "Pending";
  }
  const rider = Number(o.deliveryRiderStep) || 0;
  if (rider >= 3 || o.outForDeliveryAt || o.pickupConfirmedAt) return "Out for delivery";
  if (rider >= 1 || o.assignedAt || o.pickupReadyAt || o.deliveryBoy) return "Confirmed";
  return { confirmed: "Confirmed", packed: "Packed", out_for_delivery: "Out for delivery" }[String(o.status || "").toLowerCase()] || "Pending";
}
const TONES = { Delivered: ["#d0fae5", "#ecfdf5", "#007a55", "#009966"], Cancelled: ["#ffe4e6", "#fff1f2", "#c70036", "#ff2056"] };
const OTHER_TONE = ["#dff2fe", "#f0f9ff", "#0069a8", "#00a6f4"];

const OrderCard = memo(function OrderCard({ order }) {
  const status = bucketOf(order);
  const [border, background, color, icon] = TONES[status] || OTHER_TONE;
  const placed = new Date(order.createdAt);
  const image = order.items?.[0]?.image;
  const names = order.items?.length ? order.items.map((i) => i.name).filter(Boolean).join(", ") : `${order.itemCount || 0} item${order.itemCount === 1 ? "" : "s"}`;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/quick/orders/${encodeURIComponent(keyOf(order))}`)} style={styles.order}>
      <View style={{ flexDirection: "row", gap: 12, marginBottom: 14 }}>
        <View style={styles.thumb}>{image ? <AppImage src={image} width={48} placeholderType="none" style={{ width: 48, height: 48 }} /> : <Package size={22} color={tw.slate400} />}</View>
        <View style={{ flex: 1 }}>
          <Text heading style={{ fontSize: 14, lineHeight: 19, fontWeight: "600", letterSpacing: -0.35, color: tw.slate900 }}>Order #{String(order.orderId || order.orderNumber || order.id || "").slice(-6)}</Text>
          <Text style={{ marginTop: 2, fontSize: 11, lineHeight: 14, fontWeight: "500", color: tw.slate500 }}>
            {placed.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}  <Text style={{ fontSize: 11, color: tw.slate400 }}>•</Text>  {time(placed)}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end", gap: 4 }}>
          <View style={[styles.status, { borderColor: border, backgroundColor: background }]}>
            <View style={styles.statusDot}><CheckCircle size={9} color={icon} /></View>
            <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "600", letterSpacing: 1.2, color }}>{status.toUpperCase()}</Text>
          </View>
          <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "500", color: tw.slate400 }}>Quick order placed</Text>
        </View>
      </View>
      <View style={styles.orderFoot}>
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 11, lineHeight: 16, fontWeight: "500", color: tw.slate500 }}>{names}</Text>
        <Text style={{ fontSize: 11, fontWeight: "500", color: tw.slate400 }}>Total</Text>
        <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: tw.slate900 }}>₹{order.pricing?.total ?? order.total ?? 0}</Text>
        <ChevronRight size={16} color={tw.slate300} />
      </View>
    </Pressable>
  );
});

function Header({ title }) {
  return (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={goBack} style={styles.back}><ChevronLeft size={22} color={tw.slate800} /></Pressable>
      <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "600", letterSpacing: -0.5, color: tw.slate900 }}>{title}</Text>
    </View>
  );
}
const loadOrders = async () => {
  const res = await quick.getOrders();
  return [res?.result, res?.results].find(Array.isArray) || [];
};

function OrdersScreen() {
  const { data, setData, loading } = useLoad(async () => (await loadOrders()).filter(isQuick));
  const ids = (data || []).map(keyOf).filter(Boolean).join("|");
  useEffect(() => {
    if (!ids) return undefined;
    return subscribeToOrder(ids.split("|"), {
      onStatus: (p) => {
        const id = String(p?.orderId || "").trim();
        if (!id || !(p.orderStatus || p.workflowStatus)) return;
        setData((list) =>
          (list || []).map((o) => (keyOf(o) === id ? { ...o, ...(p.orderStatus ? { orderStatus: p.orderStatus } : {}), ...(p.workflowStatus ? { workflowStatus: p.workflowStatus } : {}) } : o)),
        );
      },
    });
  }, [ids, setData]);

  if (loading && !data) {
    return (
      <Screen background={tw.slate50} style={{ alignItems: "center", justifyContent: "center" }}>
        <View style={styles.loading}><ActivityIndicator color="#009966" /><Text style={{ fontSize: 14, fontWeight: "500", color: tw.slate600 }}>Loading your orders...</Text></View>
      </Screen>
    );
  }
  return (
    <Screen background={tw.slate50}>
      <Header title="My Orders" />
      <FlatList
        data={data || []}
        keyExtractor={keyOf}
        refreshControl={<ScreenRefreshControl />}
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: NAV_CLEARANCE }}
        renderItem={({ item }) => <OrderCard order={item} />}
        ListEmptyComponent={
          <View style={{ alignItems: "center", paddingVertical: 80 }}>
            <Package size={56} color={tw.slate300} />
            <Text heading style={{ marginTop: 16, marginBottom: 4, fontSize: 16, lineHeight: 24, fontWeight: "600", color: tw.slate900 }}>No orders yet</Text>
            <Text style={{ maxWidth: 260, marginBottom: 24, textAlign: "center", fontSize: 14, lineHeight: 20, color: tw.slate500 }}>When you place an order, it will appear here so you can track it easily.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push("/quick/categories")} style={styles.start}><Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: "#ffffff" }}>Start Shopping</Text></Pressable>
          </View>
        }
      />
    </Screen>
  );
}
export const QuickOrdersScreen = withScreenRefresh(OrdersScreen);

const orderIdOf = (order) => order.orderId || order.mongoId || order._id;
export function QuickOrderDetailScreen() {
  return (
    <OrderTrackingScreen
      quick
      renderBeforeStatus={({ order, delivered, cancelled }) => (delivered || cancelled ? null : <DeliveryCode orderId={orderIdOf(order)} />)}
      renderExtras={({ order, delivered }) => (delivered ? <ReturnSection order={order} orderId={orderIdOf(order)} /> : null)}
    />
  );
}

function MoneyRow({ Icon, tone, title, lines, amount, color, first }) {
  return (
    <View style={[styles.moneyRow, !first && { borderTopWidth: 1, borderTopColor: tw.slate100 }]}>
      <View style={[styles.moneyIcon, { backgroundColor: tone }]}><Icon size={19} color={color === tw.slate900 ? tw.slate700 : color} /></View>
      <View style={{ flex: 1 }}>
        <Text heading style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: tw.slate800 }}>{title}</Text>
        {lines.filter(Boolean).map((line) => <Text key={line} style={{ fontSize: 11, lineHeight: 16, color: tw.slate500 }}>{line}</Text>)}
      </View>
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color }}>{amount}</Text>
    </View>
  );
}
const Note = ({ title, text }) => (
  <View style={{ alignItems: "center", paddingVertical: 44, paddingHorizontal: 24 }}>
    <Text style={{ fontSize: 14, fontWeight: "600", color: tw.slate500, marginBottom: 4 }}>{title}</Text>
    {text ? <Text style={{ textAlign: "center", fontSize: 11.5, lineHeight: 16, color: tw.slate400 }}>{text}</Text> : null}
  </View>
);
function TransactionsScreen() {
  const { data, loading } = useLoad(loadOrders);
  return (
    <Screen background={tw.slate50}>
      <Header title="Order Transactions" />
      <ScrollView refreshControl={<ScreenRefreshControl />} contentContainerStyle={{ padding: 16, paddingTop: 20, paddingBottom: NAV_CLEARANCE }}>
        <View style={styles.box}>
          <View style={styles.boxHead}>
            <View>
              <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "600", color: tw.slate800 }}>Transaction History</Text>
              <Text style={{ fontSize: 11, lineHeight: 16, color: tw.slate500 }}>Based on your recent orders</Text>
            </View>
            <ReceiptIndianRupee size={20} color={tw.slate400} />
          </View>
      {loading && !data ? <Note title="Loading transactions..." /> : !data?.length ? <Note title="No transactions yet" text="Place an order to see your payment history here." /> : (
        data.map((o, i) => {
          const refund = o.paymentStatus === "refunded";
          const fee = Math.max(0, Number(o.pricing?.platformFee) || 0);
          const amount = Number(o.totalAmount || o.payableAmount || Number(o.pricing?.total ?? o.total ?? 0) + fee);
          const at = o.createdAt ? new Date(o.createdAt) : null;
          return (
            <MoneyRow
              key={o._id || i}
              first={i === 0}
              Icon={refund ? ArrowUpRight : ArrowDownLeft}
              tone={refund ? "#fffbeb" : tw.slate100}
              color={refund ? "#e17100" : tw.slate900}
              title={refund ? "Refund" : "Order Payment"}
              lines={[`#${o.orderId || o._id?.slice(-8)} • ${o.paymentMethod || "Online"}`, at && `${at.toLocaleDateString("en-IN")}, ${time(at)}`]}
              amount={`${refund ? "+" : "-"}₹${amount}`}
            />
          );
        })
      )}
        </View>
      </ScrollView>
    </Screen>
  );
}
export const QuickTransactionsScreen = withScreenRefresh(TransactionsScreen);

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: "rgba(226,232,240,0.6)" },
  back: { width: 40, height: 40, marginLeft: -4, alignItems: "center", justifyContent: "center" },
  order: { borderRadius: 24, borderWidth: 1, borderColor: "rgba(241,245,249,0.8)", backgroundColor: "#ffffff", paddingHorizontal: 16, paddingVertical: 14, boxShadow: "0px 8px 24px rgba(15,23,42,0.06)" },
  thumb: { width: 48, height: 48, borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.slate50, alignItems: "center", justifyContent: "center" },
  status: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  statusDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.8)", alignItems: "center", justifyContent: "center" },
  orderFoot: { flexDirection: "row", alignItems: "center", gap: 6, borderTopWidth: 1, borderTopColor: tw.slate100, paddingTop: 12 },
  loading: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff", paddingHorizontal: 16, paddingVertical: 12 },
  start: { borderRadius: 999, backgroundColor: BRAND, paddingHorizontal: 28, paddingVertical: 10 },
  box: { borderRadius: 14, borderWidth: 1, borderColor: tw.slate200, backgroundColor: "#ffffff", overflow: "hidden" },
  boxHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: tw.slate100 },
  moneyRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  moneyIcon: { width: 40, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center" },
});
