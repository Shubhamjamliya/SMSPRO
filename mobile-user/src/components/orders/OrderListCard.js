// One order card from the web Orders.jsx list.
import { AlertCircle, Calendar, ChevronRight, Clock, MoreVertical, RotateCcw, Star } from "lucide-react-native";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { shadow, tw } from "../../theme/tokens";
import { AppImage, Text } from "../ui";
import DashedLine from "./DashedLine";
import { formatListDate, formatScheduledAt, money } from "./orderUtils";

const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1604908176997-125188eb3c52?auto=format&fit=crop&w=200&q=80";
const ERROR_IMAGE = "https://images.unsplash.com/photo-1555949258-eb67b1ef0ceb?auto=format&fit=crop&w=100&q=80";
const ORANGE = "#FF6A00";
const OFFLINE_METHODS = ["cash", "cod", "wallet"];
const METHOD_LABELS = { cash: "Cash on Delivery", cod: "Cash on Delivery", wallet: "Wallet", razorpay: "Online" };
const STATUS_LABELS = {
  preparing: "Preparing", outForDelivery: "Out for delivery", confirmed: "Order confirmed", scheduled: "Scheduled",
};
const PAY_BADGES = [
  [["paid", "completed", "captured"], "#dcfce7", "#008236"],
  [["failed", "cancelled"], "#ffe2e2", "#c10007"],
  [["pending", "cod_pending", "created", "pending_qr"], "#fef9c2", "#a65f00"],
  [["refunded"], "#dbeafe", "#1447e6"],
];

function payBadge(status) {
  const [, bg, fg] = PAY_BADGES.find(([names]) => names.includes(status)) || [null, tw.gray100, tw.gray700];
  const label = ["cod_pending", "created", "pending_qr"].includes(status)
    ? "Pending"
    : ["paid", "captured"].includes(status) ? "Paid" : status;
  return { bg, fg, label };
}

function Line({ label, value, color = tw.gray600, valueColor = tw.gray800 }) {
  return (
    <View style={styles.between}>
      <Text style={[styles.xs, { color }]}>{label}</Text>
      <Text style={[styles.xs, { color: valueColor, fontWeight: "500" }]}>{value}</Text>
    </View>
  );
}

function Item({ item }) {
  const quantity = item.quantity || 1;
  const price = Number(item.price) || 0;
  const veg = item.isVeg ? tw.green600 : tw.red600;
  return (
    <View style={styles.item}>
      {item.image ? <AppImage src={item.image} width={48} placeholderType="none" style={styles.itemImage} /> : null}
      <View style={[styles.vegBox, { borderColor: veg }]}><View style={[styles.vegDot, { backgroundColor: veg }]} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.itemName}>{quantity} x {item.name}</Text>
        {item.variantName ? <Text style={styles.sub}>{item.variantName}</Text> : null}
        {item.description ? <Text numberOfLines={1} style={styles.sub}>{item.description}</Text> : null}
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={[styles.itemName, { fontWeight: "600" }]}>₹{money(quantity * price)}</Text>
        {quantity > 1 ? <Text style={[styles.xs, { color: tw.gray500 }]}>₹{money(price)} each</Text> : null}
      </View>
    </View>
  );
}

function Rated({ letter, value, color }) {
  return (
    <View style={[styles.rated, { backgroundColor: color }]}>
      <Text style={styles.ratedText}>{letter} {value}</Text>
      <Star size={8} color="#ffffff" fill="#ffffff" />
    </View>
  );
}

