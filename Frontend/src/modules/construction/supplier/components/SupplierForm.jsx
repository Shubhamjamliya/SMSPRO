import { useEffect, useState } from "react";
import { toast } from "sonner";
import BaseLocationField from "../../shared/BaseLocationField";
import { DocumentPicker } from "../../shared/FilePicker";
import supplierApi, { errorMessage } from "../supplierApi";

const box = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-orange-500";

function Text({ label, value, onChange, ...rest }) {
  return (
    <label className="block text-sm font-medium text-gray-700">
      {label}
      <input className={`${box} mt-1`} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
    </label>
  );
}

function Choices({ label, options, chosen, onChange }) {
  if (!options.length) return null;
  return (
    <div>
      <p className="text-sm font-medium text-gray-700">{label}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = chosen.includes(o.value);
          return (
            <button key={o.value} type="button" aria-pressed={on} onClick={() => onChange(on ? chosen.filter((v) => v !== o.value) : [...chosen, o.value])}
              className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold ${on ? "border-orange-500 bg-orange-50 text-orange-700" : "border-gray-300 bg-white text-gray-600"}`}>
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The supplier's own details: used to register (with papers) and later to keep them up to date. */
export default function SupplierForm({ supplier, withDocuments = false, submitLabel, onSubmit }) {
  const [options, setOptions] = useState(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    businessName: supplier.status === "registering" ? "" : supplier.businessName,
    ownerName: supplier.ownerName,
    gstNumber: supplier.gstNumber,
    baseLocation: supplier.baseLocation,
    deliveryRadiusKm: String(supplier.deliveryRadiusKm || 25),
    categories: supplier.categories,
    materials: supplier.materials,
    brands: supplier.brands,
    bank: { accountName: "", accountNumber: "", ifsc: "", upi: "", ...supplier.bank },
    documents: supplier.documents,
  });

  const loadOptions = () => {
    setFailed(false);
    supplierApi.getOptions().then(setOptions).catch(() => setFailed(true));
  };
  useEffect(loadOptions, []);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setBank = (key, value) => setForm((f) => ({ ...f, bank: { ...f.bank, [key]: value } }));

  if (failed) return <button type="button" onClick={loadOptions} className="w-full rounded-xl border border-gray-300 bg-white py-3 text-sm font-semibold text-gray-700">Could not load the form. Try again</button>;
  if (!options) return <div className="h-60 animate-pulse rounded-2xl bg-gray-100" />;

  const categories = [...new Set([...options.materials.map((m) => m.category), ...form.categories])].filter(Boolean).sort();
  const singles = options.materials.filter((m) => !form.categories.includes(m.category));

  const submit = async (event) => {
    event.preventDefault();
    if (!form.businessName.trim()) return toast.error("Enter your business name");
    if (!Number.isFinite(form.baseLocation?.lat)) return toast.error("Pin your shop on the map");
    if (!form.categories.length && !form.materials.length) return toast.error("Choose what you sell");
    if (withDocuments) {
      const missing = options.documents.filter((type) => !form.documents.some((d) => d.type === type));
      if (missing.length) return toast.error(`Please add: ${missing.join(", ")}`);
    }
    setSaving(true);
    try {
      const { documents, ...details } = form;
      await onSubmit(withDocuments ? { ...details, documents } : details);
    } catch (error) {
      toast.error(errorMessage(error, "Could not save. Please try again."));
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  return (
    <form onSubmit={submit} className="space-y-5 rounded-2xl border border-gray-200 bg-white p-4">
      <Text label="Business name" value={form.businessName} onChange={(v) => set("businessName", v)} />
      <Text label="Your name" value={form.ownerName} onChange={(v) => set("ownerName", v)} />
      <Text label="GST number (optional)" value={form.gstNumber} onChange={(v) => set("gstNumber", v.toUpperCase())} />
      <Choices label="What do you sell?" options={categories.map((c) => ({ value: c, label: c }))} chosen={form.categories} onChange={(v) => set("categories", v)} />
      <Choices label="Or only these materials" options={singles.map((m) => ({ value: m.id, label: m.name }))} chosen={form.materials} onChange={(v) => set("materials", v)} />
      <Choices label="Brands you keep" options={options.brands.map((b) => ({ value: b.id, label: b.name }))} chosen={form.brands} onChange={(v) => set("brands", v)} />
      <div>
        <p className="mb-1.5 text-sm font-medium text-gray-700">Where is your shop?</p>
        <BaseLocationField value={form.baseLocation} onChange={(v) => set("baseLocation", v)} />
      </div>
      <Text label="How far do you deliver? (km)" inputMode="numeric" value={form.deliveryRadiusKm} onChange={(v) => set("deliveryRadiusKm", v)} />
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-gray-900">Where should we pay you?</legend>
        <Text label="Account name" value={form.bank.accountName} onChange={(v) => setBank("accountName", v)} />
        <Text label="Account number" inputMode="numeric" value={form.bank.accountNumber} onChange={(v) => setBank("accountNumber", v)} />
        <Text label="IFSC" value={form.bank.ifsc} onChange={(v) => setBank("ifsc", v.toUpperCase())} />
        <Text label="UPI" value={form.bank.upi} onChange={(v) => setBank("upi", v)} />
      </fieldset>
      {withDocuments ? options.documents.map((type) => (
        <DocumentPicker
          key={type}
          label={type}
          required
          folder="construction/suppliers"
          value={form.documents.find((d) => d.type === type)?.url || ""}
          onChange={(url) => setForm((f) => ({ ...f, documents: [...f.documents.filter((d) => d.type !== type), { type, url }] }))}
        />
      )) : null}
      <button type="submit" disabled={saving} className="w-full rounded-xl bg-orange-600 py-3.5 text-[15px] font-semibold text-white disabled:opacity-50">
        {saving ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
