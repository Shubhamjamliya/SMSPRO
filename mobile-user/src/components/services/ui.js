// Home Services look (web styles/home-service.css + components/premium): white pages, orange
// actions, light grey cards and Outfit headings.
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowLeft, CalendarDays, Star, X } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLoop } from "../home/anim";
import { AppImage, Dialog, Text } from "../ui";

export const H = {
  brand: "#FF6A00",
  dark: "#E85D04",
  text: "#1F2937",
  sub: "#6B7280",
  muted: "#9CA3AF",
  border: "#E5E7EB",
  card: "#F8F9FA",
  divider: "#F1F5F9",
  green: "#22C55E",
  red: "#EF4444",
};

export const PASTELS = [
  { bg: "#FEFBE8", border: "#FEF08A", text: "#854D0E" },
  { bg: "#FAE8FF", border: "#F5D0FE", text: "#86198F" },
  { bg: "#FFE4E6", border: "#FECDD3", text: "#9F1239" },
  { bg: "#FFF1F2", border: "#FEE2E2", text: "#991B1B" },
  { bg: "#F0FDF4", border: "#BBF7D0", text: "#166534" },
  { bg: "#E0F2FE", border: "#BAE6FD", text: "#075985" },
  { bg: "#EEF2FF", border: "#C7D2FE", text: "#3730A3" },
  { bg: "#FEF3C7", border: "#FDE68A", text: "#92400E" },
  { bg: "#EFF6FF", border: "#BFDBFE", text: "#1E40AF" },
];

export const idOf = (v) => (v && typeof v === "object" ? String(v._id || v.id || "") : v ? String(v) : "");
export const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : "");

// The web plays short muted loops here. A Cloudinary clip is shown as a small animated WebP, so a
// row of them does not need a row of video players.
const loopUrl = (url) =>
  /res\.cloudinary\.com.*\/video\/upload\//i.test(url)
    ? url.replace("/video/upload/", "/video/upload/w_400,fl_awebp/").replace(/\.\w+$/, ".webp")
    : url;

export const Media = ({ src, style, ...props }) => (
  <AppImage src={src ? loopUrl(String(src).replace("/api/upload", "/upload")) : null} placeholderType="none" style={style} {...props} />
);

// ---------- Headers ----------

// The web goes back through history here; a page opened from a link has none.
export const hsBack = (fallback = "/services") => (router.canGoBack() ? router.back() : router.replace(fallback));

/** Page header. `box`: size of the bordered back button, or 0 for a plain arrow. */
export function HsHeader({ title, subtitle, onBack, right, icon, box = 34, size = 17, background = "#fff", compact }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top, backgroundColor: background }]}>
      <View style={[styles.headerRow, compact && { minHeight: 45, paddingVertical: 5 }]}>
        <Pressable accessibilityLabel="Go back" hitSlop={8} onPress={onBack || (() => hsBack())} style={box ? [styles.back, { width: box, height: box, borderRadius: box > 36 ? 14 : 10 }] : styles.plainBack}>
          <ArrowLeft size={18} color={H.text} strokeWidth={2.2} />
        </Pressable>
        {icon}
        <View style={{ flex: 1 }}>
          <Text heading numberOfLines={1} style={{ fontSize: size, fontWeight: "600", color: H.text }}>{title}</Text>
          {subtitle ? <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 10, lineHeight: 15, fontWeight: "600", letterSpacing: 1, color: H.sub }}>ID: <Text style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: 1, color: H.sub }}>{subtitle}</Text></Text> : null}
        </View>
        {right}
      </View>
    </View>
  );
}

/** Round back button that stays over a cover picture; `scrolled` puts white behind the status bar. */
export function CoverBack({ size = 32, onPress, scrolled }) {
  const insets = useSafeAreaInsets();
  return (
    <>
    {scrolled ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, backgroundColor: "#fff" }} /> : null}
    <Pressable accessibilityLabel="Go back" hitSlop={8} onPress={onPress || (() => hsBack())} style={[styles.coverBack, { top: insets.top + 12, width: size, height: size }]}>
      <ArrowLeft size={size / 2} color="#0f172b" strokeWidth={2.2} />
    </Pressable>
    </>
  );
}

// ---------- Buttons ----------

