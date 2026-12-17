import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import { Bike, Car, Check, ChevronRight, Eye, IdCard, Package, QrCode, ScanLine, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "@core/context/AuthContext";
import { securityApi, errorMessage } from "../services/api";
import PhotoPicker from "../components/PhotoPicker";
import QrScanner, { codeFromQrText } from "../components/QrScanner";
import { Button, Card, ChoiceChips, Field, QrImage, SecurityShell, T, TextInput, TopBar } from "../components/ui";

/**
 * Link a printed Shuzox QR to an item, vehicle or family member.
 * Step 1 what · Step 2 scan the QR · Step 3 the details people see when they scan it.
 * One QR protects one thing, and stays linked; the details can be edited later.
 */

const TYPES = [
  { value: "vehicle", title: "Vehicle", text: "Car, bike or scooter. People who scan see the vehicle number and can call you.", icon: Car, tint: "#E6EEF7", ink: "#1F4E85" },
  { value: "person", title: "Family member", text: "A child or elder without a phone. People who scan see the parents' names and can call you.", icon: Users, tint: "#FBEADF", ink: "#9A4A16" },
  { value: "item", title: "Item or pet", text: "Bag, keys, wallet, gadget or your pet's collar.", icon: Package, tint: "#E7F2EA", ink: "#2C6B40" },
];

const VEHICLE_KINDS = [
  { value: "car", label: "Car", icon: Car },
  { value: "bike", label: "Bike", icon: Bike },
  { value: "scooter", label: "Scooter", icon: Bike },
  { value: "other", label: "Other" },
];
const RELATIONS = ["Son", "Daughter", "Mother", "Father", "Grandparent", "Other"].map((r) => ({ value: r, label: r }));
const ITEM_CATEGORIES = [
  { value: "pet", label: "Pet" },
  { value: "bag", label: "Bag" },
  { value: "keys", label: "Keys" },
  { value: "wallet", label: "Wallet" },
  { value: "gadget", label: "Gadget" },
  { value: "other", label: "Other" },
];

const initialForm = (user) => ({
  label: "",
  photoUrl: "",
  vehicle: { kind: "car", plateNo: "", color: "", make: "", model: "" },
  person: { firstName: "", relation: "", notes: "" },
  item: { category: "pet", description: "" },
  contact: {
    name: user?.name || "",
    phone: String(user?.phone || "").replace(/\D/g, "").slice(-10),
    address: "",
    fatherName: "",
    motherName: "",
  },
  guardianConsent: false,
});

const suggestLabel = (type, f) => {
  if (type === "vehicle") {
    const v = f.vehicle;
    const name = [v.color, v.model || v.make].filter(Boolean).join(" ");
    return name || (v.kind === "car" ? "My car" : v.kind === "bike" ? "My bike" : v.kind === "scooter" ? "My scooter" : "My vehicle");
  }
  if (type === "person") return f.person.firstName || "";
  return "";
};

const PHONE_RX = /^[6-9]\d{9}$/;

/** Step 2: scan the printed QR (or type its code) and check it is still free. */
function ScanStep({ onReady }) {
  const [manual, setManual] = useState("");
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState("");
  const [scanKey, setScanKey] = useState(0);

  const check = async (code) => {
    if (!code) return;
    setChecking(true);
    setProblem("");
    try {
      const preview = await securityApi.claimPreview(code);
      if (preview.state === "available") onReady(preview);
      else setProblem(preview.message);
    } catch (e) {
      setProblem(errorMessage(e, "Could not check this QR"));
    } finally {
      setChecking(false);
      setScanKey((k) => k + 1); // restart the camera for another try
    }
  };

  return (
    <div className="space-y-4 px-4 pt-4">
      <div className="rounded-[20px] p-4" style={{ backgroundColor: "#F3EFE8" }}>
        <p className="flex items-center gap-2 text-[14px] font-bold">
          <ScanLine size={17} /> Scan your Shuzox QR
        </p>
        <p className="mt-1 text-[12.5px] leading-snug" style={{ color: T.inkSoft }}>
          Use a new QR sticker you got from us. Once linked, it stays with this item for good.
        </p>
      </div>
      {checking ? (
        <div className="flex aspect-square w-full max-w-[320px] items-center justify-center rounded-[22px] bg-black/80 text-white mx-auto">Checking…</div>
      ) : (
        <QrScanner key={scanKey} onCode={check} prompt="Point the camera at the new QR sticker" />
      )}
      {problem ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-800">{problem}</p> : null}
      <Field label="Or type the code printed under the QR">
        <div className="flex gap-2">
          <TextInput
            value={manual}
            onChange={(e) => setManual(e.target.value.toUpperCase())}
            placeholder="7K2M-9XPA-Q3TD"
            className="font-mono tracking-wider"
            maxLength={16}
          />
          <Button variant="outline" onClick={() => check(codeFromQrText(manual))} disabled={checking || !codeFromQrText(manual)}>
            Check
          </Button>
        </div>
      </Field>
    </div>
  );
}

export default function AddAsset() {
  const navigate = useNavigate();
  const { user } = useAuth() || {};
  const [params, setParams] = useSearchParams();
  const type = TYPES.some((t) => t.value === params.get("type")) ? params.get("type") : null;
  const codeParam = codeFromQrText(params.get("code") || "");
  const [qr, setQr] = useState(null); // { code, displayCode } once checked
  const [form, setForm] = useState(() => initialForm(user));
  const [labelTouched, setLabelTouched] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(null);

  // Arrived from the scan page with a code: check it straight away.
  useEffect(() => {
    if (!codeParam || qr) return;
    securityApi
      .claimPreview(codeParam)
      .then((preview) => (preview.state === "available" ? setQr(preview) : toast.error(preview.message)))
      .catch((e) => toast.error(errorMessage(e, "Could not check this QR")));
  }, [codeParam]);

  const set = (group, key, value) =>
    setForm((f) => (group ? { ...f, [group]: { ...f[group], [key]: value } } : { ...f, [key]: value }));
  const setContact = (key) => (e) => set("contact", key, key === "phone" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value);

  const label = labelTouched ? form.label : suggestLabel(type, form);
  const meta = useMemo(() => TYPES.find((t) => t.value === type), [type]);

  const validate = () => {
    const e = {};
    const c = form.contact;
    if (!label.trim()) e.label = type === "item" ? "What is it called?" : "Give it a name people will see when they scan";
    if (!PHONE_RX.test(c.phone)) e.phone = "Enter a valid 10-digit mobile number";
    if (type === "vehicle") {
      if (!/^[A-Z0-9]{4,12}$/.test(form.vehicle.plateNo.replace(/[\s-]/g, ""))) e.plateNo = "Enter a valid vehicle number";
      if (c.name.trim().length < 2) e.name = "Enter the owner's name";
    }
    if (type === "item") {
      if (c.name.trim().length < 2) e.name = "Enter the owner's name";
      if (c.address.trim().length < 5) e.address = "Enter the address";
    }
    if (type === "person") {
      if (!form.person.firstName.trim()) e.firstName = "Name is required";
      if (c.fatherName.trim().length < 2 && c.motherName.trim().length < 2) e.fatherName = "Enter the father's or mother's name";
      if (c.address.trim().length < 5) e.address = "Enter the address";
      if (!form.guardianConsent) e.consent = "Please confirm you are the parent or guardian";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const c = form.contact;
      const body = { type, code: qr.code, label: label.trim(), photoUrl: form.photoUrl || undefined };
      if (type === "vehicle") {
        body.vehicle = { ...form.vehicle, plateNo: form.vehicle.plateNo.replace(/[\s-]/g, "").toUpperCase() };
        body.contact = { name: c.name.trim(), phone: c.phone };
      }
      if (type === "person") {
        body.person = form.person;
        body.guardianConsent = true;
        body.contact = { fatherName: c.fatherName.trim(), motherName: c.motherName.trim(), address: c.address.trim(), phone: c.phone };
      }
      if (type === "item") {
        body.item = form.item;
        body.contact = { name: c.name.trim(), address: c.address.trim(), phone: c.phone };
      }
      const asset = await securityApi.createAsset(body);
      setCreated(asset);
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.35 }, colors: ["#C9A04A", "#1C1A17", "#E8C27A"] });
    } catch (e) {
      toast.error(errorMessage(e, "Could not save. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  // ---------- Done ----------
  if (created) {
    return (
      <SecurityShell>
        <TopBar title="QR linked" backTo="/security/tags" />
        <div className="px-4 pt-6 text-center">
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mx-auto w-fit">
            <QrImage svg={created.tag?.qrSvg} size={200} className="shadow-[0_10px_30px_rgba(28,26,23,0.12)]" />
          </motion.div>
          <p className="mt-4 text-[22px] font-extrabold" style={{ fontFamily: T.heading }}>
            {created.label} is protected
          </p>
          <p className="mt-1 font-mono text-[14px] tracking-widest" style={{ color: T.inkSoft }}>
            {created.tag?.displayCode}
          </p>
          <p className="mx-auto mt-2 max-w-[320px] text-[13px] leading-relaxed" style={{ color: T.inkSoft }}>
            Stick the QR on it now. Anyone who scans it sees the details you entered and can call you — and you get notified with their location.
          </p>
        </div>
        <div className="flex gap-2 px-4 pt-6">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => {
              setCreated(null);
              setQr(null);
              setForm(initialForm(user));
              setLabelTouched(false);
              setParams({});
            }}
          >
            Link another
          </Button>
          <Button className="flex-1" onClick={() => navigate(`/security/tags/${created.id}`, { replace: true })}>
            View tag
          </Button>
        </div>
      </SecurityShell>
    );
  }

  // ---------- Step 1: choose a type ----------
  if (!type) {
    return (
      <SecurityShell>
        <TopBar title="Link a QR" subtitle="Step 1 of 3 · What will you stick it on?" backTo="/security/tags" />
        <div className="space-y-2.5 px-4 pt-4">
          {qr ? (
            <p className="flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-[13px]" style={{ border: `1px solid ${T.line}` }}>
              <QrCode size={16} /> QR <span className="font-mono font-semibold tracking-wider">{qr.displayCode}</span> is ready to link
            </p>
          ) : null}
          {TYPES.map((t, i) => (
            <motion.div key={t.value} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Card onClick={() => setParams({ type: t.value, ...(codeParam ? { code: codeParam } : {}) })} className="flex items-center gap-4 p-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: t.tint, color: t.ink }}>
                  <t.icon size={26} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-bold" style={{ fontFamily: T.heading }}>{t.title}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-snug" style={{ color: T.inkSoft }}>{t.text}</span>
                </span>
                <ChevronRight size={18} style={{ color: T.inkSoft }} />
              </Card>
            </motion.div>
          ))}
          <Card onClick={() => navigate("/security/drivers?invite=1")} className="flex items-center gap-4 p-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: "#EDE6F6", color: "#5B3E96" }}>
              <IdCard size={26} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-bold" style={{ fontFamily: T.heading }}>Driver</span>
              <span className="mt-0.5 block text-[12.5px] leading-snug" style={{ color: T.inkSoft }}>
                Invite your hired driver. They get a verified pass and share live location on duty.
              </span>
            </span>
            <ChevronRight size={18} style={{ color: T.inkSoft }} />
          </Card>
        </div>
      </SecurityShell>
    );
  }

  // ---------- Step 2: scan ----------
  if (!qr) {
    return (
      <SecurityShell>
        <TopBar title={`Link ${meta.title.toLowerCase()}`} subtitle="Step 2 of 3 · Scan the QR" onBack={() => setParams({})} />
        <ScanStep onReady={setQr} />
      </SecurityShell>
    );
  }

  // ---------- Step 3: details ----------
  const c = form.contact;
  return (
    <SecurityShell>
      <TopBar title={`Link ${meta.title.toLowerCase()}`} subtitle={`Step 3 of 3 · QR ${qr.displayCode}`} onBack={() => setQr(null)} />

      <AnimatePresence mode="wait">
        <motion.div key={type} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} className="space-y-5 px-4 pt-4">
          {type === "vehicle" ? (
            <>
              <Field label="Vehicle type" as="div">
                <ChoiceChips value={form.vehicle.kind} onChange={(v) => set("vehicle", "kind", v)} options={VEHICLE_KINDS} />
              </Field>
              <Field label="Vehicle number" error={errors.plateNo}>
                <TextInput
                  value={form.vehicle.plateNo}
                  onChange={(e) => set("vehicle", "plateNo", e.target.value.toUpperCase())}
                  placeholder="MH 12 AB 1234"
                  autoCapitalize="characters"
                  className="font-mono tracking-wider"
                  maxLength={16}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Colour" optional>
                  <TextInput value={form.vehicle.color} onChange={(e) => set("vehicle", "color", e.target.value)} placeholder="White" maxLength={24} />
                </Field>
                <Field label="Model" optional>
                  <TextInput value={form.vehicle.model} onChange={(e) => set("vehicle", "model", e.target.value)} placeholder="Swift" maxLength={40} />
                </Field>
              </div>
            </>
          ) : null}

          {type === "person" ? (
            <>
              <Field label="Name" error={errors.firstName}>
                <TextInput value={form.person.firstName} onChange={(e) => set("person", "firstName", e.target.value)} placeholder="Aarav" maxLength={40} autoComplete="off" />
              </Field>
              <Field label="Relation" optional as="div">
                <ChoiceChips value={form.person.relation} onChange={(v) => set("person", "relation", v)} options={RELATIONS} />
              </Field>
              <Field label="Private notes" optional hint="Allergies, medical needs — for you only.">
                <TextInput value={form.person.notes} onChange={(e) => set("person", "notes", e.target.value)} placeholder="e.g. Asthma, carries inhaler" maxLength={200} />
              </Field>
            </>
          ) : null}

          {type === "item" ? (
            <>
              <Field label="What is it?" as="div">
                <ChoiceChips value={form.item.category} onChange={(v) => set("item", "category", v)} options={ITEM_CATEGORIES} />
              </Field>
              <Field label="Description" optional>
                <TextInput value={form.item.description} onChange={(e) => set("item", "description", e.target.value)} placeholder="Black backpack, brown Labrador…" maxLength={120} />
              </Field>
            </>
          ) : null}

          {/* Everything in this box is shown to whoever scans the QR */}
          <div className="space-y-4 rounded-[20px] p-4" style={{ backgroundColor: "#F3EFE8" }}>
            <p className="flex items-center gap-1.5 text-[13px] font-bold">
              <Eye size={14} /> Shown to the person who scans
            </p>
            <Field label={type === "item" ? "Item name" : type === "person" ? "Name shown" : "Vehicle name"} error={errors.label}>
              <TextInput
                value={label}
                onChange={(e) => {
                  setLabelTouched(true);
                  set(null, "label", e.target.value);
                }}
                placeholder={type === "item" ? "Black backpack" : type === "person" ? "Aarav" : "White Swift"}
                maxLength={40}
              />
            </Field>
            {type === "person" ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Father's name" error={errors.fatherName}>
                  <TextInput value={c.fatherName} onChange={setContact("fatherName")} maxLength={60} />
                </Field>
                <Field label="Mother's name">
                  <TextInput value={c.motherName} onChange={setContact("motherName")} maxLength={60} />
                </Field>
              </div>
            ) : (
              <Field label="Owner's name" error={errors.name}>
                <TextInput value={c.name} onChange={setContact("name")} maxLength={60} autoComplete="name" />
              </Field>
            )}
            <Field label="Mobile number for the Call button" error={errors.phone}>
              <TextInput value={c.phone} onChange={setContact("phone")} inputMode="numeric" placeholder="98765 43210" maxLength={10} />
            </Field>
            {type !== "vehicle" ? (
              <Field label="Address" error={errors.address}>
                <TextInput value={c.address} onChange={setContact("address")} placeholder="House no., street, area, city" maxLength={300} />
              </Field>
            ) : null}
          </div>

          <Field label="Photo" optional as="div">
            <PhotoPicker value={form.photoUrl} onChange={(url) => set(null, "photoUrl", url)} />
          </Field>

          {type === "person" ? (
            <button
              type="button"
              onClick={() => set(null, "guardianConsent", !form.guardianConsent)}
              className="flex w-full items-start gap-3 rounded-[18px] bg-white p-4 text-left"
              style={{ border: `1px solid ${errors.consent ? "#DC2626" : T.line}` }}
            >
              <span
                className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
                style={{ backgroundColor: form.guardianConsent ? T.ink : "#fff", border: `1.5px solid ${form.guardianConsent ? T.ink : "#CFC5B7"}` }}
              >
                {form.guardianConsent ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
              </span>
              <span className="text-[13px] leading-snug">
                I am this person's parent or legal guardian, and I consent to showing these details to anyone who scans this QR.
                {errors.consent ? <span className="mt-1 block text-[12px] text-red-700">{errors.consent}</span> : null}
              </span>
            </button>
          ) : null}
        </motion.div>
      </AnimatePresence>

      <div className="sticky bottom-0 mt-6 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3" style={{ background: "linear-gradient(to top, var(--app-bg,#FBF8F3) 70%, transparent)" }}>
        <Button size="lg" className="w-full" icon={ShieldCheck} loading={saving} onClick={submit}>
          Link this QR
        </Button>
      </div>
    </SecurityShell>
  );
}
