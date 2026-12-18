// Shared parts of the Construction and AMC pages (web construction/user/components/ui.jsx and the
// form classes repeated on its booking pages).
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowLeft, Check, ChevronDown } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { goTo, useBackOverride } from "../../navigation/back";
import { NAV_CLEARANCE } from "../shell/floating";
import ModuleHeader from "../shell/ModuleHeader";
import { ScreenRefreshControl } from "../shell/ScreenRefresh";
import { BottomSheet, Screen, SheetHandle, Skeleton, Text, useScopedFont } from "../ui";

export const S = {
  50: "#f8fafc", 100: "#f1f5f9", 200: "#e2e8f0", 300: "#cad5e2", 400: "#90a1b9",
  500: "#62748e", 600: "#45556c", 700: "#314158", 800: "#1d293d", 900: "#0f172b",
};
export const G = { 50: "#f9fafb", 100: "#f3f4f6", 200: "#e5e7eb", 300: "#d1d5dc", 400: "#99a1af", 500: "#6a7282", 600: "#4a5565", 700: "#364153", 900: "#101828" };
export const PRIMARY = "#FF6A00";
export const PAD = 18;

/** Badge colours (Tailwind bg-*-50 / text-*-700 / ring-*-200). */
export const TONE = {
  slate: { bg: S[100], fg: S[600], line: S[200] },
  gray: { bg: G[100], fg: G[600], line: G[200] },
  amber: { bg: "#fffbeb", fg: "#bb4d00", line: "#fee685" },
  emerald: { bg: "#ecfdf5", fg: "#007a55", line: "#a4f4cf" },
  blue: { bg: "#eff6ff", fg: "#1447e6", line: "#bedbff" },
  rose: { bg: "#fff1f2", fg: "#c70036", line: "#ffccd3" },
  red: { bg: "#fef2f2", fg: "#c10007", line: "#ffc9c9" },
  orange: { bg: "#fff7ed", fg: "#ca3500", line: "#ffd7a8" },
  violet: { bg: "#f5f3ff", fg: "#7008e7", line: "#ddd6ff" },
};

/** Badge tone of a project status. */
export const PROJECT_TONE = { awaiting_funding: "amber", active: "blue", on_hold: "orange", handover_pending: "violet", completed: "emerald", closed: "gray", cancelled: "rose" };

// shadow-2xs / shadow-xs / shadow-sm
export const SHADOW = {
  "2xs": { boxShadow: "0px 1px 0px rgba(0,0,0,0.05)" },
  xs: { boxShadow: "0px 1px 2px rgba(0,0,0,0.05)" },
  sm: { boxShadow: "0px 1px 3px rgba(0,0,0,0.1), 0px 1px 2px -1px rgba(0,0,0,0.1)" },
};

export const shortDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
export const dateTime = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—");
export const num = (v) => Number(v || 0).toLocaleString("en-IN");
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function PageHeader({ title, subtitle, backTo, onBack, right, top = 0 }) {
  return (
    <View style={[styles.header, { paddingTop: top + 12 }]}>
      <Pressable accessibilityLabel="Back" hitSlop={6} onPress={onBack || (() => (backTo ? goTo(backTo) : router.back()))} style={styles.back}>
        <ArrowLeft size={16} color={S[700]} strokeWidth={2.5} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text heading numberOfLines={1} style={styles.headerTitle}>{title}</Text>
        {subtitle ? <Text numberOfLines={1} style={styles.headerSub}>{subtitle}</Text> : null}
      </View>
      {right || null}
    </View>
  );
}

/** Fades the page out behind the floating bottom bar. */
const NavFade = () => <LinearGradient pointerEvents="none" colors={["rgba(248,250,252,0)", "rgba(248,250,252,0.85)", S[50]]} style={styles.fade} />;

