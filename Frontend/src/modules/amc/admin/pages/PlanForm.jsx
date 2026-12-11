import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { BadgeCheck, ClipboardCheck, Layers, Loader2, Wallet } from "lucide-react";
import FormPageShell from "@/shared/components/admin/FormPageShell";
import FormSection from "@/shared/components/admin/FormSection";
import FormField, { formInputClass } from "@/shared/components/admin/FormField";
import FormActions from "@/shared/components/admin/FormActions";
import MediaUploadField from "@/shared/components/MediaUploadField";
import ChipListEditor from "@/modules/construction/admin/components/ChipListEditor";
import amcAdminApi from "../services/amcAdminApi";
import { tierTheme } from "../../shared/serviceIcons";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const TIERS = ["silver", "gold", "diamond", "platinum", "other"];
const CYCLES = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "half_yearly", label: "Half-yearly" },
  { value: "yearly", label: "Yearly" },
  { value: "one_time", label: "One time" },
];
const DURATION_PRESETS = [3, 6, 12, 24];

const EMPTY = {
  subcategoryId: "",
  name: "",
  tier: "silver",
  tagline: "",
  badge: "",
  description: "",
  image: "",
  durationMonths: 12,
  billingCycle: "yearly",
  totalVisits: 1,
  includedCallouts: 0,
  responseTimeHours: 24,
  directEnabled: true,
  directPrice: "",
  directMrp: "",
  advanceAmount: "",
  balanceMode: "per_visit",
  contractorAmount: "",
  inspectionContractorAmount: "",
  inspectionEnabled: false,
  inspectionFee: "",
  inspectionFromPrice: "",
  features: [],
  terms: "",
  displayOrder: 0,
  status: "active",
};

/** A labelled on/off switch for one of the two ways to buy. */
function BuyToggle({ icon: Icon, title, description, checked, onChange, tone }) {
  return (
    // `relative` keeps the sr-only checkbox's containing block on this label.
    // Without it the checkbox is positioned against <html> and drags the page
    // layout out of shape when it takes focus.
    <label
      className={`relative flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
        checked ? `${tone} shadow-sm` : "border-slate-200 bg-white hover:bg-slate-50"
      }`}
    >
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" />
      <span
        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
          checked ? "bg-white/70 text-slate-900" : "bg-slate-100 text-slate-500"
        }`}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          {title}
          <span
            className={`ml-auto inline-flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors ${
              checked ? "bg-emerald-500" : "bg-slate-300"
            }`}
          >
            <span
              className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-4" : ""}`}
            />
          </span>
        </span>
        <span className="mt-0.5 block text-xs text-slate-600">{description}</span>
      </span>
    </label>
  );
}

/**
 * Add or edit one plan: the term, how many visits it includes, and the two prices.
 *
 * A plan must stay buyable, so the form refuses to save with both ways switched off —
 * the same rule the server enforces, repeated here so the office is told before the
 * round trip rather than after it.
 */
