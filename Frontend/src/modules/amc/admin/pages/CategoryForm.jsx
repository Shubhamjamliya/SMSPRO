import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { LayoutGrid, Loader2 } from "lucide-react";
import FormPageShell from "@/shared/components/admin/FormPageShell";
import FormSection from "@/shared/components/admin/FormSection";
import FormField, { formInputClass } from "@/shared/components/admin/FormField";
import FormActions from "@/shared/components/admin/FormActions";
import MediaUploadField from "@/shared/components/MediaUploadField";
import amcAdminApi from "../services/amcAdminApi";
import IconPicker from "../components/IconPicker";
import { serviceIcon } from "../../shared/serviceIcons";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const EMPTY = {
  name: "",
  tagline: "",
  description: "",
  icon: "home",
  image: "",
  displayOrder: 0,
  status: "active",
};

/**
 * Add or edit one AMC category, on its own page.
 *
 * The form is deliberately not a dialog — a category is the first thing a customer
 * sees, so the artwork and the one-line pitch deserve room and a live preview.
 */
export default function CategoryForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(id);

  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    let cancelled = false;
    amcAdminApi
      .getCategory(id)
      .then((row) => {
        if (cancelled || !row) return;
        setForm({
          name: row.name || "",
          tagline: row.tagline || "",
          description: row.description || "",
          icon: row.icon || "home",
          image: row.image || "",
          displayOrder: row.displayOrder ?? 0,
          status: row.status || "active",
        });
      })
      .catch((error) => {
        if (cancelled) return;
        toast.error(errorMessage(error, "Could not load this category"));
        navigate("/admin/amc/categories");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [editing, id, navigate]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const submit = async (event) => {
    event?.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = "Category name is required";
    const order = Number(form.displayOrder);
    if (!Number.isInteger(order) || order < 0) next.displayOrder = "Use a whole number, 0 or more";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const body = { ...form, name: form.name.trim(), displayOrder: order };
      if (editing) {
        await amcAdminApi.updateCategory(id, body);
        toast.success("Category updated");
      } else {
        await amcAdminApi.createCategory(body);
        toast.success("Category created");
      }
      navigate("/admin/amc/categories");
    } catch (error) {
      toast.error(errorMessage(error, "Could not save this category"));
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
      title={editing ? "Edit category" : "Add category"}
      description="Home AMC, Onsite AMC, IT AMC — the top level customers browse."
      icon={<LayoutGrid className="h-5 w-5" />}
      onBack={() => navigate("/admin/amc/categories")}
    >
      <form onSubmit={submit} className="space-y-6">
        <FormSection title="Basics" description="What this category is called and how it is pitched.">
          <FormField label="Category name" required error={errors.name} htmlFor="name" span="full">
            <input
              id="name"
              className={formInputClass}
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="Home AMC"
              maxLength={120}
            />
          </FormField>

          <FormField
            label="Tagline"
            htmlFor="tagline"
            span="full"
            helperText="One line under the name on the customer's card."
          >
            <input
              id="tagline"
              className={formInputClass}
              value={form.tagline}
              onChange={(e) => setField("tagline", e.target.value)}
              placeholder="Yearly cover for everything in your home"
              maxLength={160}
            />
          </FormField>

          <FormField label="Description" htmlFor="description" span="full">
            <textarea
              id="description"
              rows={4}
              className={formInputClass}
              value={form.description}
              onChange={(e) => setField("description", e.target.value)}
              placeholder="Explain what this category covers and who it is for."
              maxLength={2000}
            />
          </FormField>
        </FormSection>

        <FormSection title="Appearance" description="The icon and artwork the category is shown with.">
          <FormField span="full">
            <IconPicker value={form.icon} onChange={(value) => setField("icon", value)} />
          </FormField>

          <FormField span="full">
            <MediaUploadField
              label="Cover image"
              imageOnly
              folder="amc/categories"
              value={form.image}
              onChange={(value) => setField("image", value)}
              helperText="Optional. Replaces the icon on the customer's card."
            />
          </FormField>

          <FormField label="Preview" span="full">
            <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              {form.image ? (
                <img src={form.image} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
              ) : (
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                  <PreviewIcon className="h-6 w-6" />
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-slate-900">{form.name || "Category name"}</p>
                <p className="truncate text-sm text-slate-500">{form.tagline || "Your tagline shows here"}</p>
              </div>
            </div>
          </FormField>
        </FormSection>

        <FormSection title="Visibility" description="Where it sits in the list, and whether customers can see it.">
          <FormField
            label="Display order"
            htmlFor="displayOrder"
            error={errors.displayOrder}
            helperText="Lower numbers appear first."
          >
            <input
              id="displayOrder"
              type="number"
              min={0}
              className={formInputClass}
              value={form.displayOrder}
              onChange={(e) => setField("displayOrder", e.target.value)}
            />
          </FormField>

          <FormField label="Status" htmlFor="status" helperText="Inactive hides this category and everything inside it.">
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
            onCancel={() => navigate("/admin/amc/categories")}
            submitLabel={editing ? "Save changes" : "Create category"}
            submitting={saving}
          />
        </div>
      </form>
    </FormPageShell>
  );
}