/** Inner page: sticky header and a scrolling body. `nav` leaves room for the bottom bar, `list` replaces the body. */
export function ConPage({ title, subtitle, backTo, onBack, right, nav = true, children, refreshing, onRefresh, contentStyle, scrollRef, footer, overlay, list, onContentSizeChange }) {
  const insets = useSafeAreaInsets();
  // The Android back button goes where the arrow goes.
  useBackOverride(() => {
    if (onBack) onBack();
    else if (backTo) goTo(backTo);
    else return false;
    return true;
  });
  return (
    <Screen edges={[]} background={S[50]}>
      <PageHeader title={title} subtitle={subtitle} backTo={backTo} onBack={onBack} right={right} top={insets.top} />
      {list || <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          onContentSizeChange={onContentSizeChange}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} colors={[PRIMARY]} /> : undefined}
          contentContainerStyle={[{ paddingHorizontal: PAD, paddingTop: 24, paddingBottom: insets.bottom + (nav ? NAV_CLEARANCE : 24) }, contentStyle]}
        >
          {children}
        </ScrollView>
        {footer || null}
      </KeyboardAvoidingView>}
      {nav ? <NavFade /> : null}
      {overlay || null}
    </Screen>
  );
}

/** Module home: the location header on top of a scrolling body. `sticky` renders between the two. */
export function ModuleHomePage({ path, notificationsPath, sticky, children, refreshing, onRefresh, overlay, contentStyle }) {
  const insets = useSafeAreaInsets();
  return (
    <Screen edges={[]} background={S[50]}>
      <ModuleHeader source="construction" path={path} accent="#FE9A00" notificationsPath={notificationsPath} />
      {sticky || null}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} colors={[PRIMARY]} /> : <ScreenRefreshControl />}
          contentContainerStyle={[{ paddingHorizontal: PAD, paddingTop: 14, paddingBottom: insets.bottom + NAV_CLEARANCE + 32, gap: 14 }, contentStyle]}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
      <NavFade />
      {overlay || null}
    </Screen>
  );
}

export function EmptyState({ icon: Icon, title, detail, action }) {
  return (
    <View style={styles.empty}>
      {Icon ? (
        <View style={styles.emptyIcon}>
          <Icon size={24} color="#e17100" />
        </View>
      ) : null}
      <Text heading={false} style={styles.emptyTitle}>{title}</Text>
      {detail ? <Text style={styles.emptyDetail}>{detail}</Text> : null}
      {action ? <View style={{ marginTop: 20 }}>{action}</View> : null}
    </View>
  );
}

/** The small dark button of empty states and cards. */
export function DarkButton({ title, onPress, busy, disabled, color = S[900], fg = "#fff", line, style, icon: Icon, right: Right, small }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.dark, { backgroundColor: color }, line && { borderWidth: 1, borderColor: line }, (busy || disabled) && { opacity: 0.5 }, pressed && { opacity: 0.85 }, style]}
    >
      {busy ? <ActivityIndicator size="small" color={fg} /> : Icon ? <Icon size={small ? 14 : 16} color={fg} /> : null}
      <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: fg }}>{title}</Text>
      {Right ? <Right size={14} color={fg} /> : null}
    </Pressable>
  );
}

export function Bones({ count = 3, height = 96, gap = 12, radius = 14 }) {
  return (
    <View style={{ gap }}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} style={{ height, borderRadius: radius, backgroundColor: S[200] }} />
      ))}
    </View>
  );
}

/** rounded-full badge, optional ring. */
export function Badge({ tone = "slate", ring, children, style, textStyle }) {
  const t = TONE[tone] || TONE.slate;
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }, ring && { borderWidth: 1, borderColor: t.line }, style]}>
      <Text style={[{ fontSize: 11, lineHeight: 16.5, fontWeight: "800", color: t.fg }, textStyle]}>{children}</Text>
    </View>
  );
}

// ---------- Booking form (rounded-md gray fields) ----------

export function Label({ children, required, style }) {
  return (
    <Text style={[styles.label, style]}>
      {children}
      {required ? <Text style={{ color: "#fb2c36" }}> *</Text> : null}
    </Text>
  );
}

