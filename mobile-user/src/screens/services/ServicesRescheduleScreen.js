// Web RescheduleBooking (/services/reschedule/:id): another day and time for a booking.
import { useLocalSearchParams } from "expo-router";
import { Calendar, Check, Clock } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import hs from "../../api/homeservice";
import { useAction, useLoad } from "../../components/kit";
import { IconBox } from "../../components/services/BookingParts";
import { Bones, H, hsBack, HsHeader, LoadError } from "../../components/services/ui";
import { Screen, Text, toast } from "../../components/ui";
import { longDate, refOf } from "./booking";
import { settingsOf } from "./checkout";
import { nextDays, sameDay, slotsFor, timeText } from "./slots";

const Head = ({ icon: Icon, children }) => (
  <View style={styles.head}>
    <Icon size={16} color={H.sub} />
    <Text heading style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", textTransform: "uppercase", color: H.sub }}>{children}</Text>
  </View>
);
const Blank = ({ title, note }) => (
  <View style={styles.blank}>
    <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: H.sub }}>{title}</Text>
    {note ? <Text style={{ marginTop: 4, fontSize: 12, color: H.sub, opacity: 0.75 }}>{note}</Text> : null}
  </View>
);

export default function ServicesRescheduleScreen() {
  const { id } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const [days] = useState(() => nextDays(7));
  const [day, setDay] = useState(null);
  const [slot, setSlot] = useState(null);
  const [busy, run] = useAction();
  const { data, loading, refresh } = useLoad(async () => {
    const [booking, checkout] = await Promise.all([hs.getBooking(id), hs.getCheckoutData()]);
    return { b: booking?.data, cfg: settingsOf(checkout) };
  }, [id], { silent: true });
  const b = data?.b;

  // Today opens four hours from now; the time already booked is left out.
  const now = b && day && sameDay(new Date(b.scheduledDate), day) ? b.timeSlot?.start || b.scheduledTime : null;
  const slots = day && data ? slotsFor(day, { ...data.cfg, windowHours: 4 }).filter((s) => s.value !== now && s.label !== now) : [];

  const submit = () =>
    run(async () => {
      const res = await hs.rescheduleBooking(id, { scheduledDate: day.toISOString(), scheduledTime: slot.label, timeSlot: { start: slot.value, end: slot.end } });
      toast.success(res?.message || "Reschedule request submitted!");
      hsBack(`/services/booking/${id}`);
    }, { errorFallback: "Error submitting reschedule request" });

  return (
    <Screen background="#fff" statusBarStyle="dark" edges={[]}>
      <HsHeader title="Reschedule Booking" subtitle={b ? refOf(b) : null} size={18} box={40} onBack={() => hsBack(`/services/booking/${id}`)} />
      {!b ? (
        loading ? <Bones shapes={[["100%", 94, 24], ["60%", 20, 6], ["100%", 98, 24], ["60%", 20, 6], ["100%", 220, 14]]} /> : <LoadError text="Error fetching booking details" onRetry={refresh} />
      ) : (
        <ScrollView contentContainerStyle={{ gap: 24, paddingHorizontal: 16, paddingTop: 24, paddingBottom: insets.bottom + 48 }}>
          <View style={styles.current}>
            <IconBox icon={Clock} size={46} glyph={24} color="#fe9a00" background="#FDEFD9" border="#FBDDAF" style={{ borderRadius: 14 }} />
            <View>
              <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", color: H.sub }}>Current Scheduled Time</Text>
              <Text heading style={{ marginTop: 4, fontSize: 14, lineHeight: 20, fontWeight: "500", color: H.text }}>{longDate(b.scheduledDate, false)}</Text>
              <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 16, color: H.sub }}>{timeText(b.scheduledTime || b.timeSlot?.start)}</Text>
            </View>
          </View>
          <View style={{ gap: 12 }}>
            <Head icon={Calendar}>1. Select Date</Head>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingVertical: 4 }}>
              {days.map((d) => {
                const on = sameDay(d, day);
                const color = on ? H.brand : H.text;
                return (
                  <Pressable key={d.toDateString()} accessibilityLabel={d.toDateString()} accessibilityState={{ selected: on }} onPress={() => { setDay(d); setSlot(null); }} style={[styles.day, on && styles.dayOn]}>
                    <Text style={{ fontSize: 10, lineHeight: 15, letterSpacing: 0.5, textTransform: "uppercase", opacity: 0.7, color }}>{d.toLocaleDateString("en-GB", { weekday: "short" })}</Text>
                    <Text style={{ fontSize: 20, lineHeight: 28, fontWeight: "900", color }}>{d.getDate()}</Text>
                    <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "600", letterSpacing: 0.5, textTransform: "uppercase", color }}>{d.toLocaleDateString("en-US", { month: "short" })}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
          <View style={{ gap: 12 }}>
            <Head icon={Clock}>2. Select Time Slot</Head>
            {!day ? (
              <Blank title="Please select a date first" />
            ) : !slots.length ? (
              <Blank title="No slots available for today" note="Please select another date above" />
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 }}>
                {slots.map((s) => {
                  const on = slot?.value === s.value;
                  return (
                    <Pressable key={s.value} accessibilityState={{ selected: on }} onPress={() => setSlot(s)} style={[styles.slot, on && styles.slotOn]}>
                      {on ? <Check size={14} color="#00A6A6" /> : null}
                      <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: on ? "#00A6A6" : H.text }}>{s.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
          <Pressable accessibilityRole="button" disabled={!slot || busy} onPress={submit} style={[styles.submit, slot && !busy ? { backgroundColor: H.brand } : { borderWidth: 1, borderColor: H.border, backgroundColor: H.divider }]}>
            <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "900", letterSpacing: 1.4, textTransform: "uppercase", color: slot && !busy ? "#fff" : H.sub }}>{busy ? "Requesting..." : "Request Reschedule"}</Text>
          </Pressable>
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  current: { flexDirection: "row", alignItems: "center", gap: 16, padding: 20, borderRadius: 24, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  day: { width: 76, gap: 4, alignItems: "center", paddingVertical: 14, borderRadius: 24, borderWidth: 2, borderColor: H.border, backgroundColor: H.card },
  dayOn: { borderColor: H.brand, backgroundColor: "#FFF7F2" },
  slot: { width: "48.3%", minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 8, borderRadius: 14, borderWidth: 2, borderColor: H.border, backgroundColor: H.card },
  slotOn: { borderColor: "#00A6A6", backgroundColor: "#F2FBFB" },
  blank: { alignItems: "center", paddingVertical: 40, borderRadius: 24, borderWidth: 2, borderStyle: "dashed", borderColor: H.border, backgroundColor: H.card },
  submit: { alignItems: "center", marginTop: 16, paddingVertical: 16, borderRadius: 24 },
});
