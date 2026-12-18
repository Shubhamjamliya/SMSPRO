// Port of pages/user/orders/UserOrderDetails.jsx (summary of a finished order).
import dayjs from "dayjs";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  Calendar,
  Copy,
  CreditCard,
  Download,
  FileText,
  MapPin,
  Phone,
  RotateCcw,
  ShoppingBag,
  User,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { getOrderDetails, getRestaurantById } from "../../api";
import DashedLine from "../../components/orders/DashedLine";
import { buildSummaryInvoiceHtml, sharePdf } from "../../components/orders/invoicePdf";
import { buildPickupSources, dialPhone, extractOrder } from "../../components/orders/orderUtils";
import { AppImage, Screen, Text, toast } from "../../components/ui";
import { useCompanyName } from "../../context/AppSettingsContext";
import { useCart } from "../../context/CartContext";
import { goTo } from "../../navigation/back";
import { withProtected } from "../../navigation/Protected";
import { shadow, tw } from "../../theme/tokens";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";

const ORANGE = "#FF6A00";
const PLACEHOLDER_IMAGE = "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=100&q=80";

function UserOrderDetailsScreen() {
  const insets = useSafeAreaInsets();
  const companyName = useCompanyName();
  const busyRef = useRef(false);
  const { replaceCart } = useCart();
  const { orderId } = useLocalSearchParams();
  const [order, setOrder] = useState(null);
  const [restaurant, setRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const res = await getOrderDetails(orderId);
        const data = extractOrder(res);
        if (!active) return;
        if (!data) {
          toast.error("Order not found");
          goTo("/food/orders");
          return;
        }
        setOrder(data);
        const rid = data.restaurantId;
        if (rid && typeof rid === "string" && !data.restaurant) {
          try {
            const rRes = await getRestaurantById(rid);
            if (active && rRes?.data?.restaurant) setRestaurant(rRes.data.restaurant);
          } catch {
            // the order can still be shown
          }
        }
      } catch (error) {
        if (!active) return;
        toast.error(error?.data?.message || "Failed to load order details");
        goTo("/food/orders");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [orderId]);

  if (loading || !order) {
    return (
      <Screen background={tw.gray50}>
        <View style={[styles.center, { gap: 12 }]}>
          <Text style={{ fontSize: 14, color: tw.gray600 }}>{loading ? "Loading order details..." : "Order not found"}</Text>
          {loading ? null : (
            <Pressable accessibilityRole="button" onPress={() => goTo("/food/orders")} style={styles.smallBtn}>
              <Text style={{ fontSize: 14, fontWeight: "600", color: "#ffffff" }}>Back to Orders</Text>
            </Pressable>
          )}
        </View>
      </Screen>
    );
  }

  const orderIdDisplay = order.orderId || order._id || orderId;
  const restaurantObj = restaurant || (typeof order.restaurantId === "object" ? order.restaurantId : null) || order.restaurant || {};
  const restaurantName =
    order.restaurantId?.restaurantName ||
    order.restaurantId?.name ||
    order.restaurantName ||
    restaurantObj.restaurantName ||
    restaurantObj.name ||
    "Restaurant";

  const restaurantLocation = (() => {
    const loc = restaurantObj.location || {};
    if (restaurantObj.address) return restaurantObj.address;
    if (loc.formattedAddress) return loc.formattedAddress;
    if (loc.address) return loc.address;
    if (loc.street || loc.city) {
      const parts = [loc.street, loc.area, loc.city, loc.state, loc.zipCode || loc.pincode || loc.postalCode].filter(Boolean);
      if (parts.length) return parts.join(", ");
    }
    if (loc.addressLine1) {
      const parts = [loc.addressLine1, loc.addressLine2, loc.city, loc.state].filter(Boolean);
      if (parts.length) return parts.join(", ");
    }
    if (order.restaurantAddress) return order.restaurantAddress;
    return "Address not available";
  })();

  const items = Array.isArray(order.items) ? order.items : [];
  const pricing = order.pricing || {};
  const sendsCutlery = order.sendCutlery !== false;
  const userName = order.userName || "";
  const userPhone = order.userPhone || "";
  const paymentMethod = order.payment?.method || "Online";
  const paymentDate = order.createdAt ? dayjs(order.createdAt).format("D MMMM YYYY [at] h:mm a") : "";
  const addr = order.deliveryAddress || order.address || {};
  const addressText =
    addr.formattedAddress ||
    addr.address ||
    [addr.addressLine1, addr.addressLine2, addr.street, addr.area, addr.city, addr.state, addr.zipCode || addr.pincode || addr.postalCode]
      .filter(Boolean)
      .join(", ");
  const savings = (pricing.discount || 0) + (pricing.originalItemTotal || 0) - (pricing.subtotal || 0);

  const handleCopyOrderId = async () => {
    try {
      await Clipboard.setStringAsync(String(order.orderId || order._id || orderId));
      toast.success("Order ID copied");
    } catch {
      toast.error("Failed to copy Order ID");
    }
  };

  const handleDownloadSummary = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const html = buildSummaryInvoiceHtml({
        companyName,
        facts: [
          ["Order ID", orderIdDisplay],
          ["Order Time", paymentDate],
          ["Customer Name", userName || "Customer"],
          ["Delivery Address", addressText || "Address not available"],
          ["Restaurant Name", restaurantName],
          ["Restaurant Address", restaurantLocation],
        ],
        items,
        total: pricing.total || 0,
      });
      await sharePdf(html, `Order_Summary_${orderIdDisplay}_${Date.now()}.pdf`);
      toast.success("Summary downloaded successfully!");
    } catch {
      toast.error("Failed to download summary");
    } finally {
      busyRef.current = false;
    }
  };

  const handleReorder = async () => {
    const target =
      restaurantObj.slug ||
      restaurantObj._id ||
      restaurantObj.restaurantId ||
      (typeof order?.restaurantId === "string" ? order.restaurantId : order?.restaurantId?._id);
    if (!target || !items.length) {
      toast.error("Order items or restaurant information not available");
      return;
    }
    const reorderItems = items
      .map((item, index) => {
        const itemId = item.id || item.itemId || item._id;
        if (!itemId) return null;
        return {
          id: itemId,
          name: item.name || item.foodName || "Item",
          price: Number(item.price) || 0,
          originalPrice: Math.max(Number(item.price) || 0, Number(item.originalPrice) || 0),
          image: item.image || "",
          restaurant: restaurantName,
          restaurantId: restaurantObj._id || restaurantObj.restaurantId || order?.restaurantId,
          description: item.description || "",
          isVeg: item.isVeg === true || item.foodType === "Veg",
          quantity: Math.max(1, Number(item.quantity || item.qty) || 1),
          reorderIndex: index,
        };
      })
      .filter(Boolean);
    if (!reorderItems.length) {
      toast.error("No reorderable items found in this order");
      return;
    }
    const result = await replaceCart(reorderItems);
    if (!result?.ok) {
      toast.error(result?.error || "Could not add these items to your cart");
      return;
    }
    toast.success("Items added to cart");
    router.push(`/food/restaurants/${target}`);
  };

  const handleComplaint = () => {
    const mongoId = order._id || orderId;
    if (!mongoId) {
      toast.error("Order ID not available. Please refresh the page.");
      return;
    }
    router.push(`/food/complaints/submit/${encodeURIComponent(String(mongoId))}`);
  };

  const headImage = items[0]?.image || restaurantObj.profileImage?.url || restaurantObj.profileImage || order.restaurantImage || PLACEHOLDER_IMAGE;
  const pickupSources = buildPickupSources(restaurant ? { ...order, restaurantId: restaurant } : order, null, restaurantLocation);
  const mixed = order.orderType === "mixed";
  const coupon = Number(pricing.couponDiscount || pricing.discount || 0);
  const rupees = (value) => `₹${Number(value || 0).toFixed(2)}`;
  const billRow = (label, value, color = tw.gray800) => (
    <View style={styles.between}>
      <Text style={styles.sub14}>{label}</Text>
      <Text style={{ fontSize: 14, lineHeight: 20, color }}>{value}</Text>
    </View>
  );
  const statusText =
    order.status === "delivered"
      ? "Order was delivered"
      : order.status === "scheduled"
        ? `Scheduled for ${dayjs(order.scheduledAt).format("MMM D, hh:mm A")}`
        : `Order status: ${order.status || "Processing"}`;

  return (
    <Screen background={tw.gray50}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => goTo("/food")} hitSlop={8} style={{ padding: 4 }}>
          <ArrowLeft size={24} color={tw.gray700} />
        </Pressable>
        <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "600", color: tw.gray800 }}>Order Details</Text>
      </View>

      <ScrollView refreshControl={<ScreenRefreshControl />} contentContainerStyle={{ padding: 16, gap: 16 }}>
        <View style={[styles.card, { flexDirection: "row", alignItems: "center", gap: 12 }]}>
          <View style={{ backgroundColor: tw.gray100, padding: 8, borderRadius: 10 }}>
            <ShoppingBag size={24} color={tw.gray600} />
          </View>
          <Text heading style={[styles.title16, { flex: 1 }]}>{statusText}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.caps}>{mixed ? "PICKUP DETAILS" : "RESTAURANT DETAILS"}</Text>
          <Text style={[styles.sub14, { marginTop: 4, marginBottom: 16 }]}>
            {mixed ? "Both your restaurant and store sources are listed below." : "Pickup source for this order."}
          </Text>
          <View style={{ gap: 12, marginBottom: 16 }}>
            {pickupSources.map((source, index) => {
              const quick = source.pickupType === "quick";
              return (
                <View key={source.id || index} style={styles.source}>
                  <AppImage src={headImage} width={40} style={styles.thumb} />
                  <View style={{ flex: 1 }}>
                    <View style={[styles.badge, quick ? { backgroundColor: "#f0f9ff", borderColor: "#b8e6fe" } : styles.redChip]}>
                      <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "600", letterSpacing: 0.5, color: quick ? "#0069a8" : "#c10007" }}>
                        {(pickupSources.length > 1 ? `${source.label} ${index + 1}` : source.label).toUpperCase()}
                      </Text>
                    </View>
                    <Text heading style={[styles.title16, { marginTop: 8 }]}>{source.name}</Text>
                    <Text style={[styles.sub12, { marginTop: 4 }]}>{source.address}</Text>
                  </View>
                  {source.phone ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Call ${source.name}`}
                      hitSlop={8}
                      onPress={() => dialPhone(source.phone, "Phone number not available")}
                      style={styles.phoneBtn}
                    >
                      <Phone size={16} color={ORANGE} />
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 }}>
            <Text style={[styles.sub12, { flexShrink: 1, fontWeight: "500", letterSpacing: 0.3 }]}>ORDER ID: #{String(orderIdDisplay).toUpperCase()}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Copy order ID" onPress={handleCopyOrderId} hitSlop={12}>
              <Copy size={12} color={tw.gray400} />
            </Pressable>
          </View>

          <View style={[styles.chip, sendsCutlery ? { backgroundColor: "#ecfdf5", borderColor: "#a4f4cf" } : styles.redChip]}>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: sendsCutlery ? "#007a55" : "#c10007" }}>
              {sendsCutlery ? "Send cutlery" : "Don't send cutlery"}
            </Text>
          </View>

          <DashedLine color={tw.gray200} style={{ marginVertical: 12 }} />

          {items.map((item, index) => {
            const color = item.isVeg ? tw.green600 : tw.red600;
            return (
              <View key={index} style={[styles.between, { marginTop: 8, gap: 8, alignItems: "flex-start" }]}>
                <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View style={[styles.vegBox, { borderColor: color }]}><View style={{ flex: 1, borderRadius: 6, backgroundColor: color }} /></View>
                  <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "500", color: tw.gray700 }}>
                    {item.quantity || item.qty || 1} x {item.name}{item.variantName ? ` (${item.variantName})` : ""}
                  </Text>
                </View>
                <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: tw.gray800 }}>{rupees(item.price)}</Text>
              </View>
            );
          })}
        </View>

        <View style={[styles.card, { padding: 0, overflow: "hidden" }]}>
          <View style={[styles.between, { padding: 16, borderBottomWidth: 1, borderBottomColor: tw.gray100 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <FileText size={20} color={tw.gray600} />
              <Text heading style={styles.title16}>Bill Summary</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Download summary" hitSlop={8} onPress={handleDownloadSummary} style={styles.dlBtn}>
              <Download size={16} color={ORANGE} />
            </Pressable>
          </View>
          <View style={{ padding: 16, gap: 8 }}>
            <View style={styles.between}>
              <Text style={styles.sub14}>Item total</Text>
              <View style={{ flexDirection: "row", gap: 4 }}>
                {pricing.originalItemTotal ? (
                  <Text style={{ fontSize: 14, lineHeight: 20, textDecorationLine: "line-through", color: tw.gray400 }}>{rupees(pricing.originalItemTotal)}</Text>
                ) : null}
                <Text style={{ fontSize: 14, lineHeight: 20, color: tw.gray800 }}>{rupees(pricing.subtotal || pricing.total)}</Text>
              </View>
            </View>
            {coupon > 0 || pricing.couponCode
              ? billRow(`Coupon${pricing.couponCode ? ` (${pricing.couponCode})` : ""}`, `-${rupees(coupon)}`, tw.green600)
              : null}
            {billRow("GST (govt. taxes)", rupees(pricing.tax))}
            <View style={styles.between}>
              <Text style={[styles.sub14, { fontWeight: "500", color: tw.gray400 }]}>Delivery fee</Text>
              {pricing.deliveryFee === 0 ? (
                <View style={styles.freeTag}><Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", color: ORANGE }}>FREE</Text></View>
              ) : null}
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: ORANGE }}>{pricing.deliveryFee ? rupees(pricing.deliveryFee) : "FREE"}</Text>
            </View>
            {billRow("Platform fee", rupees(pricing.platformFee))}
            {billRow("Subscription / other fees", rupees(pricing.subscriptionFee))}
            <View style={[styles.between, styles.paidRow]}>
              <Text style={styles.paid}>Paid</Text>
              <Text style={styles.paid}>{rupees(pricing.total)}</Text>
            </View>
          </View>
          {savings > 0 ? (
            <View style={{ backgroundColor: tw.red50, padding: 12, paddingBottom: 16, marginTop: 8 }}>
              <View style={styles.wave}>
                <Svg width="100%" height={8} viewBox="0 0 1200 120" preserveAspectRatio="none">
                  <Path
                    d="M0,0V46.29c47,0,47,69.5,94,69.5s47-69.5,94-69.5,47,69.5,94,69.5,47-69.5,94-69.5,47,69.5,94,69.5,47-69.5,94-69.5,47,69.5,94,69.5,47-69.5,94-69.5,47,69.5,94,69.5,47-69.5,94-69.5,47,69.5,94,69.5V0Z"
                    fill="#ffffff"
                  />
                </Svg>
              </View>
              <Text style={{ paddingTop: 4, textAlign: "center", fontSize: 14, lineHeight: 20, fontWeight: "700", color: ORANGE }}>
                You saved {rupees(savings)} on this order!
              </Text>
            </View>
          ) : null}
        </View>

        <View style={[styles.card, { gap: 20 }]}>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <View style={styles.avatar}><User size={20} color={tw.gray500} /></View>
            <View>
              <Text heading style={styles.title14}>{userName || "Customer"}</Text>
              <Text style={styles.sub12}>{userPhone}</Text>
            </View>
          </View>
          {[
            [CreditCard, "Payment method", `Paid via: ${paymentMethod.toUpperCase()}`],
            [Calendar, "Payment date", paymentDate],
            [MapPin, "Delivery address", addressText || "Address not available"],
          ].map(([Icon, label, value]) => (
            <View key={label} style={{ flexDirection: "row", gap: 12 }}>
              <Icon size={20} color={tw.gray500} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text heading style={styles.title14}>{label}</Text>
                <Text style={[styles.sub12, { marginTop: 2, lineHeight: 19 }]}>{value}</Text>
              </View>
            </View>
          ))}
        </View>

        <Pressable accessibilityRole="button" onPress={handleComplaint} style={[styles.barBtn, styles.redChip, { borderWidth: 1, marginTop: 16 }]}>
          <FileText size={16} color="#c10007" />
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "600", color: "#c10007" }}>Restaurant Complaint</Text>
        </Pressable>
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: 16 + insets.bottom }]}>
        <Pressable accessibilityRole="button" onPress={handleReorder} style={[styles.barBtn, { flex: 1, backgroundColor: ORANGE }]}>
          <RotateCcw size={16} color="#ffffff" />
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "600", color: "#ffffff" }}>Reorder</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={handleDownloadSummary} style={[styles.barBtn, { flex: 1, borderWidth: 1, borderColor: ORANGE }]}>
          <Download size={16} color={ORANGE} />
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "600", color: ORANGE }}>Invoice</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

export default withScreenRefresh(withProtected(UserOrderDetailsScreen));

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  smallBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, backgroundColor: ORANGE },
  header: { padding: 16, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#ffffff", zIndex: 20, ...shadow.sm },
  card: { padding: 16, borderRadius: 14, backgroundColor: "#ffffff", ...shadow.sm },
  title16: { fontSize: 16, lineHeight: 24, fontWeight: "600", color: tw.gray800 },
  title14: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: tw.gray800 },
  sub14: { fontSize: 14, lineHeight: 20, color: tw.gray500 },
  sub12: { fontSize: 12, lineHeight: 16, color: tw.gray500 },
  caps: { fontSize: 11, lineHeight: 16, fontWeight: "600", letterSpacing: 2.6, color: tw.gray400 },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  source: {
    flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 16,
    borderRadius: 24, borderWidth: 1, borderColor: tw.gray100, backgroundColor: "rgba(249,250,251,0.8)",
  },
  thumb: { width: 40, height: 40, borderRadius: 10, overflow: "hidden" },
  badge: { alignSelf: "flex-start", borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  redChip: { backgroundColor: tw.red50, borderColor: "#ffc9c9" },
  phoneBtn: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: tw.gray200, alignItems: "center", justifyContent: "center" },
  chip: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, borderWidth: 1 },
  vegBox: { width: 12, height: 12, borderWidth: 1, padding: 1 },
  dlBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: tw.red50, alignItems: "center", justifyContent: "center" },
  freeTag: { borderWidth: 1, borderColor: ORANGE, paddingHorizontal: 4, borderRadius: 4 },
  paidRow: { borderTopWidth: 1, borderTopColor: tw.gray100, marginTop: 8, paddingTop: 8 },
  paid: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: tw.gray800 },
  wave: { position: "absolute", top: -6, left: 0, right: 0, height: 8, overflow: "hidden" },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: tw.gray200, alignItems: "center", justifyContent: "center" },
  bottomBar: { flexDirection: "row", gap: 12, padding: 16, backgroundColor: "#ffffff", borderTopWidth: 1, borderTopColor: tw.gray200 },
  barBtn: { paddingVertical: 12, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
});