export default function PlanForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const editing = Boolean(id);

  const [form, setForm] = useState({ ...EMPTY, subcategoryId: params.get("subcategoryId") || "" });
  const [subcategories, setSubcategories] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const [subs, row] = await Promise.all([
          amcAdminApi.getSubcategories(),
          editing ? amcAdminApi.getPlan(id) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setSubcategories(subs);
        if (row) {
          setForm({
            subcategoryId: String(row.subcategoryId?._id || row.subcategoryId || ""),
            name: row.name || "",
            tier: row.tier || "other",
            tagline: row.tagline || "",
            badge: row.badge || "",
            description: row.description || "",
            image: row.image || "",
            durationMonths: row.durationMonths ?? 12,
            billingCycle: row.billingCycle || "yearly",
            totalVisits: row.totalVisits ?? 1,
            includedCallouts: row.includedCallouts ?? 0,
            responseTimeHours: row.responseTimeHours ?? 0,
            directEnabled: row.directEnabled !== false,
            directPrice: row.directPrice ?? "",
            directMrp: row.directMrp ?? "",
            advanceAmount: row.advanceAmount || "",
            balanceMode: row.balanceMode || "per_visit",
            contractorAmount: row.contractorAmount || "",
            inspectionContractorAmount: row.inspectionContractorAmount || "",
            inspectionEnabled: row.inspectionEnabled === true,
            inspectionFee: row.inspectionFee ?? "",
            inspectionFromPrice: row.inspectionFromPrice ?? "",
            features: row.features || [],
            terms: row.terms || "",
            displayOrder: row.displayOrder ?? 0,
            status: row.status || "active",
          });
        } else if (!params.get("subcategoryId") && subs.length === 1) {
          setForm((prev) => ({ ...prev, subcategoryId: String(subs[0]._id) }));
        }
      } catch (error) {
        if (cancelled) return;
        toast.error(errorMessage(error, "Could not load this plan"));
        navigate("/admin/amc/plans");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [editing, id, navigate, params]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const service = useMemo(
    () => subcategories.find((s) => String(s._id) === String(form.subcategoryId)),
    [subcategories, form.subcategoryId],
  );

  const submit = async (event) => {
    event?.preventDefault();
    const next = {};
    if (!form.subcategoryId) next.subcategoryId = "Choose the service this plan belongs to";
    if (!form.name.trim()) next.name = "Plan name is required";

    const duration = Number(form.durationMonths);
    if (!Number.isInteger(duration) || duration < 1 || duration > 60) {
      next.durationMonths = "Between 1 and 60 months";
    }
    const visits = Number(form.totalVisits);
    if (!Number.isInteger(visits) || visits < 0 || visits > 60) next.totalVisits = "Between 0 and 60 visits";

    if (!form.directEnabled && !form.inspectionEnabled) {
      next.buy = "Switch on direct booking, inspection booking, or both.";
    }
    if (form.directEnabled) {
      const price = Number(form.directPrice);
      if (form.directPrice === "" || Number.isNaN(price) || price <= 0) {
        next.directPrice = "Enter the direct booking price";
      } else if (form.directMrp !== "" && Number(form.directMrp) > 0 && Number(form.directMrp) <= price) {
        next.directMrp = "The original price must be higher";
      }
      const advance = Number(form.advanceAmount) || 0;
      if (advance > 0 && (advance < 1 || advance > price)) next.advanceAmount = "Between ₹1 and the price";
    }
    if (form.inspectionEnabled) {
      const fee = Number(form.inspectionFee);
      if (form.inspectionFee === "" || Number.isNaN(fee) || fee < 0) {
        next.inspectionFee = "Enter the inspection charge (0 for free)";
      }
    }

    setErrors(next);
    if (Object.keys(next).length) {
      toast.error(next.buy || "Check the highlighted fields");
      return;
    }

    setSaving(true);
    try {
      const body = {
        ...form,
        name: form.name.trim(),
        durationMonths: duration,
        totalVisits: visits,
        includedCallouts: Number(form.includedCallouts) || 0,
        responseTimeHours: Number(form.responseTimeHours) || 0,
        displayOrder: Number(form.displayOrder) || 0,
        // '' means "not set" on the server; a disabled option sends nothing meaningful.
        directPrice: form.directEnabled ? Number(form.directPrice) : null,
        directMrp: form.directEnabled && form.directMrp !== "" ? Number(form.directMrp) : null,
        advanceAmount: form.directEnabled ? Number(form.advanceAmount) || 0 : 0,
        contractorAmount: Number(form.contractorAmount) || 0,
        inspectionContractorAmount: Number(form.inspectionContractorAmount) || 0,
        inspectionFee: form.inspectionEnabled ? Number(form.inspectionFee) : 0,
        inspectionFromPrice:
          form.inspectionEnabled && form.inspectionFromPrice !== "" ? Number(form.inspectionFromPrice) : null,
      };
      if (editing) {
        await amcAdminApi.updatePlan(id, body);
        toast.success("Plan updated");
      } else {
        await amcAdminApi.createPlan(body);
        toast.success("Plan created");
      }
      navigate(`/admin/amc/plans${form.subcategoryId ? `?subcategoryId=${form.subcategoryId}` : ""}`);
    } catch (error) {
      toast.error(errorMessage(error, "Could not save this plan"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  const theme = tierTheme(form.tier);
  const saving100 = form.directMrp && Number(form.directMrp) > Number(form.directPrice)
    ? Math.round(((Number(form.directMrp) - Number(form.directPrice)) / Number(form.directMrp)) * 100)
    : 0;

  return (
    <FormPageShell
      title={editing ? "Edit plan" : "Add plan"}
      description="The visit count, the term, and the two prices a customer can choose between."
      icon={<Layers className="h-5 w-5" />}
      iconClassName="bg-violet-600"
      onBack={() => navigate("/admin/amc/plans")}
    >
      <form onSubmit={submit} className="space-y-6">
        <FormSection title="Basics" description="Which service this plan belongs to, and what it is called.">
          <FormField label="Service" required error={errors.subcategoryId} htmlFor="subcategoryId">
            <select
              id="subcategoryId"
              className={formInputClass}
              value={form.subcategoryId}
              onChange={(e) => setField("subcategoryId", e.target.value)}
            >
              <option value="">Choose a service</option>
              {subcategories.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.categoryId?.name ? `${s.categoryId.name} — ` : ""}
                  {s.name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Plan name" required error={errors.name} htmlFor="name">
            <input
              id="name"
              className={formInputClass}
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="Gold"
              maxLength={120}
            />
          </FormField>

          <FormField label="Tier" htmlFor="tier" helperText="Sets the card colour on the customer's screen.">
            <select
              id="tier"
              className={formInputClass}
              value={form.tier}
              onChange={(e) => setField("tier", e.target.value)}
            >
              {TIERS.map((t) => (
                <option key={t} value={t} className="capitalize">
                  {tierTheme(t).label}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Badge" htmlFor="badge" helperText='Optional ribbon, e.g. "Most popular".'>
            <input
              id="badge"
              className={formInputClass}
              value={form.badge}
              onChange={(e) => setField("badge", e.target.value)}
              placeholder="Most popular"
              maxLength={40}
            />
          </FormField>

          <FormField label="Tagline" htmlFor="tagline" span="full">
            <input
              id="tagline"
              className={formInputClass}
              value={form.tagline}
              onChange={(e) => setField("tagline", e.target.value)}
              placeholder="Best value for a family of four"
              maxLength={160}
            />
          </FormField>

          <FormField label="Description" htmlFor="description" span="full">
            <textarea
              id="description"
              rows={3}
              className={formInputClass}
              value={form.description}
              onChange={(e) => setField("description", e.target.value)}
              maxLength={2000}
            />
          </FormField>
        </FormSection>

        <FormSection title="Term and service limits" description="How long the cover runs and how much is included.">
          <FormField label="Duration (months)" required error={errors.durationMonths} htmlFor="durationMonths">
            <input
              id="durationMonths"
              type="number"
              min={1}
              max={60}
              className={formInputClass}
              value={form.durationMonths}
              onChange={(e) => setField("durationMonths", e.target.value)}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {DURATION_PRESETS.map((months) => (
                <button
                  key={months}
                  type="button"
                  onClick={() => setField("durationMonths", months)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    Number(form.durationMonths) === months
                      ? "border-violet-500 bg-violet-600 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {months} m
                </button>
              ))}
            </div>
          </FormField>

          <FormField label="Billing cycle" htmlFor="billingCycle" helperText="How the price is described to the customer.">
            <select
              id="billingCycle"
              className={formInputClass}
              value={form.billingCycle}
              onChange={(e) => setField("billingCycle", e.target.value)}
            >
              {CYCLES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            label="Scheduled visits"
            required
            error={errors.totalVisits}
            htmlFor="totalVisits"
            helperText="Silver 1, Gold 3, Diamond 5 — spread across the term."
          >
            <input
              id="totalVisits"
              type="number"
              min={0}
              max={60}
              className={formInputClass}
              value={form.totalVisits}
              onChange={(e) => setField("totalVisits", e.target.value)}
            />
          </FormField>

          <FormField
            label="Included breakdown call-outs"
            htmlFor="includedCallouts"
            helperText="Extra visits when something fails, on top of the scheduled ones."
          >
            <input
              id="includedCallouts"
              type="number"
              min={0}
              max={365}
              className={formInputClass}
              value={form.includedCallouts}
              onChange={(e) => setField("includedCallouts", e.target.value)}
            />
          </FormField>

          <FormField
            label="Response time (hours)"
            htmlFor="responseTimeHours"
            helperText="0 means no promise is shown."
          >
            <input
              id="responseTimeHours"
              type="number"
              min={0}
              max={720}
              className={formInputClass}
              value={form.responseTimeHours}
              onChange={(e) => setField("responseTimeHours", e.target.value)}
            />
          </FormField>
        </FormSection>

        <FormSection
          title="How customers can buy"
          description="Switch on either way, or both — the customer then picks whichever suits them."
          bodyClassName="grid-cols-1 md:grid-cols-1"
        >
          {errors.buy ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {errors.buy}
            </p>
          ) : null}

          <div className="grid gap-3 md:grid-cols-2">
            <BuyToggle
              icon={Wallet}
              title="Direct booking"
              description="Pay the listed price and the cover starts straight away. No inspection, no quote."
              checked={form.directEnabled}
              onChange={(v) => {
                setField("directEnabled", v);
                setErrors((p) => ({ ...p, buy: undefined }));
              }}
              tone="border-emerald-300 bg-emerald-50"
            />
            <BuyToggle
              icon={ClipboardCheck}
              title="Inspection first"
              description="Pay a smaller inspection charge. A technician visits, then your office sends the real price."
              checked={form.inspectionEnabled}
              onChange={(v) => {
                setField("inspectionEnabled", v);
                setErrors((p) => ({ ...p, buy: undefined }));
              }}
              tone="border-blue-300 bg-blue-50"
            />
          </div>

          {form.directEnabled ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-emerald-900">
                <Wallet className="h-4 w-4" /> Direct booking price
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField label="Price charged" required error={errors.directPrice} htmlFor="directPrice">
                  <input
                    id="directPrice"
                    type="number"
                    min={0}
                    step="1"
                    className={formInputClass}
                    value={form.directPrice}
                    onChange={(e) => setField("directPrice", e.target.value)}
                    placeholder="3000"
                  />
                </FormField>
                <FormField
                  label="Original price"
                  error={errors.directMrp}
                  htmlFor="directMrp"
                  helperText={
                    saving100 > 0 ? `Shown as ${saving100}% off.` : "Optional strike-through price."
                  }
                >
                  <input
                    id="directMrp"
                    type="number"
                    min={0}
                    step="1"
                    className={formInputClass}
                    value={form.directMrp}
                    onChange={(e) => setField("directMrp", e.target.value)}
                    placeholder="4000"
                  />
                </FormField>
                <FormField
                  label="Advance to book (₹)"
                  error={errors.advanceAmount}
                  htmlFor="advanceAmount"
                  helperText="Leave empty to take the full price while booking."
                >
                  <input
                    id="advanceAmount"
                    type="number"
                    min={0}
                    step="1"
                    className={formInputClass}
                    value={form.advanceAmount}
                    onChange={(e) => setField("advanceAmount", e.target.value)}
                    placeholder="200"
                  />
                </FormField>
                <FormField label="Balance is paid" htmlFor="balanceMode" helperText="Used when there is an advance, and for prices sent after inspection.">
                  <select
                    id="balanceMode"
                    className={formInputClass}
                    value={form.balanceMode}
                    onChange={(e) => setField("balanceMode", e.target.value)}
                  >
                    <option value="per_visit">A part with every visit</option>
                    <option value="at_end">All before the last visit</option>
                  </select>
                </FormField>
              </div>
            </div>
          ) : null}

          {form.inspectionEnabled ? (
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-blue-900">
                <ClipboardCheck className="h-4 w-4" /> Inspection-first pricing
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label="Inspection charge"
                  required
                  error={errors.inspectionFee}
                  htmlFor="inspectionFee"
                  helperText="Paid up front. Enter 0 for a free inspection."
                >
                  <input
                    id="inspectionFee"
                    type="number"
                    min={0}
                    step="1"
                    className={formInputClass}
                    value={form.inspectionFee}
                    onChange={(e) => setField("inspectionFee", e.target.value)}
                    placeholder="199"
                  />
                </FormField>
                <FormField
                  label='"From" price'
                  htmlFor="inspectionFromPrice"
                  helperText="Optional guide so the quote is not a surprise."
                >
                  <input
                    id="inspectionFromPrice"
                    type="number"
                    min={0}
                    step="1"
                    className={formInputClass}
                    value={form.inspectionFromPrice}
                    onChange={(e) => setField("inspectionFromPrice", e.target.value)}
                    placeholder="2500"
                  />
                </FormField>
              </div>
            </div>
          ) : null}
        </FormSection>

        <FormSection title="Contractor's earning" description="Paid to the contractor's wallet when a visit is completed. Customers never see it.">
          <FormField label="Per AMC visit (₹)" htmlFor="contractorAmount">
            <input
              id="contractorAmount"
              type="number"
              min={0}
              step="1"
              className={formInputClass}
              value={form.contractorAmount}
              onChange={(e) => setField("contractorAmount", e.target.value)}
              placeholder="0"
            />
          </FormField>
          {form.inspectionEnabled ? (
            <FormField label="For the inspection visit (₹)" htmlFor="inspectionContractorAmount">
              <input
                id="inspectionContractorAmount"
                type="number"
                min={0}
                step="1"
                className={formInputClass}
                value={form.inspectionContractorAmount}
                onChange={(e) => setField("inspectionContractorAmount", e.target.value)}
                placeholder="0"
              />
            </FormField>
          ) : null}
        </FormSection>

        <FormSection title="Selling points" description="The ticks on the plan card, plus the plan's own terms.">
          <FormField span="full">
            <ChipListEditor
              label="Features"
              placeholder="24x7 helpline"
              helperText="Press Enter to add each one."
              values={form.features}
              onChange={(values) => setField("features", values)}
            />
          </FormField>
          <FormField label="Plan terms" htmlFor="terms" span="full">
            <textarea
              id="terms"
              rows={4}
              className={formInputClass}
              value={form.terms}
              onChange={(e) => setField("terms", e.target.value)}
              placeholder="Anything specific to this plan that the customer agrees to."
              maxLength={3000}
            />
          </FormField>
          <FormField span="full">
            <MediaUploadField
              label="Plan image"
              imageOnly
              folder="amc/plans"
              value={form.image}
              onChange={(value) => setField("image", value)}
              helperText="Optional."
            />
          </FormField>
        </FormSection>

        <FormSection title="Preview" description="Roughly how the card reads to a customer." bodyClassName="grid-cols-1 md:grid-cols-1">
          <div className="mx-auto w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
            <div className={`bg-gradient-to-br ${theme.head} px-4 py-4 text-white`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                    {theme.label}
                  </span>
                  <h3 className="mt-2 truncate text-lg font-extrabold">{form.name || "Plan name"}</h3>
                  {form.tagline ? <p className="truncate text-xs text-white/85">{form.tagline}</p> : null}
                </div>
                {form.badge ? (
                  <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[10px] font-extrabold text-slate-800">
                    {form.badge}
                  </span>
                ) : null}
              </div>
              <p className="mt-3 text-xs text-white/85">
                {form.totalVisits} visit{Number(form.totalVisits) === 1 ? "" : "s"} · {form.durationMonths} months
              </p>
            </div>
            <div className="space-y-3 px-4 py-4">
              {form.directEnabled ? (
                <div className="flex items-end gap-2">
                  <p className="text-2xl font-extrabold text-slate-900">{rupees(form.directPrice || 0)}</p>
                  {saving100 > 0 ? (
                    <>
                      <p className="pb-1 text-sm text-slate-400 line-through">{rupees(form.directMrp)}</p>
                      <p className="pb-1 text-xs font-bold text-emerald-600">{saving100}% off</p>
                    </>
                  ) : null}
                </div>
              ) : null}
              {form.inspectionEnabled ? (
                <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
                  or {Number(form.inspectionFee) > 0 ? rupees(form.inspectionFee) : "free"} inspection first
                  {form.inspectionFromPrice ? `, then from ${rupees(form.inspectionFromPrice)}` : ", priced after"}
                </p>
              ) : null}
              {form.features.length ? (
                <ul className="space-y-1 border-t border-slate-100 pt-3">
                  {form.features.slice(0, 4).map((f) => (
                    <li key={f} className="flex items-start gap-2 text-xs font-medium text-slate-600">
                      <BadgeCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /> {f}
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="text-[11px] text-slate-400">{service ? service.name : "Choose a service above"}</p>
            </div>
          </div>
        </FormSection>

        <FormSection title="Visibility">
          <FormField label="Display order" htmlFor="displayOrder" helperText="Lower numbers appear first.">
            <input
              id="displayOrder"
              type="number"
              min={0}
              className={formInputClass}
              value={form.displayOrder}
              onChange={(e) => setField("displayOrder", e.target.value)}
            />
          </FormField>
          <FormField label="Status" htmlFor="status" helperText="Inactive hides this plan from customers.">
            <select
              id="status"
              className={formInputClass}
              value={form.status}
              onChange={(e) => setField("status", e.target.value)}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </FormField>
        </FormSection>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <FormActions
            onCancel={() => navigate("/admin/amc/plans")}
            submitLabel={editing ? "Save changes" : "Create plan"}
            submitting={saving}
          />
        </div>
      </form>
    </FormPageShell>
  );
}
