// Pieces shared by the service-provider screens: photo capture + upload to the home-service media
// endpoint, a tap-to-upload photo slot, address / customer formatting and the provider status gate.
import { useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ImagePlus, X } from "lucide-react-native";
import { Img, SLATE, Text, errorMessage, toast } from "../../components/kit";
import sp from "../../api/serviceProvider";

/** Camera or gallery (the partner chooses); resolves with picked assets, [] when they back out. */
export function choosePhotos({ multiple = false, limit = 1, cameraOnly = false } = {}) {
  const fromCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error("Allow camera access to take a photo.");
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7 });
    return res.canceled ? [] : res.assets;
  };
  const fromLibrary = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) throw new Error("Allow photo access to upload.");
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: multiple, selectionLimit: limit, quality: 0.7 });
    return res.canceled ? [] : res.assets;
  };
  if (cameraOnly) return fromCamera();
  return new Promise((resolve, reject) => {
    Alert.alert("Add photo", "", [
      { text: "Camera", onPress: () => fromCamera().then(resolve, reject) },
      { text: "Gallery", onPress: () => fromLibrary().then(resolve, reject) },
      { text: "Cancel", style: "cancel", onPress: () => resolve([]) },
    ], { cancelable: true, onDismiss: () => resolve([]) });
  });
}

/** Pick and upload; resolves with the hosted URLs. */
export async function chooseAndUpload(opts) {
  const assets = await choosePhotos(opts);
  const urls = [];
  for (const a of assets) urls.push(await sp.uploadImage(a));
  return urls;
}

/** A single document / photo slot: tap to upload, shows the uploaded image. */
export function PhotoField({ label, value, onChange, error, disabled }) {
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    setBusy(true);
    try {
      const [url] = await chooseAndUpload();
      if (url) onChange(url);
    } catch (e) {
      toast.error(errorMessage(e, "Upload failed."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <Pressable onPress={pick} disabled={busy || disabled} style={[styles.photo, error && { borderColor: "#DC2626" }, (busy || disabled) && { opacity: 0.6 }]}>
        {value ? <Img src={value} style={StyleSheet.absoluteFill} contentFit="cover" /> : (
          <View style={{ alignItems: "center", gap: 4 }}>
            <ImagePlus size={24} color={SLATE[500]} />
            <Text style={{ color: SLATE[500], fontSize: 12 }}>{busy ? "Uploading…" : "Tap to upload"}</Text>
          </View>
        )}
      </Pressable>
      {error ? <Text style={{ color: "#DC2626", fontSize: 12, marginTop: 4 }}>{error}</Text> : null}
    </View>
  );
}

/** Several photos (arrival / work-done proof); `value` is a list of URLs. */
export function PhotoList({ value, onChange, max = 5, cameraOnly = false }) {
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try {
      const urls = await chooseAndUpload({ cameraOnly, multiple: !cameraOnly, limit: max - value.length });
      if (urls.length) onChange([...value, ...urls].slice(0, max));
    } catch (e) {
      toast.error(errorMessage(e, "Upload failed."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {value.map((url) => (
        <View key={url} style={styles.thumb}>
          <Img src={url} style={StyleSheet.absoluteFill} />
          <Pressable hitSlop={8} onPress={() => onChange(value.filter((u) => u !== url))} style={styles.remove}>
            <X size={14} color="#fff" />
          </Pressable>
        </View>
      ))}
      {value.length < max ? (
        <Pressable onPress={add} disabled={busy} style={[styles.thumb, styles.addThumb, busy && { opacity: 0.6 }]}>
          <ImagePlus size={20} color={SLATE[500]} />
          <Text style={{ fontSize: 11, color: SLATE[500] }}>{busy ? "Uploading…" : "Add"}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export const idOf = (x) => String(x?._id || x?.id || "");

export function formatAddress(a) {
  if (!a) return "";
  if (typeof a === "string") return a;
  return [a.addressLine2, a.addressLine1, a.landmark, a.city, a.pincode].filter(Boolean).join(", ");
}

export function slotText(b) {
  const date = b?.scheduledDate ? new Date(b.scheduledDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";
  const time = b?.timeSlot?.start ? `${b.timeSlot.start}${b.timeSlot.end ? ` - ${b.timeSlot.end}` : ""}` : b?.scheduledTime || "";
  return [date, time].filter(Boolean).join(" · ");
}

export const serviceName = (b) => b?.serviceId?.title || b?.serviceName || b?.serviceCategory || "Service";

/**
 * Where a signed-in provider belongs (web VerificationPage.fetchStatus): approved → the app;
 * documents or police verification missing → verification; otherwise waiting on admin review.
 */
export function providerGate(v) {
  if (!v) return "verification";
  if (String(v.approvalStatus || "").toLowerCase() === "approved") return null;
  return docsStep(v) ? "verification" : "pending";
}

/** 1 = identity documents missing, 2 = police verification missing, 0 = all submitted. */
export function docsStep(v) {
  const hasAadhar = v?.aadhar?.number && v?.aadhar?.document && v?.aadhar?.backDocument;
  const hasPan = v?.pan?.number && v?.pan?.document;
  if (!v?.profilePhoto || !hasAadhar || !hasPan) return 1;
  const pv = v?.policeVerification || {};
  if ((pv.method || "self") === "self" && !pv.documentUrl) return 2;
  return 0;
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 },
  photo: { height: 120, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: SLATE[300], backgroundColor: SLATE[50], alignItems: "center", justifyContent: "center", overflow: "hidden" },
  thumb: { width: 72, height: 72, borderRadius: 10, overflow: "hidden", backgroundColor: SLATE[100] },
  addThumb: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderStyle: "dashed", borderColor: SLATE[300], gap: 2 },
  remove: { position: "absolute", top: 4, right: 4, backgroundColor: "rgba(15,23,42,0.7)", borderRadius: 999, padding: 3 },
});
