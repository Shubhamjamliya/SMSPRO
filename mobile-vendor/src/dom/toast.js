// sonner and react-hot-toast on native, with the same calls: toast(msg), toast.success/error/info/
// warning/loading/message/custom/promise(msg, { id, duration, description, icon, action }), dismiss.
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react-native";
import { isValidElement, useEffect, useState } from "react";
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FONTS } from "../theme/theme";

const listeners = new Set();
let toasts = [];
let seq = 0;
const emit = () => listeners.forEach((fn) => fn(toasts));

function show(type, message, opts = {}) {
  const id = opts.id ?? `t${++seq}`;
  const duration = opts.duration ?? (type === "loading" ? Infinity : 4000);
  // A repeated message restarts the visible one instead of stacking copies.
  const same = typeof message === "string" ? toasts.find((t) => t.type === type && t.message === message) : null;
  const item = { id: opts.id ?? same?.id ?? id, at: ++seq, type, message, description: opts.description, duration, action: opts.action, icon: opts.icon };
  toasts = toasts.some((t) => t.id === item.id) ? toasts.map((t) => (t.id === item.id ? item : t)) : [...toasts, item].slice(-3);
  emit();
  return item.id;
}
const typed = (type) => (message, opts) => show(type, message, opts);
const textFrom = (v, arg) => (typeof v === "function" ? v(arg) : v);

export const toast = Object.assign((message, opts) => show("default", message, opts), {
  success: typed("success"), error: typed("error"), info: typed("info"), warning: typed("warning"), loading: typed("loading"), message: typed("default"), custom: typed("custom"),
  dismiss: (id) => { toasts = id === undefined ? [] : toasts.filter((t) => t.id !== id); emit(); },
  remove: (id) => toast.dismiss(id),
  promise(promise, { loading, success, error }, opts) {
    const id = show("loading", loading, opts);
    promise.then((v) => show("success", textFrom(success, v), { id }), (e) => show("error", textFrom(error, e), { id }));
    return promise;
  },
});
export default toast;

const RICH = {
  default: { bg: "#ffffff", border: "#ededed", fg: "#171717" },
  success: { bg: "#ecfdf3", border: "#bffcd9", fg: "#008a2e" },
  error: { bg: "#fff0f0", border: "#ffe0e1", fg: "#e60000" },
  info: { bg: "#f0f8ff", border: "#d3e0fd", fg: "#0973dc" },
  warning: { bg: "#fffcf0", border: "#fdf5d3", fg: "#dc7609" },
};
const ICONS = { success: CircleCheck, error: CircleAlert, info: Info, warning: TriangleAlert };

function Item({ item }) {
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
  }, [anim]);
  useEffect(() => {
    if (!Number.isFinite(item.duration)) return undefined;
    const t = setTimeout(() => toast.dismiss(item.id), item.duration);
    return () => clearTimeout(t);
  }, [item.at, item.duration, item.id]);
  const move = { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }] };
  const body = typeof item.message === "function" ? item.message({ id: item.id, visible: true }) : item.message;
  if (item.type === "custom" && isValidElement(body)) return <Animated.View style={[styles.custom, move]}>{body}</Animated.View>;
  const c = RICH[item.type] || RICH.default;
  const Icon = ICONS[item.type];
  return (
    <Animated.View style={[styles.toast, { backgroundColor: c.bg, borderColor: c.border }, move]} accessibilityLiveRegion="polite">
      <Pressable style={styles.row} onPress={() => toast.dismiss(item.id)}>
        {item.type === "loading" ? <ActivityIndicator size="small" color={c.fg} /> : typeof item.icon === "string" ? <Text style={styles.emoji}>{item.icon}</Text> : isValidElement(item.icon) ? item.icon : Icon ? <Icon size={18} color={c.fg} /> : null}
        <View style={styles.body}>
          {isValidElement(body) ? body : <Text style={[styles.title, { color: c.fg }]}>{String(body ?? "")}</Text>}
          {item.description ? <Text style={[styles.desc, { color: c.fg }]}>{item.description}</Text> : null}
        </View>
        {item.action?.label ? (
          <Pressable style={styles.action} onPress={() => { toast.dismiss(item.id); item.action.onClick?.(); }}><Text style={styles.actionText}>{item.action.label}</Text></Pressable>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

export function Toaster() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState(toasts);
  useEffect(() => {
    listeners.add(setItems);
    return () => listeners.delete(setItems);
  }, []);
  if (!items.length) return null;
  return <View pointerEvents="box-none" style={[styles.host, { top: insets.top + 16 }]}>{items.map((t) => <Item key={t.id} item={t} />)}</View>;
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 16, right: 16, alignItems: "center", gap: 8, zIndex: 9999, elevation: 9999 },
  custom: { width: "100%", maxWidth: 420 },
  toast: { width: "100%", maxWidth: 356, borderRadius: 8, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 14, boxShadow: "0px 4px 12px rgba(0,0,0,0.1)" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  body: { flex: 1 },
  emoji: { fontSize: 16 },
  title: { fontSize: 13, fontFamily: FONTS.Inter[500] },
  desc: { fontSize: 13, marginTop: 2, opacity: 0.9, fontFamily: FONTS.Inter[400] },
  action: { backgroundColor: "#171717", borderRadius: 4, paddingHorizontal: 8, height: 24, justifyContent: "center" },
  actionText: { color: "#fff", fontSize: 12, fontFamily: FONTS.Inter[500] },
});
