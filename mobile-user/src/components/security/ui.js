// QR Security design parts (web modules/security/components/ui.jsx): warm paper, dark ink and gold.
// Severity is the only place with loud colour.
import { ArrowLeft, Bike, Briefcase, Car, KeyRound, Package, PawPrint, ShieldCheck, Smartphone, UserRound, Users, Wallet, X } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { createElement, useEffect, useState } from "react";
import { ActivityIndicator, Animated, KeyboardAvoidingView, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, Ellipse, RadialGradient, Stop, SvgXml } from "react-native-svg";
import { tagUnderReview } from "../../api/security";
import { goTo, useBackOverride } from "../../navigation/back";
import { NAV_CLEARANCE } from "../shell/floating";
import { AppImage, BottomSheet, Screen, Skeleton, Text, useScopedFont } from "../ui";

export const T = { ink: "#1C1A17", soft: "#6B635A", paper: "#FBF8F3", line: "#ECE5DA", gold: "#C9A04A", goldDeep: "#A97E2C", sand: "#F3EFE8", cream: "#F7F3EC", red: "#c10007" };
export const CARD_SHADOW = { boxShadow: "0px 2px 10px rgba(28,26,23,0.05)" };

export const SEVERITY = {
  low: { label: "Info", bg: "#F3EFE8", fg: "#5C544B", dot: "#9A9088" },
  high: { label: "Important", bg: "#FEF3C7", fg: "#92400E", dot: "#D97706" },
  critical: { label: "Urgent", bg: "#FEE2E2", fg: "#991B1B", dot: "#DC2626" },
};

export const TYPE_META = {
  self: { label: "Me", icon: UserRound, tint: "#EDE6F6", ink: "#5B3E96" },
  vehicle: { label: "Vehicle", icon: Car, tint: "#E6EEF7", ink: "#1F4E85" },
  person: { label: "Family", icon: Users, tint: "#FBEADF", ink: "#9A4A16" },
  item: { label: "Item", icon: Package, tint: "#E7F2EA", ink: "#2C6B40" },
};
const ITEM_ICONS = { pet: PawPrint, bag: Briefcase, keys: KeyRound, wallet: Wallet, gadget: Smartphone, other: Package };

const iconForAsset = (asset) => {
  if (asset?.type === "vehicle" && ["bike", "scooter"].includes(asset?.vehicle?.kind)) return Bike;
  if (asset?.type === "item") return ITEM_ICONS[asset?.item?.category] || Package;
  return TYPE_META[asset?.type]?.icon || Package;
};

// ---------- Text ----------

/** Text with the web's numbers: size, weight, colour and line height (1.5 unless given). */
export function Tx({ s = 14, w = "400", c = T.ink, lh = 1.5, head = false, mono, style, ...props }) {
  return <Text heading={head} {...props} style={[{ fontSize: s, lineHeight: Math.round(s * lh * 10) / 10, fontWeight: w, color: c }, mono && { fontFamily: "monospace" }, style]} />;
}

// ---------- Page ----------

/** `nav` leaves room for the bottom bar; `footer` stays above the keyboard. */
export function SecPage({ title, subtitle, backTo, onBack, right, nav, children, refreshing, onRefresh, scrollRef, footer, banner, contentStyle, header }) {
  const insets = useSafeAreaInsets();
  const back = onBack || (() => (backTo ? goTo(backTo) : router.back()));
  // The Android back button goes where the arrow goes.
  useBackOverride(() => {
    back();
    return true;
  });
  return (
    <Screen edges={[]} background={T.paper}>
      {header === null ? <View style={{ height: insets.top }} /> : (
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <RoundButton icon={ArrowLeft} label="Back" onPress={back} shadow />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Tx head s={17} w="700" lh={1.25} numberOfLines={1}>{title}</Tx>
            {subtitle ? <Tx s={12} c={T.soft} numberOfLines={1}>{subtitle}</Tx> : null}
          </View>
          {right || null}
        </View>
      )}
      {banner || null}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} colors={[T.goldDeep]} /> : undefined}
          contentContainerStyle={[{ paddingBottom: (footer ? 0 : insets.bottom) + (nav ? NAV_CLEARANCE : 32) }, contentStyle]}
        >
          {children}
        </ScrollView>
        {footer ? <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(16, insets.bottom), backgroundColor: T.paper }}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </Screen>
  );
}

