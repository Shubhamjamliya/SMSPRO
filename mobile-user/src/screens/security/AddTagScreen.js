// Web modules/security/pages/AddAsset.jsx: link a printed QR to a vehicle, family member or item.
// 1 what it is for, 2 scan the QR, 3 the details people see when they scan it.
import { router, useLocalSearchParams } from "expo-router";
import { Bike, Car, Check, ChevronRight, Eye, IdCard, Package, QrCode, ScanLine, ShieldCheck, Users } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { cleanPlate, codeFromQrText, isMobile, securityApi, tenDigits } from "../../api/security";
import { errorMessage, useAction } from "../../components/kit";
import { QrScanner } from "../../components/security/FindByCode";
import { PhotoPicker } from "../../components/security/parts";
import { Button, Card, CheckBox, ChoiceChips, Field, Input, QrImage, SecPage, T, Tx } from "../../components/security/ui";
import { refreshSecurity } from "../../components/shell/securityStore";
import { Confetti, toast } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { goTo } from "../../navigation/back";

const TYPES = [
  { value: "vehicle", title: "Vehicle", text: "Car, bike or scooter. People who scan see the vehicle number and can call you.", icon: Car, tint: "#E6EEF7", ink: "#1F4E85" },
  { value: "person", title: "Family member", text: "A child or elder without a phone. People who scan see the parents' names and can call you.", icon: Users, tint: "#FBEADF", ink: "#9A4A16" },
  { value: "item", title: "Item or pet", text: "Bag, keys, wallet, gadget or your pet's collar.", icon: Package, tint: "#E7F2EA", ink: "#2C6B40" },
];
const DRIVER = { title: "Driver", text: "Invite your hired driver. They get a verified pass and share live location on duty.", icon: IdCard, tint: "#EDE6F6", ink: "#5B3E96" };
const VEHICLE_KINDS = [
  { value: "car", label: "Car", icon: Car },
  { value: "bike", label: "Bike", icon: Bike },
  { value: "scooter", label: "Scooter", icon: Bike },
  { value: "other", label: "Other" },
];
const RELATIONS = ["Son", "Daughter", "Mother", "Father", "Grandparent", "Other"].map((r) => ({ value: r, label: r }));
const CATEGORIES = ["Pet", "Bag", "Keys", "Wallet", "Gadget", "Other"].map((label) => ({ value: label.toLowerCase(), label }));

const emptyForm = (user) => ({
  label: null, // null: the suggested name is used until the customer types one
  photoUrl: "",
  vehicle: { kind: "car", plateNo: "", color: "", make: "", model: "" },
  person: { firstName: "", relation: "", notes: "" },
  item: { category: "pet", description: "" },
  contact: { name: user?.name || "", phone: tenDigits(user?.phone), address: "", fatherName: "", motherName: "" },
  consent: false,
});

const suggestLabel = (type, f) => {
  if (type === "vehicle") return [f.vehicle.color, f.vehicle.model].filter(Boolean).join(" ") || (f.vehicle.kind === "other" ? "My vehicle" : `My ${f.vehicle.kind}`);
  return type === "person" ? f.person.firstName : "";
};

export default function AddTagScreen() {
  const { type: wanted, code } = useLocalSearchParams();
  const { user } = useAuth();
  const type = TYPES.find((t) => t.value === wanted);
  const [qr, setQr] = useState(null); // { code, displayCode } once the server says it is free
  const [form, setForm] = useState(() => emptyForm(user));
  const [created, setCreated] = useState(null);

  // Opened with a code: check it straight away.
  const given = codeFromQrText(code);
  useEffect(() => {
    if (!given) return;
    securityApi
      .claimPreview(given)
      .then((preview) => (preview.state === "available" ? setQr(preview) : toast.error(preview.message)))
      .catch((e) => toast.error(errorMessage(e, "Could not check this QR")));
  }, [given]);

  const another = () => {
    setCreated(null);
    setQr(null);
    setForm(emptyForm(user));
    router.setParams({ type: undefined, code: undefined });
  };
  if (created) return <Created asset={created} onAnother={another} />;
  if (!type) return <ChooseType qr={qr} />;
  if (!qr) return <Scan type={type} onReady={setQr} />;
  return <Details key={type.value} type={type} qr={qr} form={form} setForm={setForm} onBack={() => setQr(null)} onCreated={setCreated} />;
}

