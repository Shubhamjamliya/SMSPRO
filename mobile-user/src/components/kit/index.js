// Shared building blocks for the SMSPRO service modules (AMC, Construction, Security, Porter,
// Taxi, Quick, Home Services). Mirrors the web's construction/user/components/ui.jsx shell:
// slate surfaces, white rounded cards, a sticky header with a back arrow, and the module's
// theme colour (appThemes.js) as the accent. Food keeps its own ported components.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";
import { ArrowLeft, ChevronRight, Inbox } from "lucide-react-native";
import { FontScope, Text, toast } from "../ui";
import AppImage from "../ui/AppImage";
import useLatest from "../../hooks/useLatest";

// ---------- Theme ----------

export const SLATE = {
  50: "#F8FAFC",
  100: "#F1F5F9",
  200: "#E2E8F0",
  300: "#CBD5E1",
  400: "#94A3B8",
  500: "#64748B",
  600: "#475569",
  700: "#334155",
  800: "#1E293B",
  900: "#0F172A",
};

// Defaults from Frontend/src/shared/theme/appThemes.js.
export const MODULE_THEMES = {
  food: { primary: "#FF6A00", accent: "#E85D04", background: "#FFFFFF" },
  quickCommerce: { primary: "#FF6A00", accent: "#0C831F", background: "#FFFFFF" },
  porter: { primary: "#1257F5", accent: "#F2780C", background: "#F5F9FD" },
  taxi: { primary: "#FF6A00", accent: "#E85D04", background: "#FFFFFF" },
  serviceProvider: { primary: "#FF6A00", accent: "#E85D04", background: "#FFFFFF" },
  construction: { primary: "#F59E0B", accent: "#E8590C", background: "#F8FAFC" },
  amc: { primary: "#F97316", accent: "#D97706", background: "#F8FAFC" },
  security: { primary: "#2563EB", accent: "#1D4ED8", background: "#F8FAFC" },
};

const ModuleThemeContext = createContext(MODULE_THEMES.construction);
export const useModuleTheme = () => useContext(ModuleThemeContext);

export function ModuleTheme({ module, children }) {
  const theme = MODULE_THEMES[module] || MODULE_THEMES.construction;
  return (
    <ModuleThemeContext.Provider value={theme}>
      <FontScope family={module === "serviceProvider" ? "outfit" : "inter"}>{children}</FontScope>
    </ModuleThemeContext.Provider>
  );
}

// ---------- Formatting ----------

export const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

export function formatDate(value, withTime = false) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const date = d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  if (!withTime) return date;
  return `${date}, ${d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`;
}

export const titleCase = (value) =>
  String(value || "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

export const errorMessage = (err, fallback = "Something went wrong. Please try again.") =>
  err?.message || err?.data?.message || fallback;

// ---------- Data ----------

/**
 * Load data on mount (and when deps change), with pull-to-refresh.
 * Returns { data, setData, loading, refreshing, error, reload, refresh }.
 */
export function useLoad(loader, deps = [], { initial = null, silent = false } = {}) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const loaderRef = useLatest(loader);
  const seq = useRef(0);

  const run = useCallback(
    async (mode) => {
      const id = ++seq.current;
      if (mode === "refresh") setRefreshing(true);
      else if (mode !== "quiet") setLoading(true);
      try {
        const result = await loaderRef.current();
        if (id === seq.current) {
          setData(result);
          setError(null);
        }
      } catch (err) {
        if (id === seq.current) {
          setError(err);
          if (!silent) toast.error(errorMessage(err, "Could not load. Pull down to retry."));
        }
      } finally {
        if (id === seq.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [silent],
  );

  useEffect(() => {
    run("load");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deps are the caller's
  }, deps);

  return {
    data,
    setData,
    loading,
    refreshing,
    error,
    reload: () => run("quiet"),
    refresh: () => run("refresh"),
  };
}

/** Wrap an async action: one at a time, busy flag, toast on error. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = useCallback(async (fn, { success, errorFallback } = {}) => {
    if (running.current) return undefined;
    running.current = true;
    setBusy(true);
    try {
      const result = await fn();
      if (success) toast.success(success);
      return result;
    } catch (err) {
      toast.error(errorMessage(err, errorFallback));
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

export function PageHeader({ title, subtitle, backTo = "/", onBack, right, transparent = false }) {
  return (
    <View style={[styles.header, transparent && { backgroundColor: "transparent", borderBottomWidth: 0 }]}>
      <Pressable
        hitSlop={10}
        onPress={onBack || (() => goBack(backTo))}
        style={styles.backBtn}
        accessibilityLabel="Back"
      >
        <ArrowLeft size={20} color={SLATE[900]} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right || null}
    </View>
  );
}

/**
 * Page: safe area + header + scrollable body with pull-to-refresh.
 * Pass `footer` for a sticky bottom bar (e.g. a Book / Pay button).
 */
export function Page({
  title,
  subtitle,
  backTo,
  onBack,
  right,
  children,
  footer,
  refreshing,
  onRefresh,
  scroll = true,
  padded = true,
  background,
  header,
}) {
  const theme = useModuleTheme();
  const bg = background || theme.background || SLATE[50];
  const body = scroll ? (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={[padded && styles.body, { paddingBottom: footer ? 24 : 40 }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} colors={[theme.primary]} /> : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, padded && styles.body]}>{children}</View>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg }} edges={["top", "bottom"]}>
      <StatusBar style="dark" />
      {header !== undefined ? header : title != null ? (
        <PageHeader title={title} subtitle={subtitle} backTo={backTo} onBack={onBack} right={right} />
      ) : null}
      {body}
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

export function Card({ children, onPress, style, padded = true }) {
  const content = <View style={[styles.card, padded && { padding: 14 }, style]}>{children}</View>;
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }]}>
      {content}
    </Pressable>
  );
}