export function RoundButton({ icon: Icon, label, onPress, shadow, size = 18, style }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress} style={({ pressed }) => [styles.round, shadow && { boxShadow: "0px 1px 4px rgba(0,0,0,0.06)" }, pressed && { transform: [{ scale: 0.95 }] }, style]}>
      <Icon size={size} color={T.ink} strokeWidth={2.2} />
    </Pressable>
  );
}

/** The dark "Add" pill of the list pages. */
export function AddButton({ icon: Icon, onPress }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.add}>
      <Icon size={16} color="#fff" />
      <Tx s={13} w="600" c="#fff">Add</Tx>
    </Pressable>
  );
}

export function Section({ title, action, children, style }) {
  return (
    <View style={[{ paddingHorizontal: 16 }, style]}>
      {title ? (
        <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
          <Tx head s={15} w="700">{title}</Tx>
          {action || null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Card({ children, onPress, style, label }) {
  if (!onPress) return <View style={[styles.card, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.card, style, pressed && { transform: [{ scale: 0.99 }] }]}>
      {children}
    </Pressable>
  );
}

/** Rows with a line between them. */
export function Rows({ children, style }) {
  const rows = [children].flat(2).filter(Boolean);
  return (
    <Card style={style}>
      {rows.map((row, i) => <View key={row.key ?? i} style={i ? { borderTopWidth: 1, borderTopColor: T.line } : null}>{row}</View>)}
    </Card>
  );
}

/** Icon in a tinted square, a title, a line under it and something on the right. */
export function Row({ icon: Icon, tint = T.sand, ink = T.goldDeep, title, titleColor, sub, right, onPress, bare }) {
  return (
    <Pressable accessibilityRole={onPress ? "button" : undefined} disabled={!onPress} onPress={onPress} android_ripple={onPress ? { color: "rgba(0,0,0,0.04)" } : undefined} style={styles.row}>
      {bare ? <Icon size={18} color={ink} /> : <View style={[styles.rowIcon, { backgroundColor: tint }]}><Icon size={17} color={ink} /></View>}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Tx s={14} w="600" c={titleColor}>{title}</Tx>
        {sub ? <Tx s={12} c={T.soft}>{sub}</Tx> : null}
      </View>
      {right || null}
    </Pressable>
  );
}

// ---------- Controls ----------

const VARIANTS = {
  primary: { bg: T.ink, fg: "#fff" },
  outline: { bg: "#fff", fg: T.ink, line: T.line },
  ghost: { bg: "transparent", fg: T.ink },
  danger: { bg: "#B91C1C", fg: "#fff" },
};
const SIZES = {
  sm: { height: 36, paddingHorizontal: 14, font: 13, borderRadius: 999 },
  md: { height: 48, paddingHorizontal: 20, font: 14.5, borderRadius: 24 },
  lg: { height: 56, paddingHorizontal: 24, font: 15.5, borderRadius: 24 },
};

export function Button({ children, variant = "primary", size = "md", loading, disabled, icon: Icon, onPress, color, style }) {
  const v = VARIANTS[variant];
  const { font, ...box } = SIZES[size];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(loading) }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [styles.button, box, { backgroundColor: v.bg }, v.line && { borderWidth: 1, borderColor: v.line }, off && { opacity: 0.5 }, pressed && { transform: [{ scale: 0.98 }] }, style]}
    >
      {loading ? <ActivityIndicator size="small" color={color || v.fg} /> : Icon ? <Icon size={size === "sm" ? 15 : 18} color={color || v.fg} strokeWidth={2.2} /> : null}
      <Tx s={font} w="600" c={color || v.fg} numberOfLines={1}>{children}</Tx>
    </Pressable>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked }} accessibilityLabel={label} hitSlop={8} onPress={() => onChange(!checked)} style={[styles.toggle, { backgroundColor: checked ? T.ink : "#DCD4C8" }]}>
      <View style={[styles.knob, { left: checked ? 22 : 2 }]} />
    </Pressable>
  );
}

export function CheckBox({ checked, icon: Icon, children, onPress, style }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: Boolean(checked) }} onPress={onPress} style={[{ flexDirection: "row", alignItems: "flex-start", gap: 12 }, style]}>
      <View style={[styles.check, { backgroundColor: checked ? T.ink : "#fff", borderColor: checked ? T.ink : "#CFC5B7" }]}>{checked ? <Icon size={14} color="#fff" strokeWidth={3} /> : null}</View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

