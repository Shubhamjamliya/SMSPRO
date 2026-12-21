// Port of Frontend/src/modules/DeliveryV2/pages/profile/ProfileDocsV2.jsx: registered vehicle card
// and Aadhaar / PAN / DL with view + camera / gallery re-upload.
import { Image } from "expo-image";
import { Camera, Eye, FileText, Image as ImageIcon, X } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from "react-native";
import { getProfile, updateProfileMultipart } from "../../api/delivery";
import { Page, SLATE, Text, errorMessage, toast, useLoad } from "../../components/kit";
import assetUrl from "../../lib/assetUrl";
import { appendFile, pickImage } from "../../lib/media";
import { colors } from "../../theme/tokens";

const docStatus = (doc) => (!doc?.document ? "Not Uploaded" : doc.verified ? "Verified" : "Pending Verification");

export default function ProfileDocsScreen() {
  const [busy, setBusy] = useState("");
  const [viewer, setViewer] = useState(null);
  const { data: profile, loading, refreshing, refresh, reload } = useLoad(getProfile, []);

  const upload = async (field, source) => {
    try {
      const file = await pickImage(source, { key: field });
      if (!file) return;
      setBusy(field);
      const form = new FormData();
      appendFile(form, field, file);
      await updateProfileMultipart(form);
      toast.success("Document updated successfully");
      reload();
    } catch (err) {
      toast.error(errorMessage(err, "Upload failed"));
    } finally {
      setBusy("");
    }
  };

  const docs = [
    { label: "Aadhar Card", field: "aadharPhoto", data: profile?.documents?.aadhar },
    { label: "PAN Card", field: "panPhoto", data: profile?.documents?.pan },
    { label: "Driving License", field: "drivingLicensePhoto", data: profile?.documents?.drivingLicense },
  ];

  return (
    <Page title="Registration Docs" backTo="/profile" refreshing={refreshing} onRefresh={refresh}>
      {loading && !profile ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 60 }} />
      ) : (
        <>
          <View style={styles.vehicle}>
            <View style={styles.vehicleBlob} />
            <Text style={styles.vehicleCaption}>VEHICLE REGISTERED</Text>
            <Text style={{ color: "#fff", fontSize: 24, fontWeight: "900", marginTop: 4 }}>{profile?.vehicle?.number || "NO # REGISTERED"}</Text>
            <Text style={[styles.vehicleCaption, { marginTop: 4 }]}>{String(profile?.vehicle?.type || "Standard Bike").toUpperCase()}</Text>
          </View>

          {docs.map((doc) => {
            const url = assetUrl(doc.data?.document);
            return (
              <View key={doc.field} style={styles.doc}>
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.docLabel}>{doc.label.toUpperCase()}</Text>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: SLATE[800] }}>{docStatus(doc.data)}</Text>
                  </View>
                  {url ? (
                    <Pressable onPress={() => setViewer({ title: doc.label, url })} style={[styles.iconBtn, { backgroundColor: SLATE[50] }]} accessibilityLabel={`View ${doc.label}`}>
                      <Eye size={20} color={SLATE[600]} />
                    </Pressable>
                  ) : null}
                  <Pressable onPress={() => upload(doc.field, "camera")} disabled={Boolean(busy)} style={[styles.iconBtn, { backgroundColor: SLATE[900] }]} accessibilityLabel="Take photo">
                    {busy === doc.field ? <ActivityIndicator size="small" color="#fff" /> : <Camera size={20} color="#fff" />}
                  </Pressable>
                  <Pressable onPress={() => upload(doc.field, "gallery")} disabled={Boolean(busy)} style={[styles.iconBtn, { backgroundColor: "#FFF7ED" }]} accessibilityLabel="Choose from gallery">
                    <ImageIcon size={20} color={colors.primary} />
                  </Pressable>
                </View>
                {url ? <Image source={{ uri: url }} style={styles.thumb} contentFit="cover" /> : null}
              </View>
            );
          })}

          <View style={{ alignItems: "center", opacity: 0.3, marginTop: 32 }}>
            <FileText size={56} color={SLATE[900]} />
            <Text style={{ fontSize: 10, fontWeight: "900", letterSpacing: 4, marginTop: 12 }}>OFFICIAL FLEET IDENTITY</Text>
          </View>
        </>
      )}

      <Modal visible={Boolean(viewer)} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <Pressable style={styles.viewerBackdrop} onPress={() => setViewer(null)}>
          <Pressable style={styles.viewer} onPress={() => {}}>
            <View style={styles.viewerHead}>
              <Text style={{ flex: 1, fontSize: 16, fontWeight: "900", letterSpacing: 1 }}>{viewer?.title?.toUpperCase()}</Text>
              <Pressable onPress={() => setViewer(null)} style={{ padding: 8, borderRadius: 999, backgroundColor: SLATE[50] }}>
                <X size={22} color={SLATE[400]} />
              </Pressable>
            </View>
            {viewer ? <Image source={{ uri: viewer.url }} style={{ width: "100%", height: 420 }} contentFit="contain" /> : null}
          </Pressable>
        </Pressable>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  vehicle: { backgroundColor: colors.primary, borderRadius: 16, padding: 24, overflow: "hidden", marginBottom: 20, boxShadow: "0px 12px 24px -10px rgba(249,115,22,0.45)" },
  vehicleBlob: { position: "absolute", top: -80, right: -80, width: 160, height: 160, borderRadius: 80, backgroundColor: "rgba(255,255,255,0.1)" },
  vehicleCaption: { color: "rgba(255,255,255,0.8)", fontSize: 10, fontWeight: "900", letterSpacing: 2 },
  doc: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: SLATE[100], padding: 16, marginBottom: 14, gap: 12 },
  docLabel: { fontSize: 9, fontWeight: "900", color: SLATE[400], letterSpacing: 1.5, marginBottom: 4 },
  iconBtn: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  thumb: { width: 96, height: 64, borderRadius: 12, borderWidth: 1, borderColor: SLATE[100], opacity: 0.6 },
  viewerBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.9)", alignItems: "center", justifyContent: "center", padding: 24 },
  viewer: { width: "100%", maxWidth: 512, backgroundColor: "#fff", borderRadius: 24, overflow: "hidden" },
  viewerHead: { flexDirection: "row", alignItems: "center", padding: 20, borderBottomWidth: 1, borderBottomColor: SLATE[100] },
});