/** A tappable list row: optional image/icon, title, subtitle, right side, chevron. */
export function ListRow({ title, subtitle, image, icon: Icon, right, onPress, badges, style }) {
  const theme = useModuleTheme();
  return (
    <Card onPress={onPress} style={[styles.row, style]}>
      {image ? (
        <AppImage src={image} style={styles.rowImage} placeholderType="none" />
      ) : Icon ? (
        <View style={[styles.rowIcon, { backgroundColor: `${theme.primary}1A` }]}>
          <Icon size={22} color={theme.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.rowSubtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {badges ? <View style={styles.badgeRow}>{badges}</View> : null}
      </View>
      {right || null}
      {onPress ? <ChevronRight size={18} color={SLATE[300]} /> : null}
    </Card>
  );
}

const PILL_TONES = {
  slate: { bg: SLATE[100], fg: SLATE[600] },
  green: { bg: "#ECFDF5", fg: "#047857" },
  amber: { bg: "#FFFBEB", fg: "#B45309" },
  orange: { bg: "#FFF7ED", fg: "#C2410C" },
  red: { bg: "#FEF2F2", fg: "#B91C1C" },
  blue: { bg: "#EFF6FF", fg: "#1D4ED8" },
  violet: { bg: "#F5F3FF", fg: "#6D28D9" },
};

export function Pill({ children, tone = "slate", style }) {
  const t = PILL_TONES[tone] || PILL_TONES.slate;
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }, style]}>
      <Text style={[styles.pillText, { color: t.fg }]}>{children}</Text>
    </View>
  );
}

/** Status words -> pill tone, shared by bookings, rides, trips and plans. */
export function statusTone(status) {
  const s = String(status || "").toLowerCase();
  if (/(complete|delivered|paid|active|accepted|approved|success|verified|done|closed)/.test(s)) return "green";
  if (/(cancel|reject|fail|declined|expired|refund)/.test(s)) return "red";
  if (/(pending|await|unpaid|due|requested|draft|new)/.test(s)) return "amber";
  if (/(progress|ongoing|started|assigned|arriv|on_the_way|picked|scheduled|confirmed)/.test(s)) return "blue";
  return "slate";
}

export function StatusPill({ status, label }) {
  return <Pill tone={statusTone(status)}>{label || titleCase(status) || "—"}</Pill>;
}

