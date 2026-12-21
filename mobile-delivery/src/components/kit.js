// Delivery UI kit. Native port of Frontend/src/modules/DeliveryV2/components/ui/deliveryUi.jsx
// (DeliveryPage, DeliveryPageHeader, DeliveryCard, DeliveryField, DeliveryPrimaryButton, ...)
// plus the toast and data hooks shared with mobile-vendor's kit.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ActivityIndicator, Animated, KeyboardAvoidingView, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text as RNText, TextInput, View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";
import { ArrowLeft, Inbox, X } from "lucide-react-native";
import { SLATE, colors, radius } from "../theme/tokens";

export { SLATE };

// ---------- Text ----------

export function Text({ style, ...props }) {
  return <RNText {...props} style={[{ color: SLATE[900], fontSize: 14 }, style]} />;
}

// ---------- Toast (web: sonner) ----------

let showToast = null;
const push = (message, tone) => showToast?.(String(message || ""), tone);
export const toast = Object.assign((m) => push(m, "info"), {
  success: (m) => push(m, "success"),
  error: (m) => push(m, "error"),
});

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const timer = useRef(null);
  useEffect(() => {
    showToast = (text, tone) => {
      if (!text) return;
      clearTimeout(timer.current);
      setMsg({ text, tone });
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
      timer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setMsg(null));
      }, 2800);
    };
    return () => {
      showToast = null;
      clearTimeout(timer.current);
    };
  }, [opacity]);
  if (!msg) return null;
  const bg = msg.tone === "error" ? "#B91C1C" : msg.tone === "success" ? "#15803D" : SLATE[800];
  return (
    <Animated.View pointerEvents="none" style={[styles.toast, { bottom: insets.bottom + 24, backgroundColor: bg, opacity }]}>
      <Text style={{ color: "#fff", fontWeight: "600", textAlign: "center" }}>{msg.text}</Text>
    </Animated.View>
  );
}

export const errorMessage = (err, fallback = "Something went wrong. Please try again.") =>
  (typeof err?.message === "string" && err.message) || fallback;

export const titleCase = (value) =>
  String(value || "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().replace(/\b\w/g, (c) => c.toUpperCase());

// ---------- Data hooks ----------

function useLatest(value) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

/** Load data on mount and when deps change; refresh() for pull-to-refresh, reload() silently. */
export function useLoad(loader, deps = [], { initial = null } = {}) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const loaderRef = useLatest(loader);
  const seq = useRef(0);

  const run = useCallback(async (mode) => {
    const id = ++seq.current;
    if (mode === "refresh") setRefreshing(true);
    else if (mode === "load") setLoading(true);
    try {
      const next = await loaderRef.current();
      if (id === seq.current) {
        setData(next);
        setError(null);
      }
    } catch (err) {
      if (id === seq.current) {
        setError(err);
        if (mode !== "silent") toast.error(errorMessage(err, "Could not load this page."));
      }
    } finally {
      if (id === seq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [loaderRef]);

  useEffect(() => {
    run("load");
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(() => run("refresh"), [run]);
  const reload = useCallback(() => run("silent"), [run]);
  return { data, setData, loading, refreshing, error, refresh, reload };
}

// ---------- Layout ----------

export function goBack(fallback = "/") {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/** DeliveryPageHeader: white bar, back arrow, bold title, optional subtitle and action. */
export function PageHeader({ title, subtitle, onBack, backTo, right }) {
  const back = onBack || (backTo ? () => goBack(backTo) : null);
  return (
    <View style={styles.header}>
      {back ? (
        <Pressable hitSlop={10} onPress={back} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Go back">
          <ArrowLeft size={20} color={SLATE[700]} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={styles.headerSub} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {right || null}
    </View>
  );
}

/** DeliveryPage: slate-50 screen with an optional header and a padded scroll body. */
export function Page({ title, subtitle, onBack, backTo, right, children, footer, refreshing, onRefresh, scroll = true, contentStyle }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <StatusBar style="dark" />
      {title != null ? <PageHeader title={title} subtitle={subtitle} onBack={onBack} backTo={backTo} right={right} /> : null}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.body, { paddingBottom: footer ? 24 : 40 }, contentStyle]}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} colors={[colors.primary]} /> : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, styles.body, contentStyle]}>{children}</View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** DeliveryCard. */
export function Card({ children, onPress, style }) {
  const body = <View style={[styles.card, style]}>{children}</View>;
  return onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.85 }}>
      {body}
    </Pressable>
  ) : body;
}

/** DeliverySectionTitle. */
export function SectionTitle({ children, style }) {
  return <Text style={[styles.sectionTitle, style]}>{children}</Text>;
}

/** DeliveryPrimaryButton: orange, h-12, rounded-xl, "Please wait…" while loading. */
export function PrimaryButton({ title, children, onPress, loading, disabled, tone, style, left }) {
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        styles.primaryShadow,
        { backgroundColor: tone || colors.primary },
        off && { opacity: 0.55 },
        pressed && !off && { opacity: 0.9, transform: [{ scale: 0.99 }] },
        style,
      ]}
    >
      <View style={styles.buttonRow}>
        {loading ? <ActivityIndicator size="small" color="#fff" /> : left || null}
        <Text style={styles.buttonText}>{loading ? "Please wait…" : title || children}</Text>
      </View>
    </Pressable>
  );
}

