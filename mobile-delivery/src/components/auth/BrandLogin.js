// Native port of Frontend/src/modules/common/components/auth/BrandLogin.jsx:
// LoginBackdrop (dark copper glow + ribbons + mail tiles), LoginBrandHeader (logo, SMS|PRO
// wordmark, tagline), LoginShell (the full frame) and the frosted LoginCard.
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { Mail } from "lucide-react-native";
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";
import { copper } from "../../theme/tokens";
import { Text } from "../kit";

const LOGO = require("../../../assets/logo.png");

// The web's blurred circles become radial gradients.
function Glow({ id, size, color, opacity, style }) {
  return (
    <View style={[{ position: "absolute", width: size, height: size }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="0.45" stopColor={color} stopOpacity={opacity * 0.65} />
            <Stop offset="1" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="50" r="50" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

function MailTile({ style }) {
  return (
    <View style={[styles.tile, style]}>
      <Mail size={24} color={copper.light} />
    </View>
  );
}

export function LoginBackdrop({ tiles = true }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Glow id="glow-top" size={740} color={copper.accent} opacity={0.25} style={{ top: -238, left: "50%", marginLeft: -370 }} />
      <Glow id="glow-bottom" size={580} color="#C2541F" opacity={0.3} style={{ bottom: -220, right: -180 }} />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 400 860" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="login-rib" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={copper.light} stopOpacity="0.55" />
            <Stop offset="1" stopColor="#7A2E10" stopOpacity="0.1" />
          </LinearGradient>
        </Defs>
        <Path d="M-40 120 C 80 60, 60 260, -20 340" stroke="url(#login-rib)" strokeWidth={38} fill="none" />
        <Path d="M440 520 C 320 560, 360 720, 440 760" stroke="url(#login-rib)" strokeWidth={44} fill="none" />
        <Path d="M-20 780 C 120 700, 280 860, 420 720 L420 900 L-20 900 Z" fill="#2a160c" />
        <Path d="M-20 790 C 120 710, 280 870, 420 730" stroke={copper.light} strokeOpacity={0.55} strokeWidth={1.5} fill="none" />
        <Path d="M60 170 Q 200 80 340 170" stroke={copper.accent} strokeOpacity={0.35} strokeDasharray="2 7" fill="none" />
      </Svg>
      {tiles ? (
        <>
          <MailTile style={{ top: "11%", left: "7%", transform: [{ rotate: "-12deg" }] }} />
          <MailTile style={{ top: "9%", right: "7%", transform: [{ rotate: "6deg" }] }} />
        </>
      ) : null}
    </View>
  );
}

/** "SMS" + accented "PRO": accents a trailing "pro" if the name has one. */
export function BrandWordmark({ name = "", size = 30, color = "#fff", accent = copper.accent }) {
  const match = /^(.*?)(pro)$/i.exec(String(name).trim());
  const base = { fontSize: size, fontWeight: "800", letterSpacing: size * 0.12, textTransform: "uppercase" };
  return match ? (
    <Text style={[base, { color }]}>
      {match[1]}
      <Text style={[base, { color: accent }]}>{match[2]}</Text>
    </Text>
  ) : (
    <Text style={[base, { color }]}>{name}</Text>
  );
}

export function BrandLogo({ size = 96, style }) {
  return <Image source={LOGO} style={[{ width: size, height: size, borderRadius: size * 0.17 }, styles.logoShadow, style]} contentFit="cover" />;
}

export function LoginBrandHeader({ companyName, compact = false, tagline = "Business Messaging Platform" }) {
  return (
    <View style={[styles.brand, compact ? { paddingTop: 16, paddingBottom: 20 } : { paddingTop: 40, paddingBottom: 32 }]}>
      <BrandLogo size={compact ? 56 : 96} />
      <View style={{ marginTop: 12 }}>
        <BrandWordmark name={companyName} />
      </View>
      {!compact && tagline ? <Text style={styles.tagline}>{tagline.toUpperCase()}</Text> : null}
    </View>
  );
}

/** Full login frame: copper background, brand header, centred content, footer. */
export function LoginShell({ companyName, children, tagline, footer, compact = false }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: copper.bg }}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top, paddingBottom: insets.bottom }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <LoginBackdrop />
          <LoginBrandHeader companyName={companyName} compact={compact} tagline={tagline} />
          <View style={{ flex: 1, paddingHorizontal: 20 }}>
            <View style={{ width: "100%", maxWidth: 448, alignSelf: "center" }}>{children}</View>
          </View>
          <Text style={styles.footer}>{(footer ?? `© ${new Date().getFullYear()} ${companyName || ""}`).toUpperCase()}</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Frosted white card with the "Welcome back" heading. */
export function LoginCard({ title = "Welcome", accent = "back", subtitle, children, style }) {
  return (
    <View style={[styles.card, style]}>
      <View style={{ alignItems: "center", marginBottom: 28 }}>
        <Text style={styles.cardTitle}>
          {title} {accent ? <Text style={[styles.cardTitle, { color: copper.accent }]}>{accent}</Text> : null}
        </Text>
        {subtitle ? <Text style={styles.cardSub}>{subtitle}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    position: "absolute", width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)",
  },
  logoShadow: { boxShadow: "0px 8px 24px rgba(232,115,44,0.55)" },
  brand: { alignItems: "center", paddingHorizontal: 20, zIndex: 1 },
  tagline: { marginTop: 8, fontSize: 10, fontWeight: "500", letterSpacing: 3.5, color: "rgba(255,255,255,0.6)", textAlign: "center" },
  footer: { textAlign: "center", fontSize: 11, letterSpacing: 3.3, color: "rgba(255,255,255,0.5)", paddingVertical: 24 },
  card: {
    width: "100%", borderRadius: 28, backgroundColor: "rgba(255,255,255,0.94)", borderWidth: 1, borderColor: "rgba(255,255,255,0.7)",
    paddingHorizontal: 24, paddingTop: 32, paddingBottom: 28, boxShadow: "0px 24px 60px -20px rgba(60,20,0,0.35)",
  },
  cardTitle: { fontSize: 28, lineHeight: 34, fontWeight: "800", letterSpacing: -0.5, color: "#0F172A", textAlign: "center" },
  cardSub: { marginTop: 6, fontSize: 14, color: "#64748B", textAlign: "center" },
});
