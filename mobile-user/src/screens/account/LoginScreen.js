// Port of Frontend/src/modules/auth/pages/Login.jsx (phone -> OTP -> name for a new user).
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Car,
  HardHat,
  Home,
  LayoutGrid,
  PackagePlus,
  QrCode,
  ShieldCheck,
  ShoppingBasket,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { updateProfile } from "../../api";
import { getCachedSettings } from "../../api/settings";
import LoginBackdrop from "../../components/account/LoginBackdrop";
import { ScalePressable, Screen, Text, toast, useScopedFont } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useEnabledModules } from "../../hooks/useEnabledModules";
import { goTo, useBackOverride } from "../../navigation/back";
import { KEYS, store } from "../../storage";
import { manropeByWeight } from "../../theme/tokens";

const RESEND_COOLDOWN_SECONDS = 60;
const INK = "#1C1A17";
const INK_SOFT = "#6B635A";
const GOLD = "#E8732C";
const GOLD_DEEP = "#D2611F";
const FIELD_BORDER = "rgba(232,115,44,0.45)";
const RED = "#fb2c36";
const SLATE_400 = "#90a1b9";
// The server sends 4 digits (Backend/src/core/otp/otp.service.js). Firebase phone OTP uses 6; see MEMORY.md.
const OTP_LEN = Number(process.env.EXPO_PUBLIC_OTP_LENGTH || 4);
const OTP_INDEXES = Array.from({ length: OTP_LEN }, (_, i) => i);
const LOGO = require("../../../assets/images/logo.png");

const SERVICE_TILES = [
  { moduleKey: "construction", label: "Construction", Icon: HardHat },
  { moduleKey: "security", label: "QR Security", Icon: QrCode },
  { moduleKey: "serviceProvider", label: "Home Service", Icon: Home },
  { moduleKey: "amc", label: "Annual Maintenance", Icon: CalendarClock },
  { moduleKey: "quickCommerce", label: "Food & Grocery", Icon: ShoppingBasket },
  { moduleKey: "taxi", label: "Taxi", Icon: Car },
  { moduleKey: "porter", label: "Shipping", Icon: PackagePlus },
];

const hasName = (user) => {
  const name = String(user?.name || "").trim();
  return name.length > 0 && name.toLowerCase() !== "null";
};

const formatTimer = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

function NumberBlock({ label, phone, verified, onChange }) {
  return (
    <View style={styles.numberBlock}>
      <View style={styles.numberLeft}>
        <View style={[styles.shield, { backgroundColor: verified ? "rgba(0,188,125,0.1)" : "rgba(232,115,44,0.16)" }]}>
          <ShieldCheck size={20} color={verified ? "#009966" : GOLD_DEEP} />
        </View>
        <View>
          <Text style={styles.numberLabel}>{label}</Text>
          <Text style={styles.numberText}>+91 {phone}</Text>
        </View>
      </View>
      <Pressable onPress={onChange} hitSlop={8}>
        <Text style={styles.change}>Change</Text>
      </Pressable>
    </View>
  );
}

