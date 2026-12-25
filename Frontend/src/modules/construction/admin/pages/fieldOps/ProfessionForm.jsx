import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { BriefcaseBusiness, Check, Loader2, Search } from "lucide-react";
import FormPageShell from "@/shared/components/admin/FormPageShell";
import FormSection from "@/shared/components/admin/FormSection";
import FormField, { formInputClass } from "@/shared/components/admin/FormField";
import FormActions from "@/shared/components/admin/FormActions";
import { fieldOpsApi } from "../../services/fieldOpsApi";
import IconChooser from "../../components/IconChooser";
import { serviceIcon } from "@/modules/amc/shared/serviceIcons";

import SelectBox from "../../components/SelectBox";
const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

function CategoryPicker({ label, hint, options, selected, onSetSelected, onToggle, accent }) {
  const [query, setQuery] = useState("");

  if (!options.length) {
    return (
      <div>
        <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
        <p className="rounded-lg border border-dashed border-slate-300 px-3 py-2.5 text-xs text-slate-500">
          Nothing exists in that module yet.
        </p>
      </div>
    );
  }

  const term = query.trim().toLowerCase();
  const shown = term
    ? options.filter((o) => `${o.name} ${o.hint || ""}`.toLowerCase().includes(term))
    : options;
  const shownIds = shown.map((o) => o._id);
  const allShownOn = shownIds.length > 0 && shownIds.every((id) => selected.includes(id));

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-slate-700">{label}</span>
        <span className={`text-xs ${selected.length ? "font-semibold text-slate-600" : "text-slate-400"}`}>
          {selected.length} of {options.length} selected
        </span>
      </div>
      <p className="mb-2 text-xs text-slate-500">{hint}</p>

      <div className="mb-2 flex items-center gap-2">
        {options.length > 6 ? (
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-2 text-sm outline-none focus:border-[#FF6A00] focus:ring-2 focus:ring-[#FF6A00]/20"
            />
          </div>
        ) : <span className="flex-1" />}
        <button
          type="button"
          disabled={!shownIds.length}
          onClick={() => onSetSelected(allShownOn
            ? selected.filter((id) => !shownIds.includes(id))
            : [...new Set([...selected, ...shownIds])])}
          className="shrink-0 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
        >
          {allShownOn ? (term ? "Clear these" : "Clear all") : (term ? "Select these" : "Select all")}
        </button>
      </div>

      {/* Every option is on the page: no box inside the page to scroll. */}
      <div className="grid grid-cols-1 gap-1.5 rounded-lg border border-slate-200 bg-slate-50/60 p-2 sm:grid-cols-2">
        {shown.map((option) => {
          const on = selected.includes(option._id);
          return (
            <button
              key={option._id}
              type="button"
              onClick={() => onToggle(option._id)}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors ${
                on ? `${accent} font-semibold` : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                on ? "border-current" : "border-slate-300"
              }`}>
                {on ? <Check className="h-3 w-3" /> : null}
              </span>
              <span className="min-w-0">
                <span className="block truncate">{option.name}</span>
                {option.hint ? <span className="block truncate text-[11px] font-normal text-slate-400">{option.hint}</span> : null}
              </span>
            </button>
          );
        })}
        {!shown.length ? <p className="col-span-full py-3 text-center text-xs text-slate-500">Nothing matches "{query}"</p> : null}
      </div>
    </div>
  );
}

const EMPTY = {
  name: "", icon: "wrench", description: "",
  amcSubcategories: [], constructionCategories: [], status: "active", displayOrder: 0,
};

/** How the profession will look and what it covers, updating as the form is filled in. */
function ProfessionPreview({ form, total }) {
  const Icon = serviceIcon(form.icon);
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">Preview</p>
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF3EB] text-[#FF6A00]">
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">{form.name.trim() || "Profession name"}</p>
          <p className="text-xs text-slate-500">
            {total ? `Covers ${form.amcSubcategories.length} AMC · ${form.constructionCategories.length} construction` : "Covers nothing yet"}
          </p>
        </div>
      </div>
      {form.description.trim() ? <p className="mt-3 line-clamp-3 text-xs text-slate-600">{form.description.trim()}</p> : null}
      <p className={`mt-3 text-[11px] font-semibold ${form.status === "active" ? "text-emerald-600" : "text-slate-400"}`}>
        {form.status === "active" ? "Active" : "Inactive"}
      </p>
    </div>
  );
}

export default function ProfessionForm({ moduleKey = "construction" }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const api = useMemo(() => fieldOpsApi(moduleKey), [moduleKey]);
  const base = `/admin/${moduleKey === "amc" ? "amc" : "construction"}/professions`;
  const isEdit = Boolean(id);

  const [form, setForm] = useState(EMPTY);
  const [amcOptions, setAmcOptions] = useState([]);
  const [constructionOptions, setConstructionOptions] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const toggle = (key, value) => setForm((f) => ({
    ...f,
    [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value],
  }));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [amc, construction] = await Promise.allSettled([
        api.listAmcServices(),
        api.listConstructionCategories(),
      ]);
      if (cancelled) return;
      if (amc.status === "fulfilled") {
        setAmcOptions((amc.value || []).map((s) => ({ _id: String(s._id), name: s.name, hint: s.categoryId?.name || "" })));
      }
      if (construction.status === "fulfilled") setConstructionOptions(construction.value || []);

      if (!isEdit) return;
      try {
        const row = await api.getProfession(id);
        if (cancelled) return;
        setForm({
          ...EMPTY,
          ...row,
          amcSubcategories: (row.amcSubcategories || []).map((c) => String(c._id || c)),
          constructionCategories: (row.constructionCategories || []).map((c) => c._id || c),
        });
      } catch (error) {
        toast.error(errorMessage(error, "Could not load the profession"));
        navigate(base, { replace: true });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [api, id, isEdit, navigate, base]);

  const total = form.amcSubcategories.length + form.constructionCategories.length;

  const save = async () => {
    const next = {};
    if (!form.name.trim()) next.name = "Give the profession a name";
    // Mirrors the server rule: a profession covering nothing routes nothing.
    if (!total) next.categories = "Pick at least one service or category, or this profession routes no work";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const body = {
        name: form.name,
        icon: form.icon,
        description: form.description,
        status: form.status,
        amcSubcategories: form.amcSubcategories,
        constructionCategories: form.constructionCategories,
        displayOrder: Number(form.displayOrder) || 0,
      };
      if (isEdit) await api.updateProfession(id, body);
      else await api.createProfession(body);
      toast.success(isEdit ? "Profession updated" : "Profession created");
      navigate(base);
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the profession"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <FormPageShell
      icon={<BriefcaseBusiness className="h-5 w-5" />}
      title={isEdit ? `Edit ${form.name || "profession"}` : "Add a profession"}
      description="A trade, and everything it is qualified to take on across both modules."
      onBack={() => navigate(base)}
    >
      <FormSection title="Profession" description="What this trade is called in the admin and on the contractor's profile.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Name" required error={errors.name}>
            <input
              className={formInputClass}
              value={form.name}
              maxLength={120}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Electrician"
            />
          </FormField>
          <FormField label="Status">
            <SelectBox className={formInputClass} value={form.status} onChange={(e) => set("status", e.target.value)}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </SelectBox>
          </FormField>
        </div>
        <FormField label="Description">
          <textarea
            className={formInputClass}
            rows={2}
            maxLength={600}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="What this trade handles"
          />
        </FormField>
        <div className="grid gap-4 lg:grid-cols-[1fr_16rem] lg:items-start">
          <IconChooser label="Icon" value={form.icon} onChange={(icon) => set("icon", icon)} />
          <ProfessionPreview form={form} total={total} />
        </div>
      </FormSection>

      <FormSection
        title="Work this profession covers"
        description="A booking for anything ticked here is offered to contractors holding this profession — provided they also cover the booking's zone."
      >
        <div className="grid gap-6 xl:grid-cols-2">
          <CategoryPicker
            label="AMC services"
            hint="Tick exactly what this trade can do. RO repair reaches only the people who do RO repair."
            options={amcOptions}
            selected={form.amcSubcategories}
            onToggle={(value) => toggle("amcSubcategories", value)}
            onSetSelected={(next) => set("amcSubcategories", next)}
            accent="border-violet-400 bg-violet-50 text-violet-800"
          />
          <CategoryPicker
            label="Construction categories"
            hint="Project work this trade can take on."
            options={constructionOptions}
            selected={form.constructionCategories}
            onToggle={(value) => toggle("constructionCategories", value)}
            onSetSelected={(next) => set("constructionCategories", next)}
            accent="border-amber-400 bg-amber-50 text-amber-900"
          />
        </div>
        {total === 0 ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Nothing is ticked yet. A profession that covers nothing routes no work, so it can't be saved until you tick at least one service or category.
          </p>
        ) : null}
        {errors.categories ? <p className="text-xs font-medium text-rose-600">{errors.categories}</p> : null}
        {total > 0 ? (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            {total} selected. Remember to give this profession to
            your contractors — a profession nobody holds still routes nothing.
          </p>
        ) : null}
      </FormSection>

      <FormActions
        onCancel={() => navigate(base)}
        onSubmit={save}
        submitLabel={isEdit ? "Save changes" : "Create profession"}
        submitting={saving}
      />
    </FormPageShell>
  );
}
