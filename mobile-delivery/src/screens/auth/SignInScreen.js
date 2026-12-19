// Port of Frontend/src/modules/DeliveryV2/pages/auth/SignIn.jsx: copper LoginShell + PhoneLoginCard.
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { AlertCircle, ChevronRight } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, TextInput, View } from "react-native";
import { requestOtp } from "../../api/delivery";
import { LoginCard, LoginShell } from "../../components/auth/BrandLogin";
import { Text, errorMessage } from "../../components/kit";
import useCompanyName from "../../hooks/useCompanyName";
import { copper } from "../../theme/tokens";
import { setPendingLogin, getPendingLogin } from "./pendingLogin";

const RED = "#EF4444";

const validatePhone = (phone) => {
  if (!phone || phone.trim() === "") return "Phone number is required";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return "Phone number must be at least 7 digits";
  if (digits.length !== 10) return "Phone number must be exactly 10 digits";
  return "";
};

export default function SignInScreen() {
  const companyName = useCompanyName();
  const { ref } = useLocalSearchParams();
  const inputRef = useRef(null);
  const [phone, setPhone] = useState(() => getPendingLogin()?.phoneDigits || "");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [focused, setFocused] = useState(false);
  const [keyboardUp, setKeyboardUp] = useState(false);

  // The web compacts the header and hides the terms while the keyboard is open.
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardUp(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const isValid = !validatePhone(phone);

  const handleSendOtp = async () => {
    setError("");
    const phoneError = validatePhone(phone);
    if (phoneError) return setError(phoneError);
    if (sending) return undefined;
    const fullPhone = `+91 ${phone}`;
    setSending(true);
    try {
      await requestOtp(fullPhone);
      setPendingLogin({ phone: fullPhone, phoneDigits: phone, referralCode: typeof ref === "string" ? ref : "" });
      router.push("/otp");
    } catch (err) {
      setError(errorMessage(err, "Failed to send OTP. Please try again."));
    } finally {
      setSending(false);
    }
    return undefined;
  };

  const onChange = (value) => {
    // Autofill can include the country code.
    const digits = value.replace(/\D/g, "");
    const next = digits.length > 10 ? digits.slice(-10) : digits;
    setPhone(next);
    if (error) setError(validatePhone(next));
  };

  const off = !isValid || sending;

  return (
    <LoginShell companyName={companyName} compact={keyboardUp} footer={`© ${new Date().getFullYear()} ${companyName} Partner`}>
      <LoginCard subtitle="Sign in to your delivery partner account">
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>
            MOBILE NUMBER <Text style={[styles.label, { color: RED }]}>*</Text>
          </Text>
          <Pressable
            onPress={() => inputRef.current?.focus()}
            style={[styles.field, focused && styles.ring, error ? styles.fieldError : null]}
          >
            <Text style={styles.prefix}>+91</Text>
            <View style={styles.divider} />
            <TextInput
              ref={inputRef}
              value={phone}
              onChangeText={onChange}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSubmitEditing={handleSendOtp}
              keyboardType="phone-pad"
              autoComplete="tel-national"
              textContentType="telephoneNumber"
              returnKeyType="done"
              maxLength={14}
              placeholder="10-digit number"
              placeholderTextColor="#94A3B8"
              cursorColor={copper.accent}
              selectionColor="rgba(232,115,44,0.35)"
              accessibilityLabel="Mobile number"
              style={[styles.input, !phone && { fontWeight: "400" }]}
            />
          </Pressable>
          {error ? (
            <View style={styles.errorRow}>
              <AlertCircle size={14} color={RED} />
              <Text style={styles.error}>{error}</Text>
            </View>
          ) : null}
        </View>

        <Pressable onPress={handleSendOtp} disabled={off} style={({ pressed }) => [styles.button, off && { opacity: 0.6 }, pressed && !off && { transform: [{ scale: 0.98 }] }]}>
          <LinearGradient colors={copper.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.buttonFill}>
            {sending ? (
              <>
                <ActivityIndicator size="small" color="#fff" />
                <Text style={styles.buttonText}>Sending OTP…</Text>
              </>
            ) : (
              <>
                <Text style={styles.buttonText}>Continue</Text>
                <ChevronRight size={16} color="#fff" strokeWidth={2.5} />
              </>
            )}
          </LinearGradient>
        </Pressable>

        {!keyboardUp ? (
          <Text style={styles.terms}>
            By continuing you agree to our{" "}
            <Text style={[styles.terms, styles.link]} onPress={() => router.push("/terms")}>
              Terms & Conditions
            </Text>{" "}
            and{" "}
            <Text style={[styles.terms, styles.link]} onPress={() => router.push("/privacy")}>
              Privacy Policy
            </Text>
          </Text>
        ) : null}
      </LoginCard>
    </LoginShell>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 0.55, color: "#475569" },
  field: { flexDirection: "row", alignItems: "center", height: 56, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1, borderColor: "#E2E8F0" },
  ring: { borderColor: copper.accent, boxShadow: "0px 0px 0px 4px rgba(232,115,44,0.15)" },
  fieldError: { borderColor: "#F87171", boxShadow: "0px 0px 0px 4px #FEE2E2" },
  prefix: { paddingLeft: 16, paddingRight: 12, fontSize: 15, fontWeight: "600", color: "#334155" },
  divider: { width: 1, height: 24, backgroundColor: "#E2E8F0" },
  input: { flex: 1, height: "100%", paddingHorizontal: 12, paddingVertical: 0, fontSize: 16, fontWeight: "600", color: "#0F172A" },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 4 },
  error: { fontSize: 12, fontWeight: "500", color: RED, flexShrink: 1 },
  button: { marginTop: 20, borderRadius: 16, boxShadow: "0px 12px 28px -10px rgba(224,106,38,0.75)" },
  buttonFill: { height: 52, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonText: { fontSize: 15, fontWeight: "600", color: "#fff" },
  terms: { marginTop: 20, fontSize: 12, lineHeight: 19, textAlign: "center", color: "#64748B" },
  link: { marginTop: 0, fontWeight: "600", color: copper.accent },
});
