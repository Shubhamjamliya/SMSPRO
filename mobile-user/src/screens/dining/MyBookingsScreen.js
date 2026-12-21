// Table bookings (web Food/pages/user/dining/MyBookings.jsx).
import { router } from "expo-router";
import { ArrowLeft, Calendar, Clock, MapPin, Star, Users, Utensils, X } from "lucide-react-native";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { createReview, getBookings } from "../../api";
import DiningLoader from "../../components/dining/DiningLoader";
import { useLoad } from "../../components/kit";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { AppImage, Dialog, inputFont, Screen, Text, toast } from "../../components/ui";
import { useAppBack } from "../../navigation/back";
import { withProtected } from "../../navigation/Protected";
import { shadow, tw } from "../../theme/tokens";
import { formatBookingLocation, formatDayMonth } from "./diningLib";

const CONFIRMED = ["Confirmed", "#dcfce7", "#008236"];
const STATUS = {
  pending: ["Pending", "#fef3c6", "#bb4d00"],
  confirmed: CONFIRMED,
  accepted: CONFIRMED,
  "checked-in": ["Checked-in", "#fef2f2", "#e7000b"],
  completed: ["Completed", "#dbeafe", "#1447e6"],
  cancelled: ["Cancelled", "#ffe2e2", "#c10007"],
};