function FooterLeft({ order, state, countdown, onOpenRating, onPay }) {
  if (state.restaurantCancelled) {
    return (
      <View style={{ flex: 1, gap: 4 }}>
        <View style={styles.row}>
          <View style={[styles.alert, { backgroundColor: tw.red100 }]}><AlertCircle size={16} color={tw.red500} /></View>
          <Text style={[styles.xsBold, { color: tw.red500 }]}>Restaurant Cancelled</Text>
        </View>
        <Text style={[styles.xs, { color: tw.gray600, marginLeft: 28 }]}>Refund will be processed in 24-48 hours</Text>
      </View>
    );
  }
  if (state.paymentFailed || state.paymentPending) {
    return (
      <View style={styles.row}>
        <View style={[styles.alert, { backgroundColor: "#fef3c6" }]}><AlertCircle size={16} color="#e17100" /></View>
        <Text style={[styles.xsBold, { color: "#bb4d00" }]}>{state.paymentFailed ? "Payment failed" : "Payment pending"}</Text>
        <Pressable accessibilityRole="button" onPress={() => onPay(order)} hitSlop={10}>
          <Text style={[styles.xs, { color: ORANGE, fontWeight: "700", marginLeft: 4 }]}>Pay now →</Text>
        </Pressable>
      </View>
    );
  }
  if (state.delivered) {
    if (order.restaurantRating && (!order.deliveryPartnerId || order.deliveryPartnerRating)) {
      return (
        <View style={[styles.row, { flex: 1, flexWrap: "wrap" }]}>
          <Text style={{ fontSize: 14, color: tw.gray800 }}>You rated</Text>
          <Rated letter="R" value={order.restaurantRating} color={tw.yellow400} />
          {order.deliveryPartnerId ? <Rated letter="D" value={order.deliveryPartnerRating} color="#2b7fff" /> : null}
        </View>
      );
    }
    return (
      <View style={{ flex: 1 }}>
        <Text style={[styles.xs, { color: tw.gray500 }]}>Order delivered</Text>
        <Pressable accessibilityRole="button" onPress={() => onOpenRating(order)} hitSlop={8}>
          <Text style={[styles.link, { marginTop: 2 }]}>Rate restaurant & delivery {">"}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View>
      {STATUS_LABELS[order.status] ? <Text style={[styles.xs, { color: tw.gray500 }]}>{STATUS_LABELS[order.status]}</Text> : null}
      {countdown > 0 ? (
        <View style={[styles.row, { gap: 4, marginTop: 4 }]}>
          <Clock size={12} color={ORANGE} />
          <Text style={styles.link}>{countdown} min{countdown === 1 ? "" : "s"} remaining</Text>
        </View>
      ) : null}
    </View>
  );
}

function OrderListCard({ order, countdown, menuOpen, onToggleMenu, onShare, onViewDetails, onOpenRating, onReorder, onOpen, onPay, onViewMenu }) {
  const payment = order.payment || {};
  const offline = OFFLINE_METHODS.includes(payment.method) || OFFLINE_METHODS.includes(order.paymentMethod);
  const cancelled = order.status === "cancelled" || order.status === "restaurant_cancelled";
  const state = {
    cancelled,
    delivered: order.status === "delivered",
    restaurantCancelled: order.isRestaurantCancelled || order.status === "restaurant_cancelled",
    userCancelled: order.isUserCancelled || (cancelled && order.cancelledBy === "user"),
    paymentFailed: !offline && !cancelled && payment.status === "failed",
    paymentPending: !offline && !cancelled && ["created", "pending"].includes(payment.status),
  };
  const place = [order.address?.city, order.address?.state].filter(Boolean).join(", ");
  const badge = payment.status ? payBadge(payment.status) : null;
  const discount = Number(order.pricing?.discount) || 0;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <AppImage src={order.items[0]?.image || order.restaurantImage || FALLBACK_IMAGE} fallbackSrc={ERROR_IMAGE} width={56} placeholderType="food" style={styles.thumb} />
        <View style={{ flex: 1 }}>
          <Text heading style={styles.name}>{order.restaurant}</Text>
          <Text style={styles.orderId}>
            Order ID: <Text style={[styles.orderId, { fontWeight: "600", color: tw.gray700 }]}>{order.orderId || order.id}</Text>
          </Text>
          <Text style={styles.sub}>{order.restaurantLocation || place || "Location not available"}</Text>
          {order.deliveryPartnerName ? (
            <Text style={[styles.xs, { color: tw.gray600, marginTop: 4 }]}>
              <Text style={[styles.xs, { color: tw.gray600, fontWeight: "500" }]}>Delivery:</Text> {order.deliveryPartnerName}
              {order.deliveryPartnerPhone ? ` | ${order.deliveryPartnerPhone}` : ""}
            </Text>
          ) : null}
          {order.restaurantId ? (
            <Pressable accessibilityRole="button" onPress={() => onViewMenu(order)} hitSlop={8} style={{ alignSelf: "flex-start", marginTop: 4 }}>
              <Text style={styles.link}>View menu {">"}</Text>
            </Pressable>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="More options" onPress={() => onToggleMenu(order.id)} hitSlop={8} style={{ padding: 4 }}>
          <MoreVertical size={20} color={tw.gray400} />
        </Pressable>
      </View>

      <DashedLine color={tw.gray200} style={{ marginHorizontal: 16, marginVertical: 4 }} />

      <View style={styles.items}>
        {order.items.length
          ? order.items.map((item, index) => <Item key={`${item.itemId}-${index}`} item={item} />)
          : <Text style={{ fontSize: 14, color: tw.gray500 }}>No items found</Text>}
      </View>

      <View style={styles.summary}>
        {order.subtotal > 0 ? <Line label="Subtotal" value={`₹${money(order.subtotal)}`} /> : null}
        {order.deliveryFee > 0 ? <Line label="Delivery Fee" value={`₹${money(order.deliveryFee)}`} /> : null}
        {order.tax > 0 ? <Line label="Tax" value={`₹${money(order.tax)}`} /> : null}
        {discount > 0 ? <Line label="Discount" value={`-₹${money(discount)}`} color={tw.green600} valueColor={tw.green600} /> : null}
        {order.pricing?.couponCode ? <Line label="Coupon Applied" value={order.pricing.couponCode} /> : null}
        <View style={[styles.between, styles.total]}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: tw.gray800 }}>Total</Text>
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.gray900 }}>₹{money(order.total)}</Text>
        </View>
      </View>

      <View style={[styles.between, { paddingHorizontal: 16, paddingVertical: 8 }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.xs, { color: tw.gray400 }]}>Order placed on {formatListDate(order.createdAt)}</Text>
          {order.deliveredAt ? <Text style={[styles.xs, { color: tw.gray400, marginTop: 2 }]}>Delivered on {formatListDate(order.deliveredAt)}</Text> : null}
          <View style={[styles.row, { marginTop: 4, flexWrap: "wrap" }]}>
            <Text style={[styles.xs, { color: tw.gray500 }]}>
              Payment: <Text style={[styles.xs, styles.capitalize, { color: tw.gray500 }]}>{METHOD_LABELS[payment.method] || payment.method || "N/A"}</Text>
            </Text>
            {badge ? (
              <View style={{ backgroundColor: badge.bg, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                <Text style={[styles.capitalize, { fontSize: 10, lineHeight: 15, color: badge.fg }]}>{badge.label}</Text>
              </View>
            ) : null}
          </View>
          {state.delivered ? <Text style={[styles.state, { color: tw.green600 }]}>Delivered</Text> : null}
          {state.restaurantCancelled ? <Text style={[styles.state, { color: tw.red500 }]}>Restaurant Cancelled</Text> : null}
          {state.userCancelled ? <Text style={styles.state}>Cancelled by you</Text> : null}
          {cancelled && !state.restaurantCancelled && !state.userCancelled ? <Text style={styles.state}>Cancelled</Text> : null}
          {order.status === "scheduled" && order.scheduledAt ? (
            <View style={styles.scheduled}>
              <Calendar size={14} color={tw.blue600} />
              <Text style={styles.scheduledText}>SCHEDULED FOR {formatScheduledAt(order.scheduledAt).toUpperCase()}</Text>
            </View>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" onPress={() => onOpen(order)} hitSlop={10} style={[styles.row, { gap: 4, marginLeft: 16 }]}>
          <Text style={styles.link}>View Details</Text>
          <ChevronRight size={16} color={ORANGE} />
        </Pressable>
      </View>

      <View style={{ height: 1, marginHorizontal: 16, backgroundColor: tw.gray100 }} />

      <View style={[styles.between, { paddingHorizontal: 16, paddingVertical: 12 }]}>
        <FooterLeft order={order} state={state} countdown={countdown} onOpenRating={onOpenRating} onPay={onPay} />
        {state.delivered && !state.paymentFailed ? (
          <Pressable accessibilityRole="button" onPress={() => onReorder(order)} style={({ pressed }) => [styles.reorder, pressed && { backgroundColor: "#C83C00" }]}>
            <RotateCcw size={14} color="#ffffff" />
            <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: "#ffffff" }}>Reorder</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Last child, so it stays above the rest of the card. */}
      {menuOpen ? (
        <View style={styles.menu}>
          <Pressable accessibilityRole="button" onPress={() => onShare(order)} style={styles.menuItem}><Text style={styles.menuText}>Share restaurant</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => onViewDetails(order)} style={styles.menuItem}><Text style={styles.menuText}>Order details</Text></Pressable>
        </View>
      ) : null}
    </View>
  );
}