export default function LoginScreen() {
  const { requestOtp, verifyOtp, updateUser } = useAuth();
  const { from, redirect, ref: referralCode } = useLocalSearchParams();
  // Web resolvePostLoginRedirect: back to the page that asked for login, else the hub.
  const afterLogin = [redirect, from].find((v) => typeof v === "string" && v.startsWith("/") && v !== "/login") || "/";
  const insets = useSafeAreaInsets();
  const { modules } = useEnabledModules();
  const semibold = useScopedFont("600");
  const regular = useScopedFont("400");

  const [companyName, setCompanyName] = useState("SMSPRO");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState(1);
  const [showNameInput, setShowNameInput] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [focused, setFocused] = useState(null);
  // Older servers answer {needsName} without tokens: verify again with the name.
  const [pendingVerify, setPendingVerify] = useState(null);
  const submitting = useRef(false);
  const phoneRef = useRef(null);
  const scrollRef = useRef(null);
  const gridY = useRef(0);
  const cardY = useRef(0);

  useEffect(() => {
    getCachedSettings().then((s) => s?.companyName && setCompanyName(s.companyName));
  }, []);

  useEffect(() => {
    if (step !== 2 || resendTimer <= 0) return undefined;
    const id = setInterval(() => setResendTimer((prev) => (prev > 0 ? prev - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [step, resendTimer]);

  const tiles = useMemo(() => SERVICE_TILES.filter((t) => modules[t.moduleKey] !== false), [modules]);
  const onStepOne = step === 1 && !showNameInput;

  const clearNameFlow = () => {
    setShowNameInput(false);
    setName("");
    setNameError("");
    setPendingVerify(null);
  };

  const handleEditNumber = () => {
    setStep(1);
    setOtp("");
    setResendTimer(0);
    clearNameFlow();
  };

  useBackOverride(() => {
    if (onStepOne) return false;
    handleEditNumber();
    return true;
  });

  // Runs one request at a time, so a double tap cannot submit twice.
  const submit = async (task) => {
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    try {
      await task();
    } finally {
      setLoading(false);
      submitting.current = false;
    }
  };

  const sendOtp = (resend) => {
    if (!phoneNumber.trim()) return setPhoneError("Phone number is required");
    if (phoneNumber.length < 10) return setPhoneError("Please enter a valid 10-digit phone number");
    if (resend && resendTimer > 0) return undefined;
    return submit(async () => {
      try {
        clearNameFlow();
        await requestOtp(phoneNumber);
        setOtp("");
        setStep(2);
        setResendTimer(RESEND_COOLDOWN_SECONDS);
        toast.success(resend ? "Verification code resent successfully." : "OTP sent! Check your phone.");
      } catch (err) {
        toast.error(err?.message || (resend ? "Failed to resend OTP." : "Failed to send OTP."));
      }
    });
  };

  const handleVerify = () => {
    if (otp.length !== OTP_LEN) return toast.error(`Please enter the ${OTP_LEN}-digit OTP`);
    return submit(async () => {
      try {
        const fcmToken = (await store.get(KEYS.fcmToken).catch(() => null)) || null;
        const args = { phone: phoneNumber, otp, fcmToken, ref: typeof referralCode === "string" ? referralCode : undefined };
        const result = await verifyOtp(args);
        if (result.needsName) {
          setPendingVerify(args);
          setShowNameInput(true);
          return;
        }
        if (result.isNewUser || !hasName(result.user)) {
          setShowNameInput(true);
          return;
        }
        toast.success("Login successful!");
        goTo(afterLogin);
      } catch (err) {
        let msg = err?.message || "Invalid OTP. Please try again.";
        if (err?.status === 401) {
          msg = /deactivat(ed|e)/i.test(msg)
            ? "Your account is deactivated. Please contact support."
            : "Invalid or expired code, or account not active.";
        }
        toast.error(msg);
      }
    });
  };

  const handleSubmitName = () => {
    const trimmed = name.trim();
    if (!trimmed) return setNameError("Please enter your name");
    if (trimmed.length < 2) return setNameError("Name must be at least 2 characters");
    return submit(async () => {
      setNameError("");
      try {
        if (pendingVerify) {
          await verifyOtp({ ...pendingVerify, name: trimmed });
        } else {
          await updateProfile({ name: trimmed });
          updateUser({ name: trimmed });
        }
        clearNameFlow();
        toast.success("Profile saved successfully!");
        goTo(afterLogin);
      } catch (err) {
        toast.error(err?.status === 401 ? "Invalid or expired code, or account not active." : err?.message || "Failed to save your name.");
      }
    });
  };

  const focusPhoneInput = () => {
    scrollRef.current?.scrollTo({ y: Math.max(cardY.current - 24, 0), animated: true });
    phoneRef.current?.focus();
  };

  const onServices = () =>
    onStepOne ? scrollRef.current?.scrollTo({ y: gridY.current, animated: true }) : phoneRef.current?.focus();

  const title = step === 1 ? "Welcome Back!" : showNameInput ? "Create Account" : "Verify OTP";
  const subtitle =
    step === 1
      ? "Sign in to access all services"
      : showNameInput
        ? "Tell us your name to set up your profile"
        : `We sent a verification code to +91 ${phoneNumber}`;
  const onSubmit = showNameInput ? handleSubmitName : step === 1 ? () => sendOtp(false) : handleVerify;
  const otpSmall = OTP_LEN > 4;

  return (
    <Screen background="#140b07" edges={[]} statusBarStyle="light">
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.grow}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <LoginBackdrop />

          <View style={[styles.header, { paddingTop: insets.top + 24 }]}>
            <Image source={LOGO} style={styles.logo} contentFit="cover" />
            <View style={styles.flex}>
              <Text heading numberOfLines={1} style={styles.company}>
                {companyName.toUpperCase()}
              </Text>
              <Text style={styles.powered}>Powered by SMS Pro Venture</Text>
            </View>
            <Pressable onPress={onServices} style={styles.servicesChip}>
              <LayoutGrid size={14} color="#fff" strokeWidth={2.5} />
              <Text style={styles.servicesText}>Services</Text>
            </Pressable>
          </View>

          {onStepOne ? (
            <>
              <View style={styles.hero}>
                <Text heading style={styles.heroText}>
                  Smart Services.{"\n"}
                  <Text heading style={[styles.heroText, { color: GOLD }]}>Simpler Life.</Text>
                </Text>
                <Svg width={160} height={12} viewBox="0 0 160 12" style={{ marginTop: 8 }}>
                  <Path d="M2 9 C 46 1, 110 1, 158 6" stroke={GOLD} strokeWidth={3} strokeLinecap="round" fill="none" />
                </Svg>
                <Text style={styles.heroSub}>All your essential services in one powerful platform.</Text>
              </View>
              <View style={styles.grid} onLayout={(e) => (gridY.current = e.nativeEvent.layout.y)}>
                {tiles.map(({ moduleKey, label, Icon }) => (
                  <ScalePressable key={moduleKey} scaleTo={0.97} onPress={focusPhoneInput} style={styles.tile}>
                    <View style={styles.tileIcon}>
                      <Icon size={20} color="#F3A06A" strokeWidth={2} />
                    </View>
                    <Text style={styles.tileText}>{label}</Text>
                  </ScalePressable>
                ))}
              </View>
            </>
          ) : null}

          <View style={styles.cardWrap} onLayout={(e) => (cardY.current = e.nativeEvent.layout.y)}>
            <View style={styles.card}>
              <LinearGradient colors={["#F08A3E", "#B9471A"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.bar} />
              {!onStepOne ? (
                <Pressable onPress={handleEditNumber} hitSlop={10} style={styles.back}>
                  <ArrowLeft size={16} color={INK_SOFT} strokeWidth={2} />
                  <Text style={styles.backText}>Back</Text>
                </Pressable>
              ) : null}

              <View style={styles.cardHead}>
                <Text heading style={styles.cardTitle}>{title}</Text>
                <Text style={styles.cardSub}>{subtitle}</Text>
              </View>

              {step === 1 ? (
                <View style={{ gap: 8 }}>
                  <Text style={styles.label}>
                    MOBILE NUMBER <Text style={[styles.label, { color: RED }]}>*</Text>
                  </Text>
                  <View style={[styles.field, focused === "phone" && styles.ring, phoneError ? styles.fieldError : null]}>
                    <Text style={styles.prefix}>+91</Text>
                    <View style={styles.divider} />
                    <TextInput
                      ref={phoneRef}
                      value={phoneNumber}
                      onChangeText={(t) => {
                        // Autofill can include the country code.
                        const digits = t.replace(/\D/g, "");
                        setPhoneNumber(digits.length > 10 ? digits.slice(-10) : digits);
                        if (phoneError) setPhoneError("");
                      }}
                      onFocus={() => setFocused("phone")}
                      onBlur={() => setFocused(null)}
                      onSubmitEditing={onSubmit}
                      keyboardType="phone-pad"
                      autoComplete="tel-national"
                      placeholder="10-digit number"
                      placeholderTextColor={SLATE_400}
                      cursorColor={GOLD_DEEP}
                      selectionColor={FIELD_BORDER}
                      style={[styles.input, phoneNumber ? semibold : regular]}
                    />
                  </View>
                  {phoneError ? <Text style={styles.error}>{phoneError}</Text> : null}
                </View>
              ) : showNameInput ? (
                <View style={{ gap: 20 }}>
                  <NumberBlock verified label="VERIFIED" phone={phoneNumber} onChange={handleEditNumber} />
                  <View style={{ gap: 6 }}>
                    <Text style={[styles.label, { fontSize: 12 }]}>YOUR FULL NAME</Text>
                    <View style={[styles.field, focused === "name" && styles.ring, nameError ? styles.fieldError : null]}>
                      <TextInput
                        autoFocus
                        value={name}
                        onChangeText={(t) => {
                          setName(t);
                          if (nameError) setNameError("");
                        }}
                        onFocus={() => setFocused("name")}
                        onBlur={() => setFocused(null)}
                        onSubmitEditing={onSubmit}
                        autoCapitalize="words"
                        autoComplete="name"
                        placeholder="John Doe"
                        placeholderTextColor={SLATE_400}
                        cursorColor={GOLD_DEEP}
                        style={[styles.input, semibold]}
                      />
                    </View>
                    {nameError ? (
                      <Text style={styles.error}>{nameError}</Text>
                    ) : (
                      <Text style={styles.hint}>Please enter your name so we can save it to your profile.</Text>
                    )}
                  </View>
                </View>
              ) : (
                <View style={{ gap: 20 }}>
                  <NumberBlock label="VERIFYING" phone={phoneNumber} onChange={handleEditNumber} />
                  <View style={{ gap: 16 }}>
                    {/* One hidden input holds the code and the boxes show it: on Android, moving focus
                        between boxes drops digits on fast typing, paste and SMS autofill. */}
                    <View style={[styles.otpRow, { gap: otpSmall ? 8 : 12 }]}>
                      {OTP_INDEXES.map((i) => (
                        <View
                          key={i}
                          style={[
                            styles.otpBox,
                            otpSmall && { flex: 1, maxWidth: 52 },
                            focused === "otp" && i === Math.min(otp.length, OTP_LEN - 1) && styles.ring,
                          ]}
                        >
                          <Text heading={false} style={[styles.otpDigit, otpSmall && { fontSize: 20 }, !otp[i] && { color: SLATE_400 }]}>
                            {otp[i] || "-"}
                          </Text>
                        </View>
                      ))}
                      <TextInput
                        autoFocus
                        value={otp}
                        onChangeText={(t) => setOtp(t.replace(/\D/g, "").slice(0, OTP_LEN))}
                        onFocus={() => setFocused("otp")}
                        onBlur={() => setFocused(null)}
                        onSubmitEditing={onSubmit}
                        keyboardType="number-pad"
                        autoComplete="sms-otp"
                        textContentType="oneTimeCode"
                        maxLength={OTP_LEN}
                        caretHidden
                        accessibilityLabel="One-time password"
                        style={styles.otpInput}
                      />
                    </View>
                    {resendTimer > 0 ? (
                      <Text style={styles.resend}>
                        Resend code in <Text style={[styles.resend, styles.resendStrong]}>{formatTimer(resendTimer)}</Text>
                      </Text>
                    ) : (
                      <Pressable onPress={() => sendOtp(true)} disabled={loading} hitSlop={8} style={loading && { opacity: 0.6 }}>
                        <Text style={[styles.resend, styles.resendStrong]}>Resend OTP</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              )}

              <ScalePressable scaleTo={0.98} disabled={loading} onPress={onSubmit} style={[styles.button, loading && { opacity: 0.6 }]}>
                <LinearGradient
                  colors={["#F08A3E", "#E06A26", "#B9471A"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.buttonFill}
                >
                  {loading ? <ActivityIndicator size={16} color="#fff" /> : null}
                  <Text style={styles.buttonText}>
                    {loading ? "Processing…" : step === 1 ? "Login" : showNameInput ? "Save Name & Continue" : "Verify & Continue"}
                  </Text>
                  {loading ? null : <ArrowRight size={16} color="#fff" strokeWidth={2.5} />}
                </LinearGradient>
              </ScalePressable>

              <Text style={styles.terms}>
                By continuing you agree to our{" "}
                <Text style={[styles.terms, styles.termsLink]} onPress={() => router.push("/profile/terms?backTo=/login")}>
                  Terms & Conditions
                </Text>{" "}
                and{" "}
                <Text style={[styles.terms, styles.termsLink]} onPress={() => router.push("/profile/privacy?backTo=/login")}>
                  Privacy Policy
                </Text>
              </Text>
            </View>
          </View>

          <View style={{ paddingBottom: insets.bottom }}>
            <Text style={styles.footer}>
              Your Trusted Partner{"\n"}for a <Text style={[styles.footer, { color: GOLD }]}>Better Tomorrow</Text>
            </Text>
            <Text style={styles.copyright}>
              © {new Date().getFullYear()} {companyName.toUpperCase()}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  grow: { flexGrow: 1 },
  header: { paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 12 },
  logo: { width: 56, height: 56, borderRadius: 16 },
  company: { fontSize: 22, lineHeight: 24, fontWeight: "800", letterSpacing: 2.64, color: "#fff" },
  powered: { marginTop: 4, fontSize: 11, fontWeight: "500", color: "rgba(255,255,255,0.6)" },
  servicesChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: GOLD,
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  servicesText: { fontSize: 12, fontWeight: "700", color: "#fff" },
  hero: { paddingHorizontal: 20, paddingTop: 28 },
  heroText: { fontSize: 38, lineHeight: 39, fontWeight: "800", letterSpacing: -0.95, color: "#fff" },
  heroSub: { marginTop: 12, maxWidth: 272, fontSize: 14, lineHeight: 22, color: "rgba(255,255,255,0.65)" },
  grid: { paddingHorizontal: 20, paddingTop: 24, flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: {
    flexBasis: "30%",
    flexGrow: 1,
    maxWidth: "31.5%",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 8,
    paddingVertical: 16,
  },
  tileIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(232,115,44,0.18)" },
  tileText: { fontSize: 11, lineHeight: 14, fontWeight: "700", textAlign: "center", color: "#fff" },
  cardWrap: { flex: 1, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 32 },
  card: {
    borderRadius: 28,
    backgroundColor: "#E9E7E7",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.7)",
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 28,
    boxShadow: "0px 24px 60px -20px rgba(60,20,0,0.35)",
  },
  bar: { position: "absolute", top: 12, alignSelf: "center", height: 4, width: 56, borderRadius: 2 },
  back: { position: "absolute", top: 20, left: 20, flexDirection: "row", alignItems: "center", gap: 6, zIndex: 2 },
  backText: { fontSize: 12, fontWeight: "600", color: INK_SOFT },
  cardHead: { alignItems: "center", marginBottom: 28 },
  cardTitle: { fontSize: 26, lineHeight: 33, fontWeight: "800", letterSpacing: -0.65, color: INK },
  cardSub: { marginTop: 6, fontSize: 14, lineHeight: 20, color: INK_SOFT, textAlign: "center" },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 0.55, color: INK_SOFT },
  field: { flexDirection: "row", alignItems: "center", height: 56, borderRadius: 16, backgroundColor: "#fff", borderWidth: 1, borderColor: FIELD_BORDER },
  ring: { boxShadow: "0px 0px 0px 4px rgba(232,115,44,0.18)" },
  fieldError: { borderColor: "#ff6467", boxShadow: "0px 0px 0px 4px #ffe2e2" },
  prefix: { paddingLeft: 16, paddingRight: 12, fontSize: 15, fontWeight: "600", color: INK },
  divider: { width: 1, height: 24, backgroundColor: FIELD_BORDER },
  input: { flex: 1, height: "100%", paddingHorizontal: 12, paddingVertical: 0, fontSize: 16, color: INK },
  error: { paddingLeft: 4, fontSize: 12, fontWeight: "500", color: RED },
  hint: { fontSize: 11, lineHeight: 18, textAlign: "center", color: INK_SOFT },
  numberBlock: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 12,
    backgroundColor: "rgba(232,115,44,0.08)",
    borderWidth: 1,
    borderColor: "rgba(232,115,44,0.35)",
  },
  numberLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  shield: { width: 36, height: 36, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  numberLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 0.5, color: INK_SOFT },
  numberText: { fontSize: 14, fontWeight: "700", color: INK },
  change: { fontSize: 12, fontWeight: "700", color: GOLD_DEEP, textDecorationLine: "underline" },
  otpRow: { flexDirection: "row", justifyContent: "center" },
  otpBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: FIELD_BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  otpDigit: { fontSize: 24, fontWeight: "800", color: INK },
  // Covers the boxes so a tap anywhere on them focuses it.
  otpInput: { ...StyleSheet.absoluteFill, opacity: 0, color: "transparent" },
  resend: { fontSize: 12, fontWeight: "600", color: INK_SOFT, textAlign: "center" },
  resendStrong: { fontWeight: "700", color: GOLD_DEEP },
  button: { marginTop: 20, borderRadius: 16, boxShadow: "0px 12px 28px -10px rgba(224,106,38,0.75)" },
  buttonFill: { height: 52, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonText: { fontSize: 15, fontWeight: "600", color: "#fff" },
  terms: { marginTop: 20, fontSize: 12, lineHeight: 19, textAlign: "center", color: INK_SOFT },
  termsLink: { marginTop: 0, fontWeight: "600", color: GOLD_DEEP },
  footer: { paddingTop: 20, fontSize: 15, lineHeight: 19, textAlign: "center", color: "rgba(255,255,255,0.9)", fontFamily: manropeByWeight["500"] },
  copyright: { paddingVertical: 16, fontSize: 10, letterSpacing: 3, textAlign: "center", color: "rgba(255,255,255,0.45)" },
});
