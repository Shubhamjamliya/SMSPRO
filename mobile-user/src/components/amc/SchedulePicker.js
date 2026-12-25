// Web amc/user/components/SchedulePicker.jsx: "When should we come?" — the chosen time on the
// form, and the sheet to choose it: right away, or a day and start time. `value` is
// { mode: "" | "instant" | "slot", at: Date | null }. Only times that can still be booked are offered.
import { ArrowLeft, CalendarDays, ChevronRight, X, Zap } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { G, S } from "../construction/ui";
import { BottomSheet, Text } from "../ui";
import { earliestSlot, slotDays, slotTimes, timeLabel, whenLabel } from "./schedule";
import { ORANGE } from "./ui";

/** True once the customer has said when to come. */
export const isScheduled = (value) => value.mode === "instant" || (value.mode === "slot" && Boolean(value.at));

const slotRange = (at, minutes) => `${timeLabel(at)} - ${timeLabel(at.getTime() + minutes * 60 * 1000)}`;

function Option({ active, icon: Icon, title, note, extra, onPress }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: active }} onPress={onPress} style={[styles.option, active && styles.optionActive]}>
      <View style={[styles.radio, { borderColor: active ? ORANGE[500] : S[300] }]}>
        {active ? <View style={styles.dot} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon size={16} color={ORANGE[500]} />
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: S[900] }}>{title}</Text>
        </View>
        <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 16, color: S[500] }}>{note}</Text>
      </View>
      {extra ? <Text style={styles.extra}>{extra}</Text> : null}
    </Pressable>
  );
}

