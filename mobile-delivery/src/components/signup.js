// Signup building blocks: DeliveryStepper, the white section card, a DD/MM/YYYY date field
// (web <input type="date">), the camera/gallery DocumentUpload card and the shared-document row.
import { Image } from "expo-image";
import { AlertTriangle, Camera, Check, Image as ImageIcon, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActionSheetIOS, Alert, Platform, Pressable, StyleSheet, View } from "react-native";
import { docPreviewUrl } from "../lib/signupDraft";
import { isLocalFile, pickImage } from "../lib/media";
import { colors } from "../theme/tokens";
import { Field, SLATE, Text, errorMessage, toast } from "./kit";

export function Stepper({ step, steps }) {
  return (
    <View style={styles.stepper}>
      {steps.map((label, idx) => {
        const n = idx + 1;
        const active = step >= n;
        return (
          <View key={label} style={{ flex: 1, flexDirection: "row", alignItems: "center" }}>
            <View style={{ flex: 1, alignItems: "center" }}>
              <View style={[styles.stepDot, { backgroundColor: active ? colors.primary : SLATE[200] }]}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#fff" : SLATE[500] }}>{step > n ? "✓" : n}</Text>
              </View>
              <Text style={{ fontSize: 10, marginTop: 4, color: active ? colors.primary : SLATE[400], fontWeight: active ? "600" : "400" }} numberOfLines={1}>
                {label}
              </Text>
            </View>
            {idx < steps.length - 1 ? <View style={[styles.stepLine, { backgroundColor: step > n ? colors.primary : SLATE[200] }]} /> : null}
          </View>
        );
      })}
    </View>
  );
}

export function Section({ title, subtitle, children, style }) {
  return (
    <View style={[styles.section, style]}>
      {title ? <Text style={{ fontSize: 16, fontWeight: "700" }}>{title}</Text> : null}
      {subtitle ? <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>{subtitle}</Text> : null}
      <View style={{ marginTop: title || subtitle ? 14 : 0 }}>{children}</View>
    </View>
  );
}

export function Notice({ tone = "amber", title, children, style }) {
  const t = tone === "orange" ? { bg: "#FFF7ED", border: "#FED7AA", fg: "#7C2D12" } : { bg: "#FFFBEB", border: "#FDE68A", fg: "#78350F" };
  return (
    <View style={[{ backgroundColor: t.bg, borderColor: t.border, borderWidth: 1, borderRadius: 12, padding: 12, flexDirection: "row", gap: 8, marginBottom: 16 }, style]}>
      <AlertTriangle size={16} color={t.fg} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        {title ? <Text style={{ fontWeight: "600", color: t.fg }}>{title}</Text> : null}
        {typeof children === "string" ? <Text style={{ color: t.fg, marginTop: title ? 2 : 0, lineHeight: 20 }}>{children}</Text> : children}
      </View>
    </View>
  );
}

// "YYYY-MM-DD" <-> "DD/MM/YYYY"
const isoToDisplay = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const maskDate = (text) => {
  const d = text.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
};
const displayToIso = (text) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return "";
  const [, dd, mm, yyyy] = m;
  const date = new Date(`${yyyy}-${mm}-${dd}T00:00:00`);
  if (Number.isNaN(date.getTime()) || date.getDate() !== Number(dd) || date.getMonth() + 1 !== Number(mm)) return "";
  return `${yyyy}-${mm}-${dd}`;
};

/** Date as DD/MM/YYYY; calls onChange with YYYY-MM-DD once the date is complete and valid. */
export function DateField({ value, onChange, ...props }) {
  const [text, setText] = useState(() => isoToDisplay(value));
  useEffect(() => {
    if (value && displayToIso(text) !== value) setText(isoToDisplay(value));
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Field
      {...props}
      value={text}
      onChangeText={(t) => {
        const masked = maskDate(t);
        setText(masked);
        onChange(displayToIso(masked));
      }}
      keyboardType="number-pad"
      placeholder="DD/MM/YYYY"
      maxLength={10}
    />
  );
}

/** Camera or gallery, as a native sheet. Resolves with the picked file or null. */
export function choosePhoto({ title = "Upload photo", key, aspect } = {}) {
  return new Promise((resolve) => {
    const run = async (source) => {
      try {
        resolve(await pickImage(source, { key, aspect }));
      } catch (err) {
        toast.error(errorMessage(err, "Could not open the camera."));
        resolve(null);
      }
    };
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { title, options: ["Take photo", "Choose from gallery", "Cancel"], cancelButtonIndex: 2 },
        (i) => (i === 0 ? run("camera") : i === 1 ? run("gallery") : resolve(null)),
      );
    } else {
      Alert.alert(title, undefined, [
        { text: "Cancel", style: "cancel", onPress: () => resolve(null) },
        { text: "Gallery", onPress: () => run("gallery") },
        { text: "Camera", onPress: () => run("camera") },
      ], { cancelable: true, onDismiss: () => resolve(null) });
    }
  });
}