/** DeliverySecondaryButton: outlined slate, h-11. */
export function SecondaryButton({ title, children, onPress, disabled, style, left, textStyle }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.button, styles.secondary, disabled && { opacity: 0.55 }, pressed && { backgroundColor: SLATE[50] }, style]}
    >
      <View style={styles.buttonRow}>
        {left || null}
        <Text style={[{ color: SLATE[800], fontWeight: "600", fontSize: 14 }, textStyle]}>{title || children}</Text>
      </View>
    </Pressable>
  );
}

/** DeliveryField: uppercase label, required star, error / helper line. */
export function FieldLabel({ label, required, highlighted, optional }) {
  if (!label) return null;
  return (
    <Text style={styles.label}>
      {label}
      {required ? <Text style={[styles.label, { color: colors.danger }]}> *</Text> : null}
      {optional ? <Text style={[styles.label, { color: SLATE[400] }]}> (optional)</Text> : null}
      {highlighted ? <Text style={[styles.label, { color: "#B45309", textTransform: "none" }]}>  Needs review</Text> : null}
    </Text>
  );
}

export function Field({ label, required, optional, highlighted, helper, error, style, multiline, inputStyle, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ marginBottom: 14 }, style]}>
      <FieldLabel label={label} required={required} optional={optional} highlighted={highlighted} />
      <TextInput
        placeholderTextColor={SLATE[400]}
        cursorColor={colors.primary}
        multiline={multiline}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          styles.input,
          multiline && { minHeight: 88, textAlignVertical: "top", paddingTop: 12 },
          highlighted && { borderColor: "#FBBF24", backgroundColor: "#FFFBEB" },
          focused && styles.inputFocused,
          error && { borderColor: "#F87171" },
          props.editable === false && { backgroundColor: SLATE[50], color: SLATE[500] },
          inputStyle,
        ]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : helper ? <Text style={styles.helper}>{helper}</Text> : null}
    </View>
  );
}

export function Loader({ style, color = colors.primary }) {
  return <ActivityIndicator color={color} style={[{ marginTop: 40 }, style]} />;
}

/** DeliveryEmptyState: orange-50 icon tile, title, description, optional action. */
export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 48, paddingHorizontal: 16 }}>
      <View style={styles.emptyIcon}>
        <Icon size={28} color={colors.primary} />
      </View>
      <Text style={{ fontWeight: "700", fontSize: 16, textAlign: "center" }}>{title}</Text>
      {description ? <Text style={{ color: SLATE[500], marginTop: 8, textAlign: "center", lineHeight: 20, maxWidth: 300 }}>{description}</Text> : null}
      {action ? <View style={{ marginTop: 20, width: "100%", maxWidth: 320 }}>{action}</View> : null}
    </View>
  );
}

const TONES = {
  slate: { bg: SLATE[100], fg: SLATE[700] },
  green: { bg: "#ECFDF5", fg: "#047857" },
  amber: { bg: "#FFFBEB", fg: "#B45309" },
  red: { bg: "#FEF2F2", fg: "#B91C1C" },
  orange: { bg: "#FFF7ED", fg: "#C2410C" },
  blue: { bg: "#EFF6FF", fg: "#1D4ED8" },
};

export function Pill({ children, tone = "slate", icon: Icon, style }) {
  const t = TONES[tone] || TONES.slate;
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }, style]}>
      {Icon ? <Icon size={13} color={t.fg} /> : null}
      <Text style={{ color: t.fg, fontSize: 11, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" }}>{children}</Text>
    </View>
  );
}

