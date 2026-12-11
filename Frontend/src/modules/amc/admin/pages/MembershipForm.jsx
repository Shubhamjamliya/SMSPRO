import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Award, BadgeCheck, CalendarDays, Check, Clock, Loader2, Minus, Pencil, Plus } from "lucide-react";
import FormPageShell from "@/shared/components/admin/FormPageShell";
import FormSection from "@/shared/components/admin/FormSection";
import FormField, { formInputClass } from "@/shared/components/admin/FormField";
import FormActions from "@/shared/components/admin/FormActions";
import MediaUploadField from "@/shared/components/MediaUploadField";
import ChipListEditor from "@/modules/construction/admin/components/ChipListEditor";
import amcAdminApi from "../services/amcAdminApi";
import { serviceIcon, tierTheme } from "../../shared/serviceIcons";
import IconPicker from "../components/IconPicker";
import SubcategoryForm from "./SubcategoryForm";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const TIERS = ["silver", "gold", "diamond", "platinum", "other"];
const DURATION_PRESETS = [3, 6, 12, 24];
const DEFAULT_VISITS = 1;

const EMPTY = {
  name: "",
  tier: "silver",
  badge: "",
  tagline: "",
  description: "",
  image: "",
  durationMonths: 12,
  price: "",
  mrp: "",
  advanceAmount: "",
  balanceMode: "per_visit",
  services: [],
  zoneIds: [],
  features: [],
  terms: "",
  displayOrder: 0,
  status: "active",
};

/** "12 months" reads fine, but "1 year" is what people say; keep the preview natural. */
const durationLabel = (months) => {
  const m = Number(months);
  if (!Number.isFinite(m) || m < 1) return "—";
  if (m % 12 === 0) return `${m / 12} year${m === 12 ? "" : "s"}`;
  return `${m} month${m === 1 ? "" : "s"}`;
};

