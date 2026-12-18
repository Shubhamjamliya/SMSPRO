// Full-screen "no internet" state. Checked at start, when the app comes back to the front and
// when a request gets no answer; never polled while everything works. "Online" = Google's
// generate_204 or the API host answers at all (no native module needed). It is a Modal so it
// covers every screen; Back closes it and the next failed request brings it back.
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Modal, Pressable, StyleSheet, View } from "react-native";
import { WifiOff } from "lucide-react-native";
import { StatusBar } from "expo-status-bar";
import { onConnectionLost } from "../../api/client";
import { API_BASE_URL } from "../../config";
import { useTheme } from "../../theme/ThemeContext";
import Text from "../ui/Text";

const PROBE_TIMEOUT_MS = 8000;
const OFFLINE_RECHECK_MS = 5000;
const PROBE_URLS = ["https://clients3.google.com/generate_204", API_BASE_URL];

async function probe(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    await fetch(url, { method: "HEAD", cache: "no-store", signal: controller.signal });
    return true; // any HTTP response means the network works
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const reachable = () => Promise.any(PROBE_URLS.map((url) => probe(url).then((ok) => ok || Promise.reject(new Error("offline"))))).then(() => true, () => false);

// One slow answer is not "offline": ask twice.
const isOnline = async () => (await reachable()) || reachable();

export default function NetworkGate() {
  const { colors, isDark } = useTheme();
  const [offline, setOffline] = useState(false);
  const [checking, setChecking] = useState(false);
  const mounted = useRef(true);

  const check = useCallback(async () => {
    const ok = await isOnline();
    if (mounted.current) setOffline(!ok);
    return ok;
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let running = false;
    const run = async () => {
      if (running || AppState.currentState !== "active") return;
      running = true;
      await check();
      running = false;
    };
    run();
    onConnectionLost(run);
    const timer = offline ? setInterval(run, OFFLINE_RECHECK_MS) : null;
    const sub = AppState.addEventListener("change", run);
    return () => {
      clearInterval(timer);
      onConnectionLost(null);
      sub.remove();
    };
  }, [check, offline]);

  const retry = async () => {
    setChecking(true);
    await check();
    if (mounted.current) setChecking(false);
  };

  if (!offline) return null;
  return (
    <Modal visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setOffline(false)}>
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <View style={[styles.iconCircle, { backgroundColor: isDark ? "#27272a" : "#fff7ed" }]}>
        <WifiOff size={44} color="#FF6A00" />
      </View>
      <Text style={[styles.title, { color: colors.foreground }]}>No internet connection</Text>
      <Text style={[styles.subtitle, { color: isDark ? "#a1a1aa" : "#6b7280" }]}>
        Please check your Wi-Fi or mobile data and try again.
      </Text>
      <Pressable onPress={retry} disabled={checking} style={({ pressed }) => [styles.button, { opacity: pressed || checking ? 0.8 : 1 }]}>
        {checking ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>Retry</Text>}
      </Pressable>
    </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  iconCircle: { width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center", marginBottom: 24 },
  title: { fontSize: 22, fontWeight: "800", textAlign: "center", marginBottom: 8 },
  subtitle: { fontSize: 15, textAlign: "center", marginBottom: 32, maxWidth: 300 },
  button: { height: 52, minWidth: 180, borderRadius: 16, backgroundColor: "#FF6A00", alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  buttonText: { color: "#ffffff", fontWeight: "700", fontSize: 16 },
});
