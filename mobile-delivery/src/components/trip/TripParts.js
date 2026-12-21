// Shared pieces of the trip action sheets: the bottom sheet frame with the minimize chevron, OTP
// boxes (one hidden input behind the boxes, so paste and SMS autofill work), call / navigate
// buttons and the photo capture row.
import { Camera, CheckCircle2, ChevronDown, Image as ImageIcon, Navigation, Phone } from "lucide-react-native";
import { useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SLATE, Text, errorMessage, toast } from "../kit";
import { pickImage, uploadImage } from "../../lib/media";

export function TripSheet({ onMinimize, children, compact, maxHeightRatio = 0.82, style }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.sheet, compact && { borderTopLeftRadius: 20, borderTopRightRadius: 20 }, style]}>
      <Pressable onPress={onMinimize} hitSlop={8} style={{ alignSelf: "center", padding: 4 }} accessibilityLabel="Minimize">
        <ChevronDown size={22} color={SLATE[400]} strokeWidth={3} />
      </Pressable>
      <ScrollView style={{ maxHeight: height * maxHeightRatio }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 + insets.bottom / 2 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}

export function OtpBoxes({ value, onChange, length = 4, color = "#EF4444", border = "#FECACA" }) {
  const ref = useRef(null);
  const [focused, setFocused] = useState(false);
  return (
    <Pressable onPress={() => ref.current?.focus()} style={{ flexDirection: "row", justifyContent: "center", gap: length > 4 ? 8 : 10 }}>
      {Array.from({ length }, (_, i) => (
        <View key={i} style={[styles.otpBox, { borderColor: focused && i === Math.min(value.length, length - 1) ? color : border, width: length > 4 ? 42 : 46 }]}>
          <Text style={{ fontSize: 20, fontWeight: "900" }}>{value[i] || ""}</Text>
        </View>
      ))}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, "").slice(0, length))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        maxLength={length}
        caretHidden
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        accessibilityLabel="OTP"
        style={[StyleSheet.absoluteFill, { opacity: 0, color: "transparent" }]}
      />
    </Pressable>
  );
}

export function CallButton({ phone, tone = "green" }) {
  if (!phone) return null;
  const t = tone === "red" ? { bg: "#FEF2F2", fg: "#DC2626", border: "#FEE2E2" } : { bg: "#F0FDF4", fg: "#16A34A", border: "#DCFCE7" };
  return (
    <Pressable onPress={() => Linking.openURL(`tel:${String(phone).replace(/[^\d+]/g, "")}`)} style={[styles.round, { backgroundColor: t.bg, borderColor: t.border, borderWidth: 1 }]} accessibilityLabel="Call">
      <Phone size={16} color={t.fg} />
    </Pressable>
  );
}

/** Opens Google Maps directions to coordinates, or a search for the address. */
export function navigateTo(location, address) {
  const lat = Number(location?.lat ?? location?.latitude);
  const lng = Number(location?.lng ?? location?.longitude);
  const url = Number.isFinite(lat) && Number.isFinite(lng)
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || "")}`;
  Linking.openURL(url).catch(() => toast.error("Could not open maps"));
}

export function NavigateButton({ location, address, color = "#111827" }) {
  return (
    <Pressable onPress={() => navigateTo(location, address)} style={[styles.round, { backgroundColor: color }]} accessibilityLabel="Navigate">
      <Navigation size={16} color="#fff" />
    </Pressable>
  );
}

/** Camera / gallery capture that uploads right away; onUploaded(url). */
export function PhotoCapture({ folder, uploaded, onUploaded, label = "Photo", tone = "dark" }) {
  const [busy, setBusy] = useState(false);
  const capture = async (source) => {
    try {
      const file = await pickImage(source, { key: "photo" });
      if (!file) return;
      setBusy(true);
      onUploaded(await uploadImage(file, folder));
    } catch (err) {
      toast.error(errorMessage(err, `Failed to upload ${label.toLowerCase()}`));
    } finally {
      setBusy(false);
    }
  };
  if (busy) {
    return (
      <View style={[styles.capture, { backgroundColor: SLATE[50] }]}>
        <ActivityIndicator size="small" color={SLATE[400]} />
        <Text style={styles.captureText}>UPLOADING...</Text>
      </View>
    );
  }
  if (uploaded) {
    return (
      <View style={[styles.capture, { backgroundColor: "#DCFCE7" }]}>
        <CheckCircle2 size={16} color="#15803D" />
        <Text style={[styles.captureText, { color: "#15803D" }]}>{`${label.toUpperCase()} UPLOADED`}</Text>
      </View>
    );
  }
  const red = tone === "red";
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <Pressable onPress={() => capture("camera")} style={[styles.capture, { flex: 1, backgroundColor: red ? "#DC2626" : SLATE[900] }]}>
        <Camera size={18} color="#fff" />
        <Text style={[styles.captureText, { color: "#fff" }]}>CAMERA</Text>
      </Pressable>
      <Pressable onPress={() => capture("gallery")} style={[styles.capture, { flex: 1, backgroundColor: red ? "#fff" : "#FEF2F2", borderWidth: 1, borderColor: "#FECACA" }]}>
        <ImageIcon size={18} color="#DC2626" />
        <Text style={[styles.captureText, { color: "#DC2626" }]}>GALLERY</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: "#fff", borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 6, boxShadow: "0px -15px 40px rgba(0,0,0,0.2)" },
  otpBox: { height: 50, borderRadius: 12, borderWidth: 2, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  capture: { minHeight: 48, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 12 },
  captureText: { fontSize: 11, fontWeight: "700", letterSpacing: 1.2, color: SLATE[400] },
});
