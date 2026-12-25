import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Check, Loader2, Map as MapIcon } from "lucide-react";
// MapIcon is the page icon passed to FormPageShell below.
import FormPageShell from "@/shared/components/admin/FormPageShell";
import FormSection from "@/shared/components/admin/FormSection";
import FormField, { formInputClass } from "@/shared/components/admin/FormField";
import FormActions from "@/shared/components/admin/FormActions";
import { fieldOpsApi } from "../../services/fieldOpsApi";
import ZoneMapEditor from "../../components/ZoneMapEditor";

import SelectBox from "../../components/SelectBox";
const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/** A tick-list of categories. Both modules' lists are shown, because a zone covers both. */
function CategoryPicker({ label, hint, options, selected, onToggle, accent }) {
  if (!options.length) {
    return (
      <div>
        <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
        <p className="rounded-lg border border-dashed border-slate-300 px-3 py-2.5 text-xs text-slate-500">
          No categories exist in that module yet.
        </p>
      </div>
    );
  }
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-slate-700">{label}</span>
        <span className="text-xs text-slate-400">{selected.length} of {options.length} selected</span>
      </div>
      <p className="mb-2 text-xs text-slate-500">{hint}</p>
      <div className="grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/60 p-2 sm:grid-cols-2">
        {options.map((option) => {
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
                on ? "border-current bg-current/10" : "border-slate-300"
              }`}>
                {on ? <Check className="h-3 w-3" /> : null}
              </span>
              <span className="truncate">{option.name}</span>
              {option.status === "inactive" ? (
                <span className="ml-auto shrink-0 text-[10px] font-semibold uppercase text-slate-400">off</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const EMPTY = {
  name: "", code: "", description: "", city: "", state: "",
  geometry: null, radiusEnabled: false, radiusKm: "", center: { lat: null, lng: null },
  amcCategories: [], constructionCategories: [], status: "active", displayOrder: 0,
};

export default function ZoneForm({ moduleKey = "construction" }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const api = useMemo(() => fieldOpsApi(moduleKey), [moduleKey]);
  const base = `/admin/${moduleKey === "amc" ? "amc" : "construction"}/zones`;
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
      // Category lists are fetched with allSettled: an admin with rights to only one
      // module still gets a usable form instead of a failed page.
      const [amc, construction] = await Promise.allSettled([
        api.listAmcCategories(),
        api.listConstructionCategories(),
      ]);
      if (cancelled) return;
      if (amc.status === "fulfilled") setAmcOptions(amc.value || []);
      if (construction.status === "fulfilled") setConstructionOptions(construction.value || []);

      if (!isEdit) return;
      try {
        const zone = await api.getZone(id);
        if (cancelled) return;
        setForm({
          ...EMPTY,
          ...zone,
          radiusKm: zone.radiusKm ?? "",
          center: zone.center || { lat: null, lng: null },
          // Populated on read, ids on write.
          amcCategories: (zone.amcCategories || []).map((c) => c._id || c),
          constructionCategories: (zone.constructionCategories || []).map((c) => c._id || c),
        });
      } catch (error) {
        toast.error(errorMessage(error, "Could not load the zone"));
        navigate(base, { replace: true });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [api, id, isEdit, navigate, base]);

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = "Give the zone a name";
    if (!form.code.trim()) next.code = "Give the zone a short code";
    const hasPolygon = Boolean(form.geometry?.coordinates?.length);
    const hasCircle = form.radiusEnabled && Number(form.radiusKm) > 0
      && form.center?.lat != null && form.center?.lng != null;
    if (!hasPolygon && !hasCircle) {
      next.shape = "Draw the zone on the map, or switch on the radius and set a centre point";
    }
    if (form.radiusEnabled && !(Number(form.radiusKm) > 0)) next.radiusKm = "Enter a radius above 0";
    setErrors(next);
    return !Object.keys(next).length;
  };

  const save = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const body = {
        ...form,
        radiusKm: form.radiusKm === "" ? null : Number(form.radiusKm),
        displayOrder: Number(form.displayOrder) || 0,
      };
      if (isEdit) await api.updateZone(id, body);
      else await api.createZone(body);
      toast.success(isEdit ? "Zone updated" : "Zone created");
      navigate(base);
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the zone"));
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
      icon={<MapIcon className="h-5 w-5" />}
      title={isEdit ? `Edit ${form.name || "zone"}` : "Add a service zone"}
      description="Draw the area, then choose which categories are sold inside it."
      onBack={() => navigate(base)}
    >
      <FormSection title="Zone details" description="How this area is identified in the admin and in reports.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Zone name" required error={errors.name}>
            <input
              className={formInputClass}
              value={form.name}
              maxLength={120}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Indore Central"
            />
          </FormField>
          <FormField label="Short code" required error={errors.code} helperText="Used in reports and imports.">
            <input
              className={formInputClass}
              value={form.code}
              maxLength={40}
              onChange={(e) => set("code", e.target.value.toUpperCase())}
              placeholder="IND-CENTRAL"
            />
          </FormField>
          <FormField label="City">
            <input className={formInputClass} value={form.city} maxLength={80} onChange={(e) => set("city", e.target.value)} />
          </FormField>
          <FormField label="State">
            <input className={formInputClass} value={form.state} maxLength={80} onChange={(e) => set("state", e.target.value)} />
          </FormField>
        </div>
        <FormField label="Notes">
          <textarea
            className={formInputClass}
            rows={2}
            maxLength={600}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Anything the team should know about this area"
          />
        </FormField>
      </FormSection>

      <FormSection
        title="Area on the map"
        description="Draw the outline. You can also add a centre point and radius, which widens the zone beyond the outline — a pin counts as inside if it is in either."
      >
        <ZoneMapEditor
          value={form.geometry}
          onChange={(geometry) => set("geometry", geometry)}
          center={form.center}
          radiusKm={form.radiusKm}
          radiusEnabled={form.radiusEnabled}
          onCenterChange={(center) => set("center", center)}
        />
        {errors.shape ? <p className="text-xs font-medium text-rose-600">{errors.shape}</p> : null}

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3">
          <input
            type="checkbox"
            checked={form.radiusEnabled}
            onChange={(e) => set("radiusEnabled", e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-slate-300"
          />
          <span>
            <span className="block text-sm font-semibold text-slate-900">Also cover a radius around a centre point</span>
            <span className="block text-xs text-slate-500">
              Useful for a new city before the outline is drawn. Click the map to place the centre.
            </span>
          </span>
        </label>

        {form.radiusEnabled ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Radius (km)" error={errors.radiusKm}>
              <input
                className={formInputClass}
                type="number"
                min={0}
                max={500}
                value={form.radiusKm}
                onChange={(e) => set("radiusKm", e.target.value)}
              />
            </FormField>
            <FormField label="Centre latitude">
              <input className={formInputClass} value={form.center?.lat ?? ""} readOnly placeholder="Click the map" />
            </FormField>
            <FormField label="Centre longitude">
              <input className={formInputClass} value={form.center?.lng ?? ""} readOnly placeholder="Click the map" />
            </FormField>
          </div>
        ) : null}
      </FormSection>

      <FormSection
        title="What is sold here"
        description="Only the categories ticked below are shown to customers whose address falls in this zone. A category in no zone is sold nowhere."
      >
        <CategoryPicker
          label="AMC categories"
          helperText="From the AMC catalogue."
          options={amcOptions}
          selected={form.amcCategories}
          onToggle={(value) => toggle("amcCategories", value)}
          accent="border-violet-400 bg-violet-50 text-violet-800"
        />
        <CategoryPicker
          label="Construction categories"
          helperText="From the Construction catalogue."
          options={constructionOptions}
          selected={form.constructionCategories}
          onToggle={(value) => toggle("constructionCategories", value)}
          accent="border-amber-400 bg-amber-50 text-amber-900"
        />
        {!form.amcCategories.length && !form.constructionCategories.length ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Nothing is ticked, so this zone will show an empty catalogue to customers in it.
          </p>
        ) : null}
      </FormSection>

      <FormSection title="Visibility">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Status" helperText="An inactive zone stops matching customers and contractors.">
            <SelectBox className={formInputClass} value={form.status} onChange={(e) => set("status", e.target.value)}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </SelectBox>
          </FormField>
          <FormField label="Display order" helperText="Lower numbers win when two zones overlap.">
            <input
              className={formInputClass}
              type="number"
              value={form.displayOrder}
              onChange={(e) => set("displayOrder", e.target.value)}
            />
          </FormField>
        </div>
      </FormSection>

      <FormActions
        onCancel={() => navigate(base)}
        onSubmit={save}
        submitLabel={isEdit ? "Save changes" : "Create zone"}
        submitting={saving}
      />
    </FormPageShell>
  );
}
