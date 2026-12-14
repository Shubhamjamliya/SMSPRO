// Web contractor Register (/contractor/register): seven steps — business, work, coverage,
// identity, licences, bank, review. Progress is saved to the draft after each step (best effort,
// as on web) so a contractor can leave and come back; submit sends everything for verification.
// The base location is the device position instead of a map picker.
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { ImagePlus, Trash2 } from "lucide-react-native";
import { Card, Chips, Divider, Field, Img, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, Text, toast, useAction, useLoad } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { currentPlace } from "../../lib/geo";
import { pickAndUpload } from "../../lib/upload";
import c from "../../api/contractor";

const STEPS = ["Business", "Work", "Coverage", "Identity", "Licences", "Bank", "Review"];
const BUSINESS_TYPES = [
  { value: "individual", label: "Individual" },
  { value: "proprietorship", label: "Proprietorship" },
  { value: "partnership", label: "Partnership" },
  { value: "pvt_ltd", label: "Private limited" },
  { value: "llp", label: "LLP" },
  { value: "other", label: "Other" },
];
const DOC_TYPES = [
  { value: "contractor_license", label: "Contractor licence" },
  { value: "business_registration", label: "Business registration" },
  { value: "gst_certificate", label: "GST certificate" },
  { value: "labour_license", label: "Labour licence" },
  { value: "pf_registration", label: "PF registration" },
  { value: "esi_registration", label: "ESI registration" },
  { value: "insurance", label: "Insurance" },
  { value: "trade_certificate", label: "Trade certificate" },
  { value: "iso_certificate", label: "ISO certificate" },
  { value: "other", label: "Other" },
];

const str = (v) => (v === null || v === undefined ? "" : String(v));
const fromDraft = (x = {}) => ({
  businessName: x.businessName === "New contractor" ? "" : x.businessName || "",
  businessType: x.businessType || "individual",
  ownerName: x.ownerName === "Contractor" ? "" : x.ownerName || "",
  email: x.email || "",
  profileImage: x.profileImage || "",
  yearsExperience: str(x.yearsExperience),
  about: x.about || "",
  trades: (x.trades || []).map((t) => String(t.id || t)),
  projectSizeMin: str(x.projectSizeMin),
  projectSizeMax: str(x.projectSizeMax),
  maxConcurrentProjects: str(x.maxConcurrentProjects ?? 3),
  travelRadiusKm: str(x.travelRadiusKm),
  baseLocation: x.baseLocation || null,
  panNumber: x.documents?.panNumber || "",
  panImage: x.documents?.panImage || "",
  aadhaarNumber: x.documents?.aadhaarNumber || "",
  aadhaarImage: x.documents?.aadhaarImage || "",
  gstNumber: x.documents?.gstNumber || "",
  gstImage: x.documents?.gstImage || "",
  bankName: x.bank?.bankName || "",
  accountHolderName: x.bank?.accountHolderName || "",
  accountNumber: x.bank?.accountNumber || "",
  ifscCode: x.bank?.ifscCode || "",
  accountType: x.bank?.accountType || "current",
  upiId: x.bank?.upiId || "",
});
const num = (v) => (v === "" ? undefined : Number(v));

