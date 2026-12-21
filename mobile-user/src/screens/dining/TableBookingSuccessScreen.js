// Booking ticket (web Food/pages/user/dining/TableBookingSuccess.jsx).
import { router } from "expo-router";
import { Calendar, CheckCircle2, Clock, Home, List, MapPin, Share2, Users } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import FadeInUp from "../../components/account/FadeInUp";
import DashedLine from "../../components/orders/DashedLine";
import { AppImage, Confetti, Screen, Text } from "../../components/ui";
import { useCompanyName } from "../../context/AppSettingsContext";
import { tw } from "../../theme/tokens";
import { formatBookingLocation, formatDayMonthYear, getNavState, NAV_KEYS } from "./diningLib";

const ORANGE = "#FF6A00";
const Field = ({ label, Icon, value, children }) => (
  <View style={{ width: "50%", gap: 4 }}>
    <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.5, color: tw.slate400 }}>{label}</Text>
    {children || <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon size={16} color={tw.red500} /><Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.gray800 }}>{value}</Text></View>}
  </View>
);

export default function TableBookingSuccessScreen() {
  const insets = useSafeAreaInsets();
  const company = useCompanyName();
  const [booking] = useState(() => getNavState(NAV_KEYS.success)?.booking);
  useEffect(() => {
    if (!booking) router.replace("/food/dining");
  }, [booking]);
  if (!booking) return null;

  const pending = booking.status === "pending";
  const place = booking.restaurant || {};
  const date = formatDayMonthYear(new Date(booking.date));
  const share = () => Share.share({ message: `${place.name}\n${date}, ${booking.timeSlot}, ${booking.guests} People\nBooking ID: ${booking.bookingId}` }).catch(() => {});
  return (
    <Screen background="#ffffff">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 24, paddingBottom: 32 + insets.bottom }}>
        <FadeInUp from={0} style={styles.circle}><CheckCircle2 size={48} color={ORANGE} /></FadeInUp>
        <FadeInUp from={20} delay={200} style={{ alignItems: "center", gap: 8, marginBottom: 40 }}>
          <Text heading style={{ fontSize: 30, lineHeight: 36, fontWeight: "700", color: tw.gray900 }}>{pending ? "Booking Requested!" : "Seat Confirmed!"}</Text>
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "500", letterSpacing: 0.4, color: tw.gray500 }}>{pending ? "Awaiting restaurant's approval" : "Your table is ready for you"}</Text>
          <View style={styles.id}><Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 1.2, color: ORANGE }}>BOOKING ID: {booking.bookingId}</Text></View>
        </FadeInUp>
        <FadeInUp from={30} delay={400} style={styles.ticket}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <View style={styles.photo}>{place.image ? <AppImage src={place.image} width={56} placeholderType="none" style={{ width: 54, height: 54, borderRadius: 14, overflow: "hidden" }} /> : null}</View>
            <View style={{ flex: 1 }}>
              <Text heading numberOfLines={1} style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", color: tw.gray900 }}>{place.name}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}><MapPin size={12} color={tw.gray400} /><Text numberOfLines={1} style={{ flex: 1, fontSize: 12, lineHeight: 16, color: tw.gray400 }}>{formatBookingLocation(place.location)}</Text></View>
            </View>
          </View>
          <DashedLine color={tw.slate200} style={{ marginTop: 24 }} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 16, paddingVertical: 24 }}>
            <Field label="DATE" Icon={Calendar} value={date} />
            <Field label="TIME" Icon={Clock} value={booking.timeSlot} />
            <Field label="GUESTS" Icon={Users} value={`${booking.guests} People`} />
            <Field label="STATUS">
              <View style={[styles.status, pending ? { backgroundColor: "#fef3c6", borderColor: "#fee685" } : { backgroundColor: "#d0fae5", borderColor: "#a4f4cf" }]}>
                <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", color: pending ? "#bb4d00" : "#007a55" }}>{String(booking.status || "pending").toUpperCase()}</Text>
              </View>
            </Field>
          </View>
          <DashedLine color={tw.slate200} style={{ marginBottom: 24 }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#4f39f6" }} />
            <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#4f39f6" }}>10% Cashback with {company} Pay</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Share booking" hitSlop={10} onPress={share}><Share2 size={20} color="#4f39f6" /></Pressable>
          </View>
          <View style={[styles.hole, { left: -13 }]} />
          <View style={[styles.hole, { right: -13 }]} />
        </FadeInUp>
        <FadeInUp from={0} delay={600} style={{ marginTop: 48, width: "100%", maxWidth: 384, gap: 12 }}>
          <Pressable accessibilityRole="button" onPress={() => router.replace("/food/bookings")} style={[styles.button, { backgroundColor: tw.red500 }]}><List size={20} color="#ffffff" /><Text style={{ fontSize: 18, fontWeight: "700", color: "#ffffff" }}>View My Bookings</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.dismissTo("/food")} style={[styles.button, { borderWidth: 2, borderColor: tw.slate100 }]}><Home size={20} color={tw.slate600} /><Text style={{ fontSize: 18, fontWeight: "700", color: tw.slate600 }}>Go to Home</Text></Pressable>
        </FadeInUp>
        <Text style={{ marginTop: 32, textAlign: "center", fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 1, color: tw.slate300 }}>SHOW THIS TICKET AT THE RESTAURANT FOR A SMOOTH ENTRY</Text>
      </ScrollView>
      <Confetti />
    </Screen>
  );
}

const styles = StyleSheet.create({
  circle: { width: 80, height: 80, borderRadius: 40, marginBottom: 24, backgroundColor: "#fef2f2", alignItems: "center", justifyContent: "center" },
  id: { marginTop: 8, borderRadius: 999, borderWidth: 1, borderColor: "rgba(255,106,0,0.2)", backgroundColor: "#fef2f2", paddingHorizontal: 16, paddingVertical: 4 },
  ticket: { width: "100%", maxWidth: 384, borderRadius: 32, borderWidth: 1, borderColor: tw.slate100, backgroundColor: tw.slate50, padding: 24, overflow: "hidden" },
  photo: { width: 64, height: 64, borderRadius: 24, borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff", padding: 4 },
  status: { alignSelf: "flex-start", borderRadius: 10, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  hole: { position: "absolute", top: "50%", width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff" },
  button: { height: 56, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 24 },
});
