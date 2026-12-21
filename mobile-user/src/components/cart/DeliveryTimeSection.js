// Delivery time, speed tiers and the today/tomorrow schedule picker.
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import dayjs from "dayjs";
import { Check, ChevronDown, Zap } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { localDateString } from "../../screens/cart/cartUtils";
import { Dialog, Text } from "../ui";
import { C, cs, money } from "./cartStyles";

const parseDay = (value) => {
  const [y, m, d] = String(value).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

export default function DeliveryTimeSection({ eta, speedOptions, loadingSpeeds, speedCode, onSelectSpeed, schedule, slots, onChangeSchedule }) {
  const [showSlots, setShowSlots] = useState(false);
  const { on, date, time } = schedule;
  const slot = slots.find((s) => s.value === time);

  const pickDate = () => {
    const today = parseDay(localDateString(new Date()));
    DateTimePickerAndroid.open({
      value: date ? parseDay(date) : today,
      mode: "date",
      minimumDate: today,
      maximumDate: parseDay(localDateString(new Date(Date.now() + 86400000))),
      onChange: (event, picked) => {
        if (event.type === "set" && picked) onChangeSchedule({ date: localDateString(picked) });
      },
    });
  };

  return (
    <View style={[cs.card, cs.pad]}>
      <View style={[cs.between, { gap: 12 }]}>
        <View style={[cs.row, cs.flex, { gap: 8 }]}>
          <View style={styles.zap}>
            <Zap size={14} color={C.orange} />
          </View>
          <View style={cs.flex}>
            <Text numberOfLines={1} style={[cs.t14, cs.bold, { color: C.g900 }]}>
              Delivery in <Text style={[cs.t14, cs.bold, cs.orange]}>{eta}</Text>
            </Text>
            <Text style={[cs.t11, { color: C.g500 }]}>Choose delivery speed</Text>
          </View>
        </View>
        <Pressable onPress={() => onChangeSchedule({ on: !on })} hitSlop={8} style={styles.schedule}>
          <Text style={[cs.t11, cs.black, cs.orange]}>{on ? "Deliver now" : "Schedule"}</Text>
        </Pressable>
      </View>

      {speedOptions.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginTop: 8 }}>
          {speedOptions.map((o) => {
            const active = o.code === speedCode;
            return (
              <Pressable
                key={o.code}
                onPress={() => onSelectSpeed(o.code)}
                accessibilityState={{ selected: active }}
                style={[styles.speed, active && styles.speedOn]}
              >
                <Text style={[cs.t11, cs.bold, { color: active ? C.orange : C.g800 }]}>{o.label}</Text>
                <Text style={[cs.t10, { color: C.g500 }]}>
                  {`${o.etaMinutesMin}-${o.etaMinutesMax}m · ${o.extraFee > 0 ? `+${money(o.extraFee)}` : "Free"}`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : (
        <Text style={[cs.t11, { color: C.g500, marginTop: 8 }]}>
          {loadingSpeeds ? "Loading delivery speed options..." : "Delivery speed options are not configured yet."}
        </Text>
      )}

      {on ? (
        <View style={styles.box}>
          <View>
            <Text style={styles.label}>Date (Up to Tomorrow)</Text>
            <Pressable onPress={pickDate} style={styles.field}>
              <Text style={[cs.t14, { color: C.g800 }]}>{date ? dayjs(parseDay(date)).format("DD/MM/YYYY") : "dd/mm/yyyy"}</Text>
            </Pressable>
          </View>
          <View>
            <Text style={styles.label}>Time</Text>
            {slots.length > 0 ? (
              <Pressable onPress={() => setShowSlots(true)} style={[styles.field, cs.between]}>
                <Text style={[cs.t14, { color: C.g800 }]}>{slot?.label || ""}</Text>
                <ChevronDown size={16} color={C.g500} />
              </Pressable>
            ) : (
              <View style={[styles.field, { borderStyle: "dashed", alignItems: "center" }]}>
                <Text style={[cs.t14, { color: C.g500 }]}>{date ? "No slots available" : "Select date first"}</Text>
              </View>
            )}
          </View>
        </View>
      ) : null}

      <Dialog visible={showSlots} onClose={() => setShowSlots(false)} style={styles.dialog}>
        <ScrollView style={{ maxHeight: 360 }}>
          {slots.map((s) => (
            <Pressable
              key={s.value}
              onPress={() => {
                onChangeSchedule({ time: s.value });
                setShowSlots(false);
              }}
              style={[cs.between, styles.slot]}
            >
              <Text style={[cs.t14, { color: C.g800, fontWeight: s.value === time ? "700" : "400" }]}>{s.label}</Text>
              {s.value === time ? <Check size={16} color={C.orange} /> : null}
            </Pressable>
          ))}
        </ScrollView>
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  zap: { width: 32, height: 32, borderRadius: 12, backgroundColor: "rgba(255,106,0,0.1)", alignItems: "center", justifyContent: "center" },
  schedule: { borderRadius: 999, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,106,0,0.5)", backgroundColor: C.tint, paddingHorizontal: 10, paddingVertical: 4 },
  speed: { borderRadius: 8, borderWidth: 1, borderColor: C.g200, paddingHorizontal: 10, paddingVertical: 6 },
  speedOn: { borderColor: C.orange, backgroundColor: "rgba(255,106,0,0.1)" },
  box: { marginTop: 10, paddingTop: 10, gap: 10, borderTopWidth: 1, borderColor: C.g100 },
  label: { fontSize: 11, lineHeight: 15, fontWeight: "500", color: C.g500, marginBottom: 4 },
  field: { borderWidth: 1, borderColor: "#ffc9c9", borderRadius: 12, backgroundColor: "#fff", paddingHorizontal: 10, paddingVertical: 9 },
  dialog: { padding: 8, width: "80%" },
  slot: { paddingHorizontal: 16, paddingVertical: 12 },
});
