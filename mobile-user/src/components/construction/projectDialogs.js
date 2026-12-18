// Approve / send back dialogs and the handover card of a project (web ProjectDetail.jsx).
import { LinearGradient } from "expo-linear-gradient";
import { Star } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { fullMoney } from "../../api/construction";
import { BottomSheet, Text } from "../ui";
import { SmallInput } from "./panelParts";
import { S, SHADOW } from "./ui";

const txt = (weight, size, lineHeight, color) => ({ fontSize: size, lineHeight, fontWeight: weight, color });
const round = (v) => Math.round(v * 100) / 100;
const retentionOf = (stage, project) => (stage.isRetention ? 0 : round(((Number(stage.amount) || 0) * (Number(project.retentionPercent) || 0)) / 100));

/** Gradient button used for approving and handing over. */
export function GradientButton({ title, colors, busy, disabled, onPress, style, tall }) {
  const off = busy || disabled;
  return (
    <Pressable accessibilityRole="button" disabled={off} onPress={onPress} style={[{ borderRadius: 24, overflow: "hidden", opacity: off ? 0.5 : 1 }, style]}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ alignItems: "center", paddingVertical: tall ? 14 : 12 }}>
        <Text style={txt("800", 12, 16, "#fff")}>{title}</Text>
      </LinearGradient>
    </Pressable>
  );
}
const GREEN = ["#00bc7d", "#009966"];

function Sheet({ title, onClose, children }) {
  return (
    <BottomSheet visible onClose={onClose} style={{ borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: "#fff" }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20 }}>
        <Text heading style={txt("800", 16, 24, S[900])}>{title}</Text>
        <View style={{ marginTop: 12 }}>{children}</View>
      </ScrollView>
    </BottomSheet>
  );
}

const Cancel = ({ onClose, busy }) => (
  <Pressable accessibilityRole="button" disabled={busy} onPress={onClose} style={styles.cancel}>
    <Text style={txt("800", 12, 16, S[700])}>Cancel</Text>
  </Pressable>
);

export function ApproveDialog({ stage, project, busy, error, onClose, onConfirm }) {
  const kept = retentionOf(stage, project);
  return (
    <Sheet title="Approve Stage Milestone?" onClose={onClose}>
      <Text style={txt("500", 12, 19.5, S[700])}>
        You are approving <Text style={{ fontSize: 12, fontWeight: "800", color: S[900] }}>{stage.name}</Text>. Our team will pay{" "}
        <Text style={{ fontSize: 12, fontWeight: "900", color: "#007a55" }}>{fullMoney(round((Number(stage.amount) || 0) - kept))}</Text> to {project.contractorId?.businessName || "the contractor"} from the money you have already paid to the platform.
      </Text>
      {Number(project.retentionPercent) > 0 && !stage.isRetention ? (
        <View style={styles.kept}>
          <Text style={txt("600", 11, 16.5, S[500])}>{fullMoney(kept)} ({project.retentionPercent}%) is kept back by the platform until defect liability expiry.</Text>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={{ marginTop: 20, flexDirection: "row", gap: 8 }}>
        <Cancel onClose={onClose} busy={busy} />
        <GradientButton title={busy ? "Processing…" : "Approve stage"} colors={GREEN} busy={busy} onPress={onConfirm} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

export function RejectDialog({ busy, error, onClose, onConfirm }) {
  const [reason, setReason] = useState("");
  const off = busy || reason.trim().length < 5;
  return (
    <Sheet title="Request Stage Corrections" onClose={onClose}>
      <Text style={txt("500", 12, 19.5, S[600])}>Nothing will be paid out. The contractor will fix the specified work and resubmit.</Text>
      <SmallInput multiline value={reason} onChangeText={setReason} placeholder="Specify what work remains incomplete or needs rectifying..." accessibilityLabel="What needs correcting" style={styles.reason} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={{ marginTop: 16, flexDirection: "row", gap: 8 }}>
        <Cancel onClose={onClose} busy={busy} />
        <Pressable accessibilityRole="button" disabled={off} onPress={() => onConfirm(reason.trim())} style={[styles.send, off && { opacity: 0.5 }]}>
          <Text style={txt("800", 12, 16, "#fff")}>{busy ? "Sending…" : "Send Back to Contractor"}</Text>
        </Pressable>
      </View>
    </Sheet>
  );
}

export function HandoverCard({ project, busy, onConfirm }) {
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  return (
    <View style={styles.handover}>
      <LinearGradient colors={["#fffbeb", "rgba(254,243,198,0.4)"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View>
        <Text heading style={txt("800", 14, 20, S[900])}>Confirm Work Handover & Rating</Text>
        <Text style={[txt("500", 12, 19.5, "#7b3306"), { marginTop: 4 }]}>
          All stages complete. Confirming handover marks the project finished.
          {Number(project.retentionHeld) > 0.005 ? (
            <> <Text style={{ fontSize: 12, fontWeight: "900", color: "#461901" }}>{fullMoney(project.retentionHeld)}</Text> retention stays held until the defect period ends.</>
          ) : null}
        </Text>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={txt("800", 12, 16, S[800])}>Rate Contractor Performance</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[1, 2, 3, 4, 5].map((k) => {
            const on = k <= rating;
            return (
              <Pressable key={`${k}-${on}`} accessibilityRole="button" accessibilityLabel={`${k} star${k === 1 ? "" : "s"}`} onPress={() => setRating(k)} style={[styles.star, on ? { backgroundColor: "#fe9a00" } : { backgroundColor: "#fff", borderWidth: 1, borderColor: S[200] }]}>
                <Star size={20} color={on ? "#fff" : S[300]} fill={on ? "#fff" : S[300]} />
              </Pressable>
            );
          })}
        </View>
      </View>
      <SmallInput multiline value={review} onChangeText={setReview} placeholder="Share your experience working with this contractor..." accessibilityLabel="Your review" style={{ height: 76, borderRadius: 24, borderColor: S[200], padding: 14 }} />
      <GradientButton tall title={busy ? "Confirming..." : "Confirm Handover & Submit Rating"} colors={["#fe9a00", "#e17100"]} busy={busy} disabled={!rating} onPress={() => onConfirm({ rating, review: review.trim() })} />
    </View>
  );
}

const styles = StyleSheet.create({
  cancel: { borderRadius: 24, borderWidth: 1, borderColor: S[200], paddingHorizontal: 16, paddingVertical: 12, justifyContent: "center" },
  kept: { marginTop: 12, borderRadius: 14, borderWidth: 1, borderColor: S[100], backgroundColor: S[50], padding: 10 },
  error: { marginTop: 12, fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#c70036" },
  reason: { marginTop: 12, height: 92, borderRadius: 24, borderColor: S[200], backgroundColor: S[50], padding: 14 },
  send: { flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 24, backgroundColor: S[900], paddingVertical: 12 },
  handover: { borderRadius: 32, borderWidth: 1, borderColor: "rgba(255,210,48,0.8)", overflow: "hidden", padding: 20, gap: 16, ...SHADOW.xs },
  star: { width: 44, height: 44, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
