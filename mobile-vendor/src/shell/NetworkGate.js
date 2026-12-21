// Full-screen "no internet" state: checked at start, when the app returns to the front and when a
// request gets no answer. Any HTTP reply counts as online. Back closes it.
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { API_BASE_URL } from "@/config";
import { emitOnline } from "@/dom/browser";
import { WifiOff } from "@/dom/lucide";
import { FONTS } from "@/theme/theme";

const PROBES = ["https://clients3.google.com/generate_204", API_BASE_URL];
async function probe(url) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 8000);
  try {
    await fetch(url, { method: "HEAD", cache: "no-store", signal: abort.signal });
  } finally {
    clearTimeout(timer);
  }
}
const reachable = () => Promise.any(PROBES.map(probe)).then(() => true, () => false);

// Any failed request asks for a check (see installNetworkWatch).
let recheck = () => {};
const XHR = globalThis.XMLHttpRequest;
/** Every API client uses XMLHttpRequest, so a request without an answer is noticed here. */
export function installNetworkWatch() {
  const send = XHR.prototype.send;
  if (send.watched) return;
  XHR.prototype.send = function watchedSend(...args) {
    this.addEventListener("error", () => recheck());
    return send.apply(this, args);
  };
  XHR.prototype.send.watched = true;
}

export default function NetworkGate() {
  const [offline, setOffline] = useState(false);
  const [checking, setChecking] = useState(false);
  const running = useRef(false);

  const check = useCallback(async () => {
    if (running.current || AppState.currentState !== "active") return;
    running.current = true;
    const online = (await reachable()) || (await reachable());
    running.current = false;
    setOffline((was) => { if (was === online) emitOnline(online); return !online; });
  }, []);

  useEffect(() => {
    recheck = check;
    check();
    const timer = offline ? setInterval(check, 5000) : null;
    const sub = AppState.addEventListener("change", check);
    return () => { clearInterval(timer); sub.remove(); recheck = () => {}; };
  }, [check, offline]);

  if (!offline) return null;
  const retry = async () => { setChecking(true); await check(); setChecking(false); };
  return (
    <Modal visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setOffline(false)}>
      <View style={styles.root}>
        <View style={styles.circle}><WifiOff size={44} color="#A97E2C" /></View>
        <Text style={styles.title}>No internet connection</Text>
        <Text style={styles.text}>Please check your Wi-Fi or mobile data and try again.</Text>
        <Pressable accessibilityRole="button" onPress={retry} disabled={checking} style={styles.button}>
          {checking ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Retry</Text>}
        </Pressable>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: "#FBF8F3" },
  circle: { width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center", marginBottom: 24, backgroundColor: "#F5EBCF" },
  title: { fontSize: 22, textAlign: "center", marginBottom: 8, color: "#1C1A17", fontFamily: FONTS.Manrope[800] },
  text: { fontSize: 15, lineHeight: 22, textAlign: "center", marginBottom: 32, maxWidth: 300, color: "#6B635A", fontFamily: FONTS.Inter[400] },
  button: { height: 52, minWidth: 180, borderRadius: 16, backgroundColor: "#1C1A17", alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  buttonText: { color: "#fff", fontSize: 16, fontFamily: FONTS.Inter[700] },
});
