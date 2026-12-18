// Porter page shells and parts. The web module has three looks, kept as they are: the blue band
// (home, shipments, tracking), the booking steps (pale blue grid) and the cream pages.
import * as Clipboard from "expo-clipboard";
import { ArrowLeft, ChevronLeft, Copy, MapPin, Phone, X } from "lucide-react-native";
import { ActivityIndicator, KeyboardAvoidingView, Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, Path, Pattern, Rect } from "react-native-svg";
import { useAppBack } from "../../navigation/back";
import { B, INK, ORANGE } from "../../screens/porter/lib";
import { useAppTheme } from "../../theme/appThemes";
import { shadow } from "../../theme/tokens";
import { NAV_CLEARANCE } from "../shell/floating";
import { AppImage, BottomSheet, Screen, Text, toast } from "../ui";

export const ART = {
  coin: require("../../../assets/images/porter/coin.webp"),
  enterprise: require("../../../assets/images/porter/enterprise.webp"),
  fares: require("../../../assets/images/porter/fares.webp"),
  hero: require("../../../assets/images/porter/hero.webp"),
  map: require("../../../assets/images/porter/map.webp"),
  parcel: require("../../../assets/images/porter/step-parcel.webp"),
  pickup: require("../../../assets/images/porter/step-pickup.webp"),
  track: require("../../../assets/images/porter/step-track.webp"),
  eta: require("../../../assets/images/porter/why-eta.webp"),
  ontime: require("../../../assets/images/porter/why-ontime.webp"),
  secure: require("../../../assets/images/porter/why-secure.webp"),
};

export const useBlue = () => useAppTheme("porter");

export const Art = ({ name, style }) => (
  <View style={style}>
    <AppImage src={ART[name]} contentFit="contain" placeholderType="none" style={StyleSheet.absoluteFill} />
  </View>
);

// ---------- Pages ----------

export function BlueScroll({ children, nav, footer, bandHeight = 132, refreshControl }) {
  const t = useBlue();
  const insets = useSafeAreaInsets();
  return (
    <Screen edges={[]} background={t.background} statusBarStyle="light">
      <ScrollView
        refreshControl={refreshControl}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: footer ? 24 : (nav ? NAV_CLEARANCE : 32) + insets.bottom }}
      >
        <View style={[styles.band, { height: bandHeight + insets.top, backgroundColor: t.primary }]} />
        {children}
      </ScrollView>
      {/* Keeps the clock and battery readable once the band has scrolled away. */}
      <View style={[styles.strip, { height: insets.top, backgroundColor: t.primary }]} />
      {footer ? <StickyBar>{footer}</StickyBar> : null}
    </Screen>
  );
}

export function PageHead({ title, subtitle, onBack, right }) {
  const back = useAppBack();
  return (
    <View style={styles.row}>
      <Pressable accessibilityLabel="Go back" onPress={onBack || back} style={styles.glass}>
        <ChevronLeft size={21} color="#fff" strokeWidth={2.4} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text heading numberOfLines={1} style={styles.bandTitle}>{title}</Text>
        {subtitle ? <Text numberOfLines={1} style={styles.bandSub}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function PorterPage({ title, subtitle, onBack, right, children, ...page }) {
  return (
    <BlueScroll {...page}>
      <PageHead title={title} subtitle={subtitle} onBack={onBack} right={right} />
      <View style={{ marginTop: 20 }}>{children}</View>
    </BlueScroll>
  );
}

function Grid() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <Pattern id="grid" width={24} height={24} patternUnits="userSpaceOnUse">
          <Path d="M24 0.5H0.5V24" stroke={B} strokeOpacity={0.03} fill="none" />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#grid)" />
    </Svg>
  );
}

export function StepPage({ title, subtitle, onBack, footer, children }) {
  const back = useAppBack();
  const insets = useSafeAreaInsets();
  return (
    <Screen edges={["top"]} background="#F4F7FC" statusBarStyle="dark">
      <Grid />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: footer ? 24 : 32 + insets.bottom }}>
        <View style={[styles.row, { marginBottom: subtitle ? 16 : 12 }]}>
          <RoundBack onPress={onBack || back} />
          <View style={{ flex: 1 }}>
            <Text heading style={styles.stepTitle}>{title}</Text>
            {subtitle ? <Text style={styles.stepSub}>{subtitle}</Text> : null}
          </View>
        </View>
        {children}
      </ScrollView>
      {footer ? <View style={[styles.stepFoot, { paddingBottom: insets.bottom + 12 }]}>{footer}</View> : null}
    </Screen>
  );
}

