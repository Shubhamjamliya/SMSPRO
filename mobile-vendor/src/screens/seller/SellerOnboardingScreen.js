// Web seller Onboarding (/seller/onboarding): four steps — intro, shop (name, email, zone, pinned
// location, photo, hours), documents (PAN / GST / shop licence / FSSAI) and payout (bank, UPI +
// QR) — then submit for approval, paying the onboarding fee first when the admin has one active
// (re-applications after a rejection skip it, as on web). Each photo uploads the moment it is
// picked, the way the web does. The map pin is the device location here instead of a map picker.
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Switch, View } from "react-native";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { ImagePlus, LocateFixed } from "lucide-react-native";
import { Card, Chips, Field, Img, KeyValue, Loader, Page, PrimaryButton, Section, SLATE, Text, rupees, toast, useAction, useLoad } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api/client";
import seller from "../../api/seller";
import { currentPlace, isPointInZone } from "../../lib/geo";
import { openRazorpay } from "../../lib/razorpay";

const EMAIL = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const ampm = (t) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};
const toTime24 = (label) => {
  const m = String(label || "").match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return "";
  let h = Number(m[1]) % 12;
  if (/pm/i.test(m[3] || "")) h += 12;
  if (!m[3]) h = Number(m[1]);
  return `${String(h).padStart(2, "0")}:${m[2]}`;
};
const day = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");
const placeholderEmail = (e) => String(e || "").toLowerCase().includes("@seller.local");
const placeholderName = (n) => /^(Seller|Store)(\s+\d+)?$/i.test(String(n || "").trim());

const fromProfile = (p = {}) => {
  const [open, close] = String(p.shopInfo?.openingHours || "").split(/\s*[-–—]\s*|\s+to\s+/i);
  return {
    name: placeholderName(p.name) ? "" : p.name || "",
    shopName: placeholderName(p.shopName) ? "" : p.shopName || "",
    email: placeholderEmail(p.email) ? "" : p.email || "",
    phone: p.phone || "",
    alternatePhone: p.shopInfo?.alternatePhone || "",
    supportEmail: p.shopInfo?.supportEmail || "",
    zoneId: p.shopInfo?.zoneId ? String(p.shopInfo.zoneId) : "",
    zoneName: p.shopInfo?.zoneName || "",
    address: p.address || "",
    lat: p.location?.latitude ?? p.location?.coordinates?.[1] ?? "",
    lng: p.location?.longitude ?? p.location?.coordinates?.[0] ?? "",
    openTime: toTime24(open),
    closeTime: toTime24(close),
    shopImage: p.shopInfo?.shopImage || "",
    panNumber: p.documents?.panNumber || "",
    gstRegistered: p.documents?.gstRegistered === true,
    gstNumber: p.documents?.gstNumber || "",
    gstLegalName: p.documents?.gstLegalName || "",
    shopLicenseNumber: p.documents?.shopLicenseNumber || "",
    shopLicenseExpiry: day(p.documents?.shopLicenseExpiry),
    shopLicenseImage: p.documents?.shopLicenseImage || "",
    fssaiNumber: p.documents?.fssaiNumber || "",
    fssaiExpiry: day(p.documents?.fssaiExpiry),
    fssaiImage: p.documents?.fssaiImage || "",
    bankName: p.bankInfo?.bankName || "",
    accountHolderName: p.bankInfo?.accountHolderName || "",
    accountNumber: p.bankInfo?.accountNumber || "",
    ifscCode: p.bankInfo?.ifscCode || "",
    accountType: p.bankInfo?.accountType || "",
    upiId: p.bankInfo?.upiId || "",
    upiQrImage: p.bankInfo?.upiQrImage || "",
  };
};

const uploadedUrl = (saved = {}, key) =>
  ({
    fssaiImage: saved.documents?.fssaiImage,
    shopLicenseImage: saved.documents?.shopLicenseImage,
    upiQrImage: saved.bankInfo?.upiQrImage,
    shopImage: saved.shopInfo?.shopImage,
  })[key] || saved[key] || "";

