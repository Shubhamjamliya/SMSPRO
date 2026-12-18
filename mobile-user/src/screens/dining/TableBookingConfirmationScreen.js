// Check and confirm a table booking (web Food/pages/user/dining/TableBookingConfirmation.jsx).
// On the web "Add special request" and "Edit" do nothing; here the first opens a text box (the
// booking already has a field for it) and the second opens the profile form.
import { router } from "expo-router";
import { ArrowLeft, Calendar, ChevronRight, Edit2, Info, MapPin, ShieldCheck, Ticket, Users } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createBooking } from "../../api";
import DashedLine from "../../components/orders/DashedLine";
import { BottomSheet, inputFont, Screen, Text, toast } from "../../components/ui";
import { useCompanyName } from "../../context/AppSettingsContext";
import { useProfile } from "../../context/ProfileContext";
import { useAppBack } from "../../navigation/back";
import { shadow, tw } from "../../theme/tokens";
import { clearBookingDraft, formatBookingLocation, formatDayMonth, getNavState, NAV_KEYS, navigateWithState, readBookingDraft } from "./diningLib";

const ORANGE = "#FF6A00";
const termsOf = (company) => [
  "Please arrive 15 minutes prior to your reservation time.",
  "Booking valid for the specified number of guests entered during reservation",
  "Cover charges upon entry are subject to the discretion of the restaurant",
  "House rules are to be observed at all times",
  "Special requests will be accommodated at the restaurant's discretion",
  `Offers can be availed only by paying via ${company}`,
  "Cover charges cannot be refunded if slot is cancelled within 30 minutes of slot start time",
  "Additional service charges on the bill are at the restaurant's discretion",
];
const Divider = ({ children }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginTop: 16, marginBottom: 12 }}>
    <View style={styles.line} />
    <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 1, color: tw.slate400 }}>{children}</Text>
    <View style={styles.line} />
  </View>
);
const Policy = ({ Icon, color, title, slot }) => (
  <View style={[styles.card, styles.row, { padding: 16, marginBottom: 8 }]}>
    <Icon size={20} color={color} />
    <View style={{ flex: 1 }}>
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: tw.gray800 }}>{title}</Text>
      <Text style={{ fontSize: 12, lineHeight: 16, color: tw.slate400 }}>Valid till {slot}, today</Text>
    </View>
    <ChevronRight size={16} color={tw.slate300} />
  </View>
);

