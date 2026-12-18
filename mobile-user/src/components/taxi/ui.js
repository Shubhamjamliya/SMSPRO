// Web modules/taxi/user/components/ui: page shell, header, list tile, buttons and accordion.
import { ArrowLeft, ChevronDown, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { goTo } from "../../navigation/back";
import { G, ORANGE } from "../../screens/taxi/lib";
import { shadow } from "../../theme/tokens";
import { NAV_CLEARANCE } from "../shell/floating";
import { Screen, Text } from "../ui";

export function TaxiHeader({ title, subtitle, backTo, children }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <View style={styles.row}>
        <Pressable accessibilityLabel="Back" onPress={() => goTo(backTo)} style={styles.back}>
          <ArrowLeft size={16} color={G[700]} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text heading numberOfLines={1} style={styles.title}>{title}</Text>
          {subtitle ? <Text numberOfLines={1} style={styles.small}>{subtitle}</Text> : null}
        </View>
      </View>
      {children}
    </View>
  );
}

export function TaxiPage({ title, subtitle, backTo, header, children, gap = 20, nav, refreshControl }) {
  const insets = useSafeAreaInsets();
  return (
    <Screen edges={[]} background="#F7F7F8" statusBarStyle="dark">
      <TaxiHeader title={title} subtitle={subtitle} backTo={backTo}>{header}</TaxiHeader>
      <ScrollView
        refreshControl={refreshControl}
        contentContainerStyle={{ padding: 16, gap, paddingBottom: (nav ? NAV_CLEARANCE : 32) + insets.bottom }}
      >
        {children}
      </ScrollView>
    </Screen>
  );
}

export const SectionLabel = ({ children }) => <Text heading style={styles.label}>{children}</Text>;

export function ListTile({ icon: Icon, tone = ORANGE, bg = "rgba(255,106,0,0.1)", title, subtitle, subtitleLines, onPress }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.card, styles.row]}>
      {Icon ? (
        <View style={[styles.icon, { backgroundColor: bg }]}>
          <Icon size={18} color={tone} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.tileTitle}>{title}</Text>
        {subtitle ? <Text numberOfLines={subtitleLines} style={styles.tileSub}>{subtitle}</Text> : null}
      </View>
      <ChevronRight size={16} color={G[300]} />
    </Pressable>
  );
}

export function TaxiButton({ title, icon: Icon, onPress, variant = "primary", busy, disabled }) {
  const outline = variant === "outline";
  const color = outline ? G[900] : "#fff";
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={onPress}
      style={[styles.button, outline ? styles.outline : { backgroundColor: variant === "danger" ? "#e7000b" : ORANGE }, (busy || disabled) && { opacity: 0.5 }]}
    >
      {busy ? <ActivityIndicator size="small" color={color} /> : Icon ? <Icon size={16} color={color} /> : null}
      <Text style={{ fontWeight: "700", color }}>{title}</Text>
    </Pressable>
  );
}

export function Accordion({ question, answer }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.card, { paddingHorizontal: 0, paddingVertical: 0 }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={[styles.row, styles.question]}>
        <Text style={[styles.tileTitle, { flex: 1 }]}>{question}</Text>
        <ChevronDown size={16} color={G[400]} style={open && { transform: [{ rotate: "180deg" }] }} />
      </Pressable>
      {open ? <Text style={styles.answer}>{answer}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: G[100], paddingHorizontal: 16, paddingBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  back: { width: 36, height: 36, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: G[100] },
  title: { fontSize: 16, lineHeight: 24, fontWeight: "800", color: G[900] },
  small: { fontSize: 11, lineHeight: 16, color: G[500] },
  label: { marginBottom: 8, paddingHorizontal: 2, fontSize: 11, lineHeight: 16, fontWeight: "700", letterSpacing: 0.55, textTransform: "uppercase", color: G[400] },
  card: { borderRadius: 24, borderWidth: 1, borderColor: G[100], backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 12, ...shadow.sm },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  tileTitle: { lineHeight: 20, fontWeight: "700", color: G[900] },
  tileSub: { marginTop: 2, fontSize: 11, lineHeight: 16, fontWeight: "500", color: G[500] },
  button: { height: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, paddingHorizontal: 16 },
  outline: { borderWidth: 1, borderColor: G[200], backgroundColor: "#fff" },
  question: { paddingHorizontal: 14, paddingVertical: 12 },
  answer: { borderTopWidth: 1, borderTopColor: G[50], paddingHorizontal: 14, paddingTop: 8, paddingBottom: 14, fontSize: 12, lineHeight: 19.5, color: G[500] },
});
