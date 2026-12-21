// Port of Frontend/src/modules/DeliveryV2/pages/auth/PendingVerification.jsx: polls
// GET /food/delivery/onboarding-status and shows the overall + per-module review state.
import { router, useFocusEffect } from "expo-router";
import { CheckCircle2, Clock3, FileWarning, Pencil, RefreshCw, ShieldCheck, XCircle } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, AppState, Pressable, StyleSheet, View } from "react-native";
import { getOnboardingStatus } from "../../api/delivery";
import { Card, Page, Pill, PrimaryButton, SLATE, SecondaryButton, Text, errorMessage, toast } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { enrollmentStatusLabel, formatModuleDate, getEnrollmentAppliedAt, getEnrollmentLastUpdated, getModuleDisplayName } from "../../lib/driverModules";
import { colors } from "../../theme/tokens";
import { setPendingLogin } from "./pendingLogin";

const POLL_MS = 8000;

const MODULE_TONES = {
  approved: { bg: "#ECFDF5", border: "#D1FAE5", fg: "#065F46" },
  rejected: { bg: "#FEF2F2", border: "#FEE2E2", fg: "#991B1B" },
  documents_required: { bg: "#FFFBEB", border: "#FEF3C7", fg: "#78350F" },
  pending: { bg: "#FFF7ED", border: "#FFEDD5", fg: "#7C2D12" },
};

