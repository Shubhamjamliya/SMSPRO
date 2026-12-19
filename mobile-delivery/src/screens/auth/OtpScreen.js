// Port of Frontend/src/modules/DeliveryV2/pages/auth/OTP.jsx.
// verify-otp answers one of three ways (see api/delivery.js verifyOtp):
// approved partner -> home; new number -> signup; not yet approved -> verification status.
import { router } from "expo-router";
import { X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, TextInput, View } from "react-native";
import { last10, requestOtp, verifyOtp } from "../../api/delivery";
import { Page, PrimaryButton, SLATE, Text, errorMessage, toast } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { colors } from "../../theme/tokens";
import { clearPendingLogin, getPendingLogin } from "./pendingLogin";
import { getStoredPushToken } from "../../lib/push";

// The server sends 4 digits; Firebase phone OTP sends 6 (EXPO_PUBLIC_OTP_LENGTH=6).
const OTP_LEN = Number(process.env.EXPO_PUBLIC_OTP_LENGTH) || 4;
const OTP_INDEXES = Array.from({ length: OTP_LEN }, (_, i) => i);
const RESEND_SECONDS = 60;

// "+91 9876543210" -> "+91-9876543210", as the web shows it.
const formatPhone = (phone) => {
  const cleaned = String(phone || "").replace(/\s/g, "");
  return cleaned.startsWith("+91") && cleaned.length > 3 ? `${cleaned.slice(0, 3)}-${cleaned.slice(3)}` : cleaned;
};