function PhotoField({ label, value, busy, onPick }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable onPress={onPick} disabled={busy} style={[styles.photo, busy && { opacity: 0.5 }]}>
        {value ? <Img src={value} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        {!value ? (
          <View style={{ alignItems: "center", gap: 4 }}>
            <ImagePlus size={24} color={SLATE[500]} />
            <Text style={{ color: SLATE[500], fontSize: 12 }}>{busy ? "Uploading…" : "Tap to upload"}</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

export default function SellerOnboardingScreen() {
  const { user, setUser, signOut } = useAuth();
  const [step, setStep] = useState(1);
  const [f, setF] = useState(null);
  const [uploading, setUploading] = useState(null);
  const [busy, run] = useAction();
  const set = (k) => (v) => setF((c) => ({ ...c, [k]: v }));

  const { data, loading } = useLoad(async () => {
    const [profile, zones, fees] = await Promise.all([
      seller.getProfile(),
      seller.getZones().catch(() => null),
      api.get("/common/onboarding-fees/public").catch(() => null),
    ]);
    return {
      profile,
      zones: (zones?.zones || []).map((z) => ({ ...z, id: String(z._id || z.id), label: z.name || z.zoneName || z.serviceLocation || "Zone" })),
      zoneLocked: zones?.locked === true || zones?.isAdminHub === true,
      fee: (fees?.data || fees)?.SELLER || null,
    };
  });

  useEffect(() => {
    if (!data?.profile) return;
    const next = fromProfile(data.profile);
    if (data.zoneLocked && data.zones.length === 1) {
      next.zoneId = data.zones[0].id;
      next.zoneName = data.zones[0].label;
    }
    setF(next);
  }, [data]);

  const zone = useMemo(() => (data?.zones || []).find((z) => z.id === f?.zoneId), [data, f?.zoneId]);
  const rejected = data?.profile?.approvalStatus === "rejected";
  const bypassFee = rejected || ["pending", "pending_approval", "approved"].includes(data?.profile?.approvalStatus) || data?.profile?.onboardingSubmitted;
  const feeDue = data?.fee?.isActive && Number(data.fee.price) > 0 && !bypassFee;

  const pickPhoto = async (key) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast.error("Allow photo access to upload.");
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (res.canceled) return;
    const a = res.assets[0];
    setUploading(key);
    try {
      const fd = new FormData();
      fd.append(key, { uri: a.uri, name: a.fileName || `${key}.jpg`, type: a.mimeType || "image/jpeg" });
      const saved = await seller.updateProfile(fd);
      const url = uploadedUrl(saved || {}, key);
      if (!url) throw new Error("Image uploaded but no link came back.");
      setF((c) => ({ ...c, [key]: url }));
    } catch (e) {
      toast.error(e.message || "Upload failed.");
    } finally {
      setUploading(null);
    }
  };

  const pin = () =>
    run(async () => {
      const p = await currentPlace();
      setF((c) => ({ ...c, lat: p.lat, lng: p.lng, address: c.address || p.address }));
    }, { success: "Shop location pinned." });

  const check = () => {
    if (uploading) return "Wait for the photo upload to finish.";
    if (step === 2) {
      if (!f.name || !f.shopName || !f.email || !f.address) return "Fill your name, shop name, email and address.";
      if (!EMAIL.test(f.email)) return "Enter a valid email.";
      if (f.supportEmail && !EMAIL.test(f.supportEmail)) return "Enter a valid support email.";
      if (!f.zoneId) return "Choose your service zone.";
      if (!f.shopImage) return "Upload a shop photo.";
      if (!f.lat || !f.lng) return "Pin your shop location.";
      if (zone?.coordinates?.length >= 3 && !isPointInZone(f.lat, f.lng, zone.coordinates)) return `Your shop must be inside ${zone.label}.`;
      if (!f.openTime || !f.closeTime) return "Choose opening and closing time.";
      if (f.alternatePhone && f.alternatePhone === f.phone) return "Alternate phone can't be your login number.";
    }
    if (step === 3) {
      const today = new Date().toISOString().slice(0, 10);
      if (f.panNumber && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(f.panNumber)) return "Invalid PAN.";
      if (f.gstNumber && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(f.gstNumber)) return "Invalid GST number.";
      if (f.shopLicenseNumber && !/^[A-Za-z0-9/-]{5,20}$/.test(f.shopLicenseNumber)) return "Invalid shop licence number.";
      if (f.shopLicenseExpiry && f.shopLicenseExpiry < today) return "Shop licence has expired.";
      if (f.fssaiExpiry && f.fssaiExpiry < today) return "FSSAI licence has expired.";
      if (f.fssaiNumber && !/^\d{14}$/.test(f.fssaiNumber)) return "FSSAI number must be 14 digits.";
      if (!f.fssaiImage) return "Upload the FSSAI certificate.";
    }
    if (step === 4) {
      if (f.accountNumber && !/^\d{6,20}$/.test(f.accountNumber)) return "Account number must be 6–20 digits.";
      if (f.ifscCode && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.ifscCode)) return "Invalid IFSC code.";
      if (f.upiId && !/^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$/.test(f.upiId)) return "Invalid UPI ID.";
      if (!f.upiQrImage) return "Upload your UPI QR.";
      if (!f.shopLicenseImage) return "Upload the shop licence.";
    }
    return "";
  };

  const next = () => {
    const err = check();
    if (err) return toast.error(err);
    if (step < 4) return setStep(step + 1);
    submit();
  };

  const submit = () =>
    run(async () => {
      const fd = new FormData();
      const { openTime, closeTime, ...rest } = f;
      const body = { ...rest, businessType: "Quick Commerce", openingHours: `${ampm(openTime)} - ${ampm(closeTime)}`, zoneSource: "quick", zoneName: zone?.label || f.zoneName };
      Object.entries(body).forEach(([k, v]) => fd.append(k, typeof v === "boolean" ? String(v) : String(v ?? "")));
      fd.append("submitForApproval", "true");

      if (feeDue) {
        const res = await api.post("/common/onboarding-fees/public/create-order", { role: "SELLER", name: f.name || f.shopName, phone: f.phone || f.alternatePhone, email: f.email });
        const order = res?.data || res;
        if (!order?.orderId) throw new Error("Could not start the onboarding fee payment.");
        let paid;
        if (order.isMock || String(order.orderId).startsWith("mock_ord_")) {
          paid = { razorpay_order_id: order.orderId, razorpay_payment_id: `mock_pay_${Date.now()}`, razorpay_signature: `mock_sig_${Date.now()}` };
        } else {
          try {
            paid = await openRazorpay({
              key: order.keyId,
              orderId: order.orderId,
              amount: Math.round(Number(order.amount) * 100),
              currency: order.currency,
              name: "Onboarding fee",
              description: `Onboarding fee for ${f.shopName}`,
              prefill: { name: f.name, email: f.email, contact: f.phone },
            });
          } catch (e) {
            throw new Error(e.cancelled ? "Payment is required to complete onboarding." : e.message);
          }
        }
        fd.append("razorpayOrderId", paid.razorpay_order_id);
        fd.append("razorpayPaymentId", paid.razorpay_payment_id);
        fd.append("razorpaySignature", paid.razorpay_signature);
      }

      await seller.updateProfile(fd);
      const p = await seller.getProfile();
      if (p) setUser(p);
      router.replace("/seller/pending");
    }, { success: "Application submitted for admin approval." });

  if (loading || !f) return <Page title="Seller onboarding"><Loader /></Page>;

  return (
    <Page
      title="Seller onboarding"
      subtitle={`Step ${step} of 4`}
      footer={
        <View style={{ flexDirection: "row", gap: 10 }}>
          {step > 1 ? <PrimaryButton title="Back" variant="outline" style={{ flex: 1 }} onPress={() => setStep(step - 1)} /> : null}
          <PrimaryButton title={step < 4 ? "Continue" : feeDue ? `Pay ${rupees(data.fee.price)} & submit` : "Submit for approval"} style={{ flex: 2 }} loading={busy} onPress={next} />
        </View>
      }
    >
      {step === 1 ? (
        <Card>
          <Text style={{ fontSize: 18, fontWeight: "800" }}>{rejected ? "Update your application" : `Welcome${user?.phone ? `, ${user.phone}` : ""}`}</Text>
          {rejected ? (
            <Text style={{ color: "#B91C1C", marginTop: 8 }}>{data.profile.approvalNotes || data.profile.lastRejectionReason || "Your previous application was rejected. Please update your details."}</Text>
          ) : null}
          <Text style={{ color: SLATE[600], marginTop: 8, lineHeight: 20 }}>
            Tell us about your shop, upload your documents and add payout details. The SMSPRO team reviews every shop before it goes live.
          </Text>
          {feeDue ? <KeyValue label="One-time onboarding fee" value={rupees(data.fee.price)} strong /> : null}
          <PrimaryButton title="Log out" variant="outline" style={{ marginTop: 14 }} onPress={async () => { await signOut(); router.replace("/"); }} />
        </Card>
      ) : null}

      {step === 2 ? (
        <>
          <Field label="Your name *" value={f.name} onChangeText={set("name")} />
          <Field label="Shop name *" value={f.shopName} onChangeText={set("shopName")} />
          <Field label="Email *" value={f.email} onChangeText={set("email")} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Alternate phone" value={f.alternatePhone} onChangeText={(v) => set("alternatePhone")(v.replace(/\D/g, "").slice(0, 10))} keyboardType="phone-pad" />
          <Field label="Support email" value={f.supportEmail} onChangeText={set("supportEmail")} keyboardType="email-address" autoCapitalize="none" />
          <Text style={styles.label}>Service zone *</Text>
          {data.zones.length ? (
            <Chips value={f.zoneId} onChange={(v) => setF((c) => ({ ...c, zoneId: v, zoneName: data.zones.find((z) => z.id === v)?.label || "" }))} options={data.zones.map((z) => ({ value: z.id, label: z.label }))} />
          ) : (
            <Text style={{ color: SLATE[500] }}>No zones are open yet.</Text>
          )}
          <Section title="Shop location *">
            <Card>
              <PrimaryButton title={f.lat ? "Re-pin to my current location" : "Use my current location"} variant="outline" left={<LocateFixed size={16} color={SLATE[700]} />} loading={busy} onPress={pin} />
              {f.lat ? <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 8 }}>Pinned at {f.lat}, {f.lng}. Stand inside your shop when pinning.</Text> : null}
              <Field label="Shop address *" value={f.address} onChangeText={set("address")} multiline style={{ marginTop: 12 }} />
            </Card>
          </Section>
          <Section title="Opening hours *">
            <Text style={styles.label}>Opens at</Text>
            <Chips value={f.openTime} onChange={set("openTime")} options={TIMES.map((t) => ({ value: t, label: ampm(t) }))} />
            <Text style={[styles.label, { marginTop: 10 }]}>Closes at</Text>
            <Chips value={f.closeTime} onChange={set("closeTime")} options={TIMES.map((t) => ({ value: t, label: ampm(t) }))} />
          </Section>
          <Section title="Shop photo *">
            <PhotoField label="Front of your shop" value={f.shopImage} busy={uploading === "shopImage"} onPick={() => pickPhoto("shopImage")} />
          </Section>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <Field label="PAN" value={f.panNumber} onChangeText={(v) => set("panNumber")(v.toUpperCase())} autoCapitalize="characters" />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <Text>GST registered</Text>
            <Switch value={f.gstRegistered} onValueChange={set("gstRegistered")} />
          </View>
          {f.gstRegistered ? (
            <>
              <Field label="GST number" value={f.gstNumber} onChangeText={(v) => set("gstNumber")(v.toUpperCase())} autoCapitalize="characters" />
              <Field label="Legal name on GST" value={f.gstLegalName} onChangeText={set("gstLegalName")} />
            </>
          ) : null}
          <Field label="Shop licence number" value={f.shopLicenseNumber} onChangeText={set("shopLicenseNumber")} autoCapitalize="characters" />
          <Field label="Shop licence expiry" placeholder="YYYY-MM-DD" value={f.shopLicenseExpiry} onChangeText={set("shopLicenseExpiry")} />
          <Field label="FSSAI number" value={f.fssaiNumber} onChangeText={(v) => set("fssaiNumber")(v.replace(/\D/g, "").slice(0, 14))} keyboardType="number-pad" />
          <Field label="FSSAI expiry" placeholder="YYYY-MM-DD" value={f.fssaiExpiry} onChangeText={set("fssaiExpiry")} />
          <PhotoField label="FSSAI certificate *" value={f.fssaiImage} busy={uploading === "fssaiImage"} onPick={() => pickPhoto("fssaiImage")} />
        </>
      ) : null}

      {step === 4 ? (
        <>
          <Field label="Bank name" value={f.bankName} onChangeText={set("bankName")} />
          <Field label="Account holder name" value={f.accountHolderName} onChangeText={set("accountHolderName")} />
          <Field label="Account number" value={f.accountNumber} onChangeText={(v) => set("accountNumber")(v.replace(/\D/g, ""))} keyboardType="number-pad" />
          <Field label="IFSC" value={f.ifscCode} onChangeText={(v) => set("ifscCode")(v.toUpperCase())} autoCapitalize="characters" />
          <Chips value={f.accountType} onChange={set("accountType")} options={[{ value: "Savings", label: "Savings" }, { value: "Current", label: "Current" }]} style={{ marginBottom: 12 }} />
          <Field label="UPI ID" value={f.upiId} onChangeText={set("upiId")} autoCapitalize="none" />
          <PhotoField label="UPI QR code *" value={f.upiQrImage} busy={uploading === "upiQrImage"} onPick={() => pickPhoto("upiQrImage")} />
          <PhotoField label="Shop licence *" value={f.shopLicenseImage} busy={uploading === "shopLicenseImage"} onPick={() => pickPhoto("shopLicenseImage")} />
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 },
  photo: { height: 140, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: SLATE[300], alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: "#fff" },
});
