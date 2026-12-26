import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, Info, Save } from "lucide-react";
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

/**
 * The three usual answers to "who brings the material?". Each one stands for a set of the saved switches,
 * so nothing new is stored. `example` is the user's own roof slab rate: 270 with material, 65 without.
 */
const CHOICES = [
  {
    key: "contractor",
    label: "Contractor",
    text: "The contractor buys everything. Your office cannot pick another supplier in the quotation.",
    example: "Roof slab ₹270: all of it is the contractor's.",
    rule: { companyEnabled: false, customerEnabled: false, defaultSupplier: "contractor" },
  },
  {
    key: "company",
    label: "Our company",
    text: "You buy it. The contractor is paid only for the work.",
    example: "Roof slab ₹270: ₹65 contractor, ₹205 your material.",
    rule: { companyEnabled: true, customerEnabled: false, defaultSupplier: "company" },
  },
  {
    key: "customer",
    label: "Customer decides when booking",
    text: "With material: you supply it. Without material: they buy it and pay only for the work.",
    example: "Roof slab: ₹270 with material, ₹65 without.",
    rule: { companyEnabled: true, customerEnabled: true, defaultSupplier: "company" },
  },
];

/** Which of the three a project type is on; "" for a mix saved before the page offered only these. */
const choiceOf = (rule) => CHOICES.find((c) => Object.entries(c.rule).every(([k, v]) => rule[k] === v))?.key || "";

const KEYS = {
  rules: ["rules", "askCustomerAtBooking", "contractorSuggestions"],
  money: ["discountBearer", "contractorSeesCompanyPrices", "commissionOnCompanyMaterial", "fundedWarningPercent", "minMarginPercent", "bookingAdvancePercent", "supplierPriceAutoPercent", "supplierWallet", "walletHoldHours"],
  orders: ["orderMessage", "orderTerms", "deliveryIssueReasons", "deliveryPhotoRequired", "recipeWastagePercent", "deliveryOtp"],
  bookings: ["sendBookingsToSuppliers", "supplierSearchKm", "suppliersPerRound", "supplierRounds", "supplierReplyHours", "supplierReplySort", "firstAccept", "firstAcceptMinutes", "firstAcceptMaxTotal"],
  app: ["selfRegistration", "supplierDocuments", "supplierPriceList", "supplierPriceValidDays"],
  terms: ["terms"],
};

/** A section that stays closed until it is needed; closed, it says in one line how it is set now. */
function Fold({ title, now, changed, action, children }) {
  return (
    <details className="group rounded-2xl border border-slate-200 bg-slate-50/50">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-gray-900">
            {title}
            {changed ? <span className="ml-2 text-xs font-medium text-amber-700">Not saved yet</span> : null}
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-gray-500">{now}</span>
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-gray-500 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-slate-200 p-5">
        {children}
        <div className="mt-5 flex justify-end">{action}</div>
      </div>
    </details>
  );
}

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

/** What a setting does in rupees, for the way it is set right now. */
function Example({ children }) {
  return (
    <span className="mt-1.5 block rounded-lg bg-slate-100 px-3 py-2 text-xs font-normal leading-relaxed text-gray-700">
      <span className="font-semibold">Example: </span>{children}
    </span>
  );
}

const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
/** What was typed, kept inside the box's own limits so an example never shows nonsense. */
const percent = (value, usual) => Math.min(100, Math.max(0, Number(value ?? usual) || 0));

