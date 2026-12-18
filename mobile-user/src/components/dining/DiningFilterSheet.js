// "Filters & sorting" sheet of the Dining page: tabs on the left, options on the right.
// Choices apply at once, as on the web; "Show results" only closes the sheet.
import { ArrowDownUp, IndianRupee, MapPin, Star, Timer, UtensilsCrossed, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { tw } from "../../theme/tokens";
import { BottomSheet, Text } from "../ui";

const ORANGE = "#FF6A00";
const BORDER = "#eceef1";

const CUISINES = ["Continental", "Italian", "Asian", "Indian", "Chinese", "American", "Seafood", "Cafe"];

// `kind`: "sort" and "cuisine" hold one choice, "filter" options switch on and off.
const TABS = [
  {
    id: "sort", label: "Sort by", title: "Sort by", Icon: ArrowDownUp, kind: "sort", layout: "rows",
    options: [{ id: null, label: "Relevance" }, { id: "rating-high", label: "Rating: high to low" }, { id: "rating-low", label: "Rating: low to high" }],
  },
  {
    id: "time", label: "Time", title: "Estimated time", Icon: Timer, kind: "filter", layout: "tiles",
    options: [{ id: "delivery-under-30", label: "Under 30 mins" }, { id: "delivery-under-45", label: "Under 45 mins" }],
  },
  {
    id: "rating", label: "Rating", title: "Restaurant rating", Icon: Star, kind: "filter", layout: "tiles",
    options: [{ id: "rating-35-plus", label: "3.5 and above" }, { id: "rating-4-plus", label: "4.0 and above" }, { id: "rating-45-plus", label: "4.5 and above" }],
  },
  {
    id: "distance", label: "Distance", title: "Distance", Icon: MapPin, kind: "filter", layout: "tiles",
    options: [{ id: "distance-under-1km", label: "Under 1 km" }, { id: "distance-under-2km", label: "Under 2 km" }],
  },
  {
    id: "price", label: "Price", title: "Dish price", Icon: IndianRupee, kind: "filter", layout: "rows",
    options: [{ id: "price-under-200", label: "Under ₹200" }, { id: "price-under-500", label: "Under ₹500" }],
  },
  { id: "cuisine", label: "Cuisine", title: "Cuisine", Icon: UtensilsCrossed, kind: "cuisine", layout: "grid", options: CUISINES.map((c) => ({ id: c, label: c })) },
];

export default function DiningFilterSheet({
  visible, onClose, activeFilters, onToggleFilter, sortBy, onChangeSort, selectedCuisine, onChangeCuisine, onClearAll, resultCount,
}) {
  const { width, height } = useWindowDimensions();
  const [tabId, setTabId] = useState("sort");
  const tab = TABS.find((t) => t.id === tabId);
  const half = Math.floor((width - 96 - 40 - 10) / 2);
  const hasSelection = activeFilters.size > 0 || Boolean(sortBy) || Boolean(selectedCuisine);

  const isOn = (id) => (tab.kind === "sort" ? sortBy === id : tab.kind === "cuisine" ? selectedCuisine === id : activeFilters.has(id));
  const choose = (id) => {
    if (tab.kind === "sort") onChangeSort(id);
    else if (tab.kind === "cuisine") onChangeCuisine(selectedCuisine === id ? null : id);
    else onToggleFilter(id);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} maxHeight="88%" style={{ backgroundColor: "#ffffff", borderTopLeftRadius: 32, borderTopRightRadius: 32 }}>
      <View style={styles.handle} />
      <View style={styles.header}>
        <Text heading style={styles.title}>Filters & sorting</Text>
        <Pressable onPress={onClearAll} style={styles.clear}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: ORANGE }}>Clear all</Text>
        </Pressable>
        <Pressable accessibilityLabel="Close filters" onPress={onClose} style={styles.close}>
          <X size={20} color={tw.gray500} strokeWidth={2.5} />
        </Pressable>
      </View>
      <View style={[styles.body, { maxHeight: height * 0.88 - 170 }]}>
        <View style={styles.sidebar}>
          {TABS.map(({ id, label, Icon }) => {
            const active = id === tabId;
            const color = active ? ORANGE : tw.gray400;
            return (
              <Pressable key={id} onPress={() => setTabId(id)} style={[styles.tab, active && { backgroundColor: "#ffffff" }]}>
                {active ? <View style={styles.tabMark} /> : null}
                <Icon size={20} color={color} strokeWidth={1.8} />
                <Text style={{ marginTop: 2, fontSize: 11, lineHeight: 14, fontWeight: "700", textAlign: "center", color }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
          <Text heading style={{ fontSize: 14, fontWeight: "800", marginBottom: 16, color: tw.gray900 }}>{tab.title}</Text>
          <View style={tab.layout === "rows" ? { gap: 8 } : styles.grid}>
            {tab.options.map((option) => {
              const on = isOn(option.id);
              const text = <Text style={[styles.optionText, tab.layout === "tiles" && { fontSize: 12 }, { color: on ? ORANGE : tw.gray700 }]}>{option.label}</Text>;
              return (
                <Pressable
                  key={option.label}
                  onPress={() => choose(option.id)}
                  style={[
                    tab.layout === "rows" ? styles.row : tab.layout === "tiles" ? [styles.tile, { width: half }] : [styles.cell, { width: half }],
                    on && { borderColor: ORANGE, backgroundColor: "rgba(255,247,237,0.5)" },
                  ]}
                >
                  {tab.layout === "tiles" ? (
                    <tab.Icon size={22} strokeWidth={1.8} color={on ? ORANGE : tw.gray400} fill={on && tab.id === "rating" ? ORANGE : "none"} />
                  ) : null}
                  {text}
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>
      <View style={styles.footer}>
        <Pressable onPress={onClose} style={[styles.footerButton, { borderWidth: 1, borderColor: tw.gray200 }]}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: tw.gray700 }}>Close</Text>
        </Pressable>
        <Pressable onPress={onClose} style={[styles.footerButton, { backgroundColor: hasSelection ? ORANGE : tw.gray100 }]}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: hasSelection ? "#ffffff" : tw.gray400 }}>
            {hasSelection ? `Show ${resultCount} results` : "Show results"}
          </Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  handle: { alignSelf: "center", width: 48, height: 6, borderRadius: 3, marginTop: 12, marginBottom: 4, backgroundColor: tw.gray200 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: tw.gray100 },
  title: { flex: 1, fontSize: 16, lineHeight: 24, fontWeight: "800", letterSpacing: -0.4, color: tw.gray900 },
  clear: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: "#fff7ed" },
  close: { padding: 4, borderRadius: 12, borderWidth: 1, borderColor: tw.gray100, backgroundColor: tw.gray50 },
  body: { flexDirection: "row", minHeight: 440 },
  sidebar: { width: 96, borderRightWidth: 1, borderRightColor: tw.gray100, backgroundColor: tw.gray50 },
  tab: { alignItems: "center", gap: 4, paddingVertical: 18, paddingHorizontal: 8 },
  tabMark: { position: "absolute", left: 0, top: 12, bottom: 12, width: 4, borderTopRightRadius: 8, borderBottomRightRadius: 8, backgroundColor: ORANGE },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  row: { paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16, borderWidth: 1, borderColor: BORDER },
  tile: { alignItems: "center", gap: 8, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: BORDER },
  cell: { alignItems: "center", paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: BORDER },
  optionText: { fontSize: 13, lineHeight: 19, fontWeight: "700" },
  footer: { flexDirection: "row", gap: 14, paddingHorizontal: 20, paddingVertical: 16, borderTopWidth: 1, borderTopColor: tw.gray100 },
  footerButton: { flex: 1, alignItems: "center", paddingVertical: 14, borderRadius: 16 },
});