function SheetBody({ value, onConfirm, onClose, windowHours, charge, slotMinutes, openTime, closeTime }) {
  const [draft, setDraft] = useState(value);
  // Sooner than this is what Instant is for.
  const soonest = earliestSlot(windowHours);
  const openTimes = (day) => slotTimes(day, slotMinutes, openTime, closeTime).filter((at) => at.getTime() >= soonest);
  const days = slotDays().filter((day) => openTimes(day).length);
  const selectedDay = draft.day ?? days[0];

  return (
    <View style={{ flexShrink: 1 }}>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={onClose}><ArrowLeft size={20} color={S[600]} /></Pressable>
        <Text style={{ flex: 1, fontSize: 16, lineHeight: 24, fontWeight: "800", color: S[900] }}>Select Time Slot</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={onClose}><X size={20} color={S[500]} /></Pressable>
      </View>

      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 16, gap: 16 }}>
        <Text style={{ fontSize: 17, lineHeight: 23, fontWeight: "800", color: S[900] }}>When should the technician arrive?</Text>

        <View style={{ gap: 10 }}>
          <Option
            active={draft.mode === "instant"}
            icon={Zap}
            title="Instant"
            note={windowHours > 0 ? `Arrives within ${windowHours} hours` : "Arrives as soon as possible"}
            extra={charge > 0 ? `+₹${charge}` : ""}
            onPress={() => setDraft({ mode: "instant", at: null })}
          />
          <Option
            active={draft.mode === "slot"}
            icon={CalendarDays}
            title="Schedule for later"
            note="Select your preferred day & time"
            onPress={() => setDraft((d) => (d.mode === "slot" ? d : { mode: "slot", at: null, day: days[0] }))}
          />
        </View>

        {draft.mode === "slot" ? (
          <>
            {windowHours > 0 ? <Text style={{ fontSize: 13, lineHeight: 18, color: S[500] }}>Bookings need {windowHours}+ hours of notice.</Text> : null}

            {days.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {days.map((day) => {
                  const active = selectedDay && day.getTime() === selectedDay.getTime();
                  return (
                    <Pressable key={day.toISOString()} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => setDraft({ mode: "slot", at: null, day })} style={[styles.day, active && styles.chosen]}>
                      <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: "600", color: active ? ORANGE[700] : S[700] }}>{day.toLocaleDateString("en-IN", { weekday: "short" })}</Text>
                      <Text style={{ marginTop: 2, fontSize: 16, lineHeight: 22, fontWeight: "800", color: active ? ORANGE[700] : S[700] }}>{day.getDate()}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <Text style={{ fontSize: 13, lineHeight: 18, color: S[500] }}>No slots are open this week. Choose Instant instead.</Text>
            )}

            {selectedDay ? (
              <View>
                <Text style={{ marginBottom: 8, fontSize: 14, lineHeight: 20, fontWeight: "800", color: S[900] }}>Select start time of service</Text>
                <View style={styles.grid}>
                  {openTimes(selectedDay).map((at) => {
                    const active = draft.at?.getTime() === at.getTime();
                    return (
                      <Pressable key={at.getTime()} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => setDraft({ mode: "slot", at, day: selectedDay })} style={[styles.slot, active && styles.chosen]}>
                        <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: active ? ORANGE[700] : S[700] }}>{slotRange(at, slotMinutes)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <View style={{ borderTopWidth: 1, borderTopColor: S[100], padding: 16 }}>
        <Pressable accessibilityRole="button" disabled={!isScheduled(draft)} onPress={() => onConfirm(draft)} style={[styles.proceed, !isScheduled(draft) && { backgroundColor: S[200] }]}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "800", color: isScheduled(draft) ? "#fff" : S[400] }}>Proceed</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function SchedulePicker({ value, onChange, open, onOpenChange, windowHours = 0, charge = 0, slotMinutes = 60, openTime, closeTime, onLayout }) {
  const chosen = isScheduled(value);
  const Icon = value.mode === "instant" ? Zap : CalendarDays;
  const title = !chosen ? "Select date & time slot" : value.mode === "instant" ? "Instant visit" : whenLabel(value.at);
  const note = !chosen
    ? "Instant or a time that suits you"
    : value.mode === "instant"
      ? [windowHours > 0 ? `Within ${windowHours} hours` : "As soon as possible", charge > 0 ? `+₹${charge}` : ""].filter(Boolean).join(" · ")
      : "Scheduled visit";

  return (
    <View onLayout={onLayout}>
      <Text style={{ marginBottom: 6, fontSize: 14, lineHeight: 20, fontWeight: "500", color: G[700] }}>
        When should we come? <Text style={{ fontSize: 14, lineHeight: 20, color: "#fb2c36" }}>*</Text>
      </Text>
      <Pressable accessibilityRole="button" onPress={() => onOpenChange(true)} style={[styles.field, chosen ? styles.fieldChosen : styles.fieldEmpty]}>
        <View style={[styles.fieldIcon, { backgroundColor: chosen ? ORANGE[500] : G[100] }]}>
          <Icon size={16} color={chosen ? "#fff" : G[500]} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: G[900] }}>{title}</Text>
          <Text style={{ fontSize: 12, lineHeight: 16, color: G[500] }}>{note}</Text>
        </View>
        {chosen ? <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: ORANGE[600] }}>Change</Text> : <ChevronRight size={16} color={G[400]} />}
      </Pressable>

      <BottomSheet visible={open} onClose={() => onOpenChange(false)} style={{ backgroundColor: "#fff" }}>
        {open ? (
          <SheetBody
            value={value}
            windowHours={windowHours}
            charge={charge}
            slotMinutes={slotMinutes}
            openTime={openTime}
            closeTime={closeTime}
            onClose={() => onOpenChange(false)}
            onConfirm={(next) => {
              onChange(next);
              onOpenChange(false);
            }}
          />
        ) : null}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: S[100], paddingHorizontal: 16, paddingVertical: 14 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 12, borderWidth: 2, borderColor: S[200], backgroundColor: "#fff", padding: 14 },
  optionActive: { borderColor: ORANGE[500], backgroundColor: "rgba(255,243,235,0.6)" },
  radio: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE[500] },
  extra: { borderRadius: 999, backgroundColor: "#ffedd4", paddingHorizontal: 8, paddingVertical: 2, fontSize: 11, lineHeight: 16, fontWeight: "700", color: ORANGE[700] },
  day: { width: 54, alignItems: "center", borderRadius: 12, borderWidth: 2, borderColor: S[200], paddingVertical: 8 },
  chosen: { borderColor: ORANGE[500], backgroundColor: ORANGE[50] },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  slot: { flexBasis: "47%", flexGrow: 1, alignItems: "center", borderRadius: 12, borderWidth: 2, borderColor: S[200], paddingVertical: 10 },
  proceed: { alignItems: "center", borderRadius: 12, backgroundColor: ORANGE[600], paddingVertical: 12 },
  field: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 12, borderWidth: 1, padding: 12 },
  fieldChosen: { borderColor: ORANGE[300], backgroundColor: "rgba(255,243,235,0.6)" },
  fieldEmpty: { borderStyle: "dashed", borderColor: G[300], backgroundColor: "#fff" },
  fieldIcon: { width: 40, height: 40, borderRadius: 8, alignItems: "center", justifyContent: "center" },
});
