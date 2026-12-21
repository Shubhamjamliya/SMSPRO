// react-day-picker in single-date mode: month grid with month and year menus.
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FONTS, useTheme } from "../theme/theme";
import { domEvent } from "./context";
import { Select, Option } from "./forms";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const same = (a, b) => a && b && a.toDateString() === b.toDateString();

export function Calendar({ selected, onSelect, disabled, defaultMonth, captionLayout = "label", fromYear, toYear, onDayClick }) {
  const theme = useTheme();
  const font = FONTS[theme.fontBody];
  const today = new Date();
  const [month, setMonth] = useState(() => { const d = selected || defaultMonth || today; return new Date(d.getFullYear(), d.getMonth(), 1); });
  const move = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const start = new Date(month.getFullYear(), month.getMonth(), 1 - month.getDay());
  const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const weeks = [0, 1, 2, 3, 4, 5].map((w) => days.slice(w * 7, w * 7 + 7)).filter((w) => w.some((d) => d.getMonth() === month.getMonth()));
  const years = [];
  for (let y = fromYear || today.getFullYear() - 60; y <= (toYear || today.getFullYear() + 30); y++) years.push(y);
  const blocked = (d) => (typeof disabled === "function" ? disabled(d) : Boolean(disabled));
  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Pressable accessibilityLabel="Previous month" hitSlop={8} style={styles.nav} onPress={() => move(-1)}><ChevronLeft size={16} color="#171717" /></Pressable>
        {captionLayout.startsWith("dropdown") ? (
          <View style={styles.menus}>
            <Select aria-label="Month" className="text-sm font-medium" value={month.getMonth()} onChange={(e) => setMonth(new Date(month.getFullYear(), +e.target.value, 1))}>{MONTHS.map((m, i) => <Option key={m} value={i}>{m}</Option>)}</Select>
            <Select aria-label="Year" className="text-sm font-medium" value={month.getFullYear()} onChange={(e) => setMonth(new Date(+e.target.value, month.getMonth(), 1))}>{years.map((y) => <Option key={y} value={y}>{String(y)}</Option>)}</Select>
          </View>
        ) : <Text style={[styles.title, { fontFamily: font[500] }]}>{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</Text>}
        <Pressable accessibilityLabel="Next month" hitSlop={8} style={styles.nav} onPress={() => move(1)}><ChevronRight size={16} color="#171717" /></Pressable>
      </View>
      <View style={styles.week}>{DAYS.map((d) => <Text key={d} style={[styles.day, styles.name, { fontFamily: font[400] }]}>{d}</Text>)}</View>
      {weeks.map((week) => (
        <View key={week[0].toISOString()} style={styles.week}>
          {week.map((d) => {
            const on = same(d, selected);
            const off = blocked(d);
            return (
              <Pressable key={d.toISOString()} disabled={off} accessibilityRole="button" accessibilityState={{ selected: Boolean(on), disabled: off }} accessibilityLabel={d.toDateString()} onPress={() => { onDayClick?.(d, {}, domEvent()); onSelect?.(on ? undefined : d); }} style={[styles.cell, on && { backgroundColor: theme.colors.primary }]}>
                <Text style={{ fontSize: 14, fontFamily: font[same(d, today) ? 700 : 400], color: on ? "#fff" : off || d.getMonth() !== month.getMonth() ? "#a3a3a3" : same(d, today) ? theme.colors.primary : "#171717", opacity: off ? 0.5 : 1 }}>{d.getDate()}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  root: { padding: 12, width: 264 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12, height: 32 },
  nav: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  menus: { flexDirection: "row", gap: 10 },
  title: { fontSize: 14, color: "#171717" },
  week: { flexDirection: "row", justifyContent: "space-between", marginBottom: 2 },
  day: { width: 32, textAlign: "center" },
  name: { fontSize: 12, color: "#737373", marginBottom: 6 },
  cell: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
});