function ReviewDialog({ booking, onClose }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!comment.trim()) return toast.error("Please add a comment");
    setBusy(true);
    try {
      await createReview({ bookingId: booking._id, rating, comment: comment.trim() });
      toast.success("Review submitted! Thank you for your feedback.");
      onClose();
    } catch (err) {
      toast.error(err?.message || "Failed to submit review");
      setBusy(false);
    }
    return undefined;
  };
  return (
    <Dialog visible onClose={onClose} style={{ backgroundColor: "#ffffff", borderRadius: 32, borderWidth: 0, padding: 0, overflow: "hidden" }}>
      <View style={styles.dialogHead}>
        <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "700", color: tw.slate900 }}>Review your experience</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={onClose} style={{ padding: 8 }}><X size={20} color={tw.slate400} /></Pressable>
      </View>
      <View style={{ padding: 24, gap: 24 }}>
        <View style={{ alignItems: "center", gap: 12 }}>
          <Text style={{ textAlign: "center", fontSize: 14, lineHeight: 20, fontWeight: "500", color: tw.slate500 }}>How was your visit to {booking.restaurant?.name}?</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} stars`} onPress={() => setRating(n)} style={{ padding: 4 }}><Star size={40} color={n <= rating ? "#fdc700" : tw.slate200} fill={n <= rating ? "#fdc700" : "none"} /></Pressable>
            ))}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: tw.slate700 }}>Share your feedback</Text>
          <TextInput value={comment} onChangeText={setComment} multiline placeholder="Write about the food, service, and atmosphere..." placeholderTextColor={tw.gray400} style={[inputFont, styles.input]} />
        </View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={submit} style={[styles.submit, busy && { opacity: 0.5 }]}><Text style={{ fontSize: 14, fontWeight: "700", color: "#ffffff" }}>{busy ? "Submitting..." : "Submit Review"}</Text></Pressable>
      </View>
    </Dialog>
  );
}

const Tag = ({ Icon, children }) => (
  <View style={styles.tag}><Icon size={12} color={tw.gray600} /><Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "700", color: tw.gray600 }}>{children}</Text></View>
);
function BookingCard({ booking, onReview }) {
  const place = booking.restaurant || {};
  const [label, background, color] = STATUS[String(booking.status || "").toLowerCase()] || [String(booking.status || "unknown"), tw.slate100, tw.slate700];
  return (
    <View style={styles.card}>
      <View style={styles.photo}>{place.image ? <AppImage src={place.image} width={80} placeholderType="none" style={{ width: 80, height: 80 }} /> : null}</View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <Text heading numberOfLines={1} style={{ flex: 1, fontSize: 16, lineHeight: 24, fontWeight: "700", color: tw.gray900 }}>{place.name}</Text>
          <View style={{ borderRadius: 8, backgroundColor: background, paddingHorizontal: 8, paddingVertical: 2 }}><Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", color }}>{label}</Text></View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}><MapPin size={12} color={tw.gray500} /><Text numberOfLines={1} style={{ flex: 1, fontSize: 12, lineHeight: 16, color: tw.gray500 }}>{formatBookingLocation(place.location)}</Text></View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 6, marginTop: 12 }}>
          <Tag Icon={Calendar}>{formatDayMonth(new Date(booking.date))}</Tag>
          <Tag Icon={Clock}>{booking.timeSlot}</Tag>
          <Tag Icon={Users}>{booking.guests} Guests</Tag>
        </View>
        {booking.status === "completed" ? <Pressable accessibilityRole="button" onPress={onReview} style={styles.review}><Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "700", color: "#e7000b" }}>RATE & REVIEW</Text></Pressable> : null}
      </View>
    </View>
  );
}

function MyBookingsScreen() {
  const goBack = useAppBack();
  const { data, loading } = useLoad(async () => (await getBookings()).data || []);
  const [reviewing, setReviewing] = useState(null);
  if (loading && !data) return <DiningLoader />;
  return (
    <Screen background={tw.slate50}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={10} onPress={goBack}><ArrowLeft size={24} color={tw.gray700} /></Pressable>
        <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "600", color: tw.gray800 }}>My Table Bookings</Text>
      </View>
      <FlatList
        data={data || []}
        keyExtractor={(b) => b._id}
        refreshControl={<ScreenRefreshControl />}
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}
        renderItem={({ item }) => <BookingCard booking={item} onReview={() => setReviewing(item)} />}
        ListEmptyComponent={
          <View style={{ alignItems: "center", paddingVertical: 80 }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, marginBottom: 16, backgroundColor: tw.slate100, alignItems: "center", justifyContent: "center" }}><Utensils size={32} color={tw.slate300} /></View>
            <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", color: tw.gray800 }}>No bookings yet</Text>
            <Text style={{ marginTop: 8, textAlign: "center", fontSize: 14, lineHeight: 20, color: tw.gray500 }}>Book your favorite restaurant for a great dining experience!</Text>
            <Pressable accessibilityRole="button" onPress={() => router.navigate("/food/dining")} style={styles.bookButton}><Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "700", color: "#ffffff" }}>Book a table</Text></Pressable>
          </View>
        }
      />
      {reviewing ? <ReviewDialog booking={reviewing} onClose={() => setReviewing(null)} /> : null}
    </Screen>
  );
}
export default withProtected(withScreenRefresh(MyBookingsScreen));

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 16, backgroundColor: "#ffffff", padding: 16, ...shadow.sm },
  card: { flexDirection: "row", alignItems: "flex-start", gap: 16, borderRadius: 24, borderWidth: 1, borderColor: tw.slate100, backgroundColor: "#ffffff", padding: 16, ...shadow.sm },
  photo: { width: 80, height: 80, borderRadius: 14, overflow: "hidden", backgroundColor: tw.slate100 },
  tag: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 10, backgroundColor: tw.slate100, paddingHorizontal: 8, paddingVertical: 2 },
  review: { marginTop: 12, alignItems: "center", borderRadius: 10, borderWidth: 1, borderColor: "#ffe2e2", backgroundColor: "#fef2f2", paddingVertical: 8 },
  bookButton: { marginTop: 24, borderRadius: 14, backgroundColor: tw.red500, paddingHorizontal: 24, paddingVertical: 10, boxShadow: "0px 10px 15px rgba(255,201,201,0.8)" },
  dialogHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 24, borderBottomWidth: 1, borderBottomColor: tw.slate100 },
  input: { height: 128, borderRadius: 24, backgroundColor: tw.slate50, padding: 16, fontSize: 14, color: tw.slate900, textAlignVertical: "top" },
  submit: { height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: tw.red500 },
});
