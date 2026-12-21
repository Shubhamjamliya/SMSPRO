// Web VerificationPage: step 1 identity documents (profile photo, Aadhaar, PAN, optional GST, and
// how police verification will be done), step 2 the police-verification certificate. Once both
// are in, the provider waits for admin approval (the gate in (app)/_layout routes them on).
import { useState } from "react";
import { Pressable, Switch, View } from "react-native";
import { router } from "expo-router";
import {
  Card, Field, Loader, Page, PrimaryButton, SLATE, Text, toast, useAction, useLoad, useRoleTheme,
} from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import sp from "../../api/serviceProvider";
import { PhotoField, docsStep } from "./spShared";

const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GST_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

function Option({ active, title, detail, onPress }) {
  const theme = useRoleTheme();
  return (
    <Pressable onPress={onPress} style={{ borderWidth: 1.5, borderColor: active ? theme.primary : SLATE[200], borderRadius: 12, padding: 12, marginBottom: 8, backgroundColor: "#fff" }}>
      <Text style={{ fontWeight: "700", color: active ? theme.primary : SLATE[900] }}>{title}</Text>
      <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>{detail}</Text>
    </Pressable>
  );
}

function fromVendor(v) {
  return {
    profilePhoto: v?.profilePhoto || "",
    aadharName: (v?.aadhar?.name || v?.name || "").replace(/[^a-zA-Z\s]/g, ""),
    aadharNumber: v?.aadhar?.number || "",
    aadharFront: v?.aadhar?.document || "",
    aadharBack: v?.aadhar?.backDocument || "",
    panNumber: v?.pan?.number || "",
    panDoc: v?.pan?.document || "",
    isGstRegistered: v?.vendorType === "registered",
    gstin: v?.gstin || "",
    gstCertificate: v?.gstCertificate || "",
    pvMethod: v?.policeVerification?.method || "self",
    policeDoc: v?.policeVerification?.documentUrl || "",
  };
}