function UploadBox({ label, value, folder, onChange }) {
  const [busy, run] = useAction();
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 }}>{label}</Text>
      <Pressable
        disabled={busy}
        onPress={() => run(async () => { const [u] = await pickAndUpload(folder); if (u) onChange(u); })}
        style={{ height: 120, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: SLATE[300], alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: "#fff" }}
      >
        {value ? <Img src={value} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /> : (
          <>
            <ImagePlus size={22} color={SLATE[500]} />
            <Text style={{ color: SLATE[500], fontSize: 12 }}>{busy ? "Uploading…" : "Tap to upload"}</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

export default function ContractorRegisterScreen() {
  const { signIn, signOut, role } = useAuth();
  const [step, setStep] = useState(1);
  const [f, setF] = useState(null);
  const [docs, setDocs] = useState([]);
  const [doc, setDoc] = useState({ type: "contractor_license", label: "", documentNumber: "", fileUrl: "", expiresAt: "" });
  const [busy, run] = useAction();
  const { data, loading } = useLoad(() => c.getDraft());

  useEffect(() => {
    if (!data) return;
    setF(fromDraft(data.contractor || {}));
    setDocs(data.documents || []);
    setStep(Math.min(data.resumeStep || 1, 7));
  }, [data]);

  if (loading || !f) return <Page title="Register"><Loader /></Page>;
  const trades = data?.availableTrades || [];
  const rejection = data?.contractor?.rejectionReason;
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const digits = (k) => (v) => set(k)(v.replace(/\D/g, ""));

  const validate = () => {
    if (step === 1) {
      if (!f.businessName.trim()) return "Business name is required.";
      if (!f.ownerName.trim()) return "Your name is required.";
      if (f.yearsExperience === "") return "How many years have you been working?";
    }
    if (step === 2) {
      if (!f.trades.length) return "Select at least one kind of work.";
      if (f.projectSizeMin !== "" && f.projectSizeMax !== "" && Number(f.projectSizeMax) < Number(f.projectSizeMin)) return "Maximum can't be less than the minimum.";
    }
    if (step === 3) {
      if (!f.baseLocation || f.baseLocation.lat == null) return "Pin the place you work from.";
      if (!String(f.baseLocation.address || "").trim()) return "Add the address of your base location.";
    }
    if (step === 4) {
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(f.panNumber.trim().toUpperCase())) return "PAN must look like ABCDE1234F.";
      if (!f.panImage) return "Upload a copy of your PAN.";
      if (!/^[0-9]{12}$/.test(f.aadhaarNumber.replace(/\s/g, ""))) return "Aadhaar must be 12 digits.";
      if (!f.aadhaarImage) return "Upload a copy of your Aadhaar.";
    }
    if (step === 5 && docs.length === 0) return "Upload at least one licence or registration.";
    if (step === 6) {
      if (!f.bankName.trim() || !f.accountHolderName.trim()) return "Bank name and account holder are required.";
      const a = f.accountNumber.replace(/\s/g, "");
      if (!/^\d{9,18}$/.test(a) || /^(\d)\1+$/.test(a)) return "Enter your real 9–18 digit account number.";
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.ifscCode.trim().toUpperCase())) return "IFSC must look like HDFC0001234.";
    }
    return "";
  };

  const persist = (nextStep) =>
    c.saveDraft({
      businessName: f.businessName || undefined,
      businessType: f.businessType,
      ownerName: f.ownerName || undefined,
      email: f.email || undefined,
      yearsExperience: num(f.yearsExperience),
      about: f.about || undefined,
      trades: f.trades.length ? f.trades : undefined,
      projectSizeMin: num(f.projectSizeMin),
      projectSizeMax: num(f.projectSizeMax),
      maxConcurrentProjects: Number(f.maxConcurrentProjects) || 3,
      travelRadiusKm: num(f.travelRadiusKm),
      baseLocation: f.baseLocation?.lat != null ? f.baseLocation : undefined,
      panNumber: f.panNumber || undefined,
      panImage: f.panImage || undefined,
      aadhaarNumber: f.aadhaarNumber || undefined,
      aadhaarImage: f.aadhaarImage || undefined,
      gstNumber: f.gstNumber || undefined,
      gstImage: f.gstImage || undefined,
      bankName: f.bankName || undefined,
      accountHolderName: f.accountHolderName || undefined,
      accountNumber: f.accountNumber || undefined,
      ifscCode: f.ifscCode || undefined,
      accountType: f.accountType,
      upiId: f.upiId || undefined,
      onboardingStep: nextStep,
    }).catch(() => {});

  const next = async () => {
    const err = validate();
    if (err) return toast.error(err);
    const n = Math.min(step + 1, 7);
    await persist(n);
    setStep(n);
  };

  const addDoc = () =>
    run(async () => {
      if (!doc.fileUrl) throw new Error("Upload the document photo.");
      if (doc.type === "other" && !doc.label.trim()) throw new Error("Name the document.");
      if (doc.expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(doc.expiresAt)) throw new Error("Expiry must be YYYY-MM-DD.");
      await c.addDocument({
        type: doc.type,
        label: doc.label || undefined,
        documentNumber: doc.documentNumber || undefined,
        fileUrl: doc.fileUrl,
        expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : undefined,
      });
      setDocs(await c.listDocuments());
      setDoc({ type: "contractor_license", label: "", documentNumber: "", fileUrl: "", expiresAt: "" });
    }, { success: "Document added." });

  const submit = () =>
    run(async () => {
      const res = await c.submit({
        businessName: f.businessName.trim(),
        businessType: f.businessType,
        ownerName: f.ownerName.trim(),
        email: f.email.trim(),
        profileImage: f.profileImage,
        yearsExperience: Number(f.yearsExperience) || 0,
        about: f.about.trim(),
        trades: f.trades,
        projectSizeMin: f.projectSizeMin === "" ? null : Number(f.projectSizeMin),
        projectSizeMax: f.projectSizeMax === "" ? null : Number(f.projectSizeMax),
        maxConcurrentProjects: Number(f.maxConcurrentProjects) || 3,
        travelRadiusKm: f.travelRadiusKm === "" ? null : Number(f.travelRadiusKm),
        baseLocation: f.baseLocation,
        panNumber: f.panNumber.trim().toUpperCase(),
        panImage: f.panImage,
        aadhaarNumber: f.aadhaarNumber.replace(/\s/g, ""),
        aadhaarImage: f.aadhaarImage,
        gstNumber: f.gstNumber.trim().toUpperCase(),
        gstImage: f.gstImage,
        bankName: f.bankName.trim(),
        accountHolderName: f.accountHolderName.trim(),
        accountNumber: f.accountNumber.trim(),
        ifscCode: f.ifscCode.trim().toUpperCase(),
        accountType: f.accountType,
        upiId: f.upiId.trim(),
      });
      // A fresh token pair comes back with the submitted profile.
      if (res?.accessToken) await signIn(role || "contractor", { accessToken: res.accessToken, refreshToken: res.refreshToken, user: res.contractor });
      router.replace("/contractor/status");
    }, { success: "Registration submitted for verification." });

  return (
    <Page
      title="Contractor registration"
      subtitle={`Step ${step} of 7 · ${STEPS[step - 1]}`}
      footer={
        <View style={{ flexDirection: "row", gap: 10 }}>
          {step > 1 ? <PrimaryButton title="Back" variant="outline" style={{ flex: 1 }} onPress={() => setStep(step - 1)} /> : null}
          <PrimaryButton title={step < 7 ? "Continue" : "Submit for verification"} style={{ flex: 2 }} loading={busy} onPress={step < 7 ? next : submit} />
        </View>
      }
    >
      {rejection ? <Card style={{ marginBottom: 12, borderColor: "#FCA5A5" }}><Text style={{ color: "#B91C1C" }}>Not approved: {rejection}</Text></Card> : null}

      {step === 1 ? (
        <>
          <Field label="Business name *" value={f.businessName} onChangeText={set("businessName")} />
          <Text style={{ fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 }}>Business type</Text>
          <Chips value={f.businessType} onChange={set("businessType")} options={BUSINESS_TYPES} style={{ marginBottom: 12 }} />
          <Field label="Your name *" value={f.ownerName} onChangeText={set("ownerName")} />
          <Field label="Email" value={f.email} onChangeText={set("email")} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Years of experience *" value={f.yearsExperience} onChangeText={digits("yearsExperience")} keyboardType="number-pad" />
          <Field label="About your work" value={f.about} onChangeText={set("about")} multiline />
          <UploadBox label="Profile photo" value={f.profileImage} folder="construction/contractors" onChange={set("profileImage")} />
        </>
      ) : null}

      {step === 2 ? (
        <>
          <Text style={{ fontWeight: "700", marginBottom: 8 }}>What work do you do? *</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
            {trades.map((t) => {
              const id = String(t.id || t._id);
              const on = f.trades.includes(id);
              return (
                <Pressable key={id} onPress={() => set("trades")(on ? f.trades.filter((x) => x !== id) : [...f.trades, id])} style={{ borderWidth: 1, borderColor: on ? "#F59E0B" : SLATE[300], backgroundColor: on ? "#FEF3C7" : "#fff", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}>
                  <Text style={{ fontWeight: "600", color: on ? "#92400E" : SLATE[700] }}>{t.name}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label="Min project (₹)" value={f.projectSizeMin} onChangeText={digits("projectSizeMin")} keyboardType="number-pad" style={{ flex: 1 }} />
            <Field label="Max project (₹)" value={f.projectSizeMax} onChangeText={digits("projectSizeMax")} keyboardType="number-pad" style={{ flex: 1 }} />
          </View>
          <Field label="Projects at a time" value={f.maxConcurrentProjects} onChangeText={digits("maxConcurrentProjects")} keyboardType="number-pad" />
        </>
      ) : null}

      {step === 3 ? (
        <>
          <PrimaryButton
            title={f.baseLocation?.lat != null ? "Re-pin to my current location" : "Use my current location"}
            variant="outline"
            loading={busy}
            onPress={() => run(async () => {
              const p = await currentPlace();
              setF((x) => ({ ...x, baseLocation: { lat: p.lat, lng: p.lng, address: x.baseLocation?.address || p.address, city: p.city } }));
            })}
          />
          {f.baseLocation?.lat != null ? <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 8 }}>Pinned at {f.baseLocation.lat}, {f.baseLocation.lng}</Text> : null}
          <Field label="Base address *" value={f.baseLocation?.address || ""} onChangeText={(v) => setF((x) => ({ ...x, baseLocation: { ...(x.baseLocation || {}), address: v } }))} multiline style={{ marginTop: 12 }} />
          <Field label="How far will you travel (km)" value={f.travelRadiusKm} onChangeText={digits("travelRadiusKm")} keyboardType="number-pad" />
        </>
      ) : null}

      {step === 4 ? (
        <>
          <Field label="PAN *" value={f.panNumber} onChangeText={(v) => set("panNumber")(v.toUpperCase())} autoCapitalize="characters" />
          <UploadBox label="PAN copy *" value={f.panImage} folder="construction/kyc" onChange={set("panImage")} />
          <Field label="Aadhaar *" value={f.aadhaarNumber} onChangeText={digits("aadhaarNumber")} keyboardType="number-pad" />
          <UploadBox label="Aadhaar copy *" value={f.aadhaarImage} folder="construction/kyc" onChange={set("aadhaarImage")} />
          <Field label="GST number" value={f.gstNumber} onChangeText={(v) => set("gstNumber")(v.toUpperCase())} autoCapitalize="characters" />
          <UploadBox label="GST certificate" value={f.gstImage} folder="construction/kyc" onChange={set("gstImage")} />
        </>
      ) : null}

      {step === 5 ? (
        <>
          {docs.map((d) => (
            <ListRow
              key={d._id || d.id}
              title={d.label || DOC_TYPES.find((t) => t.value === d.type)?.label || d.type}
              subtitle={d.documentNumber}
              right={<Trash2 size={18} color="#DC2626" onPress={() => run(async () => { await c.deleteDocument(d._id || d.id); setDocs(await c.listDocuments()); })} />}
            />
          ))}
          <Section title="Add a licence or registration">
            <Card>
              <Chips value={doc.type} onChange={(v) => setDoc((d) => ({ ...d, type: v }))} options={DOC_TYPES} style={{ marginBottom: 12 }} />
              {doc.type === "other" ? <Field label="Document name" value={doc.label} onChangeText={(v) => setDoc((d) => ({ ...d, label: v }))} /> : null}
              <Field label="Number" value={doc.documentNumber} onChangeText={(v) => setDoc((d) => ({ ...d, documentNumber: v }))} />
              <Field label="Expires on" placeholder="YYYY-MM-DD" value={doc.expiresAt} onChangeText={(v) => setDoc((d) => ({ ...d, expiresAt: v }))} />
              <UploadBox label="Photo of the document *" value={doc.fileUrl} folder="construction/documents" onChange={(u) => setDoc((d) => ({ ...d, fileUrl: u }))} />
              <PrimaryButton title="Add document" variant="outline" loading={busy} onPress={addDoc} />
            </Card>
          </Section>
        </>
      ) : null}

      {step === 6 ? (
        <>
          <Field label="Bank name *" value={f.bankName} onChangeText={set("bankName")} />
          <Field label="Account holder *" value={f.accountHolderName} onChangeText={set("accountHolderName")} />
          <Field label="Account number *" value={f.accountNumber} onChangeText={digits("accountNumber")} keyboardType="number-pad" />
          <Field label="IFSC *" value={f.ifscCode} onChangeText={(v) => set("ifscCode")(v.toUpperCase())} autoCapitalize="characters" />
          <Chips value={f.accountType} onChange={set("accountType")} options={[{ value: "current", label: "Current" }, { value: "savings", label: "Savings" }]} style={{ marginBottom: 12 }} />
          <Field label="UPI ID" value={f.upiId} onChangeText={set("upiId")} autoCapitalize="none" />
        </>
      ) : null}

      {step === 7 ? (
        <Card>
          <KeyValue label="Business" value={f.businessName} />
          <KeyValue label="Owner" value={f.ownerName} />
          <KeyValue label="Experience" value={`${f.yearsExperience} years`} />
          <KeyValue label="Trades" value={trades.filter((t) => f.trades.includes(String(t.id || t._id))).map((t) => t.name).join(", ")} />
          <KeyValue label="Base" value={f.baseLocation?.address || "-"} />
          <Divider />
          <KeyValue label="PAN" value={f.panNumber} />
          <KeyValue label="Aadhaar" value={f.aadhaarNumber ? `•••• ${f.aadhaarNumber.slice(-4)}` : "-"} />
          <KeyValue label="Documents" value={String(docs.length)} />
          <KeyValue label="Bank" value={`${f.bankName} ••${f.accountNumber.slice(-4)}`} />
        </Card>
      ) : null}

      <PrimaryButton title="Log out" variant="outline" style={{ marginTop: 20 }} onPress={async () => { await signOut(); router.replace("/"); }} />
    </Page>
  );
}
