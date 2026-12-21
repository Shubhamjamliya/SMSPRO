// Shared building blocks for every partner screen: layout (Page, Section, Card), lists and
// summaries, form fields, buttons, a toast, and the data hooks (useLoad, useAction). Same API as
// mobile-user's components/kit so screens read alike across both apps.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ActivityIndicator, Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Text as RNText, TextInput, View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Image } from "expo-image";
import { router } from "expo-router";
import { ArrowLeft, ChevronRight, Inbox } from "lucide-react-native";
import { ASSET_ORIGIN } from "../config";
import { colors, radius } from "../theme/tokens";

export const SLATE = {
  50: "#F8FAFC", 100: "#F1F5F9", 200: "#E2E8F0", 300: "#CBD5E1", 400: "#94A3B8",
  500: "#64748B", 600: "#475569", 700: "#334155", 800: "#1E293B", 900: "#0F172A",
};

// Per-role accent, from the web partner themes (shared/theme/partnerTheme.js).
export const ROLE_THEMES = {
  seller: { primary: "#0C831F", background: "#F8FAFC" },
  restaurant: { primary: "#FF6A00", background: "#F8FAFC" },
  service_provider: { primary: "#FF6A00", background: "#F8FAFC" },
  contractor: { primary: "#F59E0B", background: "#F8FAFC" },
};
const ThemeCtx = createContext({ primary: colors.primary, background: colors.bg });
export const useRoleTheme = () => useContext(ThemeCtx);
export function RoleTheme({ role, children }) {
  return <ThemeCtx.Provider value={ROLE_THEMES[role] || { primary: colors.primary, background: colors.bg }}>{children}</ThemeCtx.Provider>;
}

// ---------- Text & images ----------

export function Text({ style, ...props }) {
  return <RNText {...props} style={[{ color: SLATE[900], fontSize: 14 }, style]} />;
}

export const assetUrl = (src) => {
  if (!src || typeof src !== "string") return null;
  if (/^(https?:|data:|file:)/i.test(src)) return src;
  return `${ASSET_ORIGIN}${src.startsWith("/") ? "" : "/"}${src}`;
};

export function Img({ src, style, contentFit = "cover" }) {
  const uri = assetUrl(src);
  return uri ? <Image source={{ uri }} style={[{ backgroundColor: SLATE[100] }, style]} contentFit={contentFit} transition={120} /> : <View style={[{ backgroundColor: SLATE[100] }, style]} />;
}

// ---------- Toast ----------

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
      <Text style={{ color: "#fff", fontWeight: "600" }}>{msg.text}</Text>
    </Animated.View>
  );
}

// ---------- Formatting ----------

export const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function formatDate(value, withTime = false) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", withTime
    ? { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }
    : { day: "numeric", month: "short", year: "numeric" });
}