function VisitStepper({ value, onChange }) {
  const set = (next) => onChange(Math.min(60, Math.max(1, next)));
  return (
    <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white">
      <button
        type="button"
        onClick={() => set(value - 1)}
        disabled={value <= 1}
        className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40"
        aria-label="One visit fewer"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="number"
        min={1}
        max={60}
        value={value}
        onChange={(e) => set(Math.round(Number(e.target.value)) || 1)}
        className="h-8 w-12 border-x border-slate-200 text-center text-sm font-bold text-slate-900 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        aria-label="Visits"
      />
      <button
        type="button"
        onClick={() => set(value + 1)}
        disabled={value >= 60}
        className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40"
        aria-label="One visit more"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/**
 * Tick the services this plan includes, then say how many visits of each.
 *
 * Grouped by category the way the catalogue is, so the office finds "AC service" under
 * "Home AMC" without hunting. A service that is switched off in the catalogue can still
 * be kept if it is already in the plan (so editing never silently drops it), but cannot
 * be newly added — a plan with an off service is hidden from customers.
 */
function ServicePicker({ subcategories, lines, onChange, onDesign, error }) {
  const byId = useMemo(() => new Map(lines.map((l) => [l.subcategoryId, l])), [lines]);

  const groups = useMemo(() => {
    const map = new Map();
    subcategories.forEach((s) => {
      const key = String(s.categoryId?._id || "none");
      if (!map.has(key)) map.set(key, { name: s.categoryId?.name || "Other", items: [] });
      map.get(key).items.push(s);
    });
    return [...map.values()];
  }, [subcategories]);

  const toggle = (sub) => {
    const id = String(sub._id);
    if (byId.has(id)) onChange(lines.filter((l) => l.subcategoryId !== id));
    else onChange([...lines, { subcategoryId: id, visits: DEFAULT_VISITS }]);
  };
  const setVisits = (id, visits) =>
    onChange(lines.map((l) => (l.subcategoryId === id ? { ...l, visits } : l)));
  const setLine = (id, patch) =>
    onChange(lines.map((l) => (l.subcategoryId === id ? { ...l, ...patch } : l)));

  if (!subcategories.length) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        There are no services yet. Create one above, or add services under Catalogue → Services.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div key={group.name}>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{group.name}</p>
          <ul className="space-y-2">
            {group.items.map((sub) => {
              const id = String(sub._id);
              const line = byId.get(id);
              const on = Boolean(line);
              const off = sub.status !== "active";
              const Icon = serviceIcon(sub.icon);
              const locked = off && !on;
              return (
                <li
                  key={id}
                  id={`plan-service-${id}`}
                  className={`flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
                    on ? "border-violet-300 bg-violet-50/60" : "border-slate-200 bg-white"
                  } ${locked ? "opacity-60" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => !locked && toggle(sub)}
                    disabled={locked}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-not-allowed"
                    aria-pressed={on}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                        on ? "border-violet-600 bg-violet-600 text-white" : "border-slate-300 bg-white"
                      }`}
                    >
                      {on ? <Check className="h-3.5 w-3.5" /> : null}
                    </span>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-900">
                        {sub.name}
                        {sub.membershipOnly ? (
                          <span className="ml-2 rounded-full bg-violet-100 px-1.5 py-0.5 align-middle text-[10px] font-bold text-violet-700">
                            Only in plans
                          </span>
                        ) : null}
                      </span>
                      {off ? (
                        <span className="block text-[11px] font-medium text-rose-600">
                          {on ? "Switched off in the catalogue — customers cannot see this plan" : "Switched off in the catalogue"}
                        </span>
                      ) : null}
                    </span>
                  </button>

                  {on ? (
                    <div className="flex items-center gap-2">
                      <VisitStepper value={line.visits} onChange={(v) => setVisits(id, v)} />
                      <span className="text-xs font-medium text-slate-500">visit{line.visits === 1 ? "" : "s"}</span>
                    </div>
                  ) : null}

                  {on ? (
                    <div className="basis-full space-y-3 border-t border-violet-100 pt-3">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div className="w-56">
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Contractor earns per visit (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="1"
                            value={line.contractorAmount ?? ""}
                            onChange={(e) => setLine(id, { contractorAmount: e.target.value })}
                            placeholder="0"
                            className={formInputClass}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => onDesign(id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-violet-300 bg-white px-3 py-2 text-xs font-bold text-violet-700 hover:bg-violet-50"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Design this service's page
                        </button>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          What the customer gets from this service
                        </label>
                        <textarea
                          rows={2}
                          maxLength={600}
                          value={line.description || ""}
                          onChange={(e) => setLine(id, { description: e.target.value })}
                          placeholder={sub.description || "e.g. Full laptop servicing, software clean-up and hardware checks at your doorstep."}
                          className={formInputClass}
                        />
                      </div>
                      <ChipListEditor
                        label="What is included (shown as ticks)"
                        placeholder="Free OS re-install"
                        helperText="Press Enter to add each point. Leave empty to use the service's own list from the catalogue."
                        values={line.includes || []}
                        onChange={(values) => setLine(id, { includes: values })}
                      />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
    </div>
  );
}


/**
 * Make a brand-new service without leaving the plan. It is flagged "only in plans", so
 * it never shows up in the customer catalogue — customers get it only by buying a plan.
 */
function QuickAddService({ onCreated }) {
  const [open, setOpen] = useState(false);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({ categoryId: "", name: "", icon: "wrench", description: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || categories.length) return;
    amcAdminApi
      .getMembershipCategories()
      .then((rows) => {
        setCategories(rows);
        setForm((prev) => (prev.categoryId || !rows.length ? prev : { ...prev, categoryId: String(rows[0]._id) }));
      })
      .catch((error) => toast.error(errorMessage(error, "Could not load categories")));
  }, [open, categories.length]);

  const save = async () => {
    if (!form.categoryId) return toast.error("Choose a category");
    if (!form.name.trim()) return toast.error("Give the service a name");
    setSaving(true);
    try {
      const created = await amcAdminApi.createMembershipService({
        categoryId: form.categoryId,
        name: form.name.trim(),
        icon: form.icon,
        description: form.description.trim(),
      });
      toast.success(`"${created.name}" added to this plan`);
      onCreated(created);
      setForm((prev) => ({ ...prev, name: "", description: "" }));
      setOpen(false);
    } catch (error) {
      toast.error(errorMessage(error, "Could not create the service"));
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-violet-300 bg-violet-50/40 px-4 py-3 text-sm font-semibold text-violet-700 hover:bg-violet-50"
      >
        <Plus className="h-4 w-4" /> Create a new service just for plans
      </button>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-4">
      <p className="text-sm font-bold text-slate-900">New service (only sold inside plans)</p>
      {categories.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-slate-600">
            Category
            <select
              className={`${formInputClass} mt-1`}
              value={form.categoryId}
              onChange={(e) => setForm((p) => ({ ...p, categoryId: e.target.value }))}
            >
              {categories.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            Service name
            <input
              className={`${formInputClass} mt-1`}
              value={form.name}
              maxLength={120}
              placeholder="e.g. Free filter cleaning"
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />
          </label>
          <label className="block text-xs font-semibold text-slate-600 sm:col-span-2">
            Short description (optional)
            <input
              className={`${formInputClass} mt-1`}
              value={form.description}
              maxLength={300}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            />
          </label>
          <div className="sm:col-span-2">
            <IconPicker value={form.icon} onChange={(icon) => setForm((p) => ({ ...p, icon }))} />
          </div>
        </div>
      ) : (
        <p className="text-sm text-amber-800">Create an active category in the catalogue first.</p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-white">
          Cancel
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving || !categories.length}
          className="rounded-lg bg-violet-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
        >
          {saving ? "Adding…" : "Add to this plan"}
        </button>
      </div>
    </div>
  );
}

/**
 * Add or edit a membership plan — one Silver / Gold / Diamond box.
 *
 * Reads top to bottom the way the office thinks about it: what is it called, how long
 * and for how much, which services are in it, then how it is shown. The preview at the
 * end is the customer's box, so nothing has to be imagined.
 */
export default function MembershipForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(id);

  // A service's page opens in place of this form. It is in the address (?service=...) so
  // the browser's Back button returns to the plan, with everything typed still here.
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const designing = searchParams.get("service");
  const lastDesigned = useRef(null);

  const openDesign = (serviceId) => {
    lastDesigned.current = serviceId;
    setSearchParams({ service: serviceId }, { state: { fromPlan: true } });
    window.scrollTo(0, 0);
  };
  const closeDesign = (saved) => {
    if (saved) amcAdminApi.getSubcategories().then(setSubcategories).catch(() => {});
    if (location.state?.fromPlan) navigate(-1);
    else setSearchParams({}, { replace: true });
  };

  useEffect(() => {
    if (designing || !lastDesigned.current) return;
    document.getElementById(`plan-service-${lastDesigned.current}`)?.scrollIntoView({ block: "center" });
    lastDesigned.current = null;
  }, [designing]);

  const [form, setForm] = useState(EMPTY);
  const [subcategories, setSubcategories] = useState([]);
  const [zones, setZones] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [subs, zoneRows, row] = await Promise.all([
          amcAdminApi.getSubcategories(),
          amcAdminApi.getMembershipZones().catch(() => []),
          editing ? amcAdminApi.getMembership(id) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setSubcategories(subs);
        setZones(zoneRows);
        if (row) {
          setForm({
            name: row.name || "",
            tier: row.tier || "other",
            badge: row.badge || "",
            tagline: row.tagline || "",
            description: row.description || "",
            image: row.image || "",
            durationMonths: row.durationMonths ?? 12,
            price: row.price ?? "",
            mrp: row.mrp ?? "",
            advanceAmount: row.advanceAmount || "",
            balanceMode: row.balanceMode || "per_visit",
            services: (row.services || []).map((s) => ({
              subcategoryId: String(s.subcategoryId),
              visits: s.visits,
              description: s.ownDescription || "",
              includes: s.ownIncludes || [],
              contractorAmount: s.contractorAmount || "",
            })),
            zoneIds: (row.zoneIds || []).map(String),
            features: row.features || [],
            terms: row.terms || "",
            displayOrder: row.displayOrder ?? 0,
            status: row.status || "active",
          });
        }
      } catch (error) {
        if (cancelled) return;
        toast.error(errorMessage(error, "Could not load this plan"));
        navigate("/admin/amc/memberships");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editing, id, navigate]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  // Names for the preview, resolved from the catalogue list rather than stored on the form.
  const serviceMeta = useMemo(() => new Map(subcategories.map((s) => [String(s._id), s])), [subcategories]);
  const totalVisits = form.services.reduce((n, l) => n + (Number(l.visits) || 0), 0);

  const submit = async (event) => {
    event?.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = "Plan name is required";

    const months = Number(form.durationMonths);
    if (!Number.isInteger(months) || months < 1 || months > 60) next.durationMonths = "Between 1 and 60 months";

    const price = Number(form.price);
    if (form.price === "" || Number.isNaN(price) || price < 1) next.price = "Enter the price the customer pays";
    else if (form.mrp !== "" && Number(form.mrp) > 0 && Number(form.mrp) <= price) {
      next.mrp = "The original price must be higher than the price";
    }
    const advance = Number(form.advanceAmount) || 0;
    if (advance < 0 || (advance > 0 && advance < 1)) next.advanceAmount = "At least ₹1, or leave empty";
    else if (advance > price) next.advanceAmount = "The advance cannot be more than the price";
    if (!form.services.length) next.services = "Tick at least one service for this plan.";

    setErrors(next);
    if (Object.keys(next).length) {
      toast.error(next.services || "Check the highlighted fields");
      return;
    }

    setSaving(true);
    try {
      const body = {
        ...form,
        name: form.name.trim(),
        durationMonths: months,
        price,
        mrp: form.mrp === "" ? null : Number(form.mrp),
        advanceAmount: advance,
        displayOrder: Number(form.displayOrder) || 0,
        services: form.services.map((l) => ({
          subcategoryId: l.subcategoryId,
          visits: Number(l.visits) || 1,
          description: (l.description || "").trim(),
          includes: l.includes || [],
          contractorAmount: Number(l.contractorAmount) || 0,
        })),
      };
      if (editing) {
        await amcAdminApi.updateMembership(id, body);
        toast.success("Plan updated");
      } else {
        await amcAdminApi.createMembership(body);
        toast.success("Plan created");
      }
      navigate("/admin/amc/memberships");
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

  if (designing) return <SubcategoryForm key={designing} serviceId={designing} onClose={closeDesign} />;

  const theme = tierTheme(form.tier);
  const save = form.mrp && Number(form.mrp) > Number(form.price)
    ? Math.round(((Number(form.mrp) - Number(form.price)) / Number(form.mrp)) * 100)
    : 0;

  return (
    <FormPageShell
      title={editing ? "Edit membership plan" : "Add membership plan"}
      description="One box on the AMC home screen: the services inside it, how long it lasts and what it costs."
      icon={<Award className="h-5 w-5" />}
      iconClassName="bg-violet-600"
      onBack={() => navigate("/admin/amc/memberships")}
    >
      <form onSubmit={submit} className="space-y-6">
        <FormSection title="Basics" description="What the box is called and the colour it shows in.">
          <FormField label="Plan name" required error={errors.name} htmlFor="name" helperText='For example "Diamond".'>
            <input
              id="name"
              className={formInputClass}
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="Diamond"
              maxLength={120}
            />
          </FormField>

          <FormField label="Badge" htmlFor="badge" helperText='Optional ribbon, e.g. "Most popular".'>
            <input
              id="badge"
              className={formInputClass}
              value={form.badge}
              onChange={(e) => setField("badge", e.target.value)}
              maxLength={40}
            />
          </FormField>

          <FormField label="Box colour" span="full" helperText="Only changes how the box looks.">
            <div className="flex flex-wrap gap-2">
              {TIERS.map((t) => {
                const th = tierTheme(t);
                const on = form.tier === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setField("tier", t)}
                    aria-pressed={on}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-all ${
                      on ? "border-slate-900 bg-slate-50 shadow-sm" : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <span className={`h-5 w-5 rounded-full bg-gradient-to-br ${th.head}`} />
                    {th.label}
                  </button>
                );
              })}
            </div>
          </FormField>

          <FormField label="Short line" span="full" htmlFor="tagline" helperText="Shown under the name.">
            <input
              id="tagline"
              className={formInputClass}
              value={form.tagline}
              onChange={(e) => setField("tagline", e.target.value)}
              placeholder="Everything your home needs, all year"
              maxLength={160}
            />
          </FormField>

          <FormField label="Description" span="full" htmlFor="description">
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

        <FormSection title="Duration and price" description="The cover starts the day the customer pays the advance (or the full price).">
          <FormField
            label="Runs for (months)"
            required
            error={errors.durationMonths}
            htmlFor="durationMonths"
            helperText={`That is ${durationLabel(form.durationMonths)} from the day the customer pays.`}
          >
            <input
              id="durationMonths"
              type="number"
              min={1}
              max={60}
              className={formInputClass}
              value={form.durationMonths}
              onChange={(e) => setField("durationMonths", e.target.value)}
            />
            <div className="mt-2 flex gap-2">
              {DURATION_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setField("durationMonths", m)}
                  className={`rounded-lg border px-3 py-1 text-xs font-bold ${
                    Number(form.durationMonths) === m
                      ? "border-violet-600 bg-violet-600 text-white"
                      : "border-slate-300 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {m} m
                </button>
              ))}
            </div>
          </FormField>

          <FormField label="Price (₹)" required error={errors.price} htmlFor="price" helperText="What the customer pays.">
            <input
              id="price"
              type="number"
              min={1}
              step="1"
              className={formInputClass}
              value={form.price}
              onChange={(e) => setField("price", e.target.value)}
              placeholder="9999"
            />
          </FormField>
          <FormField
            label="Original price (₹)"
            error={errors.mrp}
            htmlFor="mrp"
            helperText={save > 0 ? `Shown struck through, as ${save}% off.` : "Optional strike-through price."}
          >
            <input
              id="mrp"
              type="number"
              min={0}
              step="1"
              className={formInputClass}
              value={form.mrp}
              onChange={(e) => setField("mrp", e.target.value)}
              placeholder="14999"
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
          {Number(form.advanceAmount) > 0 && Number(form.advanceAmount) < Number(form.price) ? (
            <FormField
              label="When is the balance paid?"
              span="full"
              helperText={`Balance of ${rupees(Number(form.price) - Number(form.advanceAmount))}${
                form.balanceMode === "per_visit" && totalVisits
                  ? ` is split over ${totalVisits} visits — about ${rupees(Math.round((Number(form.price) - Number(form.advanceAmount)) / totalVisits))} each.`
                  : " is paid in one go, before the last visit can start."
              }`}
            >
              <div className="flex flex-wrap gap-2">
                {[["per_visit", "A part with every visit"], ["at_end", "All at the end"]].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setField("balanceMode", value)}
                    aria-pressed={form.balanceMode === value}
                    className={`rounded-lg border px-3 py-2 text-sm font-semibold ${
                      form.balanceMode === value ? "border-violet-600 bg-violet-600 text-white" : "border-slate-300 bg-white text-slate-700"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </FormField>
          ) : null}
        </FormSection>

        <FormSection
          title="Services in this plan"
          description="Tick every service the customer gets, then set how many visits of each."
          bodyClassName="grid-cols-1 md:grid-cols-1"
        >
          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 text-sm">
            <span className="font-semibold text-slate-700">
              {form.services.length} service{form.services.length === 1 ? "" : "s"} selected
            </span>
            <span className="font-bold text-violet-700">{totalVisits} visits in total</span>
          </div>
          <QuickAddService
            onCreated={(created) => {
              setSubcategories((prev) => [...prev, created]);
              setField("services", [...form.services, { subcategoryId: String(created._id), visits: DEFAULT_VISITS }]);
            }}
          />
          <ServicePicker
            subcategories={subcategories}
            lines={form.services}
            onChange={(services) => setField("services", services)}
            onDesign={openDesign}
            error={errors.services}
          />
        </FormSection>

        <FormSection
          title="Where it is sold"
          description="Pick the zones where customers can see and buy this plan."
          bodyClassName="grid-cols-1 md:grid-cols-1"
        >
          <div className="flex rounded-lg bg-slate-100 p-1 text-sm font-semibold sm:w-fit">
            <button
              type="button"
              onClick={() => setField("zoneIds", [])}
              className={`rounded-md px-3 py-1.5 ${form.zoneIds.length === 0 ? "bg-white text-violet-700 shadow-sm" : "text-slate-600"}`}
            >
              All zones
            </button>
            <button
              type="button"
              onClick={() => zones.length && form.zoneIds.length === 0 && setField("zoneIds", [String(zones[0]._id)])}
              className={`rounded-md px-3 py-1.5 ${form.zoneIds.length > 0 ? "bg-white text-violet-700 shadow-sm" : "text-slate-600"}`}
            >
              Only some zones
            </button>
          </div>

          {form.zoneIds.length === 0 ? (
            <p className="text-xs font-medium text-slate-500">
              Shown wherever the zone serves every category used by this plan's services.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {zones.map((zone) => {
                  const zid = String(zone._id);
                  const on = form.zoneIds.includes(zid);
                  return (
                    <button
                      key={zid}
                      type="button"
                      onClick={() => setField("zoneIds", on ? form.zoneIds.filter((z) => z !== zid) : [...form.zoneIds, zid])}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold ${
                        on ? "border-violet-600 bg-violet-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-violet-300"
                      }`}
                    >
                      {on ? <Check className="h-3.5 w-3.5" /> : null}
                      {zone.name}
                      {zone.city ? <span className={on ? "text-white/80" : "text-slate-400"}>· {zone.city}</span> : null}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs font-medium text-slate-500">
                Sold only in the selected zones, even if a zone has not switched on every category used here. Untick all to go back to "All zones".
              </p>
            </div>
          )}
          {!zones.length ? (
            <p className="text-xs font-medium text-amber-700">No zones have been created yet (AMC → Zones).</p>
          ) : null}
        </FormSection>

        <FormSection title="Selling points" description="The ticks on the box, and the plan's own terms.">
          <FormField span="full">
            <ChipListEditor
              label="What the customer gets"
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
              folder="amc/memberships"
              value={form.image}
              onChange={(value) => setField("image", value)}
              helperText="Optional."
            />
          </FormField>
        </FormSection>

        <FormSection title="Preview" description="Roughly how the box reads to a customer." bodyClassName="grid-cols-1 md:grid-cols-1">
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
              <div className="mt-3 flex items-end gap-2">
                <p className="text-2xl font-extrabold">{rupees(form.price || 0)}</p>
                {save > 0 ? <p className="pb-1 text-sm text-white/70 line-through">{rupees(form.mrp)}</p> : null}
              </div>
              <p className="mt-1 flex items-center gap-3 text-xs text-white/85">
                <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {durationLabel(form.durationMonths)}</span>
                <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {totalVisits} visits</span>
              </p>
            </div>
            <div className="space-y-3 px-4 py-4">
              {form.services.length ? (
                <ul className="space-y-1.5">
                  {form.services.map((l) => {
                    const meta = serviceMeta.get(l.subcategoryId);
                    const Icon = serviceIcon(meta?.icon);
                    return (
                      <li key={l.subcategoryId} className="flex items-center gap-2 text-sm text-slate-800">
                        <Icon className="h-4 w-4 shrink-0 text-slate-500" />
                        <span className="min-w-0 flex-1 truncate">{meta?.name || "Service"}</span>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                          {l.visits}×
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-xs text-slate-400">Tick services above and they appear here.</p>
              )}
              {form.features.length ? (
                <ul className="space-y-1 border-t border-slate-100 pt-3">
                  {form.features.slice(0, 4).map((f) => (
                    <li key={f} className="flex items-start gap-2 text-xs font-medium text-slate-600">
                      <BadgeCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /> {f}
                    </li>
                  ))}
                </ul>
              ) : null}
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
            onCancel={() => navigate("/admin/amc/memberships")}
            submitLabel={editing ? "Save changes" : "Create plan"}
            submitting={saving}
          />
        </div>
      </form>
    </FormPageShell>
  );
}