export const RoundBack = ({ onPress, style }) => (
  <Pressable accessibilityLabel="Back" onPress={onPress} style={[styles.round, style]}>
    <ArrowLeft size={20} color="#1d293d" strokeWidth={2.2} />
  </Pressable>
);

export function CreamPage({ title, subtitle, onBack, right, footer, bare, children }) {
  const back = useAppBack();
  const insets = useSafeAreaInsets();
  return (
    <Screen edges={[]} background="#FAF7F2" statusBarStyle="dark">
      <View style={[styles.creamHead, { paddingTop: insets.top + 12 }]}>
        <Pressable accessibilityLabel="Go back" onPress={onBack || back} style={styles.creamBack}>
          <ChevronLeft size={20} color="#364153" strokeWidth={2.4} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text heading numberOfLines={1} style={{ fontSize: 15, lineHeight: 22.5, fontWeight: "700", color: "#101828" }}>{title}</Text>
          {subtitle ? <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 16.5, color: "#6a7282" }}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {bare ? (
        children
      ) : (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: footer ? 24 : 32 + insets.bottom }}>
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
      {footer ? <StickyBar>{footer}</StickyBar> : null}
    </Screen>
  );
}

export function StickyBar({ children }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.sticky, { paddingBottom: insets.bottom + 12 }]}>{children}</View>;
}

// ---------- Buttons ----------

/** The web's PrimaryButton (pill corners); `step` is the flatter button of the booking steps. */
export function Btn({ title, icon: Icon, onPress, color = ORANGE, outline, ink, busy, disabled, step, style }) {
  const text = outline ? ink || "#101828" : "#fff";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(busy || disabled), busy: Boolean(busy) }}
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        step && { height: 48, borderRadius: 14 },
        outline ? [styles.outline, ink && { borderColor: `${ink}4D` }] : { backgroundColor: color, boxShadow: `0px 10px 24px ${color}47` },
        (busy || disabled) && { opacity: 0.5 },
        pressed && { transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={text} /> : Icon ? <Icon size={16} color={text} /> : null}
      <Text numberOfLines={1} style={{ fontSize: 15, lineHeight: 22.5, fontWeight: "700", color: text }}>{title}</Text>
    </Pressable>
  );
}

export const StepBtn = (props) => <Btn step color={B} {...props} />;

export function CallButton({ phone, color, size = 40 }) {
  if (!phone) return null;
  return (
    <Pressable
      accessibilityLabel="Call partner"
      onPress={() => Linking.openURL(`tel:${String(phone).replace(/\s/g, "")}`).catch(() => toast.error("Could not open the phone app."))}
      style={[styles.call, { width: size, height: size, backgroundColor: color }]}
    >
      <Phone size={17} color="#fff" />
    </Pressable>
  );
}

// ---------- Blocks ----------

export const BlueCard = ({ style, children }) => <View style={[styles.blueCard, style]}>{children}</View>;

export function SectionTitle({ children }) {
  const t = useBlue();
  return <Text heading style={[styles.section, { color: t.muted }]}>{children}</Text>;
}

export const CreamLabel = ({ children }) => <Text heading style={styles.creamLabel}>{children}</Text>;

