import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Info, Save } from "lucide-react";
import { PageHeader, SectionCard } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import constructionAdminApi from "../services/adminApi";
import { CN_ADMIN_PAGE_CLASS, CN_ADMIN_SELECT_CLASS } from "../utils/adminTheme";
import SelectBox from "../components/SelectBox";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const SEGMENTS = [
  { value: "residential", label: "Residential" },
  { value: "commercial", label: "Commercial" },
  { value: "budget_service", label: "Budget friendly" },
];

const TERMS = [
  ["contractor", "When the contractor supplies material"],
  ["company", "When the company supplies material"],
  ["customer", "When the customer buys material"],
];

function Hint({ children }) {
  return (
    <span className="mt-1 flex gap-1.5 text-xs font-normal leading-relaxed text-gray-500">
      <Info className="mt-0.5 h-3 w-3 shrink-0 text-gray-400" />
      <span>{children}</span>
    </span>
  );
}

function Check({ label, checked, onChange, hint }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <input
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-[#FF6A00] focus:ring-[#FF6A00]/30"
      />
      <span className="text-sm font-medium text-gray-700">
        {label}
        {hint ? <Hint>{hint}</Hint> : null}
      </span>
    </label>
  );
}

const ruleFor = (supply, segment) => ({
  companyEnabled: false,
  customerEnabled: false,
  defaultSupplier: "contractor",
  ...((supply.rules || []).find((r) => r.segment === segment) || {}),
  segment,
});

