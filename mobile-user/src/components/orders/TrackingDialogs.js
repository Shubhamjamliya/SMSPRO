// Dialogs of the tracking page (web OrderTracking.jsx). Each one keeps its own draft and is
// mounted only while open, so it always starts from the current order.
import dayjs from "dayjs";
import { LinearGradient } from "expo-linear-gradient";
import { Check, MessageSquare, Shield, Star, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { tw } from "../../theme/tokens";
import { Dialog, inputFont, Text } from "../ui";
import { canChooseRefund, money } from "./orderUtils";
import Spinner from "./Spinner";

const RED = tw.red600;

function Title({ children, onClose, style }) {
  return (
    <View style={[styles.title, style]}>
      <Text heading style={styles.titleText}>{children}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12}>
        <X size={16} color={tw.gray500} />
      </Pressable>
    </View>
  );
}

function ActionButton({ title, busyTitle, busy, disabled, onPress, outline, style }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || busy}
      onPress={onPress}
      style={[styles.button, outline ? styles.buttonOutline : { backgroundColor: RED }, (disabled || busy) && { opacity: 0.5 }, style]}
    >
      {busy ? <Spinner size={16} /> : null}
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: outline ? tw.gray900 : "#ffffff" }}>{busy ? busyTitle : title}</Text>
    </Pressable>
  );
}