export function Field({ label, icon: Icon, hint, error, children, optional }) {
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {Icon ? <Icon size={14} color={T.ink} /> : null}
          <Tx s={13} w="600">{label}</Tx>
        </View>
        {optional ? <Tx s={11.5} c={T.soft}>Optional</Tx> : null}
      </View>
      {children}
      {error || hint ? <Tx s={12} c={error ? T.red : T.soft} style={{ marginTop: 4 }}>{error || hint}</Tx> : null}
    </View>
  );
}

export function Input({ mono, spacing, style, multiline, ...props }) {
  const [focused, setFocused] = useState(false);
  const font = useScopedFont("400");
  return (
    <TextInput
      placeholderTextColor="#A69C91"
      multiline={multiline}
      {...props}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.input, multiline && { height: 92, paddingTop: 12, paddingHorizontal: 12, textAlignVertical: "top" }, mono ? { fontFamily: "monospace", letterSpacing: spacing } : font, focused && { boxShadow: "0px 0px 0px 2px rgba(201,160,74,0.4)" }, style]}
    />
  );
}

export function Chip({ label, active, icon: Icon, onPress, note }) {
  const fg = active ? "#fff" : T.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.chip, active && { backgroundColor: T.ink, borderColor: T.ink }]}>
      {Icon ? <Icon size={15} color={fg} /> : null}
      <Tx s={13} w="500" c={fg}>{label}</Tx>
      {note ? <Tx s={11} mono c={fg} style={{ opacity: 0.7 }}>{note}</Tx> : null}
    </Pressable>
  );
}

export const ChipRow = ({ children }) => <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;

export function ChoiceChips({ value, onChange, options }) {
  return <ChipRow>{options.map((o) => <Chip key={o.value} label={o.label} icon={o.icon} active={value === o.value} onPress={() => onChange(o.value)} />)}</ChipRow>;
}

export function Segmented({ value, onChange, options }) {
  return (
    <View style={styles.segTrack}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, gap: 4, padding: 4 }}>
        {options.map((o) => {
          const active = value === o.value;
          return (
            <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => onChange(o.value)} style={[styles.seg, active && styles.segOn]}>
              <Tx s={13} w="600" c={active ? T.ink : T.soft}>{o.label}</Tx>
              {o.count != null ? <View style={[styles.segCount, active && { backgroundColor: "#F1ECE3" }]}><Tx s={11} w="600" c={active ? T.ink : T.soft}>{o.count}</Tx></View> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ---------- Display ----------

export function TypeIcon({ asset, size = 44 }) {
  const meta = TYPE_META[asset?.type] || TYPE_META.item;
  const box = { width: size, height: size, borderRadius: Math.min(24, size / 2) };
  if (asset?.photoUrl) return <AppImage src={asset.photoUrl} width={size * 3} placeholderType="none" contentFit="cover" style={box} />;
  return <View style={[box, styles.center, { backgroundColor: meta.tint }]}>{createElement(iconForAsset(asset), { size: size * 0.48, color: meta.ink, strokeWidth: 2 })}</View>;
}

export function SeverityPill({ severity }) {
  const s = SEVERITY[severity] || SEVERITY.low;
  return (
    <View style={[styles.smallPill, { backgroundColor: s.bg }]}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: s.dot }} />
      <Tx s={11} w="600" c={s.fg}>{s.label}</Tx>
    </View>
  );
}

const PILLS = { neutral: ["#F3EFE8", "#5C544B"], good: ["#DCFCE7", "#166534"], warn: ["#FEF3C7", "#92400E"], bad: ["#FEE2E2", "#991B1B"], live: ["#DCFCE7", "#166534"] };
export function StatusPill({ tone = "neutral", children }) {
  const [bg, fg] = PILLS[tone];
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {tone === "live" ? <LiveDot size={8} /> : null}
      <Tx s={11.5} w="600" c={fg} numberOfLines={1}>{children}</Tx>
    </View>
  );
}

/** A dot with a ring that keeps spreading (animate-ping). */
export function LiveDot({ size = 10, color = "#00a63e", ring = "#00c950" }) {
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(anim, { toValue: 1, duration: 1000, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [anim]);
  const dot = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={dot}>
      <Animated.View style={[StyleSheet.absoluteFill, dot, { backgroundColor: ring, opacity: anim.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0.6, 0, 0] }), transform: [{ scale: anim.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 2, 2] }) }] }]} />
      <View style={[dot, { backgroundColor: color }]} />
    </View>
  );
}