export default function OtpScreen() {
  const { signIn } = useAuth();
  const [authData] = useState(getPendingLogin);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resendTimer, setResendTimer] = useState(RESEND_SECONDS);
  const [focused, setFocused] = useState(false);
  const [pending, setPending] = useState(null); // {message, documentsRequired, rejectionReason}
  const [rejected, setRejected] = useState(null); // {reason}
  const inputRef = useRef(null);
  const submitting = useRef(false);

  // No login in progress (e.g. the app was restarted on this screen): back to sign in.
  useEffect(() => {
    if (!authData) router.replace("/login");
  }, [authData]);

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const id = setInterval(() => setResendTimer((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [resendTimer]);

  const backToLogin = () => router.replace("/login");

  const handleVerify = async (code) => {
    if (code.length !== OTP_LEN || submitting.current || !authData?.phone) return;
    submitting.current = true;
    setLoading(true);
    setError("");
    const phone = authData.phone;
    const digits = last10(phone);
    try {
      const fcmToken = await getStoredPushToken().catch(() => null);
      const data = await verifyOtp(phone, code, fcmToken);

      if (data.pendingApproval === true) {
        const onboarding = {
          phone: digits,
          enrollments: Array.isArray(data.enrollments) ? data.enrollments : [],
          isRejected: Boolean(data.isRejected),
          documentsRequired: Boolean(data.documentsRequired),
          documentsRequested: Array.isArray(data.documentsRequested) ? data.documentsRequested : [],
          docsResubmitToken: data.docsResubmitToken || null,
          rejectionReason: data.rejectionReason || "",
        };
        // Restricted onboarding access: status + resubmit only.
        if (data.accessToken && data.user) {
          clearPendingLogin();
          await signIn("delivery", { accessToken: data.accessToken, user: data.user }, onboarding);
          router.replace("/verification");
          return;
        }
        if (data.isRejected) setRejected({ reason: data.rejectionReason || "" });
        setPending({
          message: data.message || "Your account is pending admin verification. You will be notified once approved.",
          documentsRequired: Boolean(data.documentsRequired),
          rejectionReason: data.rejectionReason || "",
        });
        return;
      }

      if (data.needsRegistration === true) {
        clearPendingLogin();
        if (data.accessToken) {
          await signIn("delivery", { accessToken: data.accessToken, user: data.user || null }, {
            phone: digits,
            needsRegistration: true,
            referralCode: authData.referralCode || "",
          });
        }
        router.replace("/signup");
        return;
      }

      if (!data.accessToken || !data.user) throw new Error("Invalid response from server");
      clearPendingLogin();
      await signIn("delivery", { accessToken: data.accessToken, refreshToken: data.refreshToken || null, user: data.user });
      router.replace("/");
    } catch (err) {
      setError(errorMessage(err, "Failed to verify OTP. Please try again."));
      setOtp("");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const onChangeOtp = (value) => {
    const next = value.replace(/\D/g, "").slice(0, OTP_LEN);
    setOtp(next);
    if (error) setError("");
    // Auto-submit once every digit is in, like the web.
    if (next.length === OTP_LEN) handleVerify(next);
  };

  const handleResend = async () => {
    if (resendTimer > 0 || loading || !authData?.phone) return;
    setLoading(true);
    setError("");
    try {
      await requestOtp(authData.phone);
      toast.success("OTP sent again.");
      setResendTimer(RESEND_SECONDS);
      setOtp("");
      inputRef.current?.focus();
    } catch (err) {
      setError(errorMessage(err, "Failed to resend OTP. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  if (!authData) return null;
  const small = OTP_LEN > 4;
  const activeIndex = Math.min(otp.length, OTP_LEN - 1);
  const docs = pending?.documentsRequired;

  return (
    <Page title="OTP Verification" onBack={backToLogin} contentStyle={{ paddingHorizontal: 24, paddingTop: 32 }}>
      <View style={{ gap: 32, width: "100%", maxWidth: 448, alignSelf: "center" }}>
        <View style={{ alignItems: "center", gap: 6 }}>
          <Text style={{ fontSize: 16, color: SLATE[600] }}>We have sent a verification code to</Text>
          <Text style={{ fontSize: 16, fontWeight: "600" }}>{formatPhone(authData.phone)}</Text>
        </View>

        {pending && !rejected ? (
          <View style={[styles.pendingCard, docs ? styles.pendingDocs : styles.pendingWait]}>
            <Text style={[styles.pendingTitle, { color: docs ? "#9A3412" : "#92400E" }]}>
              {docs ? "Documents Required" : "Pending Verification"}
            </Text>
            <Text style={[styles.pendingText, { color: docs ? "#C2410C" : "#B45309" }]}>{pending.message}</Text>
            {docs && pending.rejectionReason ? (
              <View style={styles.reasonBox}>
                <Text style={styles.reasonLabel}>REASON</Text>
                <Text style={styles.reasonText}>{`"${pending.rejectionReason}"`}</Text>
              </View>
            ) : null}
            <Pressable onPress={backToLogin} hitSlop={8} style={{ marginTop: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: "500", textDecorationLine: "underline", color: docs ? "#C2410C" : "#B45309" }}>
                Back to login
              </Text>
            </Pressable>
          </View>
        ) : null}

        {error ? <Text style={{ fontSize: 14, color: colors.danger, textAlign: "center" }}>{error}</Text> : null}

        {!pending ? (
          <>
            {/* One hidden input holds the code and the boxes show it: on Android, moving focus
                between boxes drops digits on fast typing, paste and SMS autofill. */}
            <Pressable onPress={() => inputRef.current?.focus()} style={[styles.otpRow, { gap: small ? 8 : 10 }]}>
              {OTP_INDEXES.map((i) => (
                <View
                  key={i}
                  style={[
                    styles.otpBox,
                    small && { width: 44 },
                    focused && i === activeIndex && styles.otpFocus,
                    loading && { opacity: 0.6 },
                  ]}
                >
                  <Text style={styles.otpDigit}>{otp[i] || ""}</Text>
                </View>
              ))}
              <TextInput
                ref={inputRef}
                autoFocus
                value={otp}
                onChangeText={onChangeOtp}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                editable={!loading}
                keyboardType="number-pad"
                autoComplete="sms-otp"
                textContentType="oneTimeCode"
                maxLength={OTP_LEN}
                caretHidden
                accessibilityLabel="One-time password"
                style={styles.otpInput}
              />
            </Pressable>

            <View style={{ alignItems: "center", gap: 4 }}>
              <Text style={{ fontSize: 14, color: SLATE[600] }}>{"Didn't get the OTP?"}</Text>
              {resendTimer > 0 ? (
                <Text style={{ fontSize: 14, color: SLATE[500] }}>Resend SMS in {resendTimer}s</Text>
              ) : (
                <Pressable onPress={handleResend} disabled={loading} hitSlop={8} style={loading && { opacity: 0.5 }}>
                  <Text style={{ fontSize: 14, fontWeight: "600", color: colors.primary }}>Resend SMS</Text>
                </Pressable>
              )}
            </View>
          </>
        ) : null}

        {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 8 }} /> : null}
      </View>

      <Modal visible={Boolean(rejected)} transparent animationType="fade" onRequestClose={() => setRejected(null)}>
        <View style={styles.backdrop}>
          <View style={styles.modal}>
            <View style={styles.modalBanner}>
              <View style={styles.modalIcon}>
                <X size={32} color="#fff" strokeWidth={3} />
              </View>
              <Text style={styles.modalTitle}>APPLICATION REJECTED</Text>
              <Text style={styles.modalSub}>Our review team has rejected your delivery partner request.</Text>
            </View>
            <View style={{ padding: 24, gap: 16 }}>
              <View style={{ gap: 4 }}>
                <Text style={styles.reasonLabelSlate}>REJECTION REASON</Text>
                <View style={styles.quote}>
                  <Text style={{ fontStyle: "italic", color: SLATE[700], lineHeight: 20 }}>{rejected?.reason || "No reason provided."}</Text>
                </View>
              </View>
              <View style={styles.note}>
                <Text style={{ fontSize: 12, lineHeight: 18, color: "#92400E" }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: "#92400E" }}>Please note: </Text>
                  You can edit only the fields or documents that need correction. Everything else stays as you previously submitted.
                </Text>
              </View>
              <PrimaryButton
                tone="#E11D48"
                title="SIGN IN TO EDIT & RESUBMIT"
                onPress={() => {
                  setRejected(null);
                  backToLogin();
                }}
              />
              <Pressable
                onPress={() => {
                  setRejected(null);
                  backToLogin();
                }}
                style={styles.cancel}
              >
                <Text style={{ fontWeight: "700", color: SLATE[500] }}>Cancel / Go Back</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  otpRow: { flexDirection: "row", justifyContent: "center" },
  otpBox: {
    width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff",
    alignItems: "center", justifyContent: "center",
  },
  otpFocus: { borderColor: colors.primary, boxShadow: "0px 0px 0px 3px rgba(255,106,0,0.2)" },
  otpDigit: { fontSize: 18, fontWeight: "600" },
  otpInput: { ...StyleSheet.absoluteFill, opacity: 0, color: "transparent" },
  pendingCard: { borderRadius: 12, borderWidth: 1, padding: 20, alignItems: "center", gap: 8 },
  pendingDocs: { backgroundColor: "#FFF7ED", borderColor: "#FFEDD5" },
  pendingWait: { backgroundColor: "#FFFBEB", borderColor: "#FEF3C7" },
  pendingTitle: { fontSize: 14, fontWeight: "600" },
  pendingText: { fontSize: 14, lineHeight: 21, textAlign: "center" },
  reasonBox: { marginTop: 4, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: "#FED7AA", backgroundColor: "rgba(255,255,255,0.5)", alignSelf: "stretch" },
  reasonLabel: { fontSize: 11, fontWeight: "600", letterSpacing: 1, color: "#EA580C", marginBottom: 4 },
  reasonText: { fontSize: 14, fontStyle: "italic", color: "#7C2D12" },
  backdrop: { flex: 1, backgroundColor: "rgba(2,6,23,0.6)", alignItems: "center", justifyContent: "center", padding: 16 },
  modal: { width: "100%", maxWidth: 448, borderRadius: 24, overflow: "hidden", backgroundColor: "#fff" },
  modalBanner: { backgroundColor: "#E11D48", paddingHorizontal: 24, paddingVertical: 32, alignItems: "center" },
  modalIcon: { width: 64, height: 64, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center", marginBottom: 12 },
  modalTitle: { fontSize: 20, fontWeight: "900", color: "#fff", letterSpacing: 0.5 },
  modalSub: { fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.8)", marginTop: 4, textAlign: "center" },
  reasonLabelSlate: { fontSize: 10, fontWeight: "700", letterSpacing: 1.5, color: SLATE[400] },
  quote: { backgroundColor: SLATE[50], borderWidth: 1, borderColor: SLATE[100], borderRadius: 16, padding: 16 },
  note: { backgroundColor: "rgba(255,251,235,0.6)", borderWidth: 1, borderColor: "#FEF3C7", borderRadius: 16, padding: 16 },
  cancel: { height: 48, borderRadius: 16, backgroundColor: SLATE[50], alignItems: "center", justifyContent: "center" },
});