export function Input({ label, required, multiline, style, ref, inputStyle, ...props }) {
  const font = useScopedFont("400");
  return (
    <View style={style}>
      {label ? <Label required={required}>{label}</Label> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={G[400]}
        accessibilityLabel={label}
        multiline={multiline}
        {...props}
        style={[styles.input, multiline && { height: 78, textAlignVertical: "top", paddingTop: 8 }, font, inputStyle]}
      />
    </View>
  );
}

/** <select>: a field that opens a list. */
export function Select({ label, value, options, onChange, placeholder = "Select" }) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <View>
      {label ? <Label>{label}</Label> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)} style={[styles.input, styles.select]}>
        <Text style={{ flex: 1, fontSize: 14, color: current ? G[900] : G[400] }}>{current?.label || placeholder}</Text>
        <ChevronDown size={16} color={G[900]} />
      </Pressable>
      <BottomSheet visible={open} onClose={() => setOpen(false)}>
        <SheetHandle />
        <View style={{ padding: 12, paddingTop: 4 }}>
          {label ? <Text style={{ padding: 12, fontSize: 14, fontWeight: "600", color: G[900] }}>{label}</Text> : null}
          {options.map((o) => (
            <Pressable key={String(o.value)} onPress={() => { onChange(o.value); setOpen(false); }} style={styles.option}>
              <Text style={{ flex: 1, fontSize: 14, color: G[900], fontWeight: o.value === value ? "600" : "400" }}>{o.label}</Text>
              {o.value === value ? <Check size={18} color={PRIMARY} /> : null}
            </Pressable>
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

/** The orange (or outlined) full-width button of the booking pages. */
export function FormButton({ title, onPress, busy, disabled, outline, style }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.formBtn, outline && { backgroundColor: "#fff", borderWidth: 1, borderColor: G[300] }, (busy || disabled) && { opacity: 0.5 }, pressed && { opacity: 0.85 }, style]}
    >
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: outline ? G[700] : "#fff" }}>{title}</Text>
    </Pressable>
  );
}

export function Row({ label, value, strong, style, small }) {
  const base = { fontSize: small ? 12 : 14, lineHeight: small ? 16 : 20, color: strong ? G[900] : small ? G[500] : G[600], fontWeight: strong ? "600" : "400" };
  return (
    <View style={[{ flexDirection: "row", justifyContent: "space-between", gap: 12 }, style]}>
      <Text style={[base, { flexShrink: 1 }]}>{label}</Text>
      <Text style={[base, { flexShrink: 1, textAlign: "right" }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 96 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#fff", paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: "rgba(226,232,240,0.8)", ...SHADOW.xs, zIndex: 5 },
  back: { width: 36, height: 36, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(241,245,249,0.8)" },
  headerTitle: { fontSize: 16, lineHeight: 24, fontWeight: "800", letterSpacing: -0.4, color: S[900] },
  headerSub: { fontSize: 11, lineHeight: 16.5, fontWeight: "500", color: S[500] },
  empty: { borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: S[300], backgroundColor: "#fff", paddingHorizontal: 24, paddingVertical: 48, alignItems: "center" },
  emptyIcon: { width: 48, height: 48, marginBottom: 16, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#fff4e0", boxShadow: "0px 0px 0px 4px rgba(254,154,0,0.06)" },
  emptyTitle: { fontSize: 16, lineHeight: 24, fontWeight: "800", color: S[900], textAlign: "center" },
  emptyDetail: { marginTop: 6, maxWidth: 320, fontSize: 13, lineHeight: 21, fontWeight: "500", color: S[500], textAlign: "center" },
  dark: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  badge: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  label: { marginBottom: 4, fontSize: 14, lineHeight: 20, fontWeight: "500", color: G[700] },
  input: { height: 38, borderRadius: 8, borderWidth: 1, borderColor: G[300], backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 0, fontSize: 14, color: G[900] },
  select: { flexDirection: "row", alignItems: "center", gap: 8 },
  option: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, minHeight: 48 },
  formBtn: { minHeight: 40, borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 10, backgroundColor: PRIMARY },
});