export function HsButton({ title, onPress, busy, disabled, outline, color = H.brand, icon: Icon, style, textStyle }) {
  const ink = outline ? color : "#fff";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(busy || disabled), busy: Boolean(busy) }}
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        outline ? { borderWidth: 1, borderColor: color, backgroundColor: "#fff" } : { backgroundColor: color },
        disabled && { opacity: 0.5 },
        pressed && { opacity: 0.85 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={ink} /> : Icon ? <Icon size={16} color={ink} /> : null}
      <Text numberOfLines={1} style={[{ fontSize: 13, fontWeight: "700", color: ink }, textStyle]}>{title}</Text>
    </Pressable>
  );
}

/** White pill over a service picture: "Add +", "Added ✓" or − n +. */
export function AddPill({ quantity = 0, options, busy, onAdd, onIncrease, onDecrease, onOpen, style }) {
  if (quantity > 0 && !options) {
    return (
      <View style={[styles.pill, { justifyContent: "space-between", paddingHorizontal: 6, borderColor: "#ddd6ff" }, busy && { opacity: 0.6 }, style]}>
        <Pressable accessibilityLabel="Remove one" hitSlop={8} disabled={busy} onPress={onDecrease} style={styles.step}>
          <Text style={styles.stepText}>-</Text>
        </Pressable>
        <Text style={{ fontSize: 11, fontWeight: "800", color: "#1d293d" }}>{quantity}</Text>
        <Pressable accessibilityLabel="Add one more" hitSlop={8} disabled={busy} onPress={onIncrease} style={styles.step}>
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
    );
  }
  const added = options && quantity > 0;
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      disabled={busy}
      onPress={options ? onOpen : onAdd}
      style={({ pressed }) => [styles.pill, added && { borderColor: "#009966" }, (pressed || busy) && { opacity: 0.7 }, style]}
    >
      {busy ? <ActivityIndicator size={12} color={H.brand} /> : (
        <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: added ? "#007a55" : H.brand }}>
          {added ? "Added " : "Add "}
          <Text style={{ fontSize: 10, fontWeight: "600", color: added ? "#007a55" : H.brand }}>{added ? "✓" : "+"}</Text>
        </Text>
      )}
    </Pressable>
  );
}

/** Total and one action, pinned to the bottom (web BottomCheckoutBar). */
export function CheckoutBar({ total, originalTotal, title = "View Cart", note = "Inclusive of taxes and charges", onPress, busy, disabled }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom + 18 }]}>
      <View style={styles.barCard}>
        <View>
          <Text style={{ fontSize: 9, lineHeight: 13.5, fontWeight: "500", letterSpacing: 1.6, textTransform: "uppercase", color: H.muted }}>Total payable</Text>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 2 }}>
            <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "900", color: H.text }}>₹{total}</Text>
            {Number(originalTotal) > Number(total) ? <Text style={{ fontSize: 11, textDecorationLine: "line-through", color: H.muted }}>₹{originalTotal}</Text> : null}
          </View>
          <Text style={{ marginTop: 2, fontSize: 9, lineHeight: 10, color: H.sub }}>{note}</Text>
        </View>
        <HsButton title={title} onPress={onPress} busy={busy} disabled={disabled} style={{ height: 32, paddingHorizontal: 16, borderRadius: 8, boxShadow: "0px 4px 6px rgba(0,0,0,0.1)" }} textStyle={{ fontSize: 12 }} />
      </View>
    </View>
  );
}

// ---------- Service card ----------

const visitDates = (workflow) => {
  let days = 0;
  return [...(workflow?.steps || [])]
    .sort((a, b) => (a.sequence || 0) - (b.sequence || 0))
    .map((step) => {
      days += step.daysAfterPreviousVisit || 0;
      const date = new Date();
      date.setDate(date.getDate() + days);
      return { days, date: date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) };
    });
};