export function CancelOrderDialog({ order, justPaid, busy, onClose, onConfirm }) {
  const [reason, setReason] = useState("");
  const [refundTo, setRefundTo] = useState(order?.payment?.refund?.requestedMethod === "wallet" ? "wallet" : "gateway");
  const choose = canChooseRefund(order, justPaid);
  return (
    <Dialog visible onClose={onClose} dismissable={!busy} style={styles.dialog}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Title onClose={onClose}>Cancel Order</Title>
        <View style={{ paddingTop: 24, paddingHorizontal: 8, gap: 20 }}>
          {choose ? (
            <View style={styles.refund}>
              <View>
                <Text style={styles.label}>Refund method</Text>
                <Text style={styles.small}>Choose where you want your refund after cancellation.</Text>
              </View>
              {[
                ["wallet", "Wallet", "Amount will be added to your app wallet."],
                ["gateway", "Original payment method", "Refund back to Razorpay / UPI / card."],
              ].map(([value, label, text]) => (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: refundTo === value }}
                  disabled={busy}
                  onPress={() => setRefundTo(value)}
                  style={[styles.refundOption, refundTo === value && { borderColor: tw.red500 }]}
                >
                  <Text style={[styles.label, { color: refundTo === value ? "#82181a" : tw.gray700 }]}>{label}</Text>
                  <Text style={[styles.small, { color: tw.gray500, marginTop: 4 }]}>{text}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View>
            <Text style={[styles.label, { marginBottom: 8 }]}>Cancellation reason</Text>
            <TextInput
              multiline
        underlineColorAndroid="transparent"
              value={reason}
              onChangeText={setReason}
              editable={!busy}
              placeholder="e.g., Changed my mind, Wrong address, etc."
              placeholderTextColor={tw.gray400}
              style={[styles.input, { minHeight: 100, borderWidth: 2, borderColor: tw.gray300, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 12 }]}
            />
          </View>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <ActionButton outline title="Cancel" disabled={busy} onPress={onClose} style={{ flex: 1 }} />
            <ActionButton
              title="Confirm Cancellation"
              busyTitle="Cancelling..."
              busy={busy}
              disabled={!reason.trim()}
              onPress={() => onConfirm({ reason: reason.trim(), refundTo: choose ? refundTo : undefined })}
              style={{ flex: 1.4 }}
            />
          </View>
        </View>
      </ScrollView>
    </Dialog>
  );
}

export function NoticeDialog({ notice, onClose }) {
  return (
    <Dialog visible onClose={onClose} style={styles.dialog}>
      <Title onClose={onClose}>{notice.title}</Title>
      <Text style={{ fontSize: 14, lineHeight: 23, color: tw.gray600, marginTop: 24, marginBottom: 16 }}>{notice.message}</Text>
      <ActionButton title="OK" onPress={onClose} />
    </Dialog>
  );
}

function BillRow({ label, value, color }) {
  return (
    <View style={styles.between}>
      <Text style={{ fontSize: 14, lineHeight: 20, color: color || tw.gray600 }}>{label}</Text>
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: color || tw.gray900 }}>{value}</Text>
    </View>
  );
}

export function OrderDetailsDialog({ order, onClose }) {
  const { height } = useWindowDimensions();
  return (
    <Dialog visible onClose={onClose} style={[styles.dialog, { padding: 0, borderWidth: 0, borderRadius: 24, overflow: "hidden" }]}>
      <Title onClose={onClose} style={{ padding: 24, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: tw.gray100 }}>Order Details</Title>
      <ScrollView style={{ maxHeight: height * 0.6 }} contentContainerStyle={{ padding: 24, paddingTop: 24, gap: 24 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <View>
            <Text style={styles.caps}>DATE & TIME</Text>
            <Text style={styles.value}>{order.createdAt ? dayjs(order.createdAt).format("DD MMM YYYY, hh:mm a") : "N/A"}</Text>
          </View>
          <View style={{ width: 1, height: 32, backgroundColor: tw.gray100 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.caps}>STATUS</Text>
            <Text style={[styles.value, { fontWeight: "700", color: tw.green600 }]}>{String(order.status || "placed").replace(/_/g, " ").toUpperCase()}</Text>
          </View>
        </View>
        {order.note ? (
          <View style={styles.note}>
            <MessageSquare size={20} color={tw.red500} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.caps, { color: RED, fontWeight: "700", marginBottom: 4 }]}>DELIVERY INSTRUCTIONS</Text>
              <Text style={{ fontSize: 14, lineHeight: 23, fontWeight: "500", color: tw.gray800 }}>{order.note}</Text>
            </View>
          </View>
        ) : null}
        <View>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", letterSpacing: 0.7, color: tw.gray500, marginBottom: 12 }}>ORDER ITEMS</Text>
          <View style={{ gap: 16 }}>
            {order.items.map((item, index) => (
              <View key={index} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                <View style={styles.vegBox}><View style={styles.vegDot} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, lineHeight: 20, fontWeight: "600", color: tw.gray900 }}>{item.name}</Text>
                  {item.variantName ? <Text style={styles.itemSub}>{item.variantName}</Text> : null}
                  <Text style={styles.itemSub}>Quantity: {item.quantity}</Text>
                </View>
                <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "600", color: tw.gray900 }}>₹{money((item.price || 0) * (item.quantity || 0))}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={{ backgroundColor: tw.gray50, borderRadius: 14, padding: 16, gap: 12 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", letterSpacing: 0.7, color: tw.gray900 }}>BILL SUMMARY</Text>
          <BillRow label="Item Total" value={`₹${money(order.subtotal)}`} />
          {order.packagingFee > 0 ? <BillRow label="Packaging Charges" value={`₹${money(order.packagingFee)}`} /> : null}
          {order.platformFee > 0 ? <BillRow label="Platform Fee" value={`₹${money(order.platformFee)}`} /> : null}
          <BillRow label="Delivery Fee" value={`₹${money(order.deliveryFee)}`} />
          <BillRow label="Taxes & Charges (GST)" value={`₹${money(order.gst)}`} />
          {order.discount > 0 ? <BillRow label="Discount Applied" value={`-₹${money(order.discount)}`} color={tw.green600} /> : null}
          <View style={[styles.between, { paddingTop: 8, borderTopWidth: 1, borderTopColor: tw.gray200 }]}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: tw.gray900 }}>Total Amount</Text>
            <Text style={{ fontSize: 18, fontWeight: "700", color: tw.gray900 }}>₹{money(order.totalAmount)}</Text>
          </View>
        </View>
        {order.paymentMethod ? (
          <View style={[styles.between, { paddingHorizontal: 4 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Shield size={16} color={tw.gray600} />
              <Text style={{ fontSize: 14, fontWeight: "500", color: tw.gray600 }}>Payment Method</Text>
            </View>
            <Text style={{ fontSize: 14, fontWeight: "700", letterSpacing: 0.35, color: tw.gray900 }}>{String(order.paymentMethod).toUpperCase()}</Text>
          </View>
        ) : null}
      </ScrollView>
      <View style={{ padding: 24, borderTopWidth: 1, borderTopColor: tw.gray100 }}>
        <Pressable accessibilityRole="button" onPress={onClose} style={[styles.big, { backgroundColor: tw.gray900 }]}>
          <Text style={styles.bigText}>Okay</Text>
        </Pressable>
      </View>
    </Dialog>
  );
}

export function InstructionsDialog({ value, busy, onSave, onClose }) {
  const [text, setText] = useState(value || "");
  return (
    <Dialog visible onClose={onClose} dismissable={!busy} style={[styles.dialog, { borderRadius: 32, borderWidth: 0 }]}>
      <View style={styles.title}>
        <Text heading style={[styles.titleText, { color: tw.red500 }]}>Delivery Instructions</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12}><X size={16} color={tw.gray500} /></Pressable>
      </View>
      <Text style={{ fontSize: 14, lineHeight: 20, color: tw.gray500, marginTop: 24, marginBottom: 16 }}>
        Add instructions for the delivery partner to help them find your address or know where to leave your order.
      </Text>
      <TextInput
        multiline
        underlineColorAndroid="transparent"
        value={text}
        onChangeText={setText}
        placeholder="E.g. Ring the doorbell, leave at the front desk..."
        placeholderTextColor={tw.gray400}
        style={[styles.input, { minHeight: 120, fontSize: 16, borderWidth: 1, borderColor: tw.gray200, borderRadius: 14, backgroundColor: tw.gray50, marginBottom: 16 }]}
      />
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => onSave(text.trim())} style={busy && { opacity: 0.5 }}>
        <LinearGradient colors={[tw.red500, "#fe9a00"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.big}>
          {busy ? <Spinner size={20} /> : <Text style={styles.bigText}>Save Instructions</Text>}
        </LinearGradient>
      </Pressable>
    </Dialog>
  );
}

function RatingSection({ label, rating, onRating, text, onText, placeholder, divided }) {
  return (
    <View style={divided && { paddingTop: 12, borderTopWidth: 1, borderTopColor: tw.gray100 }}>
      <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: tw.gray900, marginBottom: 8 }}>{label} (out of 5)</Text>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 4, marginBottom: 8 }}>
        {[1, 2, 3, 4, 5].map((num) => {
          const on = (rating || 0) >= num;
          return (
            <Pressable key={num} accessibilityRole="button" accessibilityLabel={`${num} star${num > 1 ? "s" : ""}`} onPress={() => onRating(num)} style={{ padding: 4 }}>
              <Star size={32} color={on ? tw.yellow400 : tw.gray200} fill={on ? tw.yellow400 : "transparent"} />
            </Pressable>
          );
        })}
      </View>
      <TextInput
        multiline
        underlineColorAndroid="transparent"
        value={text}
        onChangeText={onText}
        placeholder={placeholder}
        placeholderTextColor={tw.gray400}
        style={[styles.input, { minHeight: 74, fontSize: 12, borderWidth: 2, borderColor: tw.gray100, borderRadius: 10, paddingVertical: 6 }]}
      />
    </View>
  );
}