function Check({ label, checked, onChange, hint, example }) {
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
        {example ? <Example>{example}</Example> : null}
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
  const [stored, setStored] = useState(null); // as last loaded or saved, to tell what is still unsaved
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState("");

  const load = () => {
    setFailed(false);
    constructionAdminApi
      .getSettings()
      .then((s) => { setSupply(s?.materialSupply || {}); setStored(s?.materialSupply || {}); })
      .catch((error) => {
        setFailed(true);
        toast.error(errorMessage(error, "Could not load material supply settings"));
      });
  };
  useEffect(load, []);

  const set = (patch) => setSupply((s) => ({ ...s, ...patch }));

  const setRule = (segment, patch) => {
    const next = { ...ruleFor(supply, segment), ...patch };
    set({ rules: SEGMENTS.map((s) => (s.value === segment ? next : ruleFor(supply, s.value))) });
  };

  /** Only the saved card's fields are taken from the answer, so edits waiting in the other cards survive. */
  const save = async (card, keys, request) => {
    setSaving(card);
    try {
      const saved = await request();
      const fresh = Object.fromEntries(keys.map((k) => [k, saved?.[k]]));
      set(fresh);
      setStored((s) => ({ ...s, ...fresh }));
      toast.success("Saved. New quotations will use this.");
    } catch (error) {
      toast.error(errorMessage(error, "Could not save"));
    } finally {
      setSaving("");
    }
  };

  const changed = (card) => KEYS[card].some((k) => JSON.stringify(supply[k]) !== JSON.stringify(stored[k]));

  const saveSection = (card) =>
    save(card, KEYS[card], async () => {
      const patch = Object.fromEntries(KEYS[card].map((k) => [k, supply[k]]));
      return (await constructionAdminApi.updateSettings({ materialSupply: patch }))?.materialSupply;
    });

  const saveMoney = () =>
    save("money", KEYS.money, () =>
      constructionAdminApi.updateMaterialSupplyMoney({
        discountBearer: supply.discountBearer || "shared",
        contractorSeesCompanyPrices: supply.contractorSeesCompanyPrices === true,
        commissionOnCompanyMaterial: supply.commissionOnCompanyMaterial === true,
        fundedWarningPercent: supply.fundedWarningPercent ?? 100,
        minMarginPercent: supply.minMarginPercent ?? 0,
        bookingAdvancePercent: supply.bookingAdvancePercent ?? 0,
        supplierPriceAutoPercent: supply.supplierPriceAutoPercent ?? 0,
        supplierWallet: supply.supplierWallet === true,
        walletHoldHours: supply.walletHoldHours ?? 24,
      }));

  const asks = supply?.askCustomerAtBooking !== false;
  const choose = (segment, choice) => {
    setRule(segment, choice.rule);
    if (choice.key === "customer") set({ askCustomerAtBooking: true });
  };

  const saveButton = (card, onClick) => (
    <Button size="sm" isLoading={saving === card} disabled={(Boolean(saving) && saving !== card) || !changed(card)} onClick={onClick}>
      <Save className="mr-1.5 h-3.5 w-3.5" /> Save
    </Button>
  );

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Construction · Configuration"
        title="Material Supply"
        description="Decide who brings the material. Changes reach new quotations only; prices already agreed never change."
      />

      {failed ? <Button variant="outline" size="sm" onClick={load}>Try again</Button> : null}
      {!supply && !failed ? <div className="h-40 animate-pulse rounded-xl border border-gray-200 bg-gray-50" /> : null}

      {supply ? (
        <>
          <SectionCard
            title="Who brings the material?"
            subtitle="Pick one for each kind of project. Your office can still change it in a quotation, as each choice says."
            action={saveButton("rules", () => saveSection("rules"))}
          >
            {changed("rules") ? <p className="mb-3 text-sm font-medium text-amber-700">Not saved yet. Press Save to use your changes.</p> : null}
            <div className="space-y-5">
              {SEGMENTS.map((s) => {
                const picked = choiceOf(ruleFor(supply, s.value));
                return (
                  <fieldset key={s.value}>
                    <legend className="mb-2 text-sm font-semibold text-gray-900">
                      {s.label}
                      {picked ? null : <span className="ml-2 text-xs font-medium text-gray-500">Set up differently before. It stays that way until you pick one.</span>}
                      {picked === "customer" && !asks ? <span className="ml-2 text-xs font-medium text-amber-700">Customers are not asked now (see More options), so your office picks in the quotation.</span> : null}
                    </legend>
                    <div className="grid gap-3 lg:grid-cols-3">
                      {CHOICES.map((c) => (
                        <label
                          key={c.key}
                          className={`flex cursor-pointer gap-3 rounded-xl border p-3.5 ${picked === c.key ? "border-[#FF6A00] bg-orange-50/60" : "border-gray-200 bg-white hover:border-gray-300"}`}
                        >
                          <input
                            type="radio"
                            name={`supply-${s.value}`}
                            checked={picked === c.key}
                            onChange={() => choose(s.value, c)}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-[#FF6A00]"
                          />
                          <span className="text-xs leading-relaxed text-gray-600">
                            <span className="block text-sm font-semibold text-gray-900">{c.label}</span>
                            {c.text}
                            <span className="mt-1.5 block text-gray-500">{c.example}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                );
              })}
            </div>

            <details className="mt-5 border-t border-gray-200 pt-4">
              <summary className="cursor-pointer text-sm font-medium text-gray-700">More options</summary>
              <div className="mt-4 space-y-4">
                <Check
                  label="Let the contractor suggest who supplies each material"
                  checked={supply.contractorSuggestions !== false}
                  onChange={(v) => set({ contractorSuggestions: v })}
                  hint="Shown in the site visit report. Your office always decides in the quotation."
                />
                <Check
                  label="Ask customers &quot;with or without material&quot; when they book"
                  checked={asks}
                  onChange={(v) => set({ askCustomerAtBooking: v })}
                  hint="Asked only for project types where the customer can supply. Off: nobody is asked, and your office picks in the quotation."
                />
              </div>
            </details>
          </SectionCard>

          <Fold
            title="Money"
            now={[
              supply.discountBearer === "company" ? "Discount carried by the company" : "Discount shared",
              supply.commissionOnCompanyMaterial ? "commission also on your material" : "no commission on your material",
              Number(supply.bookingAdvancePercent) > 0 ? `${supply.bookingAdvancePercent}% advance on material bookings` : "no advance on material bookings",
            ].join(" · ")}
            changed={changed("money")}
            action={saveButton("money", saveMoney)}
          >
            <p className="mb-4 text-xs text-gray-500">Used when the company supplies material. Needs the payments permission to change.</p>
            <div className="space-y-4">
              <p className="text-sm text-gray-700">
                The examples use a <span className="font-semibold">₹10,00,000 job</span>: ₹4,00,000 is the contractor's work and ₹6,00,000 is your material.
              </p>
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
                <Example>
                  you give 10% off.{" "}
                  {supply.discountBearer === "company"
                    ? "The contractor still gets ₹4,00,000, and your material drops from ₹6,00,000 to ₹5,00,000."
                    : "The contractor gets ₹3,60,000 instead of ₹4,00,000, and your material drops from ₹6,00,000 to ₹5,40,000."}
                </Example>
              </label>
              <Check
                label="Show the contractor the price of company material"
                checked={supply.contractorSeesCompanyPrices}
                onChange={(v) => set({ contractorSeesCompanyPrices: v })}
                hint="Off: they see the item and quantity, and what they will earn. On: the quotation also shows them what the customer pays."
                example={supply.contractorSeesCompanyPrices ? "they see \"Cement, 500 bags, ₹2,00,000\"." : "they see \"Cement, 500 bags\", with no price."}
              />
              <Check
                label="Count company material in the contractor's commission"
                checked={supply.commissionOnCompanyMaterial}
                onChange={(v) => set({ commissionOnCompanyMaterial: v })}
                hint="Off: commission is only on the contractor's own part. On: it is worked out on the whole stage, so the contractor pays more."
                example={supply.commissionOnCompanyMaterial
                  ? "at 10% commission, the contractor pays ₹1,00,000 out of their ₹4,00,000."
                  : "at 10% commission, the contractor pays ₹40,000 out of their ₹4,00,000."}
              />
              <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
                <div>
                  <Input label="Warn until the customer has paid (% of supplier orders)" type="number" min={0} max={100} value={supply.fundedWarningPercent ?? 100} onChange={(e) => set({ fundedWarningPercent: e.target.value })} />
                  <Hint>Warns when you would be buying with your own money. 0 = never warn. It does not stop the order.</Hint>
                  <Example>
                    {percent(supply.fundedWarningPercent, 100) > 0
                      ? `you order ₹5,00,000 of material. You are warned until the customer has paid ${inr(5000 * percent(supply.fundedWarningPercent, 100))} towards material. On this job, 60% of each payment counts as material.`
                      : "you order ₹5,00,000 of material before the customer has paid anything, and there is no warning."}
                  </Example>
                </div>
                <div>
                  <Input label="Warn below this margin (%)" type="number" min={0} max={100} value={supply.minMarginPercent ?? 0} onChange={(e) => set({ minMarginPercent: e.target.value })} />
                  <Hint>0 = warn only when an order loses money. It does not stop the order.</Hint>
                  <Example>
                    {`the customer pays ₹2,00,000 for cement. You are warned if buying it costs you more than ${inr(2000 * (100 - percent(supply.minMarginPercent, 0)))}.`}
                  </Example>
                </div>
                <div>
                  <Input label="Advance on a customer's material booking (%)" type="number" min={0} max={100} value={supply.bookingAdvancePercent ?? 0} onChange={(e) => set({ bookingAdvancePercent: e.target.value })} />
                  <Hint>Suppliers get their orders once this is paid. 0 = as soon as the customer accepts.</Hint>
                  <Example>
                    {percent(supply.bookingAdvancePercent, 0) > 0
                      ? `a customer books only material, for ₹50,000. They pay ${inr(500 * percent(supply.bookingAdvancePercent, 0))} before suppliers get the order.`
                      : "a customer books only material, for ₹50,000. Suppliers get the order before the customer has paid anything."}
                  </Example>
                </div>
                <div>
                  <Input label="Supplier price changes that need no check (%)" type="number" min={0} max={20} value={supply.supplierPriceAutoPercent ?? 0} onChange={(e) => set({ supplierPriceAutoPercent: e.target.value })} />
                  <Hint>Only with supplier price lists (see Supplier app). 0 = you check every change.</Hint>
                  <Example>
                    {percent(supply.supplierPriceAutoPercent, 0) > 0
                      ? `you approved cement at ₹360. A new price from ${inr(3.6 * (100 - percent(supply.supplierPriceAutoPercent, 0)))} to ${inr(3.6 * (100 + percent(supply.supplierPriceAutoPercent, 0)))} is used without asking you.`
                      : "you approved cement at ₹360. A new price of ₹362 waits for you, and ₹360 is used until then."}
                  </Example>
                </div>
              </div>
              <Check
                label="Pay suppliers into a wallet for confirmed deliveries"
                checked={supply.supplierWallet === true}
                onChange={(v) => set({ supplierWallet: v })}
                hint="Needs the delivery code (under Supplier orders and deliveries). Only good goods are credited, and never more than the customer has paid. The supplier asks to withdraw, and you pay their bank."
              />
              {supply.supplierWallet && !supply.deliveryOtp ? <p className="text-xs font-medium text-amber-700">Turn on the delivery code too, or nothing is credited.</p> : null}
              {supply.supplierWallet ? (
                <div className="max-w-sm">
                  <Input label="Hours before wallet money can be withdrawn" type="number" min={0} max={720} value={supply.walletHoldHours ?? 24} onChange={(e) => set({ walletHoldHours: e.target.value })} />
                  <Hint>The customer can complain during this time. 0 = no waiting, and no complaint.</Hint>
                </div>
              ) : null}
            </div>
          </Fold>

          <Fold
            title="Supplier orders and deliveries"
            now={[
              "WhatsApp message and order terms",
              supply.deliveryPhotoRequired !== false ? "delivery photo needed" : "delivery photo optional",
              `${supply.recipeWastagePercent ?? 5}% extra for waste`,
            ].join(" · ")}
            changed={changed("orders")}
            action={saveButton("orders", () => saveSection("orders"))}
          >
            <p className="mb-4 text-xs text-gray-500">What is sent to a supplier, and what is asked when material arrives.</p>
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
                <Check
                  label="Confirm customers' material deliveries with a code"
                  checked={supply.deliveryOtp === true}
                  onChange={(v) => set({ deliveryOtp: v })}
                  hint="Only the customer sees the code. The supplier types it in to confirm delivery. If it is lost, you can confirm with a reason. Applies to orders placed from now on."
                />
              </div>
            </div>
          </Fold>

          <Fold
            title="Customers' material bookings"
            now={supply.firstAccept && supply.supplierPriceList ? "Fixed price, and the first supplier to accept gets the order" : supply.sendBookingsToSuppliers
              ? `Suppliers within ${supply.supplierSearchKm ?? 10} km are asked for prices automatically`
              : "Suppliers are asked only when you press the button on a request"}
            changed={changed("bookings")}
            action={saveButton("bookings", () => saveSection("bookings"))}
          >
            <p className="mb-4 text-xs text-gray-500">Ask nearby suppliers for a price when a customer books material. You always choose the supplier and send the quotation.</p>
            <div className="mb-5 space-y-3 border-b border-gray-200 pb-5">
              <Check
                label="Give the order to the first supplier who accepts"
                checked={supply.firstAccept}
                onChange={(v) => set({ firstAccept: v })}
                hint="The customer books at your listed price with GST and delivery, without waiting for a quotation. Only suppliers with a usable price that leaves your minimum margin are offered it. If there is none nearby, the booking comes to you as now."
              />
              {supply.firstAccept && !supply.supplierPriceList ? (
                <p className="text-sm font-medium text-red-600">This does nothing until you turn on &quot;Let suppliers keep a price list&quot; under Supplier app.</p>
              ) : null}
              {supply.firstAccept && !(Number(supply.bookingAdvancePercent) > 0) ? (
                <p className="text-sm font-medium text-red-600">No advance is set, so suppliers would deliver before the customer has paid anything. Set one under Money first.</p>
              ) : null}
              {supply.firstAccept ? (
                <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
                  <div>
                    <Input label="Minutes to accept" type="number" min={2} max={240} value={supply.firstAcceptMinutes ?? 15} onChange={(e) => set({ firstAcceptMinutes: e.target.value })} />
                    <Hint>After that it comes to your office.</Hint>
                  </div>
                  <div>
                    <Input label="Largest order (₹, 0 = no limit)" type="number" min={0} value={supply.firstAcceptMaxTotal ?? 0} onChange={(e) => set({ firstAcceptMaxTotal: e.target.value })} />
                    <Hint>Bigger bookings are quoted by your office.</Hint>
                  </div>
                </div>
              ) : null}
            </div>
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
          </Fold>

          <Fold
            title="Supplier app"
            now={[supply.selfRegistration ? "New suppliers can register; you approve each one" : "Only suppliers you add can sign in", supply.supplierPriceList ? "price lists on" : "no price lists"].join(" · ")}
            changed={changed("app")}
            action={saveButton("app", () => saveSection("app"))}
          >
            <p className="mb-4 text-xs text-gray-500">Suppliers you have added can already sign in with their phone number. You always approve who gets orders.</p>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-4">
                <Check
                  label="Let suppliers keep a price list"
                  checked={supply.supplierPriceList}
                  onChange={(v) => set({ supplierPriceList: v })}
                  hint="They enter their own prices in their app. You approve each one before it is used, and approved prices show at once when a customer books. They never see what the customer pays."
                />
                {supply.supplierPriceList ? (
                  <div className="max-w-xs">
                    <Input label="Ask them to confirm prices every (days)" type="number" min={0} max={365} value={supply.supplierPriceValidDays ?? 7} onChange={(e) => set({ supplierPriceValidDays: e.target.value })} />
                    <Hint>An older price is not used until they confirm it. 0 = prices never get too old.</Hint>
                  </div>
                ) : null}
              </div>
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
          </Fold>

          <Fold
            title="Quotation terms"
            now={"Text added to a quotation, depending on who supplies"}
            changed={changed("terms")}
            action={saveButton("terms", () => saveSection("terms"))}
          >
            <p className="mb-4 text-xs text-gray-500">Added after a quotation's own terms, for each kind of supply it uses. Leave a box empty to add nothing.</p>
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
          </Fold>
        </>
      ) : null}
    </div>
  );
}
