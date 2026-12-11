import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ListTree, Loader2, Plus, Trash2 } from "lucide-react";
import FormPageShell from "@/shared/components/admin/FormPageShell";
import FormSection from "@/shared/components/admin/FormSection";
import FormField, { formInputClass } from "@/shared/components/admin/FormField";
import FormActions from "@/shared/components/admin/FormActions";
import MediaUploadField from "@/shared/components/MediaUploadField";
import ChipListEditor from "@/modules/construction/admin/components/ChipListEditor";
import amcAdminApi from "../services/amcAdminApi";
import IconPicker from "../components/IconPicker";
import ZoneChooser from "../components/ZoneChooser";
import { serviceIcon } from "../../shared/serviceIcons";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const EMPTY = {
  categoryId: "",
  name: "",
  tagline: "",
  description: "",
  icon: "wrench",
  image: "",
  highlights: [],
  inclusions: [],
  exclusions: [],
  faqs: [],
  zoneIds: [],
  displayOrder: 0,
  status: "active",
};

/**
 * Add or edit one service (RO repair, AC service ...).
 *
 * This page owns the "what we provide" content the customer reads before choosing a
 * plan: the highlight cards, what is and is not covered, and the common questions.
 * The price never appears here — that belongs to the plans underneath.
 *
 * It is also opened inside the membership plan form, which passes `serviceId` and
 * `onClose` so Back, Cancel and Save all return to the plan instead of the list.
 */