export function TrackingRatingDialog({ order, isQuick, busy, onSubmit, onClose }) {
  const given = order.ratings || {};
  const hasRider = Boolean(order.deliveryPartnerId);
  const [restaurantRating, setRestaurantRating] = useState(given.restaurant?.rating || null);
  const [deliveryRating, setDeliveryRating] = useState(given.deliveryPartner?.rating || null);
  const [restaurantText, setRestaurantText] = useState(given.restaurant?.comment || "");
  const [deliveryText, setDeliveryText] = useState(given.deliveryPartner?.comment || "");
  const disabled = busy || !restaurantRating || (hasRider && !deliveryRating);
  return (
    <Dialog visible onClose={onClose} dismissable={!busy} style={[styles.dialog, { padding: 0, borderWidth: 0, borderRadius: 24, maxWidth: 384, overflow: "hidden" }]}>
      <LinearGradient colors={[RED, tw.red500]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ paddingHorizontal: 20, paddingVertical: 16 }}>
        <View style={[styles.between, { marginBottom: 4 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Star size={16} color="#ffffff" fill="#ffffff" />
            <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", color: "#ffffff" }}>Rate Your Experience</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12}><X size={16} color="rgba(255,255,255,0.8)" /></Pressable>
        </View>
        <Text style={{ fontSize: 12, lineHeight: 16, color: "rgba(255,255,255,0.9)" }}>{order.restaurant}</Text>
      </LinearGradient>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16, gap: 16 }}>
        <RatingSection
          label={isQuick ? "Store rating" : "Restaurant rating"}
          rating={restaurantRating}
          onRating={setRestaurantRating}
          text={restaurantText}
          onText={setRestaurantText}
          placeholder="Tell us what you liked (optional)"
        />
        {hasRider ? (
          <RatingSection
            divided
            label="Delivery partner rating"
            rating={deliveryRating}
            onRating={setDeliveryRating}
            text={deliveryText}
            onText={setDeliveryText}
            placeholder="How was the delivery? (optional)"
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={() => onSubmit({ restaurantRating, deliveryRating: hasRider ? deliveryRating : null, restaurantText: restaurantText.trim(), deliveryText: deliveryText.trim() })}
          style={disabled && { opacity: 0.5 }}
        >
          <LinearGradient colors={[RED, tw.red500]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.submit}>
            {busy ? <Spinner size={16} /> : <Check size={16} color="#ffffff" />}
            <Text style={styles.bigText}>{busy ? "Submitting..." : "Submit Ratings"}</Text>
          </LinearGradient>
        </Pressable>
        {!restaurantRating ? <Text style={{ fontSize: 9, textAlign: "center", color: tw.gray400 }}>Please select a rating to enable submission</Text> : null}
      </ScrollView>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  dialog: { backgroundColor: "#ffffff", borderColor: tw.slate200 },
  title: { flexDirection: "row", alignItems: "center", gap: 12 },
  titleText: { flex: 1, fontSize: 20, lineHeight: 28, fontWeight: "700", color: tw.gray900 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: tw.gray900 },
  small: { fontSize: 12, lineHeight: 16, color: tw.gray600 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  button: { height: 40, borderRadius: 8, paddingHorizontal: 12, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  buttonOutline: { borderWidth: 1, borderColor: tw.slate200, backgroundColor: "#ffffff" },
  refund: { gap: 12, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: "#ffc9c9", backgroundColor: "rgba(254,242,242,0.6)" },
  refundOption: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: tw.gray200, backgroundColor: "#ffffff" },
  input: { paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, color: tw.gray900, textAlignVertical: "top", ...inputFont },
  caps: { fontSize: 12, lineHeight: 16, letterSpacing: 0.6, color: tw.gray500 },
  value: { fontSize: 14, lineHeight: 20, fontWeight: "500", color: tw.gray900 },
  note: { flexDirection: "row", gap: 12, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: tw.red100, backgroundColor: "rgba(254,242,242,0.5)" },
  vegBox: { width: 20, height: 20, marginTop: 2, borderRadius: 4, borderWidth: 1, borderColor: tw.green600, alignItems: "center", justifyContent: "center" },
  vegDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: tw.green600 },
  itemSub: { fontSize: 14, lineHeight: 20, color: tw.gray500, marginTop: 2 },
  big: { height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  bigText: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#ffffff" },
  submit: { height: 40, borderRadius: 10, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
});