/** A dashed vertical line; Android cannot dash a single border side. */
export const Dashes = ({ color = "#A9B4C8", style }) => (
  <View style={[{ width: 1, flex: 1, overflow: "hidden" }, style]}>
    <View style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
      {Array.from({ length: 40 }, (_, i) => (
        <View key={i} style={{ height: 3, marginBottom: 2, backgroundColor: color }} />
      ))}
    </View>
  </View>
);

/** Route card of the booking steps: who and where, for pickup and drop. */
export function StepRoute({ rows, right }) {
  return (
    <View style={{ flexDirection: "row", gap: 12 }}>
      <View style={{ width: 10, alignItems: "center", paddingVertical: 6 }}>
        <View style={[styles.dot, { backgroundColor: "#22C55E" }]} />
        <Dashes color="#D1D5DB" style={{ marginVertical: 4 }} />
        <View style={[styles.dot, { backgroundColor: "#EF4444" }]} />
      </View>
      <View style={{ flex: 1, gap: 12 }}>
        {rows.map(([title, address], i) => (
          <View key={i}>
            <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "700", color: INK }}>{title}</Text>
            <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 16.5, color: "#6B7280" }}>{address}</Text>
          </View>
        ))}
      </View>
      {right}
    </View>
  );
}

/** Pickup and drop with full addresses (details and tracking). */
export function RouteCard({ pickup, drop }) {
  const t = useBlue();
  const caps = [styles.caps, { color: t.muted }];
  const line = { fontSize: 13.5, lineHeight: 18.6, color: t.text };
  return (
    <BlueCard style={{ padding: 16 }}>
      <View style={styles.routeRow}>
        <View style={{ width: 20, alignItems: "center" }}>
          <View style={styles.halo}><View style={[styles.dot, { width: 12, height: 12, borderRadius: 6, backgroundColor: "#16A34A" }]} /></View>
          <Dashes style={{ marginTop: 2 }} />
        </View>
        <View style={{ flex: 1, paddingBottom: 16 }}>
          <Text style={caps}>Pickup</Text>
          <Text style={line}>{pickup || "—"}</Text>
        </View>
      </View>
      <View style={styles.routeRow}>
        <View style={{ width: 20, alignItems: "center", paddingTop: 2 }}>
          <MapPin size={14} color="#fff" fill={t.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={caps}>Drop</Text>
          <Text style={line}>{drop || "—"}</Text>
        </View>
      </View>
    </BlueCard>
  );
}

export function Avatar({ partner, size = 48, color, soft }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: soft }}>
      {partner.photo ? (
        <AppImage src={partner.photo} width={size} placeholderType="none" style={StyleSheet.absoluteFill} />
      ) : (
        <Text style={{ fontSize: size * 0.37, fontWeight: "700", color }}>{(partner.name || "P").charAt(0).toUpperCase()}</Text>
      )}
    </View>
  );
}

const copy = async (otp) => {
  await Clipboard.setStringAsync(otp);
  toast.success("OTP copied");
};

export function OtpCard({ label, otp, hint, onCopy, color = B, background = "#fff", style }) {
  return (
    <View style={[styles.otp, { borderColor: `${color}59`, backgroundColor: background }, style]}>
      <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", color }}>{label}</Text>
      <View style={[styles.row, { gap: 4, marginTop: 4 }]}>
        <Text accessibilityLabel={`${label} ${otp.split("").join(" ")}`} style={{ fontSize: 31, lineHeight: 44, fontWeight: "800", letterSpacing: 9.4, color: INK }}>{otp}</Text>
        {onCopy ? (
          <Pressable accessibilityLabel="Copy OTP" hitSlop={8} onPress={() => copy(otp)} style={[styles.copy, { backgroundColor: `${color}14` }]}>
            <Copy size={16} color={color} />
          </Pressable>
        ) : null}
      </View>
      <Text style={{ marginTop: 4, fontSize: 11.5, lineHeight: 17, textAlign: "center", color: "#4a5565" }}>{hint}</Text>
    </View>
  );
}