export default function SubcategoryForm({ serviceId, onClose }) {
  const route = useParams();
  const id = serviceId || route.id;
  const embedded = Boolean(onClose);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const editing = Boolean(id);
  const leave = () => (embedded ? onClose() : navigate("/admin/amc/services"));

  const [form, setForm] = useState({ ...EMPTY, categoryId: params.get("categoryId") || "" });
  const [categories, setCategories] = useState([]);
  const [zones, setZones] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const [cats, zoneRows, row] = await Promise.all([
          amcAdminApi.getCategories(),
          amcAdminApi.getCatalogZones().catch(() => []),
          editing ? amcAdminApi.getSubcategory(id) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setCategories(cats);
        setZones(zoneRows);
        if (row) {
          setForm({
            categoryId: String(row.categoryId?._id || row.categoryId || ""),
            name: row.name || "",
            tagline: row.tagline || "",
            description: row.description || "",
            icon: row.icon || "wrench",
            image: row.image || "",
            highlights: row.highlights || [],
            inclusions: row.inclusions || [],
            exclusions: row.exclusions || [],
            faqs: row.faqs || [],
            zoneIds: (row.zoneIds || []).map(String),
            displayOrder: row.displayOrder ?? 0,
            status: row.status || "active",
          });
        } else if (!params.get("categoryId") && cats.length === 1) {
          // Only one category exists, so there is nothing to choose.
          setForm((prev) => ({ ...prev, categoryId: String(cats[0]._id) }));
        }
      } catch (error) {
        if (cancelled) return;
        toast.error(errorMessage(error, "Could not load this service"));
        if (!embedded) navigate("/admin/amc/services");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [editing, embedded, id, navigate, params]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const updateRow = (key, index, patch) =>
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].map((row, i) => (i === index ? { ...row, ...patch } : row)),
    }));

  const removeRow = (key, index) =>
    setForm((prev) => ({ ...prev, [key]: prev[key].filter((_, i) => i !== index) }));

  const submit = async (event) => {
    event?.preventDefault();
    const next = {};
    if (!form.categoryId) next.categoryId = "Choose a category";
    if (!form.name.trim()) next.name = "Service name is required";
    const order = Number(form.displayOrder);
    if (!Number.isInteger(order) || order < 0) next.displayOrder = "Use a whole number, 0 or more";
    // Drop half-filled rows rather than failing on the server.
    const highlights = form.highlights.filter((h) => h.title.trim());
    const faqs = form.faqs.filter((f) => f.question.trim());
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const body = { ...form, name: form.name.trim(), displayOrder: order, highlights, faqs };
      if (editing) {
        await amcAdminApi.updateSubcategory(id, body);
        toast.success("Service updated");
      } else {
        await amcAdminApi.createSubcategory(body);
        toast.success("Service created");
      }
      if (embedded) onClose(true);
      else navigate(`/admin/amc/services${form.categoryId ? `?categoryId=${form.categoryId}` : ""}`);
    } catch (error) {
      toast.error(errorMessage(error, "Could not save this service"));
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

  const PreviewIcon = serviceIcon(form.icon);

  return (
    <FormPageShell
      title={editing ? "Edit service" : "Add service"}
      description={
        embedded
          ? "Saving here updates this service everywhere. What you changed in the plan is kept."
          : "What the cover includes. Prices and visit counts live on the plans underneath."
      }
      icon={<ListTree className="h-5 w-5" />}
      iconClassName="bg-emerald-600"
      onBack={leave}
    >
      <form onSubmit={submit} className="space-y-6">
        <FormSection title="Basics" description="Where this service sits and what it is called.">
          <FormField label="Category" required error={errors.categoryId} htmlFor="categoryId">
            <select
              id="categoryId"
              className={formInputClass}
              value={form.categoryId}
              onChange={(e) => setField("categoryId", e.target.value)}
            >
              <option value="">Choose a category</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                  {c.status !== "active" ? " (inactive)" : ""}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Service name" required error={errors.name} htmlFor="name">
            <input
              id="name"
              className={formInputClass}
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="RO repair"
              maxLength={120}
            />
          </FormField>

          <FormField label="Tagline" htmlFor="tagline" span="full">
            <input
              id="tagline"
              className={formInputClass}
              value={form.tagline}
              onChange={(e) => setField("tagline", e.target.value)}
              placeholder="Filter changes, servicing and breakdown cover"
              maxLength={160}
            />
          </FormField>

          <FormField
            label="About this service"
            htmlFor="description"
            span="full"
            helperText="Shown at the top of the customer's service page."
          >
            <textarea
              id="description"
              rows={4}
              className={formInputClass}
              value={form.description}
              onChange={(e) => setField("description", e.target.value)}
              placeholder="Describe the cover in a couple of sentences."
              maxLength={3000}
            />
          </FormField>
        </FormSection>

        <FormSection title="Appearance" description="The icon and artwork for this service.">
          <FormField span="full">
            <IconPicker value={form.icon} onChange={(value) => setField("icon", value)} />
          </FormField>
          <FormField span="full">
            <MediaUploadField
              label="Cover image"
              imageOnly
              folder="amc/services"
              value={form.image}
              onChange={(value) => setField("image", value)}
              helperText="Optional. Shown as the banner on the service page."
            />
          </FormField>
          <FormField label="Preview" span="full">
            <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              {form.image ? (
                <img src={form.image} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
              ) : (
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <PreviewIcon className="h-6 w-6" />
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-slate-900">{form.name || "Service name"}</p>
                <p className="truncate text-sm text-slate-500">{form.tagline || "Your tagline shows here"}</p>
              </div>
            </div>
          </FormField>
        </FormSection>

        <FormSection
          title="What we provide"
          description="The cards shown above the plans — the reasons to take this cover."
          bodyClassName="grid-cols-1 md:grid-cols-1"
          actions={
            <button
              type="button"
              onClick={() =>
                setForm((p) => ({ ...p, highlights: [...p.highlights, { icon: "wrench", title: "", description: "" }] }))
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          }
        >
          {form.highlights.length ? (
            <div className="space-y-3">
              {form.highlights.map((row, index) => {
                const RowIcon = serviceIcon(row.icon);
                return (
                  <div key={index} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                        <RowIcon className="h-4 w-4 text-emerald-600" /> Highlight {index + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeRow("highlights", index)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Remove highlight ${index + 1}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <input
                        className={formInputClass}
                        value={row.title}
                        onChange={(e) => updateRow("highlights", index, { title: e.target.value })}
                        placeholder="Free filter replacement"
                        maxLength={120}
                      />
                      <input
                        className={formInputClass}
                        value={row.description}
                        onChange={(e) => updateRow("highlights", index, { description: e.target.value })}
                        placeholder="Genuine filters fitted at every scheduled visit"
                        maxLength={400}
                      />
                      <div className="md:col-span-2">
                        <IconPicker
                          label="Highlight icon"
                          value={row.icon}
                          onChange={(value) => updateRow("highlights", index, { icon: value })}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
              No highlights yet. Add two or three — they are the first thing a customer reads.
            </p>
          )}
        </FormSection>

        <FormSection title="Cover summary" description="A plain list of what is and is not included.">
          <FormField span="full">
            <ChipListEditor
              label="What's covered"
              placeholder="Filter replacement"
              helperText="Press Enter to add each one."
              values={form.inclusions}
              onChange={(values) => setField("inclusions", values)}
            />
          </FormField>
          <FormField span="full">
            <ChipListEditor
              label="What's not covered"
              placeholder="Physical damage"
              helperText="Being upfront here prevents disputes later."
              values={form.exclusions}
              onChange={(values) => setField("exclusions", values)}
            />
          </FormField>
        </FormSection>

        <FormSection
          title="Questions"
          description="Shown at the bottom of the service page."
          bodyClassName="grid-cols-1 md:grid-cols-1"
          actions={
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, faqs: [...p.faqs, { question: "", answer: "" }] }))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          }
        >
          {form.faqs.length ? (
            <div className="space-y-3">
              {form.faqs.map((row, index) => (
                <div key={index} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-slate-700">Question {index + 1}</span>
                    <button
                      type="button"
                      onClick={() => removeRow("faqs", index)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Remove question ${index + 1}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="space-y-3">
                    <input
                      className={formInputClass}
                      value={row.question}
                      onChange={(e) => updateRow("faqs", index, { question: e.target.value })}
                      placeholder="How soon will a technician arrive?"
                      maxLength={300}
                    />
                    <textarea
                      rows={2}
                      className={formInputClass}
                      value={row.answer}
                      onChange={(e) => updateRow("faqs", index, { answer: e.target.value })}
                      placeholder="Within 24 hours of raising a request."
                      maxLength={1500}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
              No questions yet.
            </p>
          )}
        </FormSection>

        <FormSection
          title="Where it is sold"
          description="Choose the zones where customers can see and buy this service."
          bodyClassName="grid-cols-1 md:grid-cols-1"
        >
          <ZoneChooser
            zones={zones}
            value={form.zoneIds}
            onChange={(zoneIds) => setField("zoneIds", zoneIds)}
            allHint="Shown in every zone that has this service's category switched on."
          />
        </FormSection>

        <FormSection title="Visibility">
          <FormField label="Display order" htmlFor="displayOrder" error={errors.displayOrder} helperText="Lower numbers appear first.">
            <input
              id="displayOrder"
              type="number"
              min={0}
              className={formInputClass}
              value={form.displayOrder}
              onChange={(e) => setField("displayOrder", e.target.value)}
            />
          </FormField>
          <FormField label="Status" htmlFor="status" helperText="Inactive hides this service and its plans.">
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
            onCancel={leave}
            submitLabel={editing ? "Save changes" : "Create service"}
            submitting={saving}
          />
        </div>
      </form>
    </FormPageShell>
  );
}
