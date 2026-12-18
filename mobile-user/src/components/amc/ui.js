// Shared parts of the AMC pages (web amc/shared/serviceIcons.js, MembershipBox.jsx and the card
// classes repeated on every page).
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import {
  AirVent, BadgeCheck, BrickWall, Bug, Building2, Cable, CalendarCheck, ChevronDown, ChevronRight, ClipboardList, Clock,
  Construction, Cpu, DoorOpen, Droplets, Fan, Filter, Flame, GlassWater, Hammer, HardDrive, HardHat, Home, Key, Laptop,
  Layers, Lightbulb, Microwave, Monitor, Network, PaintBucket, Paintbrush, Phone, Plug, Printer, Receipt, Refrigerator,
  Ruler, Server, ShieldCheck, Smartphone, Snowflake, Sparkles, SprayCan, Thermometer, Trees, Truck, Tv, UserCheck, Wallet,
  Warehouse, WashingMachine, Waves, Wifi, Wind, Wrench, Zap,
} from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage, rupees } from "../kit";
import { payAndVerify } from "../../lib/razorpay";
import { ConPage, S, SHADOW, TONE } from "../construction/ui";
import { resolveMediaUrl, Text, toast } from "../ui";

export const ORANGE = { 50: "#fff3eb", 300: "#ffb27a", 500: "#ff6a00", 600: "#e85d04", 700: "#ce4d00" };
/** Side padding of the AMC pages; the two booking forms use the wider PAD. */
export const GUTTER = 16;

// The office stores the lowercase icon name; anything unknown is a wrench.
const ICONS = {
  wrench: Wrench, droplets: Droplets, paintbucket: PaintBucket, paintbrush: Paintbrush, hammer: Hammer, zap: Zap, bug: Bug,
  home: Home, shieldcheck: ShieldCheck, fan: Fan, lightbulb: Lightbulb, key: Key, sparkles: Sparkles, waves: Waves,
  layers: Layers, brickwall: BrickWall, dooropen: DoorOpen, cable: Cable, plug: Plug, construction: Construction,
  spraycan: SprayCan, trees: Trees, thermometer: Thermometer, flame: Flame, wind: Wind, warehouse: Warehouse, ruler: Ruler,
  hardhat: HardHat, glasswater: GlassWater, filter: Filter, airvent: AirVent, snowflake: Snowflake,
  refrigerator: Refrigerator, washingmachine: WashingMachine, microwave: Microwave, tv: Tv, laptop: Laptop,
  monitor: Monitor, printer: Printer, server: Server, harddrive: HardDrive, cpu: Cpu, network: Network, wifi: Wifi,
  smartphone: Smartphone, building2: Building2, clipboardlist: ClipboardList, wallet: Wallet, usercheck: UserCheck,
  calendarcheck: CalendarCheck, clock: Clock, phone: Phone, badgecheck: BadgeCheck, truck: Truck, receipt: Receipt,
};

export function ServiceIcon({ name, ...props }) {
  const Icon = ICONS[String(name || "").toLowerCase()] || Wrench;
  return <Icon {...props} />;
}

const TIERS = {
  silver: { label: "Silver", ring: "#cad5e2", head: ["#62748e", "#314158"], button: "#1d293d" },
  gold: { label: "Gold", ring: "#ffd230", head: ["#fe9a00", ORANGE[600]], button: "#e17100" },
  diamond: { label: "Diamond", ring: "#53eafd", head: ["#00b8db", "#1447e6"], button: "#0092b8" },
  platinum: { label: "Platinum", ring: "#a3b3ff", head: ["#615fff", "#7008e7"], button: "#4f39f6" },
  other: { label: "Plan", ring: "#5ee9b5", head: ["#00bc7d", "#00786f"], button: "#009966" },
};
export const tierTheme = (tier) => TIERS[tier] || TIERS.other;

/** A page of the module: AMC side padding, sections 20 apart. */
export function AmcPage({ contentStyle, ...props }) {
  return <ConPage contentStyle={[{ paddingHorizontal: GUTTER, paddingTop: 16, gap: 20 }, contentStyle]} {...props} />;
}