export default function VerificationScreen() {
  const { onboarding, signOut, updateOnboarding } = useAuth();
  const phone = onboarding?.phone || "";

  const [status, setStatus] = useState("pending");
  const [message, setMessage] = useState(
    "Your onboarding is complete. Our team will verify your documents and activate your account after approval.",
  );
  const [rejectionReason, setRejectionReason] = useState(onboarding?.rejectionReason || "");
  const [documentsRequested, setDocumentsRequested] = useState(onboarding?.documentsRequested || []);
  const [enrollments, setEnrollments] = useState(onboarding?.enrollments || []);
  const [hasApprovedModule, setHasApprovedModule] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);

  const fetchStatus = useCallback(async ({ silent = false } = {}) => {
    if (!phone) {
      setLoading(false);
      return;
    }
    if (!silent) setChecking(true);
    try {
      const data = await getOnboardingStatus(phone);
      if (data.found === false) {
        setStatus("pending");
        setMessage(data.message || "Registration received. Waiting for verification.");
        return;
      }
      const next = Array.isArray(data.enrollments) ? data.enrollments : [];
      setStatus(data.status || "pending");
      setMessage(data.message || "");
      setRejectionReason(data.rejectionReason || "");
      setDocumentsRequested(Array.isArray(data.documentsRequested) ? data.documentsRequested : []);
      if (Array.isArray(data.enrollments)) setEnrollments(next);
      setHasApprovedModule(
        Boolean(data.hasApprovedModule) ||
          next.some((item) => item.status === "approved") ||
          (Array.isArray(data.authorizedServices) && data.authorizedServices.length > 0),
      );
    } catch (err) {
      if (!silent) toast.error(errorMessage(err, "Could not refresh status"));
    } finally {
      setLoading(false);
      setChecking(false);
    }
  }, [phone]);

  // Poll while this screen is focused, and refresh when the app comes back to the foreground.
  useFocusEffect(
    useCallback(() => {
      fetchStatus();
      const id = setInterval(() => fetchStatus({ silent: true }), POLL_MS);
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") fetchStatus({ silent: true });
      });
      return () => {
        clearInterval(id);
        sub.remove();
      };
    }, [fetchStatus]),
  );

  const derivedStatus = useMemo(() => {
    if (hasApprovedModule) return "approved";
    if (!enrollments.length) return status;
    const statuses = enrollments.map((item) => item.status || "pending");
    if (statuses.includes("approved")) return "approved";
    if (statuses.includes("pending")) return "pending";
    if (statuses.includes("documents_required")) return "documents_required";
    if (statuses.includes("rejected")) return "rejected";
    return status;
  }, [enrollments, status, hasApprovedModule]);

  const isApproved = derivedStatus === "approved";
  const isRejected = derivedStatus === "rejected";
  const isDocsRequired = derivedStatus === "documents_required";
  const hasMixedModules =
    enrollments.length > 1 &&
    enrollments.some((item) => item.status === "approved") &&
    enrollments.some((item) => ["pending", "rejected", "documents_required"].includes(item.status));
  const anyResubmissionPending = enrollments.some((item) => item.status === "pending" && item.isResubmission);

  const goLogin = async () => {
    await signOut();
    router.replace("/login");
  };

  // The onboarding token cannot open the dashboard; a fresh OTP login returns full tokens.
  const goDashboard = async () => {
    setPendingLogin({ phoneDigits: phone });
    await signOut();
    router.replace("/login");
  };

  // Web beginModuleEditResubmit: prefill signup for the rejected module(s) and edit only those.
  const startResubmit = async (item = null) => {
    const target = item || enrollments.find((e) => ["rejected", "documents_required"].includes(e.status)) || null;
    await updateOnboarding({
      resubmitModules: target?.module ? [target.module] : [],
      resubmitReason: target?.rejectionReason || rejectionReason || "",
      resubmitDocuments: target?.documentsRequested || documentsRequested || [],
      isRejected: true,
    });
    router.push("/signup");
  };

  const iconTone = isRejected
    ? { bg: "#FEF2F2", fg: "#DC2626" }
    : isDocsRequired
      ? { bg: "#FFFBEB", fg: "#D97706" }
      : { bg: colors.primarySoft, fg: colors.primary };
  const StatusIcon = isApproved ? CheckCircle2 : isRejected ? XCircle : isDocsRequired ? FileWarning : ShieldCheck;

  const badge = isApproved
    ? hasMixedModules ? "Partial Access Ready" : "Approved"
    : isRejected
      ? "Rejected"
      : isDocsRequired
        ? "Documents Required"
        : anyResubmissionPending ? "Resubmission Under Review" : "Verification In Progress";

  const heading = isApproved
    ? hasMixedModules ? "Dashboard unlocked for approved modules" : "You're approved!"
    : isRejected
      ? "Application not approved"
      : isDocsRequired ? "Re-upload required" : "Your delivery profile is under review";

  return (
    <Page refreshing={checking} onRefresh={() => fetchStatus()} contentStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: 20 }}>
      <Card style={{ boxShadow: "0px 10px 25px -10px rgba(15,23,42,0.18)" }}>
        <View style={[styles.iconWrap, { backgroundColor: iconTone.bg }]}>
          {loading ? <ActivityIndicator color={iconTone.fg} /> : <StatusIcon size={32} color={iconTone.fg} />}
        </View>

        <View style={{ gap: 12 }}>
          <Pill
            tone={isApproved ? "orange" : isRejected ? "red" : isDocsRequired ? "amber" : "orange"}
            icon={isApproved ? CheckCircle2 : isRejected || isDocsRequired ? FileWarning : Clock3}
          >
            {badge}
          </Pill>
          <Text style={styles.heading}>{heading}</Text>
          <Text style={styles.message}>
            {hasMixedModules
              ? "You can use the Driver Dashboard for approved services. Pending or rejected modules stay inactive until approved."
              : message}
          </Text>

          {enrollments.length > 0 ? (
            <View style={{ gap: 8, paddingTop: 4 }}>
              <Text style={styles.caption}>MODULE STATUS</Text>
              {enrollments.map((item) => {
                const itemStatus = item.status || "pending";
                const tone = MODULE_TONES[itemStatus] || MODULE_TONES.pending;
                const canResubmit = ["rejected", "documents_required"].includes(itemStatus);
                const appliedAt = formatModuleDate(getEnrollmentAppliedAt(item));
                const lastUpdated = formatModuleDate(getEnrollmentLastUpdated(item));
                return (
                  <View key={item.module} style={[styles.module, { backgroundColor: tone.bg, borderColor: tone.border }]}>
                    <View style={styles.moduleHead}>
                      <Text style={{ fontSize: 14, fontWeight: "600", color: tone.fg, flexShrink: 1 }}>{getModuleDisplayName(item.module)}</Text>
                      <Text style={{ fontSize: 11, fontWeight: "700", color: tone.fg, textAlign: "right", textTransform: "uppercase", flexShrink: 1 }}>
                        {enrollmentStatusLabel(item)}
                      </Text>
                    </View>
                    {appliedAt ? <Text style={[styles.meta, { color: tone.fg }]}>Applied: {appliedAt}</Text> : null}
                    {lastUpdated ? <Text style={[styles.meta, { color: tone.fg }]}>Last updated: {lastUpdated}</Text> : null}
                    {canResubmit && item.rejectionReason ? (
                      <View style={styles.reason}>
                        <Text style={[styles.reasonLabel, { color: tone.fg }]}>REJECTION REASON</Text>
                        <Text style={{ fontSize: 12, fontWeight: "500", color: tone.fg, marginTop: 2 }}>{item.rejectionReason}</Text>
                      </View>
                    ) : null}
                    {itemStatus === "documents_required" && item.documentsRequested?.length ? (
                      <Text style={{ fontSize: 12, color: tone.fg, marginTop: 4 }}>Documents needed: {item.documentsRequested.join(", ")}</Text>
                    ) : null}
                    {itemStatus === "pending" && item.isResubmission ? (
                      <Text style={{ fontSize: 12, color: tone.fg, marginTop: 4 }}>
                        Your updated application is being reviewed. Admin can see which fields you changed.
                      </Text>
                    ) : null}
                    {canResubmit ? (
                      <Pressable onPress={() => startResubmit(item)} style={styles.resubmit}>
                        <Pencil size={14} color={tone.fg} />
                        <Text style={{ fontSize: 12, fontWeight: "700", color: tone.fg }}>Edit details & Resubmit</Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}

          {(isRejected || isDocsRequired) && rejectionReason && !enrollments.length ? (
            <View style={[styles.box, { borderColor: "#FEE2E2", backgroundColor: "#FEF2F2" }]}>
              <Text style={[styles.caption, { color: "#EF4444" }]}>REASON</Text>
              <Text style={{ marginTop: 4, fontSize: 14, fontWeight: "500", color: "#991B1B" }}>{rejectionReason}</Text>
            </View>
          ) : null}

          {isDocsRequired && documentsRequested.length > 0 && !enrollments.length ? (
            <View style={[styles.box, { borderColor: "#FEF3C7", backgroundColor: "#FFFBEB" }]}>
              <Text style={[styles.caption, { color: "#D97706" }]}>DOCUMENTS TO RE-UPLOAD</Text>
              <Text style={{ marginTop: 4, fontSize: 14, color: "#78350F" }}>{documentsRequested.join(", ")}</Text>
            </View>
          ) : null}

          {phone ? (
            <View style={[styles.box, { borderColor: SLATE[200], backgroundColor: SLATE[50] }]}>
              <Text style={styles.caption}>REGISTERED NUMBER</Text>
              <Text style={{ marginTop: 4, fontSize: 14, fontWeight: "600", color: SLATE[800] }}>{phone}</Text>
            </View>
          ) : (
            <Text style={{ fontSize: 12, color: "#B45309" }}>No phone found in session. Sign in with OTP to check your status.</Text>
          )}
        </View>

        <View style={{ marginTop: 24, gap: 12 }}>
          {isApproved ? (
            <>
              <PrimaryButton title="Go to Driver Dashboard" onPress={goDashboard} />
              <SecondaryButton title="Sign in again" onPress={goLogin} />
            </>
          ) : (
            <>
              {isRejected || isDocsRequired ? (
                <PrimaryButton title="Edit & Resubmit" onPress={() => startResubmit()} />
              ) : (
                <PrimaryButton
                  title="Refresh status"
                  disabled={checking}
                  left={checking ? <ActivityIndicator size="small" color="#fff" /> : <RefreshCw size={16} color="#fff" />}
                  onPress={() => fetchStatus()}
                />
              )}
              <SecondaryButton title="Back to login" onPress={goLogin} />
            </>
          )}
        </View>
      </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  iconWrap: { width: 64, height: 64, borderRadius: 16, alignItems: "center", justifyContent: "center", marginBottom: 24 },
  heading: { fontSize: 24, fontWeight: "700", letterSpacing: -0.4 },
  message: { fontSize: 14, lineHeight: 24, color: SLATE[600] },
  caption: { fontSize: 11, fontWeight: "700", letterSpacing: 1, color: SLATE[400] },
  module: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  moduleHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  meta: { fontSize: 11, opacity: 0.75, marginTop: 2 },
  reason: { marginTop: 8, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.7)", borderWidth: 1, borderColor: "rgba(0,0,0,0.05)", paddingHorizontal: 10, paddingVertical: 8 },
  reasonLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 0.5, opacity: 0.7 },
  resubmit: {
    marginTop: 8, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.8)", borderWidth: 1, borderColor: "rgba(0,0,0,0.1)", paddingHorizontal: 12, paddingVertical: 6,
  },
  box: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12 },
});