export default function SPVerificationScreen() {
  const { setUser, signOut } = useAuth();
  const [f, setF] = useState(null);
  const [errors, setErrors] = useState({});
  const [step, setStep] = useState(1);
  const [busy, run] = useAction();
  const { data: vendor, loading, reload } = useLoad(async () => {
    const v = await sp.getProfile();
    if (!v) return v;
    setUser(v);
    setF((prev) => prev || fromVendor(v));
    const s = docsStep(v);
    if (s === 0) router.replace("/service-provider");
    else setStep(s);
    return v;
  });

  if (loading && !f) return <Page title="Verification"><Loader /></Page>;
  if (!f) return <Page title="Verification" />;

  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const pv = vendor?.policeVerification || {};

  const submitDocs = () => {
    const e = {};
    const name = f.aadharName.trim();
    if (!f.profilePhoto) e.profilePhoto = "Profile photo is required.";
    if (!/^[a-zA-Z\s]{2,}$/.test(name)) e.aadharName = "Name as on Aadhaar (letters only).";
    if (!/^\d{12}$/.test(f.aadharNumber) || /^(\d)\1{11}$/.test(f.aadharNumber)) e.aadharNumber = "Enter your 12-digit Aadhaar number.";
    if (!f.aadharFront) e.aadharFront = "Aadhaar front is required.";
    if (!f.aadharBack) e.aadharBack = "Aadhaar back is required.";
    const pan = f.panNumber.trim().toUpperCase();
    if (!PAN_RE.test(pan)) e.panNumber = "PAN must look like ABCDE1234F.";
    if (!f.panDoc) e.panDoc = "PAN card photo is required.";
    const gst = f.gstin.trim().toUpperCase();
    if (f.isGstRegistered) {
      if (!GST_RE.test(gst)) e.gstin = "Invalid GSTIN (e.g. 22AAAAA0000A1Z5).";
      if (!f.gstCertificate) e.gstCertificate = "GST certificate is required.";
    }
    setErrors(e);
    if (Object.keys(e).length) return toast.error(Object.values(e)[0]);
    run(async () => {
      await sp.updateProfile({
        profilePhoto: f.profilePhoto,
        aadharName: name,
        aadharNumber: f.aadharNumber,
        aadharDocument: f.aadharFront,
        aadharBackDocument: f.aadharBack,
        panNumber: pan,
        panDocument: f.panDoc,
        isGstRegistered: f.isGstRegistered,
        ...(f.isGstRegistered ? { gstin: gst, gstCertificate: f.gstCertificate } : {}),
        policeVerificationMethod: f.pvMethod,
      });
      await reload();
    }, { success: "Documents submitted." });
  };

  const submitPolice = () => {
    if (f.pvMethod === "self" && !f.policeDoc) return toast.error("Upload your police verification certificate.");
    run(async () => {
      if (f.pvMethod === "self") await sp.submitPoliceVerification(f.policeDoc);
      await reload();
    }, { success: "Police verification submitted." });
  };

  return (
    <Page
      title="Complete verification"
      subtitle={`Step ${step} of 2 · ${step === 1 ? "Identity documents" : "Police verification"}`}
      right={<Text style={{ fontWeight: "700", color: SLATE[600] }} onPress={async () => { await sp.logout(); await signOut(); router.replace("/"); }}>Log out</Text>}
    >
      {step === 1 ? (
        <>
          {pv.status === "rejected" ? (
            <Card style={{ backgroundColor: "#FEF2F2", borderColor: "#FECACA", marginBottom: 12 }}>
              <Text style={{ color: "#B91C1C", fontWeight: "700" }}>Documents rejected</Text>
              <Text style={{ color: "#B91C1C", fontSize: 12, marginTop: 2 }}>{pv.rejectionReason || "Please resubmit valid documents."}</Text>
            </Card>
          ) : null}
          <PhotoField label="Your profile photo *" value={f.profilePhoto} onChange={set("profilePhoto")} error={errors.profilePhoto} />
          <Field label="Name as on Aadhaar *" value={f.aadharName} onChangeText={(v) => set("aadharName")(v.replace(/[^a-zA-Z\s]/g, ""))} error={errors.aadharName} />
          <Field label="Aadhaar number *" value={f.aadharNumber} onChangeText={(v) => set("aadharNumber")(v.replace(/\D/g, "").slice(0, 12))} keyboardType="number-pad" error={errors.aadharNumber} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}><PhotoField label="Aadhaar front *" value={f.aadharFront} onChange={set("aadharFront")} error={errors.aadharFront} /></View>
            <View style={{ flex: 1 }}><PhotoField label="Aadhaar back *" value={f.aadharBack} onChange={set("aadharBack")} error={errors.aadharBack} /></View>
          </View>
          <Field label="PAN number *" value={f.panNumber} onChangeText={(v) => set("panNumber")(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} autoCapitalize="characters" error={errors.panNumber} />
          <PhotoField label="PAN card *" value={f.panDoc} onChange={set("panDoc")} error={errors.panDoc} />
          <Card style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <Text style={{ fontWeight: "700", flex: 1 }}>I am GST registered</Text>
            <Switch value={f.isGstRegistered} onValueChange={set("isGstRegistered")} />
          </Card>
          {f.isGstRegistered ? (
            <>
              <Field label="GSTIN *" value={f.gstin} onChangeText={(v) => set("gstin")(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15))} autoCapitalize="characters" error={errors.gstin} />
              <PhotoField label="GST certificate *" value={f.gstCertificate} onChange={set("gstCertificate")} error={errors.gstCertificate} />
            </>
          ) : null}
          <Text style={{ fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 }}>Police verification</Text>
          <Option active={f.pvMethod === "self"} title="Self verification" detail="I will upload my police verification certificate myself." onPress={() => set("pvMethod")("self")} />
          <Option active={f.pvMethod === "admin"} title="Admin verification" detail="I request the admin team to process my verification." onPress={() => set("pvMethod")("admin")} />
          <PrimaryButton title="Submit documents" loading={busy} onPress={submitDocs} style={{ marginTop: 8 }} />
        </>
      ) : (
        <>
          {pv.dueDate ? (
            <Card style={{ marginBottom: 12 }}>
              <Text style={{ color: SLATE[600] }}>Submit by {new Date(pv.dueDate).toLocaleDateString("en-IN")}</Text>
            </Card>
          ) : null}
          {pv.status === "rejected" ? (
            <Card style={{ backgroundColor: "#FEF2F2", borderColor: "#FECACA", marginBottom: 12 }}>
              <Text style={{ color: "#B91C1C", fontWeight: "700" }}>Certificate rejected</Text>
              <Text style={{ color: "#B91C1C", fontSize: 12, marginTop: 2 }}>{pv.rejectionReason || "Please upload a valid, clear police clearance certificate."}</Text>
            </Card>
          ) : null}
          <Option active={f.pvMethod === "self"} title="Self verification" detail="Upload your police clearance certificate." onPress={() => set("pvMethod")("self")} />
          <Option active={f.pvMethod === "admin"} title="Admin verification" detail="The admin team processes it for you." onPress={() => set("pvMethod")("admin")} />
          {f.pvMethod === "self" ? <PhotoField label="Police verification certificate *" value={f.policeDoc} onChange={set("policeDoc")} /> : null}
          <PrimaryButton title="Submit" loading={busy} onPress={f.pvMethod === "self" ? submitPolice : () => run(async () => {
            await sp.updateProfile({ policeVerificationMethod: "admin" });
            await reload();
          }, { success: "Verification requested." })} style={{ marginTop: 8 }} />
          <PrimaryButton title="Back to documents" variant="outline" onPress={() => setStep(1)} style={{ marginTop: 10 }} />
        </>
      )}
    </Page>
  );
}