/** Who buys the material on a job, and the office's rules for it. Changes reach new quotations only. */
export default function MaterialSupplySettings() {
  const [supply, setSupply] = useState(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState("");

  const load = () => {
    setFailed(false);
    constructionAdminApi
      .getSettings()
      .then((s) => setSupply(s?.materialSupply || {}))
      .catch((error) => {
        setFailed(true);
        toast.error(errorMessage(error, "Could not load material supply settings"));
      });
  };
  useEffect(load, []);

  const set = (patch) => setSupply((s) => ({ ...s, ...patch }));

  const setRule = (segment, patch) => {
    const next = { ...ruleFor(supply, segment), ...patch };
    // Switching a supplier off cannot leave it as the default.
    if (next.defaultSupplier !== "contractor" && !next[`${next.defaultSupplier}Enabled`]) next.defaultSupplier = "contractor";
    set({ rules: SEGMENTS.map((s) => (s.value === segment ? next : ruleFor(supply, s.value))) });
  };

  /** Only the saved card's fields are taken from the answer, so edits waiting in the other cards survive. */
  const save = async (card, keys, request) => {
    setSaving(card);
    try {
      const saved = await request();
      set(Object.fromEntries(keys.map((k) => [k, saved?.[k]])));
      toast.success("Saved. New quotations will use this.");
    } catch (error) {
      toast.error(errorMessage(error, "Could not save"));
    } finally {
      setSaving("");
    }
  };

  const saveSection = (card, keys) =>
    save(card, keys, async () => {
      const patch = Object.fromEntries(keys.map((k) => [k, supply[k]]));
      return (await constructionAdminApi.updateSettings({ materialSupply: patch }))?.materialSupply;
    });

  const saveMoney = () => {
    const keys = ["discountBearer", "contractorSeesCompanyPrices", "commissionOnCompanyMaterial", "fundedWarningPercent", "minMarginPercent", "bookingAdvancePercent"];
    return save("money", keys, () =>
      constructionAdminApi.updateMaterialSupplyMoney({
        discountBearer: supply.discountBearer || "shared",
        contractorSeesCompanyPrices: supply.contractorSeesCompanyPrices === true,
        commissionOnCompanyMaterial: supply.commissionOnCompanyMaterial === true,
        fundedWarningPercent: supply.fundedWarningPercent ?? 100,
        minMarginPercent: supply.minMarginPercent ?? 0,
        bookingAdvancePercent: supply.bookingAdvancePercent ?? 0,
      }));
  };

  const saveButton = (card, onClick) => (
    <Button size="sm" isLoading={saving === card} disabled={Boolean(saving) && saving !== card} onClick={onClick}>
      <Save className="mr-1.5 h-3.5 w-3.5" /> Save
    </Button>
  );

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Construction · Configuration"
        title="Material Supply"
        description="Who buys the material on a job: the contractor, the company or the customer. Changes apply to new quotations only; agreed prices and contractor pay never change."
      />

      {failed ? <Button variant="outline" size="sm" onClick={load}>Try again</Button> : null}
      {!supply && !failed ? <div className="h-40 animate-pulse rounded-xl border border-gray-200 bg-gray-50" /> : null}

      {supply ? (
        <>
          <SectionCard
            title="Who can supply material"
            subtitle="Set for each kind of project. The contractor can always supply. AMC is not affected."
            action={saveButton("rules", () => saveSection("rules", ["rules", "askCustomerAtBooking", "contractorSuggestions"]))}
          >
            <div className="space-y-3">
              {SEGMENTS.map((s) => {
                const rule = ruleFor(supply, s.value);
                return (
                  <div key={s.value} className="grid items-center gap-3 rounded-xl border border-gray-200 p-3 sm:grid-cols-[140px_1fr_1fr_220px]">
                    <p className="text-sm font-semibold text-gray-900">{s.label}</p>
                    <Check label="Company can supply" checked={rule.companyEnabled} onChange={(v) => setRule(s.value, { companyEnabled: v })} />
                    <Check label="Customer can supply" checked={rule.customerEnabled} onChange={(v) => setRule(s.value, { customerEnabled: v })} />
                    <label className="block text-xs font-medium text-gray-600">
                      <span className="mb-1 block">Usual supplier</span>
                      <SelectBox
                        className={CN_ADMIN_SELECT_CLASS}
                        value={rule.defaultSupplier}
                        onChange={(e) => setRule(s.value, { defaultSupplier: e.target.value })}
                      >
                        <option value="contractor">Contractor</option>
                        {rule.companyEnabled ? <option value="company">Company</option> : null}
                        {rule.customerEnabled ? <option value="customer">Customer</option> : null}
                      </SelectBox>
                    </label>
                  </div>
                );
              })}
              <Check
                label="Ask the customer &quot;with or without material&quot; when they book"
                checked={supply.askCustomerAtBooking !== false}
                onChange={(v) => set({ askCustomerAtBooking: v })}
                hint="Asked only where the customer can supply. With material starts the quotation with the company supplying (or the contractor, if the company can't). The office can always change it."
              />
              <Check
                label="Let the contractor suggest who supplies each material"
                checked={supply.contractorSuggestions !== false}
                onChange={(v) => set({ contractorSuggestions: v })}
                hint="Shown in the site visit report. The office always decides in the quotation."
              />
            </div>
          </SectionCard>

          <SectionCard
            title="Money"
            subtitle="Used when the company supplies material. Needs the payments permission to change."
            action={saveButton("money", saveMoney)}
          >
            <div className="space-y-4">
              <label className="block max-w-md text-sm font-medium text-gray-700">
                <span className="mb-1.5 block">Who carries a discount</span>
                <SelectBox
                  className={CN_ADMIN_SELECT_CLASS}
                  value={supply.discountBearer || "shared"}
                  onChange={(e) => set({ discountBearer: e.target.value })}
                >
                  <option value="shared">Shared between contractor and company</option>
                  <option value="company">Company only</option>
                </SelectBox>
                <Hint>Shared: each side gives up the same percentage of its part. Company only: the contractor's part is not reduced.</Hint>
              </label>
              <Check
                label="Show the contractor the price of company material"
                checked={supply.contractorSeesCompanyPrices}
                onChange={(v) => set({ contractorSeesCompanyPrices: v })}
                hint="Off: they see the item and quantity, and what they will earn. On: the quotation also shows them what the customer pays."
              />
              <Check
                label="Count company material in the contractor's commission"
                checked={supply.commissionOnCompanyMaterial}
                onChange={(v) => set({ commissionOnCompanyMaterial: v })}
                hint="Off: commission is only on the contractor's own part. On: it is worked out on the whole stage, so the contractor pays more."
              />
              <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
                <div>
                  <Input label="Warn until the customer has paid (% of supplier orders)" type="number" min={0} max={100} value={supply.fundedWarningPercent ?? 100} onChange={(e) => set({ fundedWarningPercent: e.target.value })} />
                  <Hint>Warns when you would be buying with your own money. 0 = never warn.</Hint>
                </div>
                <div>
                  <Input label="Warn below this margin (%)" type="number" min={0} max={100} value={supply.minMarginPercent ?? 0} onChange={(e) => set({ minMarginPercent: e.target.value })} />
                  <Hint>0 = warn only when an order loses money.</Hint>
                </div>
                <div>
                  <Input label="Advance on a customer's material booking (%)" type="number" min={0} max={100} value={supply.bookingAdvancePercent ?? 0} onChange={(e) => set({ bookingAdvancePercent: e.target.value })} />
                  <Hint>Suppliers get their orders once this is paid. 0 = as soon as the customer accepts.</Hint>
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Supplier orders and deliveries"
            subtitle="What is sent to a supplier, and what is asked when material arrives."
            action={saveButton("orders", () => saveSection("orders", ["orderMessage", "orderTerms", "deliveryIssueReasons", "deliveryPhotoRequired", "recipeWastagePercent"]))}
          >
            <div className="grid gap-4 lg:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1.5 block text-sm font-medium text-gray-700">WhatsApp message</span>
                <Textarea rows={11} maxLength={2000} value={supply.orderMessage || ""} onChange={(e) => set({ orderMessage: e.target.value })} />
                <Hint>Filled in for each order: {"{supplierName} {orderNumber} {items} {deliveryAddress} {deliveryDate} {siteContact} {total} {notes}"}</Hint>
              </label>
              <div className="space-y-4">
                <label className="block text-sm">
                  <span className="mb-1.5 block text-sm font-medium text-gray-700">Terms on the order PDF</span>
                  <Textarea rows={5} maxLength={3000} value={supply.orderTerms || ""} onChange={(e) => set({ orderTerms: e.target.value })} />
                </label>
                <label className="block text-sm">
                  <span className="mb-1.5 block text-sm font-medium text-gray-700">Delivery problems to choose from (one per line)</span>
                  <Textarea rows={4} value={(supply.deliveryIssueReasons || []).join("\n")} onChange={(e) => set({ deliveryIssueReasons: e.target.value.split("\n") })} />
                </label>
                <div>
                  <Input label="Extra for waste on recipe materials (%)" type="number" min={0} max={50} value={supply.recipeWastagePercent ?? 5} onChange={(e) => set({ recipeWastagePercent: e.target.value })} />
                  <Hint>Added to the cement, steel and so on worked out from your rate card recipes. Used by new quotations.</Hint>
                </div>
                <Check
                  label="The contractor must add a photo of each delivery"
                  checked={supply.deliveryPhotoRequired !== false}
                  onChange={(v) => set({ deliveryPhotoRequired: v })}
                  hint="The office can always record a delivery without a photo."
                />
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Customers' material bookings"
            subtitle="Ask nearby suppliers for a price when a customer books material. You always choose the supplier and send the quotation."
            action={saveButton("bookings", () => saveSection("bookings", ["sendBookingsToSuppliers", "supplierSearchKm", "suppliersPerRound", "supplierRounds", "supplierReplyHours", "supplierReplySort"]))}
          >
            <Check
              label="Ask suppliers automatically"
              checked={supply.sendBookingsToSuppliers}
              onChange={(v) => set({ sendBookingsToSuppliers: v })}
              hint="Off: you can still ask them with a button on each request."
            />
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input label="Search within (km)" type="number" min={1} max={500} value={supply.supplierSearchKm ?? 10} onChange={(e) => set({ supplierSearchKm: e.target.value })} />
              <Input label="Suppliers asked for each item, per round" type="number" min={1} max={20} value={supply.suppliersPerRound ?? 5} onChange={(e) => set({ suppliersPerRound: e.target.value })} />
              <Input label="Rounds before it comes to you" type="number" min={1} max={10} value={supply.supplierRounds ?? 2} onChange={(e) => set({ supplierRounds: e.target.value })} />
              <Input label="Hours to answer" type="number" min={1} max={72} value={supply.supplierReplyHours ?? 2} onChange={(e) => set({ supplierReplyHours: e.target.value })} />
              <label className="block text-sm font-medium text-gray-700">
                <span className="mb-1.5 block">Show first</span>
                <SelectBox className={CN_ADMIN_SELECT_CLASS} value={supply.supplierReplySort || "price"} onChange={(e) => set({ supplierReplySort: e.target.value })}>
                  <option value="price">Lowest price</option>
                  <option value="distance">Nearest supplier</option>
                  <option value="date">Earliest delivery</option>
                </SelectBox>
                <Hint>Also decides who is next when a supplier declines an order.</Hint>
              </label>
            </div>
          </SectionCard>

          <SectionCard
            title="Supplier app"
            subtitle="Suppliers you have added can already sign in with their phone number. You always approve who gets orders."
            action={saveButton("app", () => saveSection("app", ["selfRegistration", "supplierDocuments"]))}
          >
            <div className="grid gap-4 lg:grid-cols-2">
              <Check
                label="Let new suppliers register themselves"
                checked={supply.selfRegistration}
                onChange={(v) => set({ selfRegistration: v })}
                hint="Off: only the shops you add can sign in."
              />
              <label className="block text-sm">
                <span className="mb-1.5 block text-sm font-medium text-gray-700">Papers they must upload (one per line)</span>
                <Textarea rows={3} value={(supply.supplierDocuments || []).join("\n")} onChange={(e) => set({ supplierDocuments: e.target.value.split("\n") })} />
              </label>
            </div>
          </SectionCard>

          <SectionCard
            title="Quotation terms"
            subtitle="Added after a quotation's own terms, for each kind of supply it uses. Leave a box empty to add nothing."
            action={saveButton("terms", () => saveSection("terms", ["terms"]))}
          >
            <div className="grid gap-4 lg:grid-cols-3">
              {TERMS.map(([key, label]) => (
                <label key={key} className="block text-sm">
                  <span className="mb-1.5 block text-sm font-medium text-gray-700">{label}</span>
                  <Textarea
                    rows={6}
                    maxLength={2000}
                    value={supply.terms?.[key] || ""}
                    onChange={(e) => set({ terms: { contractor: "", company: "", customer: "", ...supply.terms, [key]: e.target.value } })}
                  />
                </label>
              ))}
            </div>
          </SectionCard>
        </>
      ) : null}
    </div>
  );
}