export function PrimaryButton({ title, onPress, loading, disabled, tone, style, variant = "solid", left }) {
  const theme = useModuleTheme();
  const color = tone || theme.primary;
  const solid = variant === "solid";
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.btn,
        solid ? { backgroundColor: color } : { backgroundColor: "#fff", borderWidth: 1, borderColor: variant === "dark" ? SLATE[900] : SLATE[200] },
        variant === "dark" && { backgroundColor: SLATE[900] },
        inactive && { opacity: 0.5 },
        pressed && !inactive && { opacity: 0.88 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={solid || variant === "dark" ? "#fff" : SLATE[900]} />
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {left || null}
          <Text style={[styles.btnText, { color: solid || variant === "dark" ? "#fff" : SLATE[900] }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Loader({ style }) {
  const theme = useModuleTheme();
  return (
    <View style={[{ paddingVertical: 48, alignItems: "center" }, style]}>
      <ActivityIndicator color={theme.primary} />
    </View>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, detail, action }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Icon size={22} color={SLATE[400]} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {detail ? <Text style={styles.emptyDetail}>{detail}</Text> : null}
      {action ? <View style={{ marginTop: 14 }}>{action}</View> : null}
    </View>
  );
}

export function Field({ label, hint, error, style, inputStyle, multiline, ...props }) {
  const theme = useModuleTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ marginTop: 12 }, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={SLATE[400]}
        {...props}
        multiline={multiline}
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
          multiline && { height: 96, textAlignVertical: "top", paddingTop: 12 },
          focused && { borderColor: theme.primary },
          error && { borderColor: "#EF4444" },
          { fontFamily: "Inter_400Regular" },
          inputStyle,
        ]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

/** Horizontal choice chips (single select). */
export function Chips({ options, value, onChange, style }) {
  const theme = useModuleTheme();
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
            <Text style={[styles.chipText, active && { color: "#fff" }]}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Label / value line for summaries and bills. */
export function KeyValue({ label, value, strong, tone }) {
  return (
    <View style={styles.kv}>
      <Text style={[styles.kvLabel, strong && { color: SLATE[900], fontWeight: "700" }]}>{label}</Text>
      <Text style={[styles.kvValue, strong && { fontWeight: "800" }, tone && { color: tone }]}>{value}</Text>
    </View>
  );
}

export function Divider({ style }) {
  return <View style={[{ height: 1, backgroundColor: SLATE[100], marginVertical: 10 }, style]} />;
}

/** Simple tab bar (e.g. Active / Past). */
export function Tabs({ tabs, value, onChange }) {
  const theme = useModuleTheme();
  return (
    <View style={styles.tabs}>
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <Pressable key={t.value} onPress={() => onChange(t.value)} style={[styles.tab, active && { backgroundColor: "#fff" }]}>
            <Text style={[styles.tabText, active && { color: theme.primary, fontWeight: "700" }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: SLATE[100],
  },
  backBtn: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: SLATE[100] },
  headerTitle: { fontSize: 17, fontWeight: "800", color: SLATE[900] },
  headerSubtitle: { fontSize: 12, color: SLATE[500], marginTop: 1 },
  body: { paddingHorizontal: 14, paddingTop: 14 },
  footer: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, backgroundColor: "#fff", borderTopWidth: 1, borderTopColor: SLATE[100] },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  sectionTitle: { fontSize: 12, fontWeight: "800", color: SLATE[500], letterSpacing: 0.8, textTransform: "uppercase" },
  card: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: SLATE[200] },
  row: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  rowImage: { width: 56, height: 56, borderRadius: 12, backgroundColor: SLATE[100] },
  rowIcon: { width: 56, height: 56, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 15, fontWeight: "800", color: SLATE[900] },
  rowSubtitle: { fontSize: 12, color: SLATE[500], marginTop: 2 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: "flex-start" },
  pillText: { fontSize: 10.5, fontWeight: "700" },
  btn: { height: 50, borderRadius: 14, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  btnText: { fontSize: 15, fontWeight: "700" },
  empty: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: SLATE[200], padding: 24, alignItems: "center" },
  emptyIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: SLATE[100], alignItems: "center", justifyContent: "center", marginBottom: 10 },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: SLATE[900], textAlign: "center" },
  emptyDetail: { fontSize: 13, color: SLATE[500], marginTop: 4, textAlign: "center" },
  label: { fontSize: 12.5, fontWeight: "700", color: SLATE[700], marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: SLATE[200],
    backgroundColor: "#fff",
    borderRadius: 12,
    height: 48,
    paddingHorizontal: 14,
    fontSize: 14.5,
    color: SLATE[900],
  },
  error: { fontSize: 12, color: "#DC2626", marginTop: 4 },
  hint: { fontSize: 12, color: SLATE[400], marginTop: 4 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontSize: 13, fontWeight: "600", color: SLATE[700] },
  kv: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12, paddingVertical: 5 },
  kvLabel: { fontSize: 13, color: SLATE[500], flexShrink: 1 },
  kvValue: { fontSize: 13.5, color: SLATE[900], fontWeight: "600", textAlign: "right", flexShrink: 1 },
  tabs: { flexDirection: "row", backgroundColor: SLATE[100], borderRadius: 12, padding: 4, gap: 4 },
  tab: { flex: 1, borderRadius: 9, paddingVertical: 8, alignItems: "center" },
  tabText: { fontSize: 13, fontWeight: "600", color: SLATE[500] },
});
