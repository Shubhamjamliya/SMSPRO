// Guests, date and time of a table booking (web Food/pages/user/dining/TableBooking.jsx).
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams } from "expo-router";
import { ArrowLeft, Check, ChevronDown } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getOutletTimingsByRestaurantId, getRestaurantBySlug } from "../../api";
import DiningLoader from "../../components/dining/DiningLoader";
import { useLoad } from "../../components/kit";
import { BottomSheet, Screen, Text, toast } from "../../components/ui";
import { useAppBack } from "../../navigation/back";
import { formatDayMonth, formatTimeValue, getNavState, getWeekdayName, NAV_KEYS, navigateWithState, saveBookingDraft } from "./diningLib";

const PAGE = "#f5f6fb";
const LEAD_MINUTES = 15;

function minutesOf(value) {
  const match = String(value || "").trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!match || (!match[2] && !match[3])) return null;
  const hour = match[3] ? (Number(match[1]) % 12) + (match[3].toLowerCase() === "pm" ? 12 : 0) : Number(match[1]);
  return hour * 60 + Number(match[2] || 0);
}
function slotsOf(timing) {
  const opens = minutesOf(timing.openingTime);
  const closes = minutesOf(timing.closingTime);
  if (opens === null || closes === null) return [];
  const end = closes > opens ? closes : opens + 240;
  const slots = [];
  for (let at = opens; at <= end && slots.length < 48; at += 30) {
    slots.push(formatTimeValue(`${String(Math.floor((at % 1440) / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`));
  }
  return slots;
}
const mealOf = (slot) => (minutesOf(slot) < 17 * 60 ? "lunch" : "dinner");
const maxGuestsOf = (r) => Math.max(1, Math.floor([r?.diningSettings?.maxGuests, r?.maxGuests, r?.pendingDiningRequest?.maxGuests].map(Number).find((n) => n > 0) || 10));
const threeDays = () =>
  [0, 1, 2].map((i) => {
    const date = new Date();
    date.setDate(date.getDate() + i);
    return date;
  });

function GuestPicker({ visible, max, value, onPick, onClose }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} style={{ backgroundColor: "#ffffff" }}>
      <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ padding: 16 }}>
        <Text style={{ fontSize: 14, fontWeight: "500", color: "#2f3545", marginBottom: 8 }}>Select number of guests</Text>
        {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
          <Pressable key={n} accessibilityRole="radio" accessibilityState={{ selected: n === value }} onPress={() => onPick(n)} style={styles.option}>
            <Text style={{ flex: 1, fontSize: 16, fontWeight: n === value ? "600" : "400", color: n === value ? "#d64f63" : "#404040" }}>{n}</Text>
            {n === value ? <Check size={18} color="#d64f63" /> : null}
          </Pressable>
        ))}
      </ScrollView>
    </BottomSheet>
  );
}

