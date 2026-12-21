// Port of pages/user/orders/OrderTracking.jsx. Also used for grocery orders (`quick`).
import dayjs from "dayjs";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import {
  ArrowLeft, Check, ChevronRight, CircleSlash, Download, Home, MapPin, MessageSquare, Phone, Receipt, RefreshCw,
  Share2, Shield, Star, User, X,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import DashedLine from "../../components/orders/DashedLine";
import { buildTrackingInvoiceHtml, sharePdf } from "../../components/orders/invoicePdf";
import { CustomerPinIcon, RestaurantPinIcon, RiderBikeIcon } from "../../components/orders/MapIcons";
import { dialPhone, isAwaitingPayment } from "../../components/orders/orderUtils";
import Spinner from "../../components/orders/Spinner";
import {
  CancelOrderDialog, InstructionsDialog, NoticeDialog, OrderDetailsDialog, TrackingRatingDialog,
} from "../../components/orders/TrackingDialogs";
import TrackingMap from "../../components/orders/TrackingMap";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { AppImage, Screen, Text, toast } from "../../components/ui";
import { WEB_ORIGIN } from "../../config";
import { useCompanyName } from "../../context/AppSettingsContext";
import { useProfile } from "../../context/ProfileContext";
import { goTo } from "../../navigation/back";
import { withProtected } from "../../navigation/Protected";
import { KEYS, store } from "../../storage";
import { shadow, tw } from "../../theme/tokens";
import useOrderTracking from "./useOrderTracking";

const ORANGE = "#FF6A00";
const FOOD_ICON = require("../../../assets/images/food/order-status.webp");
const RIDER_STATES = ["assigned", "at_pickup", "ready", "on_way", "at_drop"];

function describeStatus(status, { isQuick, eta, preparationTime }) {
  const place = isQuick ? "store" : "restaurant";
  const arriving = eta ? `Arriving in ${eta} mins` : null;
  switch (status) {
    case "scheduled": return ["Order Scheduled", `Your order is scheduled. Please wait for the ${place} to respond.`];
    case "confirmed": return ["Order Confirmed", `${isQuick ? "Store" : "Restaurant"} has accepted your order`];
    case "preparing": return [
      isQuick ? "Items are being packed" : "Food is being prepared",
      Number(preparationTime) > 0 ? `Ready in about ${preparationTime} mins` : arriving || (isQuick ? "Packing your items" : "Cooking your meal"),
    ];
    case "assigned": return ["Rider is arriving", `A delivery partner is arriving at the ${place}`];
    case "at_pickup": return [`Rider at ${place}`, "Rider is waiting for your order"];
    case "ready": return ["Handover in progress", "Rider is picking up your order"];
    case "on_way": return ["Out for delivery", arriving || "Rider is out for delivery"];
    case "at_drop": return ["Arrived at location", "Please come to the door"];
    case "delivered": return ["Order delivered", isQuick ? "Enjoy your purchase!" : "Enjoy your meal!"];
    case "cancelled": return ["Order cancelled", "This order has been cancelled"];
    default: return ["Order Placed", `Waiting for ${place} to accept`];
  }
}

const addressText = (address) => {
  const full = address?.formattedAddress;
  if (full && full !== "Select location") return full;
  return [address?.street, address?.additionalDetails, address?.city, address?.state, address?.zipCode].filter(Boolean).join(", ");
};
const titleCase = (value) => String(value || "N/A").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

async function shareInvoice({ order, profile, companyName, isQuick }) {
  const source = order.pickupSources[0] || {};
  const rider = order.deliveryPartnerId ? order.deliveryPartner : null;
  const cancelled = String(order.status).includes("cancel");
  const payStatus = titleCase(order.payment?.status);
  const contact = (phone, email) => [phone && `Phone: ${phone}`, email && `Email: ${email}`];
  const html = buildTrackingInvoiceHtml({
    brandName: companyName,
    logo: `${WEB_ORIGIN}/logo.png`,
    orderId: order.orderId || "N/A",
    issuedAt: order.createdAt ? dayjs(order.createdAt).format("DD MMM YYYY, hh:mm a") : "N/A",
    cards: [
      {
        title: "Billed To",
        lines: [order.userName || profile?.name || "Customer", ...contact(order.userPhone || profile?.phone, order.userEmail || profile?.email), addressText(order.address) || "Address not available"],
      },
      {
        title: "Order Snapshot",
        lines: [
          `Order ID: ${order.orderId || "N/A"}`, `Type: ${String(order.orderType).toUpperCase()}`,
          `Status: ${cancelled ? "Cancelled" : titleCase(order.status)}`, `Payment: ${titleCase(order.paymentMethod)}`, `Pay status: ${payStatus}`,
        ],
      },
      {
        title: isQuick ? "Seller / Store" : "Restaurant",
        lines: [source.name, ...contact(source.phone, order.seller?.email), source.address || "Address not available"],
      },
      cancelled && { full: true, title: "Cancellation", lines: [`Reason: ${order.cancellationReason || "Order cancelled"}`] },
      rider?.name && { full: true, title: "Delivery Partner", lines: [rider.name, rider.phone && `Phone: ${rider.phone}`, rider.rating > 0 && `Rating: ${rider.rating.toFixed(1)}`] },
    ].filter(Boolean),
    items: order.items,
    totals: [
      ["Subtotal", order.subtotal], ["Delivery Fee", order.deliveryFee], ["Platform Fee", order.platformFee],
      ["Packaging Fee", order.packagingFee], ["GST & Taxes", order.gst],
      ...(Number(order.discount) > 0 ? [["Discount", -Number(order.discount)]] : []),
    ],
    grandTotal: order.totalAmount || order.total,
  });
  await sharePdf(html, `${companyName.replace(/\W+/g, "_")}_Invoice_${order.orderId || Date.now()}.pdf`);
}

function Section({ Icon, iconNode, title, subtitle, onPress, busy, divided }) {
  return (
    <>
      {divided ? <DashedLine color={tw.gray200} /> : null}
      <Pressable accessibilityRole={onPress ? "button" : undefined} disabled={!onPress || busy} onPress={onPress} style={styles.section}>
        <View style={styles.sectionIcon}>{iconNode || <Icon size={20} color={tw.gray600} />}</View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={styles.sectionTitle}>{title}</Text>
          {subtitle ? <Text numberOfLines={1} style={[styles.muted, { fontWeight: "500" }]}>{subtitle}</Text> : null}
        </View>
        {busy ? <Spinner size={18} color={tw.gray400} /> : onPress ? <ChevronRight size={20} color={tw.gray400} /> : null}
      </Pressable>
    </>
  );
}

function CallButton({ phone, label, bg, color }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Call ${label}`} onPress={() => dialPhone(phone, `${label} phone number not available`)} style={[styles.call, { backgroundColor: bg }]}>
      <Phone size={20} color={color} />
    </Pressable>
  );
}

// Shown under the map until a rider accepts.
function WaitingCard({ order, status, title, isQuick }) {
  const source = order.pickupSources[0];
  const scheduled = status === "scheduled";
  const stop = (label, name, address) => (
    <View>
      <Text style={[styles.caps, { color: tw.gray400 }]}>{label.toUpperCase()}</Text>
      <Text style={[styles.strong, { marginTop: 4 }]}>{name}</Text>
      <Text style={[styles.muted, { marginTop: 4 }]}>{address}</Text>
    </View>
  );
  return (
    <View style={styles.waiting}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 16 }}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.caps, { color: "#009966" }]}>LIVE TRACKING</Text>
          <Text heading style={{ marginTop: 8, fontSize: 18, lineHeight: 28, fontWeight: "700", color: tw.gray900 }}>
            {scheduled ? "Order Scheduled" : "Waiting for delivery partner assignment"}
          </Text>
          <Text style={[styles.muted, { marginTop: 4, color: tw.gray600 }]}>
            {scheduled
              ? `The ${isQuick ? "store" : "restaurant"} will receive your order 15 minutes before the scheduled time.`
              : "The route map is ready. Live rider movement will appear here as soon as a rider accepts the trip."}
          </Text>
        </View>
        <View style={styles.waitingBadge}><Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: "#007a55" }}>{title}</Text></View>
      </View>
      <View style={styles.route}>
        <View style={{ alignItems: "center", paddingTop: 4 }}>
          <View style={[styles.routeDot, { backgroundColor: tw.red100 }]}><MapPin size={20} color={ORANGE} /></View>
          <View style={styles.routeLine} />
          <View style={[styles.routeDot, { backgroundColor: "#d0fae5" }]}><Home size={20} color="#007a55" /></View>
        </View>
        <View style={{ flex: 1, gap: 20 }}>
          {stop(source?.pickupType === "quick" ? "Store" : "Restaurant", source?.name || order.restaurant, source?.address || "Preparing pickup location")}
          {stop("Delivery address", "Customer location", addressText(order.address) || "Preparing delivery address")}
        </View>
      </View>
    </View>
  );
}

function PaymentCard({ order, isQuick, busy, onPay, onCancel }) {
  return (
    <View style={styles.payment}>
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#7b3306" }}>
        {order.payment?.status === "failed" ? "Payment failed" : "Payment pending"}
      </Text>
      <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: "#973c00" }}>
        Your order is saved. Complete payment to send it to the {isQuick ? "store" : "restaurant"}. No new order will be created.
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        <Pressable accessibilityRole="button" disabled={Boolean(busy)} onPress={onPay} style={[styles.payButton, { backgroundColor: ORANGE }, busy && { opacity: 0.5 }]}>
          {busy === "payment" ? <Spinner size={16} /> : null}
          <Text style={{ fontSize: 14, fontWeight: "500", color: "#ffffff" }}>{busy === "payment" ? "Opening payment..." : "Retry Payment"}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={Boolean(busy)} onPress={onCancel} style={[styles.payButton, styles.payOutline, busy && { opacity: 0.5 }]}>
          <Text style={{ fontSize: 14, fontWeight: "500", color: "#c10007" }}>Cancel Order</Text>
        </Pressable>
      </View>
    </View>
  );
}

function StatusCard({ status, title, subtitle }) {
  const rider = RIDER_STATES.includes(status);
  let icon = <Image source={FOOD_ICON} style={{ width: 40, height: 40 }} contentFit="contain" />;
  if (rider) icon = <RiderBikeIcon size={54} />;
  else if (status === "cancelled") icon = <X size={40} color={tw.red500} />;
  else if (status === "delivered") icon = <Check size={40} color={tw.green500} />;
  return (
    <View style={[styles.card, { padding: 16, flexDirection: "row", alignItems: "center", gap: 16 }]}>
      <View style={[styles.statusIcon, { backgroundColor: rider ? tw.blue50 : status === "delivered" ? tw.green50 : tw.red50 }]}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.strong, { lineHeight: 20 }]}>{title}</Text>
        <Text style={[styles.muted, { marginTop: 4, lineHeight: 19 }]}>{subtitle}</Text>
      </View>
    </View>
  );
}

function PartnersCard({ partners, note }) {
  const many = partners.length > 1;
  return (
    <View style={styles.card}>
      <View style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 }}>
        <Text style={styles.strong}>{many ? "Express delivery partners" : "Delivery partner"}</Text>
        <Text style={[styles.muted, { marginTop: 4 }]}>
          {many ? "Each pickup in your express order can have its own rider." : "Your delivery partner is handling this order."}
        </Text>
      </View>
      <DashedLine color={tw.gray200} />
      {partners.map((partner, index) => (
        <View key={partner.legId || partner.id || index}>
          {index > 0 ? <DashedLine color={tw.gray200} /> : null}
          <View style={styles.section}>
            <View style={styles.avatar}>
              {partner.avatar
                ? <AppImage src={partner.avatar} width={48} placeholderType="none" style={{ width: 38, height: 38, borderRadius: 19, overflow: "hidden" }} />
                : <Text style={{ fontSize: 18, fontWeight: "500", color: "#1d4ed8" }}>{partner.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase()}</Text>}
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <Text numberOfLines={1} style={styles.strong}>{partner.name}</Text>
                {many ? <View style={styles.partnerTag}><Text style={{ fontSize: 11, fontWeight: "600", color: "#1447e6" }}>{partner.label}</Text></View> : null}
              </View>
              <Text numberOfLines={1} style={styles.muted}>{partner.sourceName ? `${partner.label} for ${partner.sourceName}` : partner.statusText}</Text>
              {partner.rating > 0 ? (
                <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: tw.gray400 }}>
                  <Text style={{ fontSize: 12, fontWeight: "600", color: "#e17100" }}>★ {partner.rating.toFixed(1)}</Text>{"  "}
                  {partner.totalRatings > 0 ? `(${partner.totalRatings} ratings)` : "(New rider)"}
                </Text>
              ) : <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: tw.gray400 }}>Rating not available yet</Text>}
            </View>
            <CallButton phone={partner.phone} label="Rider" bg={tw.blue50} color={tw.blue600} />
          </View>
        </View>
      ))}
      {note ? (
        <View style={styles.riderNote}>
          <MessageSquare size={16} color="#2b7fff" style={{ marginTop: 2 }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.5, color: tw.blue600, marginBottom: 2 }}>INSTRUCTION FOR RIDER</Text>
            <Text style={{ fontSize: 12, lineHeight: 19, fontWeight: "500", color: tw.gray700 }}>&quot;{note}&quot;</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function PickupCard({ order, isQuick, onOpenDetails }) {
  const sources = order.pickupSources;
  const mixed = order.orderType === "mixed";
  return (
    <View style={styles.card}>
      <View style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.caps, { color: tw.gray400 }]}>{mixed ? "PICKUP POINTS" : isQuick ? "STORE" : "RESTAURANT"}</Text>
            <Text style={[styles.muted, { marginTop: 4 }]}>{mixed ? "Restaurant and store details for this mixed order" : "Pickup details for your order"}</Text>
          </View>
          {sources.length === 1 ? <CallButton phone={order.restaurantPhone || sources[0].phone} label={isQuick ? "Store" : "Restaurant"} bg={tw.red50} color={ORANGE} /> : null}
        </View>
        <View style={{ marginTop: 16, gap: 12 }}>
          {sources.map((source, index) => {
            const quick = source.pickupType === "quick";
            return (
              <View key={source.id} style={styles.source}>
                <View style={[styles.sourceIcon, { backgroundColor: quick ? "#dff2fe" : tw.red100 }]}><RestaurantPinIcon size={28} withDoors /></View>
                <View style={{ flex: 1 }}>
                  <View style={[styles.badge, quick ? { backgroundColor: "#f0f9ff", borderColor: "#b8e6fe" } : { backgroundColor: tw.red50, borderColor: "#ffc9c9" }]}>
                    <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.5, color: quick ? "#0069a8" : "#c10007" }}>
                      {(sources.length > 1 ? `${source.label} ${index + 1}` : source.label).toUpperCase()}
                    </Text>
                  </View>
                  <Text style={[styles.strong, { marginTop: 8 }]}>{source.name}</Text>
                  <Text style={[styles.muted, { marginTop: 4 }]}>{source.address}</Text>
                </View>
                {source.phone ? <CallButton phone={source.phone} label={source.label} bg={quick ? "#f0f9ff" : tw.red50} color={quick ? "#0084d1" : ORANGE} /> : null}
              </View>
            );
          })}
        </View>
      </View>
      <DashedLine color={tw.gray200} />
      <Pressable accessibilityRole="button" accessibilityLabel="Order details" onPress={onOpenDetails} style={{ padding: 16, flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <Receipt size={20} color={tw.gray500} style={{ marginTop: 2 }} />
        <View style={{ flex: 1, gap: 4, marginTop: 8 }}>
          {order.items.map((item, index) => (
            <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={styles.vegBox}><View style={styles.vegDot} /></View>
              <Text numberOfLines={1} style={[styles.muted, { flex: 1, color: tw.gray600 }]}>
                {item.quantity} x {item.name}{item.variantName ? ` (${item.variantName})` : ""}
              </Text>
            </View>
          ))}
        </View>
        <ChevronRight size={20} color={tw.gray400} />
      </Pressable>
    </View>
  );
}

function Confirmation() {
  return (
    <View style={styles.confirm}>
      <View style={styles.confirmTick}><Check size={44} color="#22c55e" strokeWidth={3} /></View>
      <Text heading style={{ marginTop: 24, fontSize: 24, lineHeight: 32, fontWeight: "700", color: tw.gray900 }}>Order Confirmed!</Text>
      <Text style={{ marginTop: 8, fontSize: 16, lineHeight: 24, color: tw.gray600 }}>Your order has been placed successfully</Text>
      <View style={{ marginTop: 32, alignItems: "center", gap: 12 }}>
        <Spinner size={32} color={ORANGE} />
        <Text style={styles.muted}>Loading order details...</Text>
      </View>
    </View>
  );
}

function OrderTrackingScreen({ quick = false, renderExtras, renderBeforeStatus }) {
  const insets = useSafeAreaInsets();
  const companyName = useCompanyName();
  const params = useLocalSearchParams();
  const orderId = String(params.orderId || params.id || "");
  const isQuick = quick || /^QC/i.test(orderId);
  const confirmed = params.confirmed === "true" && !params.awaitPayment;
  const { userProfile: profile, getDefaultAddress } = useProfile();
  const tracking = useOrderTracking({ orderId, isQuick, confirmed, profile });
  const { order, status, eta, busy } = tracking;
  const [dialog, setDialog] = useState(null); // "cancel" | "details" | "note" | "rating"
  const [downloading, setDownloading] = useState(false);
  const close = () => setDialog(null);
  const home = isQuick ? "/quick" : "/food";

  // Ask for a rating once, shortly after an unrated order is delivered.
  const rated = Boolean(order?.ratings?.restaurant?.rating) && (!order?.deliveryPartnerId || Boolean(order?.ratings?.deliveryPartner?.rating));
  const askRating = status === "delivered" && !rated;
  const ratingId = order?.mongoId;
  useEffect(() => {
    if (!askRating || !ratingId) return undefined;
    let timer;
    store.get(KEYS.shownRatings, []).then((shown) => {
      if (shown.includes(ratingId)) return;
      store.set(KEYS.shownRatings, [...shown, ratingId]);
      timer = setTimeout(() => setDialog((open) => open || "rating"), 1500);
    });
    return () => clearTimeout(timer);
  }, [askRating, ratingId]);

  const [title, subtitle] = describeStatus(status, { isQuick, eta, preparationTime: order?.preparationTime });
  const partners = useMemo(() => order?.deliveryPartners || [], [order?.deliveryPartners]);

  const header = (heading, right) => (
    <View style={styles.nav}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => goTo(home)} style={styles.navButton}><ArrowLeft size={24} color="#ffffff" /></Pressable>
      <Text heading numberOfLines={1} style={styles.navTitle}>{heading}</Text>
      {right || <View style={styles.navButton} />}
    </View>
  );

  if (!order && tracking.loading) {
    return (
      <Screen edges={[]} background={tw.gray100} statusBarStyle="light">
        <View style={{ backgroundColor: tw.red600, paddingTop: insets.top }}>{header(isQuick ? `Order #${orderId}` : "Loading order...")}</View>
        <View style={{ padding: 16, gap: 16 }}>
          {[160, 112, 96].map((height) => <View key={height} style={{ height, borderRadius: 24, backgroundColor: "rgba(255,255,255,0.8)" }} />)}
          <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8, paddingTop: 16 }}>
            <Spinner size={20} color={tw.gray500} />
            <Text style={[styles.muted, { fontWeight: "500" }]}>Loading order details...</Text>
          </View>
        </View>
        {tracking.showConfirmation ? <Confirmation /> : null}
      </Screen>
    );
  }
  if (!order) {
    return (
      <Screen background={tw.gray50}>
        <View style={{ padding: 16, paddingVertical: 96, alignItems: "center" }}>
          <Text heading style={{ fontSize: 18, fontWeight: "700", marginBottom: 16, color: tw.slate900 }}>Order Not Found</Text>
          <Text style={{ fontSize: 16, lineHeight: 24, marginBottom: 24, textAlign: "center", color: tw.gray600 }}>
            {tracking.error || "The order you're looking for doesn't exist."}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => goTo(isQuick ? "/quick/orders" : "/food/orders")} style={[styles.payButton, { backgroundColor: ORANGE }]}>
            <Text style={{ fontSize: 14, fontWeight: "500", color: "#ffffff" }}>Back to Orders</Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  const delivered = status === "delivered" || Boolean(order.deliveredAt);
  const cancelled = status === "cancelled";
  const accepted = ["confirmed", "preparing", "ready", "ready_for_pickup", "picked_up"].includes(order.status);
  const otp = delivered || cancelled ? null : order.deliveryVerification?.dropOtp?.code;
  const defaultAddress = getDefaultAddress();

  const share = async () => {
    const name = order.restaurant || companyName;
    const url = `${WEB_ORIGIN}${isQuick ? "/quick/orders/" : "/food/user/orders/"}${orderId}`;
    try {
      await Share.share({ title: `Track my order from ${name}`, message: `Hey! Track my order from ${name} with ID #${order.orderId}.\n${url}` });
    } catch {
      toast.error("Failed to share link");
    }
  };
  const download = async () => {
    setDownloading(true);
    try {
      await shareInvoice({ order, profile, companyName, isQuick });
    } catch {
      toast.error("Failed to download invoice");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Screen edges={[]} background={tw.gray100} statusBarStyle="light">
      <View style={{ backgroundColor: status === "scheduled" ? tw.blue600 : tw.red600, paddingTop: insets.top }}>
        {header(order.restaurant, (
          <Pressable accessibilityRole="button" accessibilityLabel="Share" onPress={share} style={styles.navButton}><Share2 size={20} color="#ffffff" /></Pressable>
        ))}
        {["at_pickup", "ready", "on_way", "at_drop", "delivered"].includes(status) ? null : (
          <View style={{ paddingHorizontal: 16, paddingBottom: 16, alignItems: "center" }}>
            <Text heading style={styles.heroTitle}>{title}</Text>
            <View style={styles.pill}>
              <Text style={{ flexShrink: 1, fontSize: 14, lineHeight: 20, color: "#ffffff", textAlign: "center" }}>{subtitle}</Text>
              {status === "preparing" ? (
                <>
                  <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: "#ffffff" }} />
                  <Text style={{ fontSize: 14, color: "#ffc9c9" }}>On time</Text>
                </>
              ) : null}
              <Pressable accessibilityRole="button" accessibilityLabel="Refresh" onPress={tracking.refresh} hitSlop={12} style={{ marginLeft: 4 }}>
                {tracking.refreshing ? <Spinner size={16} /> : <RefreshCw size={16} color="#ffffff" />}
              </Pressable>
            </View>
          </View>
        )}
      </View>

      <ScrollView refreshControl={<ScreenRefreshControl />} contentContainerStyle={{ paddingBottom: insets.bottom + (quick ? 112 : 48) }}>
        {delivered || cancelled ? null : (
          <>
            <TrackingMap orderId={orderId} order={order} defaultAddress={defaultAddress} onEtaUpdate={tracking.updateEta} />
            {partners.length || RIDER_STATES.includes(status) ? null : <WaitingCard order={order} status={status} title={title} isQuick={isQuick} />}
          </>
        )}

        <View style={{ padding: 16, gap: 16 }}>
          {isAwaitingPayment(order) ? (
            <PaymentCard order={order} isQuick={isQuick} busy={busy} onPay={tracking.pay} onCancel={() => setDialog("cancel")} />
          ) : null}

          {otp ? (
            <View style={styles.otp}>
              <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 0.3, color: "#1447e6" }}>DELIVERY OTP</Text>
              <Text style={{ marginTop: 4, fontSize: 24, lineHeight: 32, fontWeight: "700", letterSpacing: 2.4, color: "#1c398e" }}>{otp}</Text>
              <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: "#1447e6" }}>Share this 4-digit OTP with your delivery partner at drop-off.</Text>
            </View>
          ) : null}

          {renderBeforeStatus?.({ order, status, delivered, cancelled })}

          <StatusCard status={status} title={title} subtitle={cancelled && order.cancellationReason ? order.cancellationReason : subtitle} />
          {partners.length ? <PartnersCard partners={partners} note={delivered ? null : order.note} /> : null}

          {delivered ? null : (
            <>
              <View style={[styles.card, styles.section]}>
                <Shield size={24} color={tw.gray600} />
                <Text style={[styles.sectionTitle, { flex: 1 }]}>Learn about delivery partner safety</Text>
                <ChevronRight size={20} color={tw.gray400} />
              </View>
              <View style={{ backgroundColor: "#fefce8", borderRadius: 14, padding: 16 }}>
                <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "500", textAlign: "center", color: "#894b00" }}>All your delivery details in one place 🚀</Text>
              </View>
            </>
          )}

          <View style={styles.card}>
            <Section
              Icon={User}
              title={order.userName || profile?.name || "Customer"}
              subtitle={order.userPhone || profile?.phone || defaultAddress?.phone || "Phone number not available"}
            />
            <Section divided iconNode={<CustomerPinIcon size={24} />} title="Delivery at Location" subtitle={addressText(order.address) || addressText(defaultAddress) || "Add delivery address"} />
            {delivered ? null : (
              <Section
                divided
                Icon={MessageSquare}
                title={order.note ? "Edit delivery instructions" : "Add delivery instructions"}
                subtitle={order.note}
                onPress={() => setDialog("note")}
              />
            )}
          </View>

          <PickupCard order={order} isQuick={isQuick} onOpenDetails={() => setDialog("details")} />
          {renderExtras?.({ order, status, delivered, cancelled, refresh: tracking.refresh })}

          {delivered ? (
            <View style={styles.card}>
              <Section
                Icon={Star}
                title={rated ? "View your ratings" : "Rate your experience"}
                subtitle={rated ? "You've already rated this order" : "Tell us how your experience was with the store and delivery partner"}
                onPress={() => setDialog("rating")}
              />
            </View>
          ) : null}
          {!accepted && !delivered && !cancelled ? (
            <View style={styles.card}><Section Icon={CircleSlash} title="Cancel order" onPress={() => setDialog("cancel")} /></View>
          ) : null}
          <View style={styles.card}>
            <Section Icon={Download} title="Download invoice" subtitle="Get a dynamic PDF invoice for this order" busy={downloading} onPress={download} />
          </View>
        </View>
      </ScrollView>

      {dialog === "cancel" ? (
        <CancelOrderDialog
          order={order}
          justPaid={confirmed}
          busy={busy === "cancel"}
          onClose={close}
          onConfirm={async (choice) => (await tracking.cancel(choice)) && close()}
        />
      ) : null}
      {dialog === "details" ? <OrderDetailsDialog order={order} onClose={close} /> : null}
      {dialog === "note" ? (
        <InstructionsDialog value={order.note} busy={busy === "note"} onClose={close} onSave={async (note) => (await tracking.saveNote(note)) && close()} />
      ) : null}
      {dialog === "rating" ? (
        <TrackingRatingDialog order={order} isQuick={isQuick} busy={busy === "rating"} onClose={close} onSubmit={async (rating) => (await tracking.rate(rating)) && close()} />
      ) : null}
      {tracking.notice && !dialog ? <NoticeDialog notice={tracking.notice} onClose={tracking.closeNotice} /> : null}
      {tracking.showConfirmation ? <Confirmation /> : null}
    </Screen>
  );
}