function Visits({ workflow }) {
  const [open, setOpen] = useState(false);
  const visits = visitDates(workflow);
  if (!visits.length) return null;
  return (
    <>
      <Pressable hitSlop={6} onPress={() => setOpen(true)} style={styles.visits}>
        <CalendarDays size={12} color="#4f39f6" />
        <Text style={{ fontSize: 9, lineHeight: 13.5, fontWeight: "700", color: "#4f39f6" }}>{visits.length} Scheduled Visits</Text>
      </Pressable>
      <Dialog visible={open} onClose={() => setOpen(false)} style={{ padding: 20, maxWidth: 384, borderRadius: 14, backgroundColor: H.card }}>
        <View style={[styles.row, { paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: H.border }]}>
          <CalendarDays size={16} color="#615fff" />
          <Text style={{ flex: 1, fontWeight: "700", color: H.text }}>{visits.length} Scheduled Visits</Text>
          <Pressable accessibilityLabel="Close" hitSlop={10} onPress={() => setOpen(false)}><X size={16} color={H.sub} /></Pressable>
        </View>
        <ScrollView style={{ maxHeight: 400 }} contentContainerStyle={{ gap: 12, paddingTop: 16 }}>
          {visits.map((v, i) => (
            <View key={i} style={styles.visit}>
              <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 5, backgroundColor: "#615fff" }} />
              <View>
                <Text style={{ fontSize: 12, fontWeight: "700", color: H.text }}>Visit {i + 1}</Text>
                <Text style={{ fontSize: 11, marginTop: 2, fontWeight: "500", color: H.sub }}>{v.days === 0 ? "Today" : `After ${v.days} days`} ({v.date})</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      </Dialog>
    </>
  );
}

export function ServiceCard({ service, quantity, busy, onAdd, onIncrease, onDecrease, onOpen }) {
  const options = service.variants?.length > 0 || service.packages?.length > 0;
  return (
    <Pressable onPress={onOpen} style={({ pressed }) => [styles.service, pressed && { opacity: 0.9 }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text heading numberOfLines={2} style={{ fontSize: 14, lineHeight: 19, fontWeight: "600", letterSpacing: -0.35, color: H.text }}>{sentence(service.title)}</Text>
        {service.rating > 0 || service.reviews ? (
          <View style={[styles.row, { gap: 4, marginTop: 2 }]}>
            {service.rating > 0 ? (
              <>
                <Star size={12} color={H.sub} fill={H.sub} />
                <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: H.text }}>{service.rating}</Text>
              </>
            ) : null}
            {service.reviews ? <Text style={{ fontSize: 12, lineHeight: 16, color: H.sub }}>({service.reviews} reviews)</Text> : null}
          </View>
        ) : null}
        {service.serviceType !== "package_base" || !service.packages?.length ? (
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 6 }}>
            {service.isPriceDisclosed === false ? (
              <Text style={styles.noPrice}>Price not set</Text>
            ) : (
              <>
                <Text style={{ lineHeight: 20, fontWeight: "700", color: H.text }}>{service.variants?.length ? "Starting from " : ""}₹{service.price}</Text>
                {Number(service.originalPrice) > Number(service.price) ? <Text style={{ fontSize: 12, textDecorationLine: "line-through", color: H.muted }}>₹{service.originalPrice}</Text> : null}
              </>
            )}
          </View>
        ) : null}
        {service.description ? (
          <Text numberOfLines={2} style={styles.serviceText}>{service.description}</Text>
        ) : null}
        {service.serviceType === "multi_visit" ? <Visits workflow={service.workflow} /> : null}
      </View>
      <View style={{ width: 96, height: 96 }}>
        <Media src={service.image} width={96} style={styles.serviceImage} />
        <AddPill
          quantity={quantity}
          options={options}
          busy={busy}
          onAdd={onAdd}
          onIncrease={onIncrease}
          onDecrease={onDecrease}
          onOpen={onOpen}
          style={{ position: "absolute", bottom: -12, left: 12 }}
        />
      </View>
    </Pressable>
  );
}

// ---------- Blocks ----------

export const SectionHead = ({ children, style }) => (
  <Text heading style={[{ fontSize: 15.5, lineHeight: 18.6, fontWeight: "500", letterSpacing: -0.39, color: H.text }, style]}>{children}</Text>
);

/** Square picture with a name under it (categories, sub-categories). */
export function PictureTile({ title, src, width, color, onPress, letter }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ width, alignItems: "center", gap: 8 }, pressed && { transform: [{ scale: 0.95 }] }]}>
      <View style={[styles.tile, { width, height: width, backgroundColor: color?.bg || H.card }]}>
        {src ? (
          <Media src={src} width={width} style={StyleSheet.absoluteFill} />
        ) : (
          <View style={[styles.letter, { backgroundColor: color?.border || H.border }]}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: color?.text || H.sub }}>{letter || title?.[0]?.toUpperCase() || "?"}</Text>
          </View>
        )}
      </View>
      <Text numberOfLines={2} style={{ paddingHorizontal: 4, fontSize: 11, lineHeight: 15, fontWeight: "500", textAlign: "center", color: H.text }}>{title}</Text>
    </Pressable>
  );
}