function ChooseType({ qr }) {
  return (
    <SecPage title="Link a QR" subtitle="Step 1 of 3 · What will you stick it on?" backTo="/security/tags">
      <View style={{ gap: 10, paddingHorizontal: 16, paddingTop: 16 }}>
        {qr ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 24, borderWidth: 1, borderColor: T.line, backgroundColor: "#fff", paddingHorizontal: 16, paddingVertical: 12 }}>
            <QrCode size={16} color={T.ink} />
            <Tx s={13} style={{ flex: 1 }}>QR <Tx s={13} w="600" mono style={{ letterSpacing: 0.65 }}>{qr.displayCode}</Tx> is ready to link</Tx>
          </View>
        ) : null}
        {[...TYPES, DRIVER].map((t) => (
          <Card key={t.title} onPress={() => (t.value ? router.setParams({ type: t.value }) : router.push("/security/drivers?invite=1"))} style={{ flexDirection: "row", alignItems: "center", gap: 16, padding: 16 }}>
            <View style={{ width: 56, height: 56, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: t.tint }}><t.icon size={26} color={t.ink} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Tx head s={16} w="700">{t.title}</Tx>
              <Tx s={12.5} lh={1.375} c={T.soft} style={{ marginTop: 2 }}>{t.text}</Tx>
            </View>
            <ChevronRight size={18} color={T.soft} />
          </Card>
        ))}
      </View>
    </SecPage>
  );
}