export default withScreenRefresh(withProtected(OrderTrackingScreen));

const styles = StyleSheet.create({
  nav: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12 },
  navButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  navTitle: { flex: 1, textAlign: "center", fontSize: 18, lineHeight: 28, fontWeight: "600", color: "#ffffff" },
  heroTitle: { marginBottom: 12, fontSize: 24, lineHeight: 32, fontWeight: "700", textAlign: "center", color: "#ffffff" },
  pill: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.2)" },
  card: { borderRadius: 14, backgroundColor: "#ffffff", ...shadow.sm },
  strong: { fontSize: 16, lineHeight: 24, fontWeight: "600", color: tw.gray900 },
  muted: { fontSize: 14, lineHeight: 20, color: tw.gray500 },
  caps: { fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 2.4 },
  section: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  sectionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: tw.gray100 },
  sectionTitle: { fontSize: 16, lineHeight: 24, fontWeight: "500", color: tw.gray900 },
  call: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  waiting: { marginHorizontal: 16, marginTop: 16, padding: 20, borderRadius: 32, borderWidth: 1, borderColor: "#d0fae5", backgroundColor: "#f5fef9", ...shadow.sm },
  waitingBadge: { maxWidth: 84, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 24, backgroundColor: "#d0fae5" },
  route: { flexDirection: "row", gap: 12, marginTop: 20, padding: 16, borderRadius: 24, backgroundColor: "rgba(255,255,255,0.9)" },
  routeDot: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  routeLine: { width: 0, height: 40, marginVertical: 8, borderWidth: 1, borderStyle: "dashed", borderColor: "#a4f4cf" },
  payment: { padding: 16, borderRadius: 14, borderWidth: 1, borderColor: "#fee685", backgroundColor: "#fffbeb", ...shadow.sm },
  payButton: { height: 36, paddingHorizontal: 16, borderRadius: 8, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  payOutline: { borderWidth: 1, borderColor: "#ffc9c9", backgroundColor: "#ffffff" },
  otp: { padding: 16, borderRadius: 14, borderWidth: 1, borderColor: "#dbeafe", backgroundColor: tw.blue50, ...shadow.sm },
  statusIcon: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, borderColor: tw.gray100, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  avatar: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: "#dbeafe", backgroundColor: tw.blue50, alignItems: "center", justifyContent: "center" },
  partnerTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: tw.blue50 },
  riderNote: { flexDirection: "row", gap: 8, marginHorizontal: 16, marginBottom: 16, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: "#dbeafe", backgroundColor: "rgba(239,246,255,0.5)" },
  source: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: tw.gray100, backgroundColor: "rgba(249,250,251,0.8)" },
  sourceIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  badge: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  vegBox: { width: 16, height: 16, borderRadius: 4, borderWidth: 1, borderColor: tw.green600, alignItems: "center", justifyContent: "center" },
  vegDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: tw.green600 },
  confirm: { ...StyleSheet.absoluteFill, zIndex: 50, alignItems: "center", justifyContent: "center", backgroundColor: "#ffffff" },
  confirmTick: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: "#22c55e", alignItems: "center", justifyContent: "center" },
});