/** Two to four page sheets and dialogs share this title row. */
export function SheetHead({ title, subtitle, onClose, size = 18, style }) {
  return (
    <View style={[styles.sheetHead, style]}>
      <View style={{ flex: 1 }}>
        <Text heading style={{ fontSize: size, lineHeight: size * 1.4, fontWeight: "600", color: H.text }}>{title}</Text>
        {subtitle ? <Text style={{ fontSize: 12, lineHeight: 16, marginTop: 2, color: H.sub }}>{subtitle}</Text> : null}
      </View>
      <Pressable accessibilityLabel="Close" hitSlop={8} onPress={onClose} style={styles.close}>
        <X size={18} color={H.sub} />
      </Pressable>
    </View>
  );
}

export function Cover({ src, height = 180, dim = true, children }) {
  return (
    <View style={{ height, backgroundColor: H.card }}>
      <Media src={src} width={400} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={["transparent", dim ? "rgba(0,0,0,0.3)" : "rgba(0,0,0,0.1)", dim ? "rgba(0,0,0,0.8)" : "rgba(0,0,0,0.6)"]} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

/** Grey shapes shown while a page loads; `shapes` is a list of [width, height, radius]. */
export function Bones({ shapes, style }) {
  const pulse = useLoop(1000, { pingPong: true });
  return (
    <Animated.View style={[{ gap: 16, padding: 16, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] }) }, style]}>
      {shapes.map(([width, height, borderRadius = 10], i) => (
        <View key={i} style={{ width, height, borderRadius, backgroundColor: "#EDEFF2" }} />
      ))}
    </Animated.View>
  );
}

export const LoadError = ({ text = "Could not load this page.", onRetry }) => (
  <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 32 }}>
    <Text style={{ textAlign: "center", color: H.sub }}>{text}</Text>
    <HsButton title="Try again" onPress={onRetry} />
  </View>
);

export function Note({ children, style }) {
  return (
    <View style={[styles.note, style]}>
      <Text style={{ textAlign: "center", color: H.sub }}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  header: { borderBottomWidth: 1, borderBottomColor: H.border },
  headerRow: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  back: { borderRadius: 10, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, alignItems: "center", justifyContent: "center", boxShadow: "0px 1px 3px rgba(0,0,0,0.1)" },
  plainBack: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  coverBack: { position: "absolute", left: 16, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.95)", boxShadow: "0px 4px 6px rgba(0,0,0,0.1)" },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 44, paddingHorizontal: 20, borderRadius: 10 },
  pill: { width: 72, height: 28, flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff", boxShadow: "0px 4px 6px rgba(0,0,0,0.1)" },
  step: { width: 20, height: 20, alignItems: "center", justifyContent: "center" },
  stepText: { fontSize: 14, lineHeight: 18, fontWeight: "700", color: H.brand },
  bar: { borderTopWidth: 1, borderTopColor: H.border, backgroundColor: "#fff", paddingHorizontal: 16, paddingTop: 12 },
  barCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, borderWidth: 1, borderColor: H.border, borderRadius: 8, backgroundColor: H.card, paddingHorizontal: 14, paddingVertical: 8, boxShadow: "0px 8px 24px rgba(17,24,39,0.06)" },
  visits: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 4, marginTop: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, borderWidth: 1, borderColor: "#E0E7FF", backgroundColor: "#F3F5FF" },
  visit: { flexDirection: "row", gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  service: { minHeight: 110, flexDirection: "row", alignItems: "center", gap: 16, borderWidth: 1, borderColor: H.border, borderRadius: 8, backgroundColor: "#fff", padding: 16, boxShadow: "0px 4px 20px rgba(17,24,39,0.02)" },
  serviceImage: { width: 96, height: 96, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: "#F1F5F9" },
  serviceText: { marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: H.border, fontSize: 11, lineHeight: 17.9, color: H.sub },
  noPrice: { fontSize: 10, fontWeight: "900", textTransform: "uppercase", color: H.muted, borderWidth: 1, borderColor: H.border, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  tile: { borderRadius: 8, overflow: "hidden", alignItems: "center", justifyContent: "center", boxShadow: "0px 2px 8px rgba(0,0,0,0.06)" },
  letter: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: H.divider },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: H.card },
  note: { padding: 20, borderRadius: 14, borderWidth: 1, borderColor: H.border, borderStyle: "dashed", backgroundColor: H.card },
});
