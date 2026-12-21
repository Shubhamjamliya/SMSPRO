// Port of DeliveryV2 components/profile/ProfileServiceChips.jsx: per-module status cards
// (or compact chips) for Food, Quick, Porter, Taxi ...
import { Pencil } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { enrollmentStatusLabel, formatModuleDate, getEnrollmentAppliedAt, getEnrollmentLastUpdated, getModuleDisplayName } from "../lib/driverModules";
import { Text } from "./kit";

const TONES = {
  approved: { bg: "#ECFDF5", fg: "#047857", border: "#A7F3D0" },
  rejected: { bg: "#FEF2F2", fg: "#B91C1C", border: "#FECACA" },
  documents_required: { bg: "#FFFBEB", fg: "#92400E", border: "#FDE68A" },
  pending: { bg: "#FFF7ED", fg: "#9A3412", border: "#FED7AA" },
};
const toneFor = (status) => TONES[status] || TONES.pending;

export default function ServiceChips({ enrollments = [], compact = false, onResubmit }) {
  if (!Array.isArray(enrollments) || !enrollments.length) return null;
  if (compact) {
    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {enrollments.map((item) => {
          const t = toneFor(item.status || "pending");
          return (
            <View key={item.module} style={{ flexDirection: "row", gap: 6, borderRadius: 999, borderWidth: 1, borderColor: t.border, backgroundColor: t.bg, paddingHorizontal: 8, paddingVertical: 4 }}>
              <Text style={{ fontSize: 10, fontWeight: "700", color: t.fg, opacity: 0.8 }}>{getModuleDisplayName(item.module)}</Text>
              <Text style={{ fontSize: 10, fontWeight: "700", color: t.fg, textTransform: "uppercase" }}>{enrollmentStatusLabel(item)}</Text>
            </View>
          );
        })}
      </View>
    );
  }
  return (
    <View style={{ gap: 6 }}>
      {enrollments.map((item) => {
        const status = item.status || "pending";
        const t = toneFor(status);
        const canResubmit = ["rejected", "documents_required"].includes(status);
        const applied = formatModuleDate(getEnrollmentAppliedAt(item));
        const updated = formatModuleDate(getEnrollmentLastUpdated(item));
        return (
          <View key={item.module} style={{ borderRadius: 12, borderWidth: 1, borderColor: t.border, backgroundColor: t.bg, paddingHorizontal: 12, paddingVertical: 8 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: t.fg }}>{getModuleDisplayName(item.module)}</Text>
              <Text style={{ fontSize: 10, fontWeight: "700", color: t.fg, textTransform: "uppercase", textAlign: "right", flexShrink: 1 }}>{enrollmentStatusLabel(item)}</Text>
            </View>
            {applied || updated ? (
              <Text style={{ fontSize: 10, color: t.fg, opacity: 0.75, marginTop: 4 }}>
                {[applied ? `Applied ${applied}` : "", updated ? `Updated ${updated}` : ""].filter(Boolean).join("   ")}
              </Text>
            ) : null}
            {canResubmit && item.rejectionReason ? <Text style={{ fontSize: 11, color: t.fg, marginTop: 4 }}>{item.rejectionReason}</Text> : null}
            {canResubmit && onResubmit ? (
              <Pressable
                onPress={() => onResubmit(item)}
                style={{ marginTop: 6, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 8, borderWidth: 1, borderColor: "rgba(0,0,0,0.1)", backgroundColor: "rgba(255,255,255,0.8)", paddingHorizontal: 10, paddingVertical: 4 }}
              >
                <Pencil size={12} color={t.fg} />
                <Text style={{ fontSize: 10, fontWeight: "700", color: t.fg }}>EDIT & RESUBMIT</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