/** Web BottomPopup: dimmed backdrop, white sheet from the bottom with a handle and title. */
export function Sheet({ visible, onClose, title, children, footer, dismissable = true, maxHeight = "88%" }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={Boolean(visible)} transparent animationType="slide" onRequestClose={dismissable ? onClose : () => {}} statusBarTranslucent>
      <View style={styles.sheetWrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismissable ? onClose : undefined} />
        <KeyboardAvoidingView behavior="padding" style={{ maxHeight, width: "100%" }}>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.handle} />
            {title || dismissable ? (
              <View style={styles.sheetHead}>
                <Text style={{ flex: 1, fontSize: 17, fontWeight: "800" }}>{title || ""}</Text>
                {dismissable ? (
                  <Pressable onPress={onClose} hitSlop={10} style={styles.sheetClose} accessibilityLabel="Close">
                    <X size={18} color={SLATE[500]} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }}>
              {children}
            </ScrollView>
            {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>{footer}</View> : null}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

/** Small centred confirm dialog (web logout / delete confirms). */
export function ConfirmDialog({ visible, title, message, confirmText = "Yes", cancelText = "No", danger = true, busy, onConfirm, onCancel, icon: Icon }) {
  return (
    <Modal visible={Boolean(visible)} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.dialogBackdrop} onPress={onCancel}>
        <Pressable style={styles.dialog} onPress={() => {}}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
            {Icon ? <Icon size={20} color={danger ? "#DC2626" : colors.primary} /> : null}
            <Text style={{ fontSize: 14, fontWeight: "700" }}>{title}</Text>
          </View>
          {message ? <Text style={{ fontSize: 12, color: SLATE[500], marginBottom: 16, lineHeight: 18 }}>{message}</Text> : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable onPress={onCancel} style={[styles.dialogBtn, { borderWidth: 1, borderColor: SLATE[200] }]}>
              <Text style={{ fontWeight: "600", color: SLATE[700] }}>{cancelText}</Text>
            </Pressable>
            <Pressable onPress={onConfirm} disabled={busy} style={[styles.dialogBtn, { backgroundColor: danger ? "#DC2626" : colors.primary }, busy && { opacity: 0.6 }]}>
              {busy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={{ fontWeight: "600", color: "#fff" }}>{confirmText}</Text>}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Label / value row used on detail pages (web ProfileInfoRow, KeyValue). */
export function InfoRow({ label, value, icon: Icon, right, strong, last }) {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 }, !last && { borderBottomWidth: 1, borderBottomColor: SLATE[100] }]}>
      {Icon ? <Icon size={15} color={SLATE[400]} /> : null}
      <Text style={{ fontSize: 12, color: SLATE[500], minWidth: 90 }}>{label}</Text>
      <Text style={[{ flex: 1, textAlign: "right", fontSize: 13, fontWeight: "600" }, strong && { fontSize: 15, fontWeight: "800" }]} numberOfLines={3}>
        {value === undefined || value === null || value === "" ? "-" : String(value)}
      </Text>
      {right || null}
    </View>
  );
}

export const rupees = (value, digits = 2) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: digits })}`;

export function formatDate(value, withTime = false) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", withTime
    ? { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }
    : { day: "numeric", month: "short", year: "numeric" });
}

const styles = StyleSheet.create({
  sheetWrap: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: { backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8 },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: SLATE[200], marginBottom: 8 },
  sheetHead: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 8 },
  sheetClose: { padding: 6, borderRadius: 999, backgroundColor: SLATE[100] },
  dialogBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  dialog: { width: "100%", maxWidth: 384, borderRadius: 16, backgroundColor: "#fff", padding: 16 },
  dialogBtn: { flex: 1, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10,
    backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: SLATE[200],
  },
  backBtn: { padding: 8, borderRadius: 999 },
  headerTitle: { fontSize: 16, fontWeight: "700" },
  headerSub: { fontSize: 12, color: SLATE[500], marginTop: 1 },
  body: { padding: 16 },
  footer: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: "#fff", borderTopWidth: 1, borderTopColor: SLATE[200] },
  sectionTitle: { fontSize: 14, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },
  card: {
    backgroundColor: "#fff", borderRadius: radius.lg, borderWidth: 1, borderColor: SLATE[200], padding: 16,
    boxShadow: "0px 1px 3px rgba(15,23,42,0.06)",
  },
  button: { minHeight: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  primaryShadow: { boxShadow: "0px 6px 14px -6px rgba(249,115,22,0.45)" },
  secondary: { minHeight: 44, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff" },
  buttonRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  label: { fontSize: 12, fontWeight: "600", color: SLATE[600], textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 6 },
  input: {
    height: 48, borderWidth: 1, borderColor: SLATE[200], borderRadius: radius.md, paddingHorizontal: 12,
    fontSize: 15, color: SLATE[900], backgroundColor: "#fff",
  },
  inputFocused: { borderColor: colors.primary, boxShadow: "0px 0px 0px 3px rgba(255,106,0,0.15)" },
  error: { color: colors.danger, fontSize: 12, fontWeight: "500", marginTop: 4 },
  helper: { color: SLATE[500], fontSize: 12, marginTop: 4 },
  emptyIcon: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  toast: { position: "absolute", left: 16, right: 16, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, alignItems: "center", zIndex: 1000, elevation: 8 },
});