export const Spinner = ({ space = 64 }) => <ActivityIndicator size="large" color={S[400]} style={{ paddingVertical: space }} />;

export function Section({ title, extra, action, hidden, children }) {
  return (
    <View>
      {hidden ? null : <View style={styles.sectionHead}>
        <Text heading style={styles.sectionTitle}>
          {title}
          {extra ? <Text heading style={{ fontSize: 11, fontWeight: "700", color: S[400] }}>{`    ${extra}`}</Text> : null}
        </Text>
        {action || null}
      </View>}
      {children}
    </View>
  );
}

/** White rounded card; `accent` draws the thick coloured top edge. */
export function Card({ onPress, accent, style, children }) {
  const base = [styles.card, accent && { borderTopWidth: 3, borderTopColor: accent }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [base, pressed && { backgroundColor: S[50] }]}>{children}</Pressable>;
}

/** 10px pill. */
export function Chip({ tone = "slate", children, style }) {
  const t = tone === "orange" ? { bg: ORANGE[50], fg: ORANGE[700] } : tone === "dark" ? { bg: S[900], fg: "#fff" } : TONE[tone];
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }, style]}>
      <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: tone === "dark" ? "800" : "700", color: t.fg }}>{children}</Text>
    </View>
  );
}

export const TierChip = ({ tier }) => (
  <View style={[styles.chip, { backgroundColor: ORANGE[50] }]}>
    <Text style={[styles.caps, { color: ORANGE[700] }]}>{tierTheme(tier).label}</Text>
  </View>
);

/** A service picture, or its icon when there is none or it does not load. */
export function Thumb({ image, icon, size = 56, gradient }) {
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size, borderRadius: 14, alignItems: "center", justifyContent: "center", overflow: "hidden" };
  const glyph = Math.round(size * 0.43);
  if (image && !failed) return <Image source={{ uri: resolveMediaUrl(image) }} style={box} contentFit="cover" onError={() => setFailed(true)} />;
  if (gradient) {
    return (
      <LinearGradient colors={[ORANGE[500], "#e17100"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={box}>
        <ServiceIcon name={icon} size={glyph} color="#fff" />
      </LinearGradient>
    );
  }
  return <View style={[box, { backgroundColor: S[100] }]}><ServiceIcon name={icon} size={glyph} color={S[700]} /></View>;
}

/** Picture, name, tagline and chips; leads to the next page. */
export function ServiceRow({ item, gradient, chips, onPress }) {
  return (
    <Card onPress={onPress} style={styles.row}>
      <Thumb image={item.image} icon={item.icon} gradient={gradient} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text heading numberOfLines={1} style={{ fontSize: 15, lineHeight: 22.5, fontWeight: "800", color: S[900] }}>{item.name}</Text>
        {item.tagline ? <Text numberOfLines={1} style={styles.sub}>{item.tagline}</Text> : null}
        <View style={styles.chips}>{chips}</View>
      </View>
      <ChevronRight size={20} color={S[300]} />
    </Card>
  );
}

/** Icon tile with a title and a line of text ("What we provide", "How it works"). */
export function InfoCard({ icon, number, title, text }) {
  return (
    <Card style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
      <View style={styles.infoIcon}><ServiceIcon name={icon} size={16} color={ORANGE[600]} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "700", color: S[900] }}>
          {number ? <Text style={{ fontSize: 13, fontWeight: "700", color: ORANGE[500] }}>{number}.  </Text> : null}
          {title}
        </Text>
        {text ? <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 19.5, fontWeight: "500", color: S[500] }}>{text}</Text> : null}
      </View>
    </Card>
  );
}

/** One ticked (or crossed) line of a list. */
export function Point({ icon: Icon = BadgeCheck, size = 16, color = "#009966", textColor = S[700], children }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
      <Icon size={size} color={color} style={{ marginTop: 2 }} />
      <Text style={{ flex: 1, fontSize: 13, lineHeight: 19.5, fontWeight: "500", color: textColor }}>{children}</Text>
    </View>
  );
}