/** The QR drawn by our own server as SVG. */
export function QrImage({ svg, size = 200, dim, style }) {
  return (
    <View accessibilityRole="image" accessibilityLabel="QR code" style={[styles.qr, { width: size, height: size }, dim && { opacity: 0.3 }, style]}>
      {svg ? <SvgXml xml={svg} width="100%" height="100%" /> : <Bone style={{ flex: 1, borderRadius: 14 }} />}
    </View>
  );
}

/** The QR waits for admin approval: no code, no QR image, no sticker yet. */
export function QrUnderReview({ tag, size = 200, dark }) {
  const rejected = tag?.review?.status === "rejected";
  const fg = dark ? "#fff" : T.ink;
  return (
    <View style={[styles.review, { width: size, minHeight: size, backgroundColor: dark ? "rgba(255,255,255,0.08)" : rejected ? "#FEF2F2" : "#FBF3E4", borderColor: dark ? "rgba(255,255,255,0.3)" : rejected ? "#FCA5A5" : "#E3C98F" }]}>
      <Text style={{ fontSize: 26, lineHeight: 34 }}>{rejected ? "⚠️" : "⏳"}</Text>
      <Tx s={size < 150 ? 12 : 14} w="700" lh={1.25} c={fg} style={{ marginTop: 4, textAlign: "center" }}>{rejected ? "QR not approved" : "Your QR is under review"}</Tx>
      {size >= 150 ? (
        <Tx s={11.5} lh={1.375} c={dark ? "rgba(255,255,255,0.7)" : T.soft} style={{ marginTop: 4, textAlign: "center" }}>
          {rejected ? tag?.review?.note || "Please contact support." : "We'll notify you once it's approved. Then you can download and print it."}
        </Tx>
      ) : null}
    </View>
  );
}

/** Dark card with a gold glow (the personal QR). */
export const Hero = ({ children }) => (
  <LinearGradient colors={["#24211D", "#1C1A17", "#2E271C"]} locations={[0, 0.55, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.hero}>
    <Svg pointerEvents="none" width={280} height={280} style={{ position: "absolute", right: -108, top: -108 }}>
      <Defs>
        <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
          <Stop offset="0.3" stopColor="#C9A04A" stopOpacity="0.25" />
          <Stop offset="1" stopColor="#C9A04A" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Ellipse cx={140} cy={140} rx={140} ry={140} fill="url(#glow)" />
    </Svg>
    {children}
  </LinearGradient>
);

export const HeroBadge = () => (
  <View style={styles.heroBadge}>
    <ShieldCheck size={13} color="#E8C27A" />
    <Tx s={11} w="600" c="#E8C27A">Your personal QR</Tx>
  </View>
);

export function Empty({ icon: Icon, title, text, action }) {
  return (
    <View style={styles.empty}>
      <View style={[styles.center, { width: 56, height: 56, borderRadius: 24, backgroundColor: T.sand, marginBottom: 12 }]}><Icon size={26} color={T.goldDeep} /></View>
      <Tx head s={15} w="700" style={{ textAlign: "center" }}>{title}</Tx>
      {text ? <Tx s={13} lh={1.625} c={T.soft} style={{ marginTop: 4, maxWidth: 280, textAlign: "center" }}>{text}</Tx> : null}
      {action ? <View style={{ marginTop: 16 }}>{action}</View> : null}
    </View>
  );
}

/** Dashed box with one line of text. */
export const DashedNote = ({ children }) => <View style={styles.dashed}><Tx s={13} c={T.soft} style={{ textAlign: "center" }}>{children}</Tx></View>;

export const Bone = ({ style }) => <Skeleton style={[{ backgroundColor: "#EEE7DC", borderRadius: 24 }, style]} />;

export function ListSkeleton({ rows = 3 }) {
  return <View style={{ gap: 10 }}>{Array.from({ length: rows }, (_, i) => <Bone key={i} style={{ height: 76, borderRadius: 18 }} />)}</View>;
}

export function ErrorState({ error, onRetry }) {
  return (
    <View style={[styles.card, { padding: 20, alignItems: "center", boxShadow: undefined }]}>
      <Tx s={14} w="600">Couldn’t load this</Tx>
      <Tx s={13} c={T.soft} style={{ marginTop: 4, textAlign: "center" }}>{error?.message || "Something went wrong. Please try again."}</Tx>
      {onRetry ? <Button variant="outline" size="sm" onPress={onRetry} style={{ marginTop: 12 }}>Try again</Button> : null}
    </View>
  );
}

// ---------- Sheets ----------

export function Sheet({ open, onClose, title, children, footer }) {
  return (
    <BottomSheet visible={open} onClose={onClose} style={styles.sheet}>
      <View style={styles.sheetHead}>
        <Tx head s={17} w="700" style={{ flex: 1 }}>{title}</Tx>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={6} onPress={onClose} style={{ padding: 8 }}><X size={18} color={T.ink} /></Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 2, paddingBottom: 16 }}>{children}</ScrollView>
      {footer ? <View style={styles.sheetFoot}>{footer}</View> : null}
    </BottomSheet>
  );
}

