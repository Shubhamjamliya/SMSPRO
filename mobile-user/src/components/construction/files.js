// Web construction/shared/FilePicker.jsx: photos and documents go straight to storage, the URL comes back.
import * as ImagePicker from "expo-image-picker";
import { FileText, ImagePlus, Upload, X } from "lucide-react-native";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import constructionApi from "../../api/construction";
import { AppImage, Text, toast } from "../ui";
import { openUrl } from "./follow";
import { G, Label } from "./ui";

const MAX_BYTES = 5 * 1024 * 1024;
const isPdf = (url) => String(url || "").toLowerCase().includes(".pdf");
const tooBig = (file) => Number(file.fileSize || file.size || 0) > MAX_BYTES;

/** Up to `max` photos. Keeps what was uploaded when one of them fails. */
export function PhotoPicker({ values = [], onChange, folder = "construction", max = 12, label = "Add photos" }) {
  const [uploading, setUploading] = useState(0);
  const busyRef = useRef(false);
  const full = values.length >= max;

  const pick = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const room = max - values.length;
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: room, quality: 0.8 });
      if (result.canceled) return;
      const batch = (result.assets || []).slice(0, room);
      if (batch.some(tooBig)) {
        toast.error("One of the photos is over 5MB. Pick a smaller image.");
        return;
      }
      setUploading(batch.length);
      const done = [];
      for (const asset of batch) {
        try {
          done.push(await constructionApi.uploadImage(asset, folder));
        } catch (error) {
          toast.error(error?.message || "Could not upload a photo");
        }
        setUploading((n) => Math.max(0, n - 1));
      }
      if (done.length) onChange([...values, ...done]);
    } catch {
      toast.error("Could not open your photos");
    } finally {
      setUploading(0);
      busyRef.current = false;
    }
  };

  return (
    <View>
      <Label style={{ marginBottom: 6 }}>{label}</Label>
      {values.length ? (
        <View style={styles.grid}>
          {values.map((url, i) => (
            <View key={`${url}-${i}`} style={styles.cell}>
              <AppImage placeholderType="none" src={url} width={200} contentFit="cover" style={styles.thumb} />
              <Pressable accessibilityRole="button" accessibilityLabel="Remove photo" hitSlop={8} onPress={() => onChange(values.filter((_, k) => k !== i))} style={styles.remove}>
                <X size={12} color="#fff" />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      <DashedButton icon={ImagePlus} busy={uploading > 0} disabled={full} onPress={pick} radius={14} pad={14} title={uploading > 0 ? `Uploading ${uploading}…` : full ? `Limit of ${max} reached` : "Choose photos"} />
    </View>
  );
}

/** One document: a PDF or a photo of it. */
export function DocumentPicker({ value, onChange, folder = "construction/documents", label }) {
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { getDocumentAsync } = await import("expo-document-picker");
      const result = await getDocumentAsync({ type: ["application/pdf", "image/*"], copyToCacheDirectory: true });
      const file = result.canceled ? null : result.assets?.[0];
      if (!file) return;
      if (tooBig(file)) {
        toast.error("That file is over 5MB. Pick a smaller one.");
        return;
      }
      onChange(await constructionApi.uploadImage(file, folder));
      toast.success("Uploaded");
    } catch (error) {
      toast.error(error?.message || "Could not upload that file");
    } finally {
      setBusy(false);
    }
  };
  return (
    <View>
      {label ? <Label style={{ marginBottom: 6 }}>{label}</Label> : null}
      {value ? (
        <View style={styles.file}>
          {isPdf(value) ? (
            <View style={[styles.fileIcon, { backgroundColor: G[100] }]}>
              <FileText size={18} color={G[500]} />
            </View>
          ) : (
            <AppImage placeholderType="none" src={value} width={120} contentFit="cover" style={styles.fileIcon} />
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 13, lineHeight: 19.5, fontWeight: "500", color: "#007a55" }}>Uploaded</Text>
            <Text accessibilityRole="link" onPress={() => openUrl(value)} style={{ fontSize: 11, lineHeight: 16.5, color: G[500] }}>View file</Text>
          </View>
          <Pressable accessibilityRole="button" disabled={busy} onPress={pick} style={styles.replace}>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: G[700] }}>{busy ? "Uploading…" : "Replace"}</Text>
          </Pressable>
        </View>
      ) : (
        <DashedButton icon={Upload} busy={busy} onPress={pick} title={busy ? "Uploading…" : "Choose file or photo"} />
      )}
    </View>
  );
}

function DashedButton({ icon: Icon, title, busy, disabled, onPress, radius = 10, pad = 12 }) {
  return (
    <Pressable accessibilityRole="button" disabled={busy || disabled} onPress={onPress} style={[styles.dashed, { borderRadius: radius, paddingVertical: pad }, (busy || disabled) && { opacity: 0.5 }]}>
      {busy ? <ActivityIndicator size="small" color={G[600]} /> : <Icon size={16} color={G[600]} />}
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: G[600] }}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4, marginBottom: 6 },
  cell: { width: "25%", paddingHorizontal: 4, paddingBottom: 8 },
  thumb: { width: "100%", height: 64, borderRadius: 10, borderWidth: 1, borderColor: G[200] },
  remove: { position: "absolute", right: -2, top: -6, borderRadius: 999, backgroundColor: G[900], padding: 4 },
  dashed: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderStyle: "dashed", borderColor: G[300] },
  file: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 10, borderWidth: 1, borderColor: G[200], padding: 10 },
  fileIcon: { width: 40, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  replace: { borderRadius: 10, borderWidth: 1, borderColor: G[300], paddingHorizontal: 12, paddingVertical: 6 },
});