/** Bottom sheet with the web's title row and round close button. */
export function PorterSheet({ visible, onClose, title, handle, children }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} style={{ borderTopLeftRadius: 28, borderTopRightRadius: 28 }}>
      {handle ? <View style={styles.handle} /> : null}
      <View style={styles.sheetHead}>
        <Text heading style={{ flex: 1, fontSize: handle ? 16 : 18, fontWeight: handle ? "700" : "800", letterSpacing: handle ? 0 : -0.45, color: INK }}>{title}</Text>
        <CloseButton onPress={onClose} />
      </View>
      {children}
    </BottomSheet>
  );
}

export const CloseButton = ({ onPress, style }) => (
  <Pressable accessibilityLabel="Close" hitSlop={8} onPress={onPress} style={[styles.close, style]}>
    <X size={16} color="#45556c" strokeWidth={2.4} />
  </Pressable>
);

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  band: { position: "absolute", top: 0, left: 0, right: 0, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  strip: { position: "absolute", top: 0, left: 0, right: 0 },
  glass: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.25)", backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  bandTitle: { fontSize: 19, lineHeight: 28.5, fontWeight: "700", letterSpacing: -0.47, color: "#fff" },
  bandSub: { fontSize: 12.5, lineHeight: 18.75, color: "rgba(255,255,255,0.75)" },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", boxShadow: "0px 6px 18px rgba(15,23,42,0.1)" },
  stepTitle: { fontSize: 18, lineHeight: 27, fontWeight: "700", letterSpacing: -0.45, color: INK },
  stepSub: { fontSize: 12, lineHeight: 18, fontWeight: "500", color: "#6B7280" },
  stepFoot: { borderTopWidth: 1, borderTopColor: "#E8EEF7", backgroundColor: "#fff", paddingHorizontal: 16, paddingTop: 12 },
  creamHead: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  creamBack: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#f3f4f6", alignItems: "center", justifyContent: "center" },
  sticky: { borderTopWidth: 1, borderTopColor: "#f3f4f6", backgroundColor: "#fff", paddingHorizontal: 16, paddingTop: 12, boxShadow: "0px -8px 30px rgba(0,0,0,0.06)" },
  btn: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 24, paddingHorizontal: 12 },
  outline: { borderWidth: 1, borderColor: "#e5e7eb", backgroundColor: "#fff" },
  call: { borderRadius: 999, alignItems: "center", justifyContent: "center" },
  blueCard: { borderRadius: 18, backgroundColor: "#fff", boxShadow: "0px 6px 24px rgba(20,45,100,0.07)" },
  section: { marginTop: 20, marginBottom: 8, paddingHorizontal: 2, fontSize: 13, lineHeight: 19.5, fontWeight: "600", letterSpacing: 0.3, textTransform: "uppercase" },
  creamLabel: { marginBottom: 8, fontSize: 12, lineHeight: 18, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", color: "#99a1af" },
  caps: { fontSize: 11, lineHeight: 16.5, fontWeight: "500", letterSpacing: 0.28, textTransform: "uppercase" },
  dot: { width: 10, height: 10, borderRadius: 5 },
  halo: { width: 20, height: 20, borderRadius: 10, backgroundColor: "#DDF4E3", alignItems: "center", justifyContent: "center" },
  routeRow: { flexDirection: "row", gap: 9 },
  otp: { borderWidth: 2, borderStyle: "dashed", borderRadius: 18, padding: 16, alignItems: "center" },
  copy: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, marginTop: 16, backgroundColor: "#e5e7eb" },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8 },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#F1F5F9", alignItems: "center", justifyContent: "center" },
});
export const stepCard = { borderRadius: 18, backgroundColor: "#fff", boxShadow: "0px 8px 22px rgba(15,40,90,0.05)" };
export const creamCard = { borderRadius: 24, borderWidth: 1, borderColor: "#f3f4f6", backgroundColor: "#fff", ...shadow.sm };
