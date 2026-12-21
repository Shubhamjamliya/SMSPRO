// Port of Frontend/src/modules/DeliveryV2/pages/profile/ProfileDetailsV2.jsx: photo (camera /
// gallery / remove), service status, personal + contact, vehicle (edit sheet), bank & UPI (edit
// sheet with QR), documents and account info with the wallet balance.
import { Image } from "expo-image";
import { router } from "expo-router";
import { Banknote, Camera, ChevronDown, ChevronUp, FileText, Image as ImageIcon, Shield, Smartphone, Star, Trash2, Truck, User, X } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getProfile, getWallet, updateBankDetailsMultipart, updateProfileDetails, updateProfileMultipart } from "../../api/delivery";
import { ConfirmDialog, Field, InfoRow, PageHeader, PrimaryButton, SLATE, Sheet, Text, errorMessage, formatDate, rupees, toast, useLoad } from "../../components/kit";
import { choosePhoto } from "../../components/signup";
import ServiceChips from "../../components/ServiceChips";
import { useAuth } from "../../context/AuthContext";
import assetUrl from "../../lib/assetUrl";
import { flattenDriverEnrollments, getAuthorizedServicesFromUser, getModuleDisplayName } from "../../lib/driverModules";
import { appendFile, isLocalFile, pickImage } from "../../lib/media";
import { colors } from "../../theme/tokens";

function Section({ title, icon: Icon, action, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={styles.section}>
      <Pressable onPress={() => setOpen((v) => !v)} style={styles.sectionHead}>
        {Icon ? <Icon size={16} color={colors.primary} /> : null}
        <Text style={{ flex: 1, fontSize: 13, fontWeight: "700" }}>{title}</Text>
        {action || null}
        {open ? <ChevronUp size={16} color={SLATE[400]} /> : <ChevronDown size={16} color={SLATE[400]} />}
      </Pressable>
      {open ? <View style={{ paddingHorizontal: 12, paddingBottom: 4 }}>{children}</View> : null}
    </View>
  );
}

const EditLink = ({ onPress }) => (
  <Pressable onPress={onPress} hitSlop={8}>
    <Text style={{ fontSize: 10, fontWeight: "700", color: colors.primary, letterSpacing: 0.5 }}>EDIT</Text>
  </Pressable>
);

const docNumber = (doc) => String(doc?.number || doc?.idNumber || doc?.documentNumber || "").trim();

const bankFromProfile = (p) => ({
  accountHolderName: p?.documents?.bankDetails?.accountHolderName || "",
  accountNumber: p?.documents?.bankDetails?.accountNumber || "",
  ifscCode: p?.documents?.bankDetails?.ifscCode || "",
  bankName: p?.documents?.bankDetails?.bankName || "",
  panNumber: p?.documents?.pan?.number || "",
  upiId: p?.documents?.bankDetails?.upiId || "",
  upiQrCode: p?.documents?.bankDetails?.upiQrCode || null,
});

