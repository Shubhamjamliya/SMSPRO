import { useEffect, useState } from "react";
import { toast } from "sonner";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import constructionAdminApi from "../services/adminApi";
import BaseLocationField from "../../shared/BaseLocationField";
import { CN_DIALOG_CONTENT_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const EMPTY = {
  businessName: "", ownerName: "", phone: "", gstNumber: "", baseLocation: null, deliveryRadiusKm: "25",
  categories: [], materials: [], brands: [], bank: { accountName: "", accountNumber: "", ifsc: "", upi: "" }, notes: "",
};

const toForm = (s) => (s
  ? {
    ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, s[k] ?? EMPTY[k]])),
    deliveryRadiusKm: String(s.deliveryRadiusKm ?? 25),
    bank: { ...EMPTY.bank, ...(s.bank || {}) },
  }
  : EMPTY);

/** Tap to choose any number of options. */
function Chips({ label, hint, options, chosen, onChange }) {
  if (!options.length) return null;
  const toggle = (value) => onChange(chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value]);
  return (
    <div>
      <p className="text-sm font-medium text-gray-700">{label}</p>
      {hint ? <p className="text-xs text-gray-500">{hint}</p> : null}
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = chosen.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(o.value)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? "border-[#FF6A00] bg-[#FF6A00]/10 text-[#FF6A00]" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"}`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function SupplierDialog({ open, supplier, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [materials, setMaterials] = useState([]);
  const [brands, setBrands] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(toForm(supplier));
    constructionAdminApi.getMaterials().then((r) => setMaterials(Array.isArray(r) ? r : r?.materials || [])).catch(() => setMaterials([]));
    constructionAdminApi.getBrands().then(setBrands).catch(() => setBrands([]));
  }, [open, supplier]);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setBank = (key, value) => setForm((f) => ({ ...f, bank: { ...f.bank, [key]: value } }));

  // A category a supplier already has stays visible even when no material uses it any more.
  const categories = [...new Set([...materials.map((m) => m.category), ...form.categories].filter(Boolean))].sort();
  // A ticked category covers all its materials, so only the others are worth picking one by one.
  const singles = materials.filter((m) => !form.categories.includes(m.category));

  const save = async () => {
    if (!form.businessName.trim()) return toast.error("Enter the business name");
    if (form.phone.replace(/\D/g, "").length < 10) return toast.error("Enter a 10-digit phone number");
    setSaving(true);
    try {
      const saved = supplier
        ? await constructionAdminApi.updateSupplier(supplier._id, form)
        : await constructionAdminApi.createSupplier(form);
      toast.success(supplier ? "Supplier saved" : "Supplier added");
      onSaved?.(saved);
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the supplier"));
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-2xl`}>
        <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
          <DialogTitle className="text-base">{supplier ? "Edit supplier" : "Add supplier"}</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Business name" value={form.businessName} onChange={(e) => set("businessName", e.target.value)} />
            <Input label="Contact person" value={form.ownerName} onChange={(e) => set("ownerName", e.target.value)} />
            <Input label="Phone (also used for WhatsApp)" inputMode="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
            <Input label="GST number (optional)" value={form.gstNumber} onChange={(e) => set("gstNumber", e.target.value.toUpperCase())} />
          </div>
          <Chips
            label="What they sell"
            hint="A category covers every material in it."
            options={categories.map((c) => ({ value: c, label: c }))}
            chosen={form.categories}
            onChange={(v) => set("categories", v)}
          />
          <Chips label="Single materials" options={singles.map((m) => ({ value: m._id, label: m.name }))} chosen={form.materials} onChange={(v) => set("materials", v)} />
          <Chips label="Brands they keep" options={brands.map((b) => ({ value: b._id, label: b.name }))} chosen={form.brands} onChange={(v) => set("brands", v)} />
          <div>
            <p className="mb-1.5 text-sm font-medium text-gray-700">Shop location</p>
            <BaseLocationField value={form.baseLocation} onChange={(v) => set("baseLocation", v)} disabled={saving} />
          </div>
          <Input label="Delivers up to (km)" type="number" min={1} max={1000} value={form.deliveryRadiusKm} onChange={(e) => set("deliveryRadiusKm", e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Account name" value={form.bank.accountName} onChange={(e) => setBank("accountName", e.target.value)} />
            <Input label="Account number" value={form.bank.accountNumber} onChange={(e) => setBank("accountNumber", e.target.value)} />
            <Input label="IFSC" value={form.bank.ifsc} onChange={(e) => setBank("ifsc", e.target.value.toUpperCase())} />
            <Input label="UPI" value={form.bank.upi} onChange={(e) => setBank("upi", e.target.value)} />
          </div>
          {supplier?.documents?.length ? (
            <div className="text-sm">
              <p className="mb-1 font-medium text-gray-700">Papers they uploaded</p>
              {supplier.documents.map((d) => <a key={d.type} href={d.url} target="_blank" rel="noopener noreferrer" className="mr-3 font-semibold text-[#FF6A00] hover:underline">{d.type}</a>)}
            </div>
          ) : null}
          <label className="block text-sm">
            <span className="mb-1.5 block text-sm font-medium text-gray-700">Office notes</span>
            <Textarea rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
          </label>
        </div>
        <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button isLoading={saving} onClick={save}>{supplier ? "Save changes" : "Add supplier"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