export const titleCase = (value) =>
  String(value || "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().replace(/\b\w/g, (c) => c.toUpperCase());

export const errorMessage = (err, fallback = "Something went wrong. Please try again.") =>
  (typeof err?.message === "string" && err.message) || fallback;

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

/** Runs one action at a time with a busy flag, toasting success / failure. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = useCallback(async (fn, { success } = {}) => {
    if (running.current) return undefined;
    running.current = true;
    setBusy(true);
    try {
      const result = await fn();
      if (success) toast.success(success);
      return result;
    } catch (err) {
      toast.error(errorMessage(err));
      return undefined;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return [busy, run];
}

// ---------- Layout ----------

export function goBack(fallback = "/") {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

export function PageHeader({ title, subtitle, backTo, right }) {
  return (
    <View style={styles.header}>
      {backTo ? (
        <Pressable hitSlop={10} onPress={() => goBack(backTo)} style={{ padding: 4 }} accessibilityLabel="Back">
          <ArrowLeft size={22} color={SLATE[900]} />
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

export function Page({ title, subtitle, backTo, right, children, footer, refreshing, onRefresh, scroll = true }) {
  const theme = useRoleTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }} edges={["top", "bottom"]}>
      <StatusBar style="dark" />
      {title != null ? <PageHeader title={title} subtitle={subtitle} backTo={backTo} right={right} /> : null}
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.body, { paddingBottom: footer ? 24 : 40 }]}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} colors={[theme.primary]} /> : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, styles.body]}>{children}</View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Section({ title, action, children, style }) {
  return (
    <View style={[{ marginTop: 18 }, style]}>
      {title ? (
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {action || null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Card({ children, onPress, style }) {
  const body = <View style={[styles.card, style]}>{children}</View>;
  return onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.85 }}>
      {body}
    </Pressable>
  ) : body;
}

export function ListRow({ title, subtitle, image, icon: Icon, right, onPress, badges }) {
  return (
    <Card onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      {image !== undefined ? <Img src={image} style={{ width: 48, height: 48, borderRadius: 10 }} /> : null}
      {Icon ? <Icon size={22} color={SLATE[600]} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontWeight: "700" }} numberOfLines={2}>{title}</Text>
        {subtitle ? <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }} numberOfLines={2}>{subtitle}</Text> : null}
        {badges ? <View style={{ flexDirection: "row", gap: 6, marginTop: 6, flexWrap: "wrap" }}>{badges}</View> : null}
      </View>
      {right || null}
      {onPress && !right ? <ChevronRight size={18} color={SLATE[400]} /> : null}
    </Card>
  );
}

const TONES = {
  slate: { bg: SLATE[100], fg: SLATE[700] },
  green: { bg: "#DCFCE7", fg: "#15803D" },
  amber: { bg: "#FEF3C7", fg: "#B45309" },
  red: { bg: "#FEE2E2", fg: "#B91C1C" },
  blue: { bg: "#DBEAFE", fg: "#1D4ED8" },
};

export function Pill({ children, tone = "slate" }) {
  const t = TONES[tone] || TONES.slate;
  return (
    <View style={{ backgroundColor: t.bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, alignSelf: "flex-start" }}>
      <Text style={{ color: t.fg, fontSize: 11, fontWeight: "700" }}>{children}</Text>
    </View>
  );
}

export function statusTone(status) {
  const s = String(status || "").toLowerCase();
  if (/(deliver|complet|approv|success|paid|active|accept|done|credited)/.test(s)) return "green";
  if (/(cancel|reject|fail|declin|block|expired|inactive)/.test(s)) return "red";
  if (/(pending|await|request|new|placed|draft|review)/.test(s)) return "amber";
  if (/(progress|transit|pick|ready|prepar|confirm|dispatch|assign|out_for)/.test(s)) return "blue";
  return "slate";
}

export function StatusPill({ status, label }) {
  return <Pill tone={statusTone(status)}>{label || titleCase(status) || "-"}</Pill>;
}

export function PrimaryButton({ title, onPress, loading, disabled, tone, style, variant = "solid", left }) {
  const theme = useRoleTheme();
  const color = tone || theme.primary;
  const solid = variant === "solid";
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        solid ? { backgroundColor: color } : { borderWidth: 1.5, borderColor: color, backgroundColor: "#fff" },
        off && { opacity: 0.55 },
        pressed && !off && { opacity: 0.85 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={solid ? "#fff" : color} /> : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {left || null}
          <Text style={{ color: solid ? "#fff" : color, fontWeight: "700", fontSize: 15 }}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Loader({ style }) {
  const theme = useRoleTheme();
  return <ActivityIndicator color={theme.primary} style={[{ marginTop: 40 }, style]} />;
}

export function EmptyState({ icon: Icon = Inbox, title, detail, action }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 40, paddingHorizontal: 16 }}>
      <Icon size={36} color={SLATE[300]} />
      <Text style={{ fontWeight: "700", fontSize: 15, marginTop: 10, textAlign: "center" }}>{title}</Text>
      {detail ? <Text style={{ color: SLATE[500], marginTop: 4, textAlign: "center" }}>{detail}</Text> : null}
      {action ? <View style={{ marginTop: 16, alignSelf: "stretch" }}>{action}</View> : null}
    </View>
  );
}

export function Field({ label, hint, error, style, multiline, ...props }) {
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={SLATE[400]}
        multiline={multiline}
        {...props}
        style={[styles.input, multiline && { minHeight: 80, textAlignVertical: "top" }, error && { borderColor: "#DC2626" }]}
      />
      {error ? <Text style={{ color: "#DC2626", fontSize: 12, marginTop: 4 }}>{error}</Text> : hint ? <Text style={{ color: SLATE[500], fontSize: 12, marginTop: 4 }}>{hint}</Text> : null}
    </View>
  );
}

export function Chips({ options, value, onChange, style }) {
  const theme = useRoleTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={{ gap: 8 }}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={String(opt.value)}
            onPress={() => onChange(opt.value)}
            style={[styles.chip, active && { backgroundColor: theme.primary, borderColor: theme.primary }]}
          >
            <Text style={[{ fontSize: 13, fontWeight: "600", color: SLATE[700] }, active && { color: "#fff" }]}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function KeyValue({ label, value, strong, tone }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 4 }}>
      <Text style={{ color: SLATE[500], flexShrink: 1 }}>{label}</Text>
      <Text style={[{ textAlign: "right", flexShrink: 1 }, strong && { fontWeight: "800", fontSize: 15 }, tone && { color: tone }]}>{value}</Text>
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: SLATE[200], marginVertical: 8 }} />;
}

/** Stat tile for dashboards. */
export function Stat({ label, value, style }) {
  return (
    <View style={[styles.card, { flex: 1, minWidth: "45%" }, style]}>
      <Text style={{ fontSize: 12, color: SLATE[500] }}>{label}</Text>
      <Text style={{ fontSize: 20, fontWeight: "800", marginTop: 4 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: SLATE[200] },
  headerTitle: { fontSize: 18, fontWeight: "800" },
  headerSub: { fontSize: 12, color: SLATE[500], marginTop: 1 },
  body: { padding: 16 },
  footer: { padding: 16, backgroundColor: "#fff", borderTopWidth: 1, borderTopColor: SLATE[200] },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: "800" },
  card: { backgroundColor: "#fff", borderRadius: radius.md, borderWidth: 1, borderColor: SLATE[200], padding: 14 },
  button: { minHeight: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  label: { fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 },
  input: { borderWidth: 1, borderColor: SLATE[300], borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: SLATE[900], backgroundColor: "#fff" },
  chip: { borderWidth: 1, borderColor: SLATE[300], borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: "#fff" },
  toast: { position: "absolute", left: 16, right: 16, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, alignItems: "center", zIndex: 1000, elevation: 8 },
});