export default function ProfileDetailsScreen() {
  const { setUser } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [vehicleOpen, setVehicleOpen] = useState(false);
  const [vehicle, setVehicle] = useState({ number: "", brand: "", type: "" });
  const [bankOpen, setBankOpen] = useState(false);
  const [bank, setBank] = useState(bankFromProfile(null));
  const [upiQrFile, setUpiQrFile] = useState(null);
  const [savingBank, setSavingBank] = useState(false);
  const [savingVehicle, setSavingVehicle] = useState(false);

  const { data, loading, refreshing, refresh, reload } = useLoad(async () => {
    const [profile, wallet] = await Promise.all([getProfile(), getWallet().catch(() => null)]);
    if (profile) setUser(profile);
    const w = wallet?.wallet || wallet || {};
    return { profile, walletBalance: Number(w.totalBalance || w.balance || w.pocketBalance || 0) || 0 };
  }, []);

  const profile = data?.profile || null;
  const enrollments = flattenDriverEnrollments(profile);
  const authorized = getAuthorizedServicesFromUser(profile);
  const isApproved = ["approved", "active"].includes(String(profile?.status || "").toLowerCase()) || authorized.length > 0;
  const photo = assetUrl(profile?.profileImage?.url || profile?.documents?.photo);

  const ratingValue = [profile?.metrics?.rating, profile?.ratings?.average, profile?.averageRating, profile?.rating].map(Number).find((n) => Number.isFinite(n) && n > 0) || null;
  const ratingCount = Number(profile?.metrics?.ratingCount || profile?.ratings?.count || profile?.totalRatings || profile?.reviewCount || 0);
  const riderLevel = !ratingValue || ratingCount <= 0
    ? "New Rider"
    : ratingValue >= 4.8 && ratingCount >= 100 ? "Champion"
      : ratingValue >= 4.6 && ratingCount >= 50 ? "Elite"
        : ratingValue >= 4.3 && ratingCount >= 20 ? "Pro"
          : ratingValue >= 4.0 && ratingCount >= 10 ? "Rising" : "Starter";

  const uploadPhoto = async () => {
    const file = await choosePhoto({ title: "Profile photo", key: "profilePhoto", aspect: [1, 1] });
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      appendFile(form, "profilePhoto", file);
      await updateProfileMultipart(form);
      toast.success("Profile photo updated");
      reload();
    } catch (err) {
      toast.error(errorMessage(err, "Update failed"));
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = async () => {
    setRemoving(true);
    try {
      await updateProfileDetails({ profilePhoto: "" });
      toast.success("Profile photo removed");
      setConfirmRemove(false);
      reload();
    } catch (err) {
      toast.error(errorMessage(err, "Delete failed"));
    } finally {
      setRemoving(false);
    }
  };

  const saveVehicle = async () => {
    const num = vehicle.number.trim().replace(/\s+/g, "").toUpperCase();
    const brand = vehicle.brand.trim();
    const isBicycle = vehicle.type === "bicycle";
    if (!isBicycle && !num) return toast.error("Vehicle number is required");
    if (!brand) return toast.error("Vehicle brand is required");
    if (!isBicycle && !/^[A-Z]{2}[0-9]{1,2}[A-Z]{0,2}[0-9]{4}$/i.test(num)) return toast.error("Please enter a valid vehicle number (e.g. MH12AB1234)");
    setSavingVehicle(true);
    try {
      await updateProfileDetails({ vehicle: { number: num, brand, type: vehicle.type } });
      toast.success("Vehicle details updated");
      setVehicleOpen(false);
      reload();
    } catch (err) {
      toast.error(errorMessage(err, "Update failed"));
    } finally {
      setSavingVehicle(false);
    }
    return undefined;
  };

  const saveBank = async () => {
    const { accountNumber, ifscCode, panNumber, upiId } = bank;
    if (accountNumber && !/^\d{9,18}$/.test(accountNumber.trim())) return toast.error("Invalid Account Number (9-18 digits)");
    if (ifscCode && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode.trim().toUpperCase())) return toast.error("Invalid IFSC Code (e.g. SBIN0001234)");
    if (panNumber && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panNumber.trim().toUpperCase())) return toast.error("Invalid PAN Card format (e.g. ABCDE1234F)");
    if (upiId && !/^[\w.-]+@[\w.-]+$/.test(upiId.trim())) return toast.error("Invalid UPI ID (e.g. user@bank)");
    setSavingBank(true);
    try {
      const form = new FormData();
      form.append("documents[bankDetails][accountHolderName]", (bank.accountHolderName || "").trim());
      form.append("documents[bankDetails][accountNumber]", (bank.accountNumber || "").trim());
      form.append("documents[bankDetails][ifscCode]", (bank.ifscCode || "").trim().toUpperCase());
      form.append("documents[bankDetails][bankName]", (bank.bankName || "").trim());
      form.append("documents[bankDetails][upiId]", (bank.upiId || "").trim());
      form.append("documents[pan][number]", (bank.panNumber || "").trim().toUpperCase());
      if (isLocalFile(upiQrFile)) appendFile(form, "upiQrCode", upiQrFile);
      else if (bank.upiQrCode === null) form.append("removeUpiQrCode", "true");
      await updateBankDetailsMultipart(form);
      toast.success("Bank details updated");
      setBankOpen(false);
      setUpiQrFile(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err, "Update failed"));
    } finally {
      setSavingBank(false);
    }
    return undefined;
  };

  const pickUpiQr = async (source) => {
    try {
      const file = await pickImage(source, { key: "upiQrCode" });
      if (file) {
        setUpiQrFile(file);
        toast.success("UPI QR selected");
      }
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const docItems = [
    { label: "Aadhar Card", doc: profile?.documents?.aadhar },
    { label: "PAN Card", doc: profile?.documents?.pan },
    {
      label: "Driving License",
      doc: profile?.documents?.drivingLicense,
      number: profile?.documents?.drivingLicense?.number || profile?.drivingLicenseNumber,
    },
  ];
  const docStatus = (doc) => (!doc?.document ? "Not uploaded" : doc.verified || isApproved ? "Verified" : "Pending Verification");
  const upiPreview = isLocalFile(upiQrFile) ? upiQrFile.uri : assetUrl(bank.upiQrCode);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <PageHeader title="Profile details" subtitle={profile?.deliveryId || ""} backTo="/profile" />
      {loading && !profile ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ color: SLATE[600] }}>Loading profile…</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} />}>
          <View style={[styles.section, { padding: 16, alignItems: "center" }]}>
            <View style={styles.photo}>
              {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <User size={36} color={SLATE[400]} />}
              {uploading ? (
                <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center" }]}>
                  <ActivityIndicator color="#fff" />
                </View>
              ) : null}
            </View>
            <View style={{ flexDirection: "row", gap: 8, marginTop: -14 }}>
              <Pressable onPress={uploadPhoto} style={[styles.photoBtn, { backgroundColor: SLATE[900] }]} accessibilityLabel="Change photo">
                <Camera size={14} color="#fff" />
              </Pressable>
              {photo ? (
                <Pressable onPress={() => setConfirmRemove(true)} style={[styles.photoBtn, { backgroundColor: "#EF4444" }]} accessibilityLabel="Remove photo">
                  <X size={14} color="#fff" />
                </Pressable>
              ) : null}
            </View>
            <Text style={{ fontSize: 18, fontWeight: "800", marginTop: 10 }}>{profile?.name || "Driver"}</Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
              <View style={styles.stat}>
                <Star size={12} color="#F59E0B" fill="#F59E0B" />
                <Text style={{ fontSize: 11, fontWeight: "700" }}>{ratingValue ? `${ratingValue.toFixed(1)}${ratingCount ? ` (${ratingCount})` : ""}` : "-"}</Text>
              </View>
              <View style={styles.stat}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: colors.primary }}>{riderLevel}</Text>
              </View>
            </View>
          </View>

          {enrollments.length ? (
            <Section title="Service status" icon={Shield}>
              <View style={{ paddingVertical: 8 }}>
                <ServiceChips enrollments={enrollments} />
              </View>
            </Section>
          ) : null}

          <Section title="Personal information" icon={User}>
            <InfoRow label="Full name" value={profile?.name} />
            <InfoRow label="Date of birth" value={formatDate(profile?.dateOfBirth)} />
            <InfoRow label="City" value={profile?.location?.city || profile?.city} />
            <InfoRow label="Address" value={profile?.location?.addressLine1 || profile?.address} last />
          </Section>

          <Section title="Contact information" icon={Smartphone}>
            <InfoRow label="Phone" value={profile?.phone} />
            <InfoRow label="Email" value={profile?.email} />
            <InfoRow
              label="Emergency contact"
              value={[profile?.emergencyContact?.name, profile?.emergencyContact?.phone].filter(Boolean).join(" · ")}
              last
            />
          </Section>

          <Section
            title="Vehicle information"
            icon={Truck}
            action={
              <EditLink
                onPress={() => {
                  setVehicle({ number: profile?.vehicle?.number || "", brand: profile?.vehicle?.brand || "", type: profile?.vehicle?.type || "" });
                  setVehicleOpen(true);
                }}
              />
            }
          >
            <InfoRow
              label="Vehicle"
              value={[profile?.vehicle?.type, profile?.vehicle?.brand, profile?.vehicle?.number].filter(Boolean).map((v) => String(v).toUpperCase()).join(" · ") || "Not added"}
              right={!profile?.vehicle?.number ? <Text style={styles.missing}>MISSING</Text> : null}
              last
            />
          </Section>

          <Section
            title="Bank details"
            icon={Banknote}
            defaultOpen={false}
            action={
              <EditLink
                onPress={() => {
                  setBank(bankFromProfile(profile));
                  setUpiQrFile(null);
                  setBankOpen(true);
                }}
              />
            }
          >
            <InfoRow label="Bank" value={profile?.documents?.bankDetails?.bankName} />
            <InfoRow label="Account" value={profile?.documents?.bankDetails?.accountNumber ? `•••• ${String(profile.documents.bankDetails.accountNumber).slice(-4)}` : ""} />
            <InfoRow label="IFSC" value={profile?.documents?.bankDetails?.ifscCode} />
            <InfoRow label="Holder" value={profile?.documents?.bankDetails?.accountHolderName} />
            <InfoRow label="UPI" value={profile?.documents?.bankDetails?.upiId} last />
          </Section>

          <Section title="Documents" icon={FileText} defaultOpen={false} action={<EditLink onPress={() => router.push("/profile/documents")} />}>
            {docItems.map((item, i) => (
              <InfoRow key={item.label} label={item.label} value={[docNumber(item.doc) || item.number, docStatus(item.doc)].filter(Boolean).join(" · ")} last={i === docItems.length - 1} />
            ))}
          </Section>

          <Section title="Account information" icon={Shield} defaultOpen={false}>
            <InfoRow label="Partner ID" value={profile?.deliveryId} />
            <InfoRow label="Account status" value={profile?.status} />
            <InfoRow label="Wallet" value={rupees(data?.walletBalance)} />
            <InfoRow label="Joined" value={formatDate(profile?.createdAt)} last />
          </Section>
        </ScrollView>
      )}

      <ConfirmDialog
        visible={confirmRemove}
        title="Remove Photo?"
        message="Your profile photo will be removed."
        confirmText="Remove"
        cancelText="Cancel"
        icon={Trash2}
        busy={removing}
        onConfirm={removePhoto}
        onCancel={() => setConfirmRemove(false)}
      />

      <Sheet visible={vehicleOpen} onClose={() => setVehicleOpen(false)} title="Vehicle Info" footer={<PrimaryButton title="Save Changes" loading={savingVehicle} onPress={saveVehicle} />}>
        <Text style={[styles.caption, { marginBottom: 8 }]}>VEHICLE TYPE</Text>
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
          {["bike", "scooter", "bicycle"].map((t) => (
            <Pressable key={t} onPress={() => setVehicle((v) => ({ ...v, type: t }))} style={[styles.typeChip, vehicle.type === t && { borderColor: colors.primary, backgroundColor: "#FFF7ED" }]}>
              <Text style={{ fontSize: 13, fontWeight: "600", color: vehicle.type === t ? "#9A3412" : SLATE[700] }}>{t[0].toUpperCase() + t.slice(1)}</Text>
            </Pressable>
          ))}
        </View>
        <Field label="Brand" value={vehicle.brand} onChangeText={(t) => setVehicle((v) => ({ ...v, brand: t }))} placeholder="e.g. Honda" />
        <Field label="Vehicle number" value={vehicle.number} onChangeText={(t) => setVehicle((v) => ({ ...v, number: t.toUpperCase() }))} placeholder="E.g. UP80AB1234" autoCapitalize="characters" />
      </Sheet>

      <Sheet visible={bankOpen} onClose={() => setBankOpen(false)} title="Bank & Payments" footer={<PrimaryButton title="Save Changes" loading={savingBank} onPress={saveBank} />}>
        <Field label="Account holder name" value={bank.accountHolderName} onChangeText={(t) => setBank((b) => ({ ...b, accountHolderName: t }))} autoCapitalize="words" />
        <Field label="Account number" value={bank.accountNumber} onChangeText={(t) => setBank((b) => ({ ...b, accountNumber: t.replace(/\D/g, "").slice(0, 18) }))} keyboardType="number-pad" />
        <Field label="IFSC code" value={bank.ifscCode} onChangeText={(t) => setBank((b) => ({ ...b, ifscCode: t.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11) }))} autoCapitalize="characters" />
        <Field label="Bank name" value={bank.bankName} onChangeText={(t) => setBank((b) => ({ ...b, bankName: t }))} />
        <Field label="PAN number" value={bank.panNumber} onChangeText={(t) => setBank((b) => ({ ...b, panNumber: t.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) }))} autoCapitalize="characters" />
        <Field label="UPI ID" value={bank.upiId} onChangeText={(t) => setBank((b) => ({ ...b, upiId: t.trim() }))} autoCapitalize="none" placeholder="name@bank" />
        <Text style={[styles.caption, { marginBottom: 8 }]}>UPI QR CODE</Text>
        {upiPreview ? (
          <View style={{ alignItems: "flex-start", marginBottom: 12 }}>
            <Image source={{ uri: upiPreview }} style={{ width: 140, height: 140, borderRadius: 12, backgroundColor: SLATE[100] }} contentFit="contain" />
            <Pressable
              onPress={() => {
                setUpiQrFile(null);
                setBank((b) => ({ ...b, upiQrCode: null }));
              }}
              style={{ marginTop: 6 }}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#DC2626" }}>Remove QR</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
            <Pressable onPress={() => pickUpiQr("camera")} style={[styles.qrBtn, { backgroundColor: SLATE[900] }]}>
              <Camera size={14} color="#fff" />
              <Text style={{ color: "#fff", fontWeight: "600", fontSize: 13 }}>Camera</Text>
            </Pressable>
            <Pressable onPress={() => pickUpiQr("gallery")} style={[styles.qrBtn, { borderWidth: 1, borderColor: SLATE[300] }]}>
              <ImageIcon size={14} color={SLATE[800]} />
              <Text style={{ fontWeight: "600", fontSize: 13 }}>Gallery</Text>
            </Pressable>
          </View>
        )}
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  section: { borderRadius: 16, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", overflow: "hidden" },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 12 },
  photo: { width: 96, height: 96, borderRadius: 28, overflow: "hidden", borderWidth: 1, borderColor: SLATE[200], backgroundColor: SLATE[100], alignItems: "center", justifyContent: "center" },
  photoBtn: { width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center", boxShadow: "0px 2px 4px rgba(0,0,0,0.2)" },
  stat: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: SLATE[100], paddingHorizontal: 10, paddingVertical: 4 },
  missing: { fontSize: 9, fontWeight: "700", color: "#EF4444", backgroundColor: "#FEF2F2", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: "hidden" },
  caption: { fontSize: 12, fontWeight: "600", color: SLATE[600], letterSpacing: 0.6 },
  typeChip: { flex: 1, borderWidth: 2, borderColor: SLATE[200], borderRadius: 12, paddingVertical: 10, alignItems: "center" },
  qrBtn: { flex: 1, height: 42, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
});