export default function TableBookingScreen() {
  const { slug } = useLocalSearchParams();
  const goBack = useAppBack();
  const insets = useSafeAreaInsets();
  const [passed] = useState(() => getNavState(NAV_KEYS.book(slug)) || {});
  const [dates] = useState(threeDays);
  const [day, setDay] = useState(() => Math.max(0, dates.findIndex((d) => d.toDateString() === new Date(passed.selectedDate || NaN).toDateString())));
  const [guestsWanted, setGuests] = useState(passed.guestCount || 2);
  const [slotWanted, setSlot] = useState(passed.selectedTime || null);
  const [mealWanted, setMeal] = useState("lunch");
  const [picking, setPicking] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const { data, loading } = useLoad(async () => {
    let restaurant = passed.restaurant;
    if (!restaurant) {
      const res = await getRestaurantBySlug(slug);
      restaurant = res?.data?.restaurant || res?.data;
    }
    if (!restaurant) return null;
    const timings = await getOutletTimingsByRestaurantId(restaurant._id || restaurant.id || slug).catch(() => null);
    return { restaurant, timings: timings?.data?.outletTimings || {} };
  }, [slug], { silent: true });
  const restaurant = data?.restaurant;

  const slots = useMemo(() => {
    if (!restaurant) return [];
    const own = data.timings[getWeekdayName(dates[day])];
    const settings = restaurant.diningSettings || {};
    const timing = own && own.isOpen !== false ? own : { openingTime: restaurant.openingTime || settings.openingTime || "12:00", closingTime: restaurant.closingTime || settings.closingTime || "23:00" };
    const all = slotsOf(timing);
    return day === 0 ? all.filter((s) => minutesOf(s) > now.getHours() * 60 + now.getMinutes() + LEAD_MINUTES) : all;
  }, [data, restaurant, dates, day, now]);
  // A choice that is no longer possible falls back to the first one that is.
  const meal = slots.length && !slots.some((s) => mealOf(s) === mealWanted) ? mealOf(slots[0]) : mealWanted;
  const shown = slots.filter((s) => mealOf(s) === meal);
  const slot = shown.includes(slotWanted) ? slotWanted : shown[0] || null;
  const guests = Math.min(Math.max(guestsWanted, 1), maxGuestsOf(restaurant));

  if (loading && !data) return <DiningLoader />;
  if (!restaurant) return <Screen><Text style={{ padding: 24, textAlign: "center", fontSize: 16 }}>Restaurant not found</Text></Screen>;
  const on = restaurant.diningSettings?.isEnabled !== false;
  const ready = on && Boolean(slot);

  const proceed = () => {
    const clock = new Date();
    if (day === 0 && minutesOf(slot) <= clock.getHours() * 60 + clock.getMinutes()) {
      setNow(clock);
      toast.error("The selected time slot has already passed. Please choose a later time.");
      return;
    }
    const id = restaurant._id || restaurant.id || null;
    const name = restaurant.name || restaurant.restaurantName || "Restaurant";
    const draft = {
      restaurant: {
        _id: id,
        id,
        name,
        restaurantName: restaurant.restaurantName || name,
        profileImage: restaurant.profileImage || null,
        image: restaurant.image || restaurant.profileImage?.url || "",
        location: restaurant.location || null,
        slug: restaurant.slug || slug || "",
        diningSettings: restaurant.diningSettings || null,
      },
      guests,
      date: dates[day].toISOString(),
      timeSlot: slot,
    };
    saveBookingDraft(draft);
    navigateWithState("/food/dining/book-confirmation", NAV_KEYS.confirmation, draft);
  };

  return (
    <Screen edges={[]} background={PAGE}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 128 + insets.bottom }}>
        <LinearGradient colors={["#ffe7c6", "#fff1d7", PAGE]} style={{ paddingHorizontal: 16, paddingTop: 20 + insets.top, paddingBottom: 40 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={goBack} style={styles.back}><ArrowLeft size={20} color="#383838" /></Pressable>
          <Text heading style={{ marginTop: 24, textAlign: "center", fontSize: 30, lineHeight: 45, fontWeight: "700", letterSpacing: -0.75, color: "#25314a" }}>Book a table</Text>
          <Text style={{ marginTop: 4, textAlign: "center", fontSize: 14, lineHeight: 20, fontWeight: "500", color: "#636363" }}>{restaurant.name || restaurant.restaurantName}</Text>
        </LinearGradient>
        <View style={{ marginTop: -16, paddingHorizontal: 16, gap: 16 }}>
          {on ? null : (
            <View style={styles.off}>
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: "#7b3306" }}>Dining bookings are paused by this restaurant.</Text>
              <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: "#973c00" }}>You can still view details, but new table bookings are disabled right now.</Text>
            </View>
          )}
          <View style={[styles.card, { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }]}>
            <Text style={styles.label}>Select number of guests</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`${guests} guests, change`} onPress={() => setPicking(true)} style={styles.select}>
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: "#404040" }}>{guests}</Text>
              <ChevronDown size={16} color="#808080" />
            </Pressable>
          </View>
          <View style={styles.card}>
            <Text style={styles.label}>Select date</Text>
            <View style={styles.grid}>
              {dates.map((date, i) => (
                <Pressable key={i} accessibilityRole="radio" accessibilityState={{ selected: i === day }} onPress={() => setDay(i)} style={[styles.cell, { borderRadius: 18 }, i === day && styles.cellOn]}>
                  <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: "#444b5f" }}>{["Today", "Tomorrow"][i] || getWeekdayName(date)}</Text>
                  <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: "#7b8191" }}>{formatDayMonth(date)}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={styles.card}>
            <Text style={styles.label}>Select time of day</Text>
            <View style={{ marginTop: 16, flexDirection: "row", gap: 8 }}>
              {[["lunch", "Lunch"], ["dinner", "Dinner"]].map(([id, label]) => (
                <Pressable key={id} accessibilityRole="radio" accessibilityState={{ selected: id === meal }} onPress={() => setMeal(id)} style={[styles.meal, id === meal && { borderColor: "#ef8f98", backgroundColor: "#ffffff" }]}>
                  <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: id === meal ? "#d64f63" : "#666f82" }}>{label}</Text>
                </Pressable>
              ))}
            </View>
            {shown.length ? (
              <View style={styles.grid}>
                {shown.map((s) => (
                  <Pressable key={s} accessibilityRole="radio" accessibilityState={{ selected: s === slot }} onPress={() => setSlot(s)} style={[styles.cell, s === slot && styles.cellOn]}>
                    <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: "#334155" }}>{s}</Text>
                    <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, fontWeight: "500", color: "#2d5ea8" }}>{meal === "lunch" ? "Lunch" : "Carnival"}</Text>
                  </Pressable>
                ))}
              </View>
            ) : <View style={styles.none}><Text style={{ textAlign: "center", fontSize: 14, lineHeight: 20, color: "#7c8394" }}>No {meal} slots available for the selected date.</Text></View>}
          </View>
          <View style={[styles.card, { borderRadius: 18, paddingVertical: 20 }]}>
            <Text style={{ textAlign: "center", fontSize: 14, lineHeight: 20, color: "#6f7687" }}>Select your preferred time slot to view available booking options</Text>
          </View>
        </View>
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: 16 + insets.bottom }]}>
        <Pressable accessibilityRole="button" disabled={!ready} onPress={proceed} style={[styles.button, !ready && { backgroundColor: "#a4abba", opacity: 0.5 }]}>
          <Text style={{ fontSize: 18, fontWeight: "700", color: "#ffffff" }}>{!on ? "Dining paused" : ready ? "Proceed to confirmation" : "Select a time slot to proceed"}</Text>
        </Pressable>
      </View>
      <GuestPicker visible={picking} max={maxGuestsOf(restaurant)} value={guests} onClose={() => setPicking(false)} onPick={(n) => { setGuests(n); setPicking(false); }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
  off: { borderRadius: 22, borderWidth: 1, borderColor: "#fee685", backgroundColor: "#fffbeb", padding: 16 },
  card: { borderRadius: 22, backgroundColor: "#ffffff", padding: 16, boxShadow: "0px 8px 24px rgba(15,23,42,0.06)" },
  label: { fontSize: 14, lineHeight: 20, fontWeight: "500", color: "#2f3545" },
  select: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 999, backgroundColor: "#f7f7fb", paddingLeft: 16, paddingRight: 12, paddingVertical: 8 },
  option: { flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingHorizontal: 8 },
  grid: { marginTop: 16, flexDirection: "row", flexWrap: "wrap", columnGap: "3.5%", rowGap: 12 },
  cell: { width: "31%", alignItems: "center", borderRadius: 16, borderWidth: 1, borderColor: "#ececf2", backgroundColor: "#ffffff", paddingHorizontal: 4, paddingVertical: 16 },
  cellOn: { borderColor: "#ef8f98", backgroundColor: "#fffaf9" },
  meal: { borderRadius: 999, borderWidth: 1, borderColor: "#ececf2", backgroundColor: "#fafafc", paddingHorizontal: 16, paddingVertical: 8 },
  none: { marginTop: 16, borderRadius: 18, borderWidth: 1, borderStyle: "dashed", borderColor: "#e5e7ef", paddingHorizontal: 16, paddingVertical: 32 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopWidth: 1, borderTopColor: "#e6e7ef", backgroundColor: PAGE, paddingHorizontal: 16, paddingTop: 16 },
  button: { height: 56, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "#eb4d60" },
});