/** Scan the printed QR (or type its code) and check it is still free. */
function Scan({ type, onReady }) {
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState("");
  const [checking, run] = useAction();
  const typedCode = codeFromQrText(typed);
  const check = (code) =>
    run(async () => {
      setProblem("");
      try {
        const preview = await securityApi.claimPreview(code);
        if (preview.state === "available") onReady(preview);
        else setProblem(preview.message);
      } catch (e) {
        setProblem(errorMessage(e, "Could not check this QR"));
      }
    });
  return (
    <SecPage title={`Link ${type.title.toLowerCase()}`} subtitle="Step 2 of 3 · Scan the QR" onBack={() => router.setParams({ type: undefined })} contentStyle={{ gap: 16, paddingHorizontal: 16, paddingTop: 16 }}>
      <View style={{ borderRadius: 20, padding: 16, backgroundColor: T.sand }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <ScanLine size={17} color={T.ink} />
          <Tx s={14} w="700">Scan your Shuzox QR</Tx>
        </View>
        <Tx s={12.5} lh={1.375} c={T.soft} style={{ marginTop: 4 }}>Use a new QR sticker you got from us. Once linked, it stays with this item for good.</Tx>
      </View>
      {checking ? (
        <View style={{ alignSelf: "center", width: "100%", maxWidth: 320, aspectRatio: 1, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.8)" }}><Tx s={16} c="#fff">Checking…</Tx></View>
      ) : (
        <QrScanner onCode={check} prompt="Point the camera at the new QR sticker" />
      )}
      {problem ? <View style={{ borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: "#fef2f2" }}><Tx s={13} c="#9f0712">{problem}</Tx></View> : null}
      <Field label="Or type the code printed under the QR">
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Input mono spacing={0.75} style={{ flex: 1 }} value={typed} onChangeText={(v) => setTyped(v.toUpperCase())} placeholder="7K2M-9XPA-Q3TD" accessibilityLabel="Code printed under the QR" autoCapitalize="characters" autoCorrect={false} maxLength={16} />
          <Button variant="outline" disabled={checking || !typedCode} onPress={() => check(typedCode)}>Check</Button>
        </View>
      </Field>
    </SecPage>
  );
}

function Details({ type, qr, form, setForm, onBack, onCreated }) {
  const kind = type.value;
  const person = kind === "person";
  const [errors, setErrors] = useState({});
  const [saving, run] = useAction();
  const scrollRef = useRef(null);
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const putIn = (group, key) => (value) => setForm((f) => ({ ...f, [group]: { ...f[group], [key]: value } }));
  const put = (key) => putIn(kind, key);
  const own = form[kind];
  const c = form.contact;
  const label = form.label ?? suggestLabel(kind, form);

  const submit = () => {
    const plateNo = cleanPlate(form.vehicle.plateNo);
    const filled = (v, n) => v.trim().length >= n;
    const e = {};
    if (!label.trim()) e.label = kind === "item" ? "What is it called?" : "Give it a name people will see when they scan";
    if (!isMobile(c.phone)) e.phone = "Enter a valid 10-digit mobile number";
    if (kind === "vehicle" && !/^[A-Z0-9]{4,12}$/.test(plateNo)) e.plateNo = "Enter a valid vehicle number";
    if (!person && !filled(c.name, 2)) e.name = "Enter the owner's name";
    if (kind !== "vehicle" && !filled(c.address, 5)) e.address = "Enter the address";
    if (person) {
      if (!own.firstName.trim()) e.firstName = "Name is required";
      if (!filled(c.fatherName, 2) && !filled(c.motherName, 2)) e.fatherName = "Enter the father's or mother's name";
      if (!form.consent) e.consent = "Please confirm you are the parent or guardian";
    }
    setErrors(e);
    if (e.plateNo || e.firstName) scrollRef.current?.scrollTo({ y: 0, animated: true });
    if (Object.keys(e).length) return;
    const t = (key) => c[key].trim();
    run(
      async () => {
        const body = { type: kind, code: qr.code, label: label.trim(), photoUrl: form.photoUrl || undefined };
        if (kind === "vehicle") Object.assign(body, { vehicle: { ...own, plateNo }, contact: { name: t("name"), phone: c.phone } });
        if (person) Object.assign(body, { person: own, guardianConsent: true, contact: { fatherName: t("fatherName"), motherName: t("motherName"), address: t("address"), phone: c.phone } });
        if (kind === "item") Object.assign(body, { item: own, contact: { name: t("name"), address: t("address"), phone: c.phone } });
        const asset = await securityApi.createAsset(body);
        refreshSecurity();
        onCreated(asset);
      },
      { errorFallback: "Could not save. Please try again." },
    );
  };

  return (
    <SecPage
      title={`Link ${type.title.toLowerCase()}`}
      subtitle={`Step 3 of 3 · QR ${qr.displayCode}`}
      onBack={onBack}
      scrollRef={scrollRef}
      footer={<Button size="lg" icon={ShieldCheck} loading={saving} onPress={submit}>Link this QR</Button>}
      contentStyle={{ paddingHorizontal: 16, paddingTop: 16, gap: 20 }}
    >
      {kind === "vehicle" ? (
        <>
          <Field label="Vehicle type"><ChoiceChips value={own.kind} onChange={put("kind")} options={VEHICLE_KINDS} /></Field>
          <Field label="Vehicle number" error={errors.plateNo}>
            <Input mono spacing={0.75} value={own.plateNo} onChangeText={(v) => put("plateNo")(v.toUpperCase())} placeholder="MH 12 AB 1234" accessibilityLabel="Vehicle number" autoCapitalize="characters" autoCorrect={false} maxLength={16} />
          </Field>
          <Pair>
            <Field label="Colour" optional><Input value={own.color} onChangeText={put("color")} placeholder="White" accessibilityLabel="Colour" maxLength={24} /></Field>
            <Field label="Model" optional><Input value={own.model} onChangeText={put("model")} placeholder="Swift" accessibilityLabel="Model" maxLength={40} /></Field>
          </Pair>
        </>
      ) : null}
      {person ? (
        <>
          <Field label="Name" error={errors.firstName}><Input value={own.firstName} onChangeText={put("firstName")} placeholder="Aarav" accessibilityLabel="Name" autoComplete="off" maxLength={40} /></Field>
          <Field label="Relation" optional><ChoiceChips value={own.relation} onChange={put("relation")} options={RELATIONS} /></Field>
          <Field label="Private notes" optional hint="Allergies, medical needs — for you only."><Input value={own.notes} onChangeText={put("notes")} placeholder="e.g. Asthma, carries inhaler" accessibilityLabel="Private notes" maxLength={200} /></Field>
        </>
      ) : null}
      {kind === "item" ? (
        <>
          <Field label="What is it?"><ChoiceChips value={own.category} onChange={put("category")} options={CATEGORIES} /></Field>
          <Field label="Description" optional><Input value={own.description} onChangeText={put("description")} placeholder="Black backpack, brown Labrador…" accessibilityLabel="Description" maxLength={120} /></Field>
        </>
      ) : null}

      {/* Everything in this box is shown to whoever scans the QR. */}
      <View style={{ gap: 16, borderRadius: 20, padding: 16, backgroundColor: T.sand }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Eye size={14} color={T.ink} />
          <Tx s={13} w="700">Shown to the person who scans</Tx>
        </View>
        <Field label={kind === "item" ? "Item name" : person ? "Name shown" : "Vehicle name"} error={errors.label}>
          <Input value={label} onChangeText={(v) => set("label", v)} placeholder={kind === "item" ? "Black backpack" : person ? "Aarav" : "White Swift"} accessibilityLabel="Name shown when scanned" maxLength={40} />
        </Field>
        {person ? (
          <Pair>
            <Field label="Father's name" error={errors.fatherName}><Input value={c.fatherName} onChangeText={putIn("contact", "fatherName")} accessibilityLabel="Father's name" maxLength={60} /></Field>
            <Field label="Mother's name"><Input value={c.motherName} onChangeText={putIn("contact", "motherName")} accessibilityLabel="Mother's name" maxLength={60} /></Field>
          </Pair>
        ) : (
          <Field label="Owner's name" error={errors.name}><Input value={c.name} onChangeText={putIn("contact", "name")} accessibilityLabel="Owner's name" autoComplete="name" maxLength={60} /></Field>
        )}
        <Field label="Mobile number for the Call button" error={errors.phone}>
          <Input value={c.phone} onChangeText={(v) => putIn("contact", "phone")(v.replace(/\D/g, "").slice(0, 10))} keyboardType="number-pad" placeholder="98765 43210" accessibilityLabel="Mobile number for the Call button" maxLength={10} />
        </Field>
        {kind === "vehicle" ? null : (
          <Field label="Address" error={errors.address}><Input value={c.address} onChangeText={putIn("contact", "address")} placeholder="House no., street, area, city" accessibilityLabel="Address" maxLength={300} /></Field>
        )}
      </View>

      <Field label="Photo" optional><PhotoPicker value={form.photoUrl} onChange={(url) => set("photoUrl", url)} /></Field>

      {person ? (
        <CheckBox checked={form.consent} icon={Check} onPress={() => set("consent", !form.consent)} style={{ borderRadius: 18, borderWidth: 1, borderColor: errors.consent ? "#DC2626" : T.line, backgroundColor: "#fff", padding: 16 }}>
          <Tx s={13} lh={1.375}>{"I am this person's parent or legal guardian, and I consent to showing these details to anyone who scans this QR."}</Tx>
          {errors.consent ? <Tx s={12} c={T.red} style={{ marginTop: 4 }}>{errors.consent}</Tx> : null}
        </CheckBox>
      ) : null}
    </SecPage>
  );
}

const Pair = ({ children }) => <View style={{ flexDirection: "row", gap: 12 }}>{children.map((child, i) => <View key={i} style={{ flex: 1 }}>{child}</View>)}</View>;

function Created({ asset, onAnother }) {
  return (
    <View style={{ flex: 1 }}>
      <SecPage title="QR linked" onBack={() => goTo("/security/tags")}>
        <View style={{ alignItems: "center", paddingHorizontal: 16, paddingTop: 24 }}>
          <QrImage svg={asset.tag?.qrSvg} size={200} style={{ boxShadow: "0px 10px 30px rgba(28,26,23,0.12)" }} />
          <Tx head s={22} w="800" style={{ marginTop: 16, textAlign: "center" }}>{asset.label} is protected</Tx>
          <Tx s={14} mono c={T.soft} style={{ marginTop: 4, letterSpacing: 1.4 }}>{asset.tag?.displayCode}</Tx>
          <Tx s={13} lh={1.625} c={T.soft} style={{ marginTop: 8, maxWidth: 320, textAlign: "center" }}>
            Stick the QR on it now. Anyone who scans it sees the details you entered and can call you — and you get notified with their location.
          </Tx>
        </View>
        <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 24 }}>
          <Button variant="outline" style={{ flex: 1 }} onPress={onAnother}>Link another</Button>
          <Button style={{ flex: 1 }} onPress={() => router.replace(`/security/tags/${asset.id}`)}>View tag</Button>
        </View>
      </SecPage>
      <Confetti />
    </View>
  );
}