/** Web SignupStep2 DocumentUpload: preview with remove, or Take photo / Gallery buttons. */
export function DocumentUpload({ docType, label, file, uploaded, onPick, onRemove, highlighted, required = true, alsoUsedBy = [], error }) {
  const preview = docPreviewUrl(file, uploaded);
  const onServer = Boolean(preview) && !isLocalFile(file);
  const pick = async (source) => {
    try {
      const picked = await pickImage(source, { key: docType });
      if (picked) onPick(docType, picked);
    } catch (err) {
      toast.error(errorMessage(err, "Could not open the camera."));
    }
  };
  return (
    <View style={[styles.doc, error ? { borderColor: "#EF4444" } : highlighted ? { borderColor: "#FBBF24", borderWidth: 2 } : null]}>
      <View style={styles.docHead}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 14, fontWeight: "500", color: SLATE[800] }} numberOfLines={1}>
            {label}
            {required ? <Text style={{ color: colors.danger }}> *</Text> : <Text style={{ fontSize: 10, color: SLATE[400], fontWeight: "600" }}>  OPTIONAL</Text>}
          </Text>
          {alsoUsedBy.length ? (
            <Text style={{ fontSize: 11, color: SLATE[500], marginTop: 2 }} numberOfLines={1}>
              Also used for {alsoUsedBy.map((i) => `${i.moduleLabel}${i.vehicleName ? ` · ${i.vehicleName}` : ""}`).join(", ")}
            </Text>
          ) : null}
          {highlighted ? <Text style={{ fontSize: 11, fontWeight: "600", color: "#B45309" }}>Needs review</Text> : null}
        </View>
        {preview ? (
          <View style={styles.badge}>
            <Check size={12} color="#C2410C" />
            <Text style={{ fontSize: 11, fontWeight: "500", color: "#C2410C" }}>{onServer ? "On file" : "Uploaded"}</Text>
          </View>
        ) : null}
      </View>
      {preview ? (
        <View>
          <Image source={{ uri: preview }} style={{ width: "100%", height: 170 }} contentFit="cover" />
          {onServer ? (
            <Text style={styles.onFile}>Previously uploaded — replace only if this needs correction</Text>
          ) : null}
          <Pressable onPress={() => onRemove(docType)} style={styles.remove} accessibilityLabel={`Remove ${label}`}>
            <X size={16} color="#fff" />
          </Pressable>
        </View>
      ) : (
        <View style={styles.docEmpty}>
          <View style={{ flexDirection: "row", gap: 8, width: "100%", maxWidth: 320 }}>
            <Pressable onPress={() => pick("camera")} style={[styles.docBtn, { backgroundColor: colors.primary }]}>
              <Camera size={16} color="#fff" />
              <Text style={{ color: "#fff", fontWeight: "500" }}>Take photo</Text>
            </Pressable>
            <Pressable onPress={() => pick("gallery")} style={[styles.docBtn, { borderWidth: 1, borderColor: SLATE[300], backgroundColor: "#fff" }]}>
              <ImageIcon size={16} color={SLATE[800]} />
              <Text style={{ color: SLATE[800], fontWeight: "500" }}>Gallery</Text>
            </Pressable>
          </View>
          <Text style={{ fontSize: 11, color: SLATE[400], marginTop: 12 }}>JPG, PNG, WEBP · max 5MB</Text>
        </View>
      )}
      {error ? <Text style={styles.docError}>{error}</Text> : null}
    </View>
  );
}

export function SharedDocumentRow({ label, required = true, sharedFrom, hasUpload, highlighted }) {
  const from = sharedFrom ? `${sharedFrom.moduleLabel}${sharedFrom.vehicleName ? ` · ${sharedFrom.vehicleName}` : ""}` : "another service";
  return (
    <View style={[styles.shared, highlighted && { borderColor: "#FBBF24", backgroundColor: "#FFFBEB" }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 14, fontWeight: "500", color: SLATE[800] }}>
          {label}
          {required ? <Text style={{ color: colors.danger }}> *</Text> : <Text style={{ fontSize: 10, color: SLATE[400] }}>  OPTIONAL</Text>}
        </Text>
        <Text style={{ fontSize: 11, color: SLATE[500], marginTop: 2 }}>Uses the same file uploaded for {from}</Text>
      </View>
      <View style={[styles.sharedPill, { backgroundColor: hasUpload ? "#ECFDF5" : SLATE[200] }]}>
        <Text style={{ fontSize: 10, fontWeight: "700", color: hasUpload ? "#047857" : SLATE[600] }}>{hasUpload ? "✓ Shared" : "Awaiting upload"}</Text>
      </View>
    </View>
  );
}

/** Square checkbox row used for the agreements. */
export function CheckRow({ checked, onToggle, children, error }) {
  return (
    <Pressable onPress={onToggle} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 6 }}>
      <View style={[styles.box, checked && { backgroundColor: colors.primary, borderColor: colors.primary }, error && !checked && { borderColor: "#EF4444" }]}>
        {checked ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: "row", alignItems: "flex-start", marginBottom: 20 },
  stepDot: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  stepLine: { height: 2, width: 24, marginBottom: 16 },
  section: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: SLATE[100], padding: 16, marginBottom: 16, boxShadow: "0px 1px 2px rgba(15,23,42,0.05)" },
  doc: { borderWidth: 1, borderColor: SLATE[200], borderRadius: 12, overflow: "hidden", backgroundColor: "#fff", marginBottom: 10 },
  docHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: SLATE[100] },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#FFF7ED", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  onFile: { position: "absolute", bottom: 8, left: 8, right: 48, backgroundColor: "rgba(0,0,0,0.55)", color: "#fff", fontSize: 11, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, overflow: "hidden" },
  remove: { position: "absolute", top: 8, right: 8, padding: 6, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.6)" },
  docEmpty: { padding: 16, alignItems: "center", justifyContent: "center", minHeight: 130, backgroundColor: SLATE[50] },
  docBtn: { flex: 1, minHeight: 44, borderRadius: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  docError: { paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, color: "#EF4444", backgroundColor: "#FEF2F2", borderTopWidth: 1, borderTopColor: "#FEE2E2" },
  shared: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 12, borderWidth: 1, borderColor: SLATE[200], backgroundColor: SLATE[50], paddingHorizontal: 12, paddingVertical: 10, marginBottom: 10 },
  sharedPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  box: { width: 20, height: 20, borderRadius: 5, borderWidth: 2, borderColor: SLATE[300], alignItems: "center", justifyContent: "center", marginTop: 1 },
});