export default function TableBookingConfirmationScreen() {
  const insets = useSafeAreaInsets();
  const goBack = useAppBack();
  const company = useCompanyName();
  const { userProfile: user } = useProfile();
  const [{ restaurant, guests, date, timeSlot }] = useState(() => getNavState(NAV_KEYS.confirmation) || readBookingDraft() || {});
  const [request, setRequest] = useState("");
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!restaurant) router.replace("/food/dining");
  }, [restaurant]);
  if (!restaurant) return null;

  const confirm = async () => {
    setBusy(true);
    try {
      const res = await createBooking({ restaurant: restaurant._id || restaurant.id, restaurantRef: restaurant, userRef: user, guests, date, timeSlot, specialRequest: request.trim() });
      toast.success("Table booked successfully!");
      clearBookingDraft();
      navigateWithState("/food/dining/book-success", NAV_KEYS.success, { booking: res.data }, { replace: true });
    } catch (err) {
      toast.error(err?.message || "Failed to confirm booking");
      setBusy(false);
    }
  };
  return (
    <Screen edges={[]} background={tw.slate50} statusBarStyle="light">
      <View style={[styles.header, { paddingTop: 16 + insets.top }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8} onPress={goBack} style={{ padding: 4 }}><ArrowLeft size={24} color="#ffffff" /></Pressable>
        <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "600", color: "#ffffff" }}>Reach the restaurant 15 minutes before your booking time for a hassle-free experience</Text>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, paddingBottom: 120 + insets.bottom }}>
        <View style={[styles.card, { padding: 16, marginBottom: 16 }]}>
          <View style={styles.row}>
            <View style={styles.icon}><Calendar size={20} color={ORANGE} /></View>
            <View>
              <Text style={styles.strong}>{formatDayMonth(new Date(date))} at {timeSlot}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}><Users size={16} color={tw.gray500} /><Text style={{ fontSize: 14, lineHeight: 20, color: tw.gray500 }}>{guests} guests</Text></View>
            </View>
          </View>
          <DashedLine color={tw.slate100} style={{ marginVertical: 16 }} />
          <View style={styles.row}>
            <View style={styles.icon}><MapPin size={20} color={tw.red500} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.strong}>{restaurant.name}</Text>
              <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 12, lineHeight: 16, color: tw.gray500 }}>{formatBookingLocation(restaurant.location)}</Text>
            </View>
          </View>
          <DashedLine color={tw.slate100} style={{ marginVertical: 16 }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Ticket size={20} color="#9810fa" /><Text style={{ fontSize: 14, fontWeight: "700", color: "#9810fa" }}>10% cashback</Text></View>
        </View>

        <Pressable accessibilityRole="button" onPress={() => setWriting(true)} style={[styles.card, styles.row, { padding: 16, alignItems: "center" }]}>
          <View style={[styles.icon, { backgroundColor: tw.slate100 }]}><Info size={20} color={tw.slate600} /></View>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.gray700 }}>{request.trim() || "Add special request"}</Text>
          <ChevronRight size={20} color={tw.slate400} />
        </Pressable>

        <Divider>GUEST PREFERENCES</Divider>
        <Policy Icon={Edit2} color={ORANGE} title="Modification available" slot={timeSlot} />
        <Policy Icon={ShieldCheck} color="#ff6467" title="Cancellation available" slot={timeSlot} />

        <Divider>YOUR DETAILS</Divider>
        <View style={[styles.card, styles.row, { padding: 20, alignItems: "center" }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.strong}>{user?.name || "Guest"}</Text>
            <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: tw.slate400 }}>{user?.phone || user?.email || ""}</Text>
          </View>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push("/profile/edit")}><Text style={{ fontSize: 14, fontWeight: "700", color: tw.red500 }}>Edit</Text></Pressable>
        </View>

        <Divider>TERMS AND CONDITIONS</Divider>
        <View style={[styles.card, { padding: 20, gap: 16 }]}>
          {termsOf(company).map((term) => (
            <View key={term} style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: tw.slate300 }} />
              <Text style={{ flex: 1, fontSize: 12, lineHeight: 19.5, fontWeight: "500", color: tw.slate600 }}>{term}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: 16 + insets.bottom }]}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={confirm} style={[styles.button, busy && { opacity: 0.5 }]}><Text style={{ fontSize: 18, fontWeight: "700", color: "#ffffff" }}>{busy ? "Confirming..." : "Confirm your seat"}</Text></Pressable>
      </View>
      <BottomSheet visible={writing} onClose={() => setWriting(false)} style={{ backgroundColor: "#ffffff" }}>
        <View style={{ padding: 16, gap: 16 }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: tw.gray900 }}>Add special request</Text>
          <TextInput value={request} onChangeText={setRequest} multiline maxLength={500} autoFocus style={[inputFont, styles.input]} />
          <Pressable accessibilityRole="button" onPress={() => setWriting(false)} style={[styles.button, { height: 48 }]}><Text style={{ fontSize: 16, fontWeight: "700", color: "#ffffff" }}>Done</Text></Pressable>
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 16, backgroundColor: ORANGE },
  card: { borderRadius: 24, borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff", ...shadow.sm },
  row: { flexDirection: "row", gap: 12 },
  icon: { width: 36, height: 36, borderRadius: 14, backgroundColor: "#fef2f2", alignItems: "center", justifyContent: "center" },
  strong: { fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.gray900 },
  line: { flex: 1, height: 1, backgroundColor: tw.slate200 },
  input: { minHeight: 110, borderRadius: 14, backgroundColor: tw.slate50, padding: 14, fontSize: 14, color: tw.slate900, textAlignVertical: "top" },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopWidth: 1, borderTopColor: tw.slate100, backgroundColor: "#ffffff", paddingHorizontal: 16, paddingTop: 16, boxShadow: "0px -10px 30px rgba(0,0,0,0.05)" },
  button: { height: 56, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "#ef4444" },
});
