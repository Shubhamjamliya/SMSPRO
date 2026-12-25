// @native
// Web construction/contractor/components/IncomingVideoCall.jsx: the customer's video call ringing
// in the contractor's app, whichever page they are on. It asks the server every few seconds while
// the app is open; a call nobody answers in time stops being offered (a miss on the server).
import { Phone, PhoneOff, Video } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Modal, Pressable, StyleSheet, Text, Vibration, View } from "react-native";
import { toast } from "@/dom/toast";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";
import AgoraCall from "@/modules/construction/shared/AgoraCall";

export default function IncomingVideoCall() {
  const [incoming, setIncoming] = useState(null);
  const [left, setLeft] = useState(0);
  const [live, setLive] = useState(null); // { call, join, name }
  const [busy, setBusy] = useState(false);
  const liveRef = useRef(null);
  useEffect(() => {
    liveRef.current = live;
  }, [live]);

  const check = useCallback(async () => {
    if (liveRef.current || AppState.currentState !== "active") return;
    try {
      const { call } = await contractorApi.getIncomingVideoCall();
      setIncoming(call || null);
    } catch {
      // Offline or signed out: try again next time.
    }
  }, []);

  useEffect(() => {
    check();
    const timer = setInterval(check, 4000);
    const sub = AppState.addEventListener("change", (state) => state === "active" && check());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [check]);

  // Vibrate while it rings, count down locally, and drop the ring when its time is up.
  useEffect(() => {
    if (!incoming) return undefined;
    Vibration.vibrate([0, 300, 200, 300, 1200], true);
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((new Date(incoming.ringExpiresAt) - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0) setIncoming(null);
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => {
      clearInterval(timer);
      Vibration.cancel();
    };
  }, [incoming]);

  const accept = async () => {
    setBusy(true);
    try {
      const result = await contractorApi.acceptVideoCall(incoming.id);
      setLive({ call: result.call, join: result.join, name: incoming.customerName });
      setIncoming(null);
    } catch (error) {
      toast.error(error?.response?.data?.message || "This call has ended");
      setIncoming(null);
    } finally {
      setBusy(false);
    }
  };

  const decline = async () => {
    const id = incoming.id;
    setIncoming(null);
    await contractorApi.declineVideoCall(id).catch(() => {});
  };

  const endLive = async () => {
    const current = liveRef.current;
    setLive(null);
    if (current) await contractorApi.endVideoCall(current.call.id).catch(() => {});
  };

  if (live) {
    return <AgoraCall join={live.join} title={`Video call · ${live.name}`} remoteLabel="the customer" rearCamera onEnd={endLive} />;
  }

  if (!incoming) return null;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={decline}>
      <View style={styles.page}>
        <View style={styles.bubble}><Video size={36} color="#fff" /></View>
        <View style={{ alignItems: "center" }}>
          <Text style={styles.title}>{incoming.customerName} is calling you</Text>
          <Text style={styles.sub}>
            Video call for {incoming.reference}
            {incoming.packageName ? ` · ${incoming.packageName}` : ""}
          </Text>
          <Text style={styles.small}>Show them the site. Ringing for {left}s</Text>
        </View>
        <View style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 40 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Decline" onPress={decline} style={[styles.round, { backgroundColor: "#e7000b" }]}>
            <PhoneOff size={28} color="#fff" />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Accept" disabled={busy} onPress={accept} style={[styles.round, { backgroundColor: "#00bc7d" }, busy && { opacity: 0.6 }]}>
            <Phone size={28} color="#fff" />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center", justifyContent: "center", gap: 20, backgroundColor: "rgba(2,6,24,0.95)", paddingHorizontal: 24 },
  bubble: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center", backgroundColor: "#ff6900" },
  title: { fontSize: 18, lineHeight: 28, fontWeight: "800", color: "#fff", textAlign: "center" },
  sub: { marginTop: 4, fontSize: 14, lineHeight: 20, color: "#cad5e2", textAlign: "center" },
  small: { marginTop: 4, fontSize: 12, lineHeight: 16, color: "#90a1b9", textAlign: "center" },
  round: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
});
