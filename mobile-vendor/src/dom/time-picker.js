// MUI's MobileTimePicker: a field that opens Android's clock.
import DateTimePicker from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FONTS, useTheme } from "../theme/theme";

export const LocalizationProvider = ({ children }) => children;
export class AdapterDateFns {}

const label = (d) => `${String(d.getHours() % 12 || 12).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "AM" : "PM"}`;

export function MobileTimePicker({ value, onChange, onAccept, onClose, slotProps, disabled, format }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const box = slotProps?.textField?.sx?.["& .MuiOutlinedInput-root"] || {};
  const date = value instanceof Date && !Number.isNaN(value.getTime()) ? value : null;
  const height = parseFloat(box.height) || 40;
  const text = date ? (format === "HH:mm" ? `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}` : label(date)) : slotProps?.textField?.placeholder || "hh:mm aa";
  return (
    <View style={styles.wrap}>
      <Pressable disabled={disabled} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Time, ${text}`} style={[styles.field, { height, opacity: disabled ? 0.5 : 1, backgroundColor: box.backgroundColor || "#fff" }]}>
        <Text numberOfLines={1} style={{ fontFamily: FONTS[theme.fontBody][400], fontSize: parseFloat(box.fontSize) || 14, color: date ? "rgba(0,0,0,0.87)" : theme.colors.gray[400] }}>{text}</Text>
      </Pressable>
      {open ? (
        <DateTimePicker mode="time" value={date || new Date(2000, 0, 1, 9, 0)} is24Hour={false} accentColor={theme.colors.primary} onChange={(event, picked) => {
          setOpen(false);
          if (event.type === "set" && picked) { onChange?.(picked); onAccept?.(picked); }
          onClose?.();
        }} />
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  wrap: { width: "100%" },
  field: { justifyContent: "center", borderWidth: 1, borderColor: "rgba(0,0,0,0.23)", borderRadius: 4, paddingHorizontal: 14, backgroundColor: "#fff" },
});
