// Port of DeliveryV2 components/modals/PickupActionModal.jsx (+ PickupActionRenderers): going to
// the pickup, "slide to reach", then bill photo (food / quick), photo + customer OTP (return
// pickup) or the 6-digit pickup OTP (porter) before "slide to pick up".
import { Image } from "expo-image";
import { ChefHat, ChevronDown, ChevronUp, MapPin, Package, RotateCcw, UserRound } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { getReturnPickupStopLabels, isMixedOrder, isReturnPickupTrip, normalizePickupPoints } from "../../lib/delivery/orderRouting";
import { isPorterActiveOrder } from "../../lib/delivery/porterTripFlow";
import { SLATE, Text } from "../kit";
import ActionSlider from "./ActionSlider";
import { CallButton, NavigateButton, OtpBoxes, PhotoCapture, TripSheet } from "./TripParts";

const FALLBACK_LOGO = "https://cdn-icons-png.flaticon.com/512/3170/3170733.png";
const BLUE = "#2F6BFF";

export default function PickupActionSheet({ order, status, isWithinRange, distanceToTarget, eta, onReachedPickup, onPickedUp, onMinimize }) {
  const isPorter = isPorterActiveOrder(order);
  const [showItems, setShowItems] = useState(false);
  const [billUrl, setBillUrl] = useState(null);
  const [otp, setOtp] = useState("");
  if (!order) return null;

  const isReturn = isReturnPickupTrip(order);
  const returnLabels = getReturnPickupStopLabels();
  const atPickup = status === "REACHED_PICKUP";
  const isQuick = String(order?.orderType || order?.serviceType || order?.type || "").trim().toLowerCase() === "quick";

  const name = isReturn
    ? order?.customerName || order?.userName || "Customer"
    : isQuick
      ? order?.storeName || order?.sellerName || order?.seller?.shopName || order?.seller?.name || "Seller store"
      : order?.restaurantName || order?.restaurant_name || order?.restaurantId?.restaurantName || order?.restaurantId?.name || "Restaurant";
  const address = isReturn
    ? order?.customerAddress || order?.deliveryAddress?.formattedAddress || "Customer address"
    : isQuick
      ? order?.storeAddress || order?.sellerAddress || order?.seller?.location?.address || order?.seller?.location?.formattedAddress || "Address not available"
      : order?.restaurantAddress || order?.restaurant_address || order?.restaurantLocation?.address || order?.pickup?.address || "Address not available";
  const phone = isQuick ? order?.storePhone || order?.sellerPhone || order?.seller?.phone || "" : order?.restaurantPhone || order?.restaurant_phone || order?.restaurantId?.phone || "";
  const logo = isQuick
    ? order?.storeImage || order?.seller?.logo || order?.seller?.image || FALLBACK_LOGO
    : order?.restaurantImage || order?.restaurant?.logo || order?.restaurant?.profileImage || FALLBACK_LOGO;
  const items = order.items || [];
  const points = normalizePickupPoints(order);
  const stops = points.length ? points : [{ id: "primary", pickupType: isQuick ? "quick" : "food", sourceName: name, address, phone }];
  const primary = stops[0];
  const pName = primary?.sourceName || name;
  const pAddress = primary?.address || address;
  const pPhone = primary?.phone || phone;
  const destLabel = isReturn ? "Customer" : isPorter ? "Pickup" : primary?.pickupType === "quick" ? "Store" : "Restaurant";
  const target = order.restaurantLocation || order.pickup || primary?.location;

  const canConfirm = isReturn ? Boolean(billUrl) && otp.length >= 4 : isPorter ? otp.length >= 6 : Boolean(billUrl);
  const lockedLabel = isReturn
    ? !billUrl && otp.length < 4 ? "Upload photo & enter OTP" : !billUrl ? "Upload return item photo" : "Enter customer OTP"
    : isPorter ? "Enter 6-digit pickup OTP" : "Upload bill to unlock";
  const hint = isReturn
    ? canConfirm ? "Swipe to confirm pickup" : "Complete photo + OTP to unlock"
    : isPorter
      ? canConfirm ? "Swipe to collect parcel" : "Enter customer OTP to unlock"
      : billUrl ? "Check the restaurant logo - Swipe to pick up" : "Capture bill to unlock swipe";
  const compact = isReturn && atPickup;

  return (
    <TripSheet onMinimize={onMinimize} compact={compact}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, borderBottomWidth: 1, borderBottomColor: SLATE[50], paddingBottom: 12, marginBottom: 14 }}>
        {!compact ? <Image source={{ uri: logo }} style={{ width: 56, height: 56, borderRadius: 16, borderWidth: 1, borderColor: SLATE[100] }} contentFit="cover" /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: compact ? 18 : 20, fontWeight: "700" }} numberOfLines={1}>{pName}</Text>
          {isReturn ? <Text style={[tag, { borderColor: "#FECACA", backgroundColor: "#FEF2F2", color: "#B91C1C" }]}>RETURN PICKUP</Text> : null}
          {isMixedOrder(order) ? <Text style={[tag, { borderColor: "#FEE2E2", backgroundColor: "#FEF2F2", color: "#DC2626" }]}>MIXED ORDER</Text> : null}
          <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1.2, marginTop: 6, color: atPickup ? "#16A34A" : "#EF4444" }}>
            {atPickup ? "REACHED LOCATION √" : `${Number.isFinite(distanceToTarget) ? (distanceToTarget / 1000).toFixed(1) : "--"} KM • ${eta || "--"} MIN TO ${destLabel.toUpperCase()}`}
          </Text>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <CallButton phone={pPhone} tone={isReturn ? "red" : "green"} />
          <NavigateButton location={target} address={pAddress} color={isReturn ? "#DC2626" : "#111827"} />
        </View>
      </View>

      {!compact ? (
        <View style={{ gap: 8, marginBottom: 14 }}>
          {stops.map((p, i) => {
            const quick = p.pickupType === "quick";
            const label = isReturn ? returnLabels.pickupLabel : quick ? "Store Pickup" : "Restaurant Pickup";
            const tone = isReturn || quick ? { fg: "#DC2626", bg: "#FEF2F2", border: "#FEE2E2" } : { fg: "#16A34A", bg: "#F0FDF4", border: "#DCFCE7" };
            return (
              <View key={p.id || i} style={{ borderRadius: 12, borderWidth: 1, borderColor: SLATE[100], backgroundColor: "rgba(248,250,252,0.8)", padding: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", borderRadius: 999, borderWidth: 1, borderColor: tone.border, backgroundColor: tone.bg, paddingHorizontal: 10, paddingVertical: 3 }}>
                  <MapPin size={13} color={tone.fg} />
                  <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1, color: tone.fg }}>{(stops.length > 1 ? `${label} ${i + 1}` : label).toUpperCase()}</Text>
                </View>
                <Text style={{ fontSize: 16, fontWeight: "700", marginTop: 10 }}>{p.sourceName || pName}</Text>
                {p.phone || pPhone ? <Text style={{ fontSize: 14, fontWeight: "600", color: SLATE[700], marginTop: 2 }}>{p.phone || pPhone}</Text> : null}
                <Text style={{ fontSize: 14, color: SLATE[500], marginTop: 2, lineHeight: 20 }}>{p.address || pAddress || "Address not available"}</Text>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={{ gap: 14 }}>
        {!atPickup ? (
          <View>
            <Text style={[hintStyle, { color: isWithinRange ? "#16A34A" : "#EF4444" }]}>{isWithinRange ? "READY - SWIPE TO CONFIRM ARRIVAL" : "GET CLOSER TO PICKUP POINT"}</Text>
            <ActionSlider label="Slide to Reach" lockedLabel={isReturn ? "Get closer to customer" : "Get closer to pickup point"} successLabel="Reached!" disabled={!isWithinRange} onConfirm={onReachedPickup} />
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {isReturn ? (
              <View style={{ borderRadius: 12, borderWidth: 1, borderColor: "#FECACA", backgroundColor: "rgba(254,242,242,0.6)", padding: 12, gap: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ width: 32, height: 32, borderRadius: 12, backgroundColor: "#DC2626", alignItems: "center", justifyContent: "center" }}>
                    <RotateCcw size={16} color="#fff" />
                  </View>
                  <View>
                    <Text style={{ fontSize: 9, fontWeight: "700", letterSpacing: 1.2, color: "#DC2626" }}>RETURN PICKUP VERIFICATION</Text>
                    <Text style={{ fontSize: 12, fontWeight: "600", color: SLATE[700] }}>Ask customer for 4-digit handover code</Text>
                  </View>
                </View>
                <OtpBoxes value={otp} onChange={setOtp} length={4} />
                <Text style={{ textAlign: "center", fontSize: 9, fontWeight: "700", letterSpacing: 1.2 }}>
                  <Text style={{ fontSize: 9, fontWeight: "700", color: billUrl ? "#16A34A" : SLATE[400] }}>{billUrl ? "✓" : "○"} PHOTO   </Text>
                  <Text style={{ fontSize: 9, fontWeight: "700", color: otp.length >= 4 ? "#16A34A" : SLATE[400] }}>{otp.length >= 4 ? "✓" : "○"} OTP</Text>
                </Text>
                <PhotoCapture folder="appzeto/delivery/bills" uploaded={billUrl} onUploaded={setBillUrl} label="Photo" tone="red" />
              </View>
            ) : isPorter ? (
              <View style={{ borderRadius: 12, borderWidth: 1, borderColor: "rgba(47,107,255,0.25)", backgroundColor: "rgba(47,107,255,0.05)", padding: 12, gap: 12 }}>
                <View>
                  <Text style={{ fontSize: 9, fontWeight: "700", letterSpacing: 1.2, color: BLUE }}>PARCEL PICKUP OTP</Text>
                  <Text style={{ fontSize: 12, fontWeight: "600", color: SLATE[700] }}>Ask the customer for their 6-digit code</Text>
                </View>
                <OtpBoxes value={otp} onChange={setOtp} length={6} color={BLUE} border="rgba(47,107,255,0.3)" />
                <Text style={{ textAlign: "center", fontSize: 9, fontWeight: "700", letterSpacing: 1.2, color: otp.length >= 6 ? "#16A34A" : SLATE[400] }}>
                  {otp.length >= 6 ? "✓ OTP READY" : `${otp.length}/6 DIGITS`}
                </Text>
              </View>
            ) : (
              <PhotoCapture folder="appzeto/delivery/bills" uploaded={billUrl} onUploaded={setBillUrl} label="Bill" />
            )}
            <View>
              <Text style={[hintStyle, { color: canConfirm ? "#16A34A" : isReturn || isPorter ? "#EF4444" : SLATE[400] }]}>{hint.toUpperCase()}</Text>
              <ActionSlider
                label={isReturn ? "Slide to Confirm Pickup" : isPorter ? "Slide to Collect Parcel" : "Slide to Pick Up"}
                lockedLabel={lockedLabel}
                successLabel="Picked Up!"
                disabled={!canConfirm}
                onConfirm={() => onPickedUp(billUrl, { otp, customerOtp: otp, pickupImages: billUrl ? [billUrl] : [] })}
              />
            </View>
          </View>
        )}

        {order?.note ? (
          <View style={{ backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FEE2E2", borderRadius: 12, padding: 12, flexDirection: "row", gap: 10 }}>
            {isReturn ? <UserRound size={16} color="#EF4444" /> : <ChefHat size={18} color="#EF4444" />}
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 9, fontWeight: "700", letterSpacing: 1.2, color: "#DC2626", marginBottom: 2 }}>{isReturn ? "RETURN REASON" : "USER INSTRUCTIONS"}</Text>
              <Text style={{ fontSize: 14, fontWeight: "700", color: SLATE[800] }}>{`"${order.note}"`}</Text>
            </View>
          </View>
        ) : null}

        <Pressable onPress={() => setShowItems((v) => !v)} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: SLATE[50], borderRadius: 12, padding: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Package size={16} color={SLATE[400]} />
            <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1.2 }}>{`ORDER DETAILS (${items.length || 0})`}</Text>
          </View>
          {showItems ? <ChevronDown size={16} color={SLATE[700]} /> : <ChevronUp size={16} color={SLATE[700]} />}
        </Pressable>
        {showItems
          ? items.map((it, i) => (
              <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 10, borderBottomWidth: i === items.length - 1 ? 0 : 1, borderBottomColor: SLATE[50] }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: SLATE[700], flex: 1 }}>{it.name || "Item Name"}</Text>
                <Text style={{ fontSize: 12, fontWeight: "700", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3, overflow: "hidden", color: isReturn ? "#DC2626" : "#16A34A", backgroundColor: isReturn ? "#FEF2F2" : "#F0FDF4" }}>x{it.quantity || 1}</Text>
              </View>
            ))
          : null}
      </View>
    </TripSheet>
  );
}

const tag = { alignSelf: "flex-start", marginTop: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, fontSize: 9, fontWeight: "700", letterSpacing: 1.2, overflow: "hidden" };
const hintStyle = { textAlign: "center", fontSize: 10, fontWeight: "700", letterSpacing: 1.2, marginBottom: 10 };