/** Keeps the last text while the sheet slides away. */
export function ConfirmSheet({ open, onClose, title, text, confirmLabel = "Confirm", tone = "primary", loading, onConfirm }) {
  const [shown, setShown] = useState({ title, text, confirmLabel });
  if (open && (shown.title !== title || shown.text !== text || shown.confirmLabel !== confirmLabel)) setShown({ title, text, confirmLabel });
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={shown.title}
      footer={(
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button variant="outline" style={{ flex: 1 }} onPress={onClose}>Cancel</Button>
          <Button variant={tone} style={{ flex: 1 }} loading={loading} onPress={onConfirm}>{shown.confirmLabel}</Button>
        </View>
      )}
    >
      <Tx s={14} lh={1.625} c={T.soft}>{shown.text}</Tx>
    </Sheet>
  );
}

export { tagUnderReview };

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: T.paper, borderBottomWidth: 1, borderBottomColor: T.line },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", borderWidth: 1, borderColor: T.line },
  add: { height: 40, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, borderRadius: 999, backgroundColor: T.ink },
  card: { borderRadius: 18, borderWidth: 1, borderColor: T.line, backgroundColor: "#fff", ...CARD_SHADOW },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  rowIcon: { width: 36, height: 36, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  button: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  toggle: { width: 48, height: 28, borderRadius: 14 },
  knob: { position: "absolute", top: 2, width: 24, height: 24, borderRadius: 12, backgroundColor: "#fff", boxShadow: "0px 1px 3px rgba(0,0,0,0.15)" },
  check: { width: 20, height: 20, marginTop: 1, borderRadius: 8, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  input: { height: 48, borderRadius: 24, borderWidth: 1, borderColor: T.line, backgroundColor: "#fff", paddingHorizontal: 16, paddingVertical: 0, fontSize: 15, color: T.ink },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: T.line, backgroundColor: "#fff" },
  segTrack: { borderRadius: 24, backgroundColor: "#F1ECE3", overflow: "hidden" },
  seg: { flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14 },
  segOn: { backgroundColor: "#fff", elevation: 1 },
  segCount: { paddingHorizontal: 6, borderRadius: 999 },
  smallPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  pill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  qr: { borderRadius: 24, borderWidth: 1, borderColor: T.line, backgroundColor: "#fff", padding: 10, overflow: "hidden" },
  review: { alignItems: "center", justifyContent: "center", borderRadius: 24, borderWidth: 1, borderStyle: "dashed", padding: 12 },
  hero: { flexDirection: "row", alignItems: "center", gap: 16, padding: 20, borderRadius: 26, overflow: "hidden", boxShadow: "0px 12px 30px rgba(28,26,23,0.25)" },
  heroBadge: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: "rgba(255,255,255,0.1)" },
  empty: { alignItems: "center", borderRadius: 22, borderWidth: 1, borderStyle: "dashed", borderColor: T.line, backgroundColor: "#fff", paddingHorizontal: 24, paddingVertical: 40 },
  dashed: { borderRadius: 18, borderWidth: 1, borderStyle: "dashed", borderColor: T.line, backgroundColor: "#fff", padding: 16 },
  sheet: { backgroundColor: T.paper, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  sheetFoot: { borderTopWidth: 1, borderTopColor: T.line, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
});