export default memo(OrderListCard);

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: 1, borderColor: tw.gray100, backgroundColor: "#ffffff", overflow: "hidden", ...shadow.sm },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 16, paddingBottom: 8 },
  thumb: { width: 56, height: 56, borderRadius: 10, overflow: "hidden", backgroundColor: tw.gray200 },
  name: { fontSize: 18, lineHeight: 22.5, fontWeight: "600", color: tw.gray800 },
  orderId: { fontSize: 11, lineHeight: 16.5, color: tw.gray500, marginTop: 2 },
  sub: { fontSize: 12, lineHeight: 16, color: tw.gray500, marginTop: 2 },
  xs: { fontSize: 12, lineHeight: 16 },
  xsBold: { fontSize: 12, lineHeight: 16, fontWeight: "600" },
  link: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: ORANGE },
  capitalize: { textTransform: "capitalize", fontWeight: "500" },
  state: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: tw.gray500, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  items: { paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  item: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  itemImage: { width: 48, height: 48, borderRadius: 10, overflow: "hidden", marginRight: 4, backgroundColor: tw.gray100 },
  itemName: { fontSize: 14, lineHeight: 20, fontWeight: "500", color: tw.gray800 },
  vegBox: { width: 16, height: 16, borderWidth: 1, padding: 2, marginTop: 2 },
  vegDot: { flex: 1, borderRadius: 999 },
  summary: { paddingHorizontal: 16, paddingVertical: 12, marginHorizontal: 16, marginBottom: 8, gap: 6, borderRadius: 10, backgroundColor: tw.gray50 },
  total: { borderTopWidth: 1, borderTopColor: tw.gray200, paddingTop: 6 },
  scheduled: {
    alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6, padding: 8,
    borderRadius: 10, borderWidth: 1, borderColor: "#dbeafe", backgroundColor: tw.blue50,
  },
  scheduledText: { fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: -0.25, color: "#1447e6" },
  alert: { padding: 4, borderRadius: 999 },
  rated: { flexDirection: "row", alignItems: "center", gap: 2, height: 16, paddingHorizontal: 4, borderRadius: 4 },
  ratedText: { fontSize: 10, lineHeight: 14, color: "#ffffff" },
  reorder: {
    flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: 10, backgroundColor: ORANGE, ...shadow.sm,
  },
  menu: {
    position: "absolute", right: 12, top: 40, width: 160, paddingVertical: 4, borderRadius: 14, borderWidth: 1,
    borderColor: tw.gray100, backgroundColor: "#ffffff", ...shadow.lg,
  },
  menuItem: { paddingHorizontal: 12, paddingVertical: 10 },
  menuText: { fontSize: 12, lineHeight: 16, color: tw.gray800 },
});
