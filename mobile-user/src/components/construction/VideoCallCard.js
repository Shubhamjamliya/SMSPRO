// Web construction/user/components/VideoCallCard.jsx: "See your site live" — the customer rings the
// contractor who is visiting. Shown while the contractor is on the way or at the site. If the
// contractor lets it ring out or declines twice, the office is told and this card turns into
// "our support team will reach you soon".
import { LifeBuoy, PhoneOff, Video } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from "react-native";
import { errorMessage } from "../kit";
import { Text, toast } from "../ui";
import AgoraCall from "./AgoraCall";
import { S } from "./ui";

const ENDED = ["declined", "missed", "cancelled", "ended"];

export default function VideoCallCard({ request, flavor, onChanged }) {
  const info = request.videoCall;
  const api = flavor.api;
  const [phase, setPhase] = useState("idle"); // idle | starting | ringing | live
  const [call, setCall] = useState(null);
  const [join, setJoin] = useState(null);
  const [left, setLeft] = useState(0);
  const callRef = useRef(null);
  const onChangedRef = useRef(onChanged);
  useEffect(() => {
    callRef.current = call;
    onChangedRef.current = onChanged;
  });

  const close = useCallback(() => {
    setPhase("idle");
    setCall(null);
    setJoin(null);
  }, []);

  const apply = useCallback((result) => {
    const status = result.call.status;
    setCall(result.call);
    if (status === "accepted" && result.join) {
      setJoin(result.join);
      setPhase("live");
    } else if (status === "ringing") {
      setPhase("ringing");
    } else if (ENDED.includes(status)) {
      close();
      if (status === "declined" || status === "missed") {
        toast.error(
          result.escalated
            ? "Your contractor could not take the call. Our support team will reach you soon."
            : "Your contractor did not answer. You can try again.",
        );
      }
      onChangedRef.current?.();
    }
  }, [close]);

  // Reopening the screen in the middle of a call picks it back up.
  const activeCallId = info?.activeCallId;
  useEffect(() => {
    if (!activeCallId) return undefined;
    let alive = true;
    api.getVideoCall(request.id, activeCallId)
      .then((r) => { if (alive && !ENDED.includes(r.call.status) && !callRef.current) apply(r); })
      .catch(() => {});
    return () => { alive = false; };
  }, [activeCallId, api, request.id, apply]);

  // While it rings: ask the server every couple of seconds, and count down.
  useEffect(() => {
    if (phase !== "ringing" || !call) return undefined;
    const remaining = () => Math.max(0, Math.ceil((new Date(call.ringExpiresAt) - Date.now()) / 1000));
    const poll = setInterval(async () => {
      try {
        apply(await api.getVideoCall(request.id, call.id));
      } catch {
        // A dropped poll is retried on the next tick.
      }
    }, 2000);
    const tick = setInterval(() => setLeft(remaining()), 500);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [phase, call, api, request.id, apply]);

  const start = async () => {
    setPhase("starting");
    try {
      const result = await api.startVideoCall(request.id);
      setCall(result.call);
      setLeft(Math.max(0, Math.ceil((new Date(result.call.ringExpiresAt) - Date.now()) / 1000)));
      setPhase("ringing");
    } catch (error) {
      toast.error(errorMessage(error, "Could not start the video call"));
      close();
      onChanged?.();
    }
  };

  const hangUp = async () => {
    const current = callRef.current;
    close();
    if (current) await api.endVideoCall(request.id, current.id).catch(() => {});
    onChangedRef.current?.();
  };

  if (!info) return null;

  if (info.escalated) {
    return (
      <View style={styles.escalated}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <LifeBuoy size={16} color="#7b3306" />
          <Text heading={false} style={{ flex: 1, fontSize: 15, lineHeight: 22, fontWeight: "800", color: "#7b3306" }}>Our support team will reach you soon</Text>
        </View>
        <Text style={{ marginTop: 4, fontSize: 13, lineHeight: 19, fontWeight: "500", color: "#973c00" }}>
          Your contractor could not take the video call. Our team has been told and will contact you shortly.
        </Text>
      </View>
    );
  }

  const contractorName = request.contractor?.name || "your contractor";
  return (
    <>
      {info.canCall ? (
        <View style={styles.card}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Video size={16} color="#fe9a00" />
            <Text heading={false} style={{ fontSize: 15, lineHeight: 22, fontWeight: "800", color: S[900] }}>See your site live</Text>
          </View>
          <Text style={{ marginTop: 4, fontSize: 13, lineHeight: 19, fontWeight: "500", color: S[500] }}>
            Video call your contractor to see how the work at your site is going.
          </Text>
          <Pressable accessibilityRole="button" disabled={phase !== "idle"} onPress={start} style={[styles.start, phase !== "idle" && { opacity: 0.5 }]}>
            {phase === "starting" ? <ActivityIndicator size="small" color="#fff" /> : <Video size={16} color="#fff" />}
            <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "800", color: "#fff" }}>Start video call</Text>
          </Pressable>
        </View>
      ) : null}

      <Modal visible={phase === "ringing"} transparent animationType="fade" statusBarTranslucent onRequestClose={hangUp}>
        <View style={styles.ringing}>
          <View style={styles.bubble}><Video size={36} color="#fff" /></View>
          <View style={{ alignItems: "center" }}>
            <Text style={{ fontSize: 18, lineHeight: 28, fontWeight: "800", color: "#fff", textAlign: "center" }}>Calling {contractorName}…</Text>
            <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: "#cad5e2" }}>Waiting for them to answer · {left}s</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel call" onPress={hangUp} style={styles.cancel}>
            <PhoneOff size={24} color="#fff" />
          </Pressable>
        </View>
      </Modal>

      {phase === "live" && join ? (
        <AgoraCall join={join} title={request.contractor?.name || "Your contractor"} remoteLabel="your contractor" onEnd={hangUp} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 16 },
  escalated: { borderRadius: 14, borderWidth: 1, borderColor: "#ffd230", backgroundColor: "#fffbeb", padding: 16 },
  start: { marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 8, backgroundColor: S[900], paddingVertical: 10 },
  ringing: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, backgroundColor: "rgba(2,6,24,0.95)", paddingHorizontal: 24 },
  bubble: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center", backgroundColor: "#fe9a00" },
  cancel: { marginTop: 16, width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: "#e7000b" },
});