/** <details>: a question, or the terms, that opens on tap. `line` separates the answer. */
export function Fold({ title, line, weight = "800", children }) {
  const [open, setOpen] = useState(false);
  return (
    <Card style={{ padding: 0 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={styles.fold}>
        <Text style={{ flex: 1, fontSize: 13, lineHeight: 19.5, fontWeight: weight, color: S[900] }}>{title}</Text>
        <ChevronDown size={16} color={S[400]} style={open && { transform: [{ rotate: "180deg" }] }} />
      </Pressable>
      {open && children ? (
        <Text style={line ? styles.foldLine : styles.foldText}>{children}</Text>
      ) : null}
    </Card>
  );
}

/** The orange call to action. */
export function OrangeButton({ title, right, onPress, busy, disabled, style }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.orange, right != null && { justifyContent: "space-between" }, (busy || disabled) && { opacity: 0.5 }, pressed && { opacity: 0.85 }, style]}
    >
      <Text heading={false} numberOfLines={1} style={[styles.orangeText, { flexShrink: 1 }]}>{title}</Text>
      {right != null ? <Text heading={false} style={styles.orangeText}>{right}</Text> : null}
    </Pressable>
  );
}

/** White button with a slate or gray edge. */
export function PlainButton({ title, onPress, disabled, radius = 14, color = S[700], line = S[300], weight = "600", style }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.plain, { borderRadius: radius, borderColor: line }, disabled && { opacity: 0.6 }, pressed && { backgroundColor: S[50] }, style]}
    >
      <Text heading={false} style={{ fontSize: 14, lineHeight: 20, fontWeight: weight, color }}>{title}</Text>
    </Pressable>
  );
}

/** Buy bar fixed under a plan page. */
export function BuyBar({ plan, onPress }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.buyBar, { paddingBottom: 12 + insets.bottom }]}>
      <OrangeButton title={`Book ${plan.name}`} right={plan.advanceAmount ? `${rupees(plan.advanceAmount)} advance` : rupees(plan.price)} onPress={onPress} />
    </View>
  );
}

/**
 * Opens checkout for an order the server made and confirms it. Resolves to {subscription-like result}
 * when paid, null otherwise (the customer has been told why).
 */
export async function checkout({ razorpay, prefill, verify, closed, unconfirmed }) {
  const outcome = await payAndVerify({ razorpay, prefill, verify }).catch((err) => {
    toast.error(errorMessage(err, unconfirmed));
    return null;
  });
  if (outcome?.status === "paid") return { result: outcome.result };
  if (outcome?.cancelled) toast(closed);
  else if (outcome) toast.error(outcome.message || "Payment failed. You can try again.");
  return null;
}

const styles = StyleSheet.create({
  sectionHead: { marginBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  sectionTitle: { flexShrink: 1, fontSize: 15, lineHeight: 22.5, fontWeight: "800", letterSpacing: -0.375, color: S[900] },
  card: { borderRadius: 24, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 14, ...SHADOW.xs },
  chip: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  caps: { fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  sub: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[500] },
  chips: { marginTop: 6, flexDirection: "row", flexWrap: "wrap", gap: 6 },
  infoIcon: { width: 36, height: 36, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE[50] },
  fold: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 14 },
  foldLine: { borderTopWidth: 1, borderTopColor: S[100], paddingHorizontal: 14, paddingVertical: 12, fontSize: 13, lineHeight: 21, color: S[600] },
  foldText: { marginTop: -6, paddingHorizontal: 14, paddingBottom: 14, fontSize: 12, lineHeight: 19.5, fontWeight: "500", color: S[500] },
  orange: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: ORANGE[600], boxShadow: "0px 4px 6px -1px rgba(0,0,0,0.1), 0px 2px 4px -2px rgba(0,0,0,0.1)" },
  orangeText: { fontSize: 14, lineHeight: 20, fontWeight: "800", color: "#fff" },
  plain: { borderWidth: 1, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 10 },
  buyBar: { borderTopWidth: 1, borderTopColor: S[200], backgroundColor: "#fff", paddingHorizontal: 14, paddingTop: 12 },
});
