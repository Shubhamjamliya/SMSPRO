import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Image as ImageIcon, ListOrdered, Plus, Trash2, ChevronDown, RotateCcw,
} from "lucide-react";
import { PageHeader } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import MediaUploadField from "@/shared/components/MediaUploadField";
import amcAdminApi from "../services/amcAdminApi";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";
import IconPicker from "../components/IconPicker";
import { serviceIcon } from "../../shared/serviceIcons";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const CONTENT_LIMITS = {
  bannerImage: 1000,
  bannerLink: 300,
  stepsTitle: 80,
  stepTitle: 80,
  stepText: 240,
};
const MAX_STEPS = 8;

const homeContentKey = (content = {}) => JSON.stringify({
  bannerImage: content.bannerImage || "",
  bannerLink: content.bannerLink || "",
  stepsTitle: content.stepsTitle || "",
  steps: (content.steps || []).map((step) => [step?.icon || "", step?.title || "", step?.text || ""]),
});

const toHomeForm = (content = {}) => ({
  bannerImage: content.bannerImage || "",
  bannerLink: content.bannerLink || "",
  stepsTitle: content.stepsTitle || "",
  steps: (content.steps || []).map((step) => ({
    icon: step?.icon || "wrench",
    title: step?.title || "",
    text: step?.text || "",
  })),
});

function StepRow({ step, index, onChange, onRemove }) {
  const [pickingIcon, setPickingIcon] = useState(false);
  const Icon = serviceIcon(step.icon);

  return (
    <li className="rounded-xl border border-gray-200 bg-white p-3">
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => setPickingIcon((open) => !open)}
          title="Change the icon"
          className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-[#FF6A00] ring-1 ring-orange-100 hover:bg-orange-100"
        >
          <Icon className="h-4 w-4" />
        </button>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-gray-400">Step {index + 1}</span>
            <button
              type="button"
              onClick={() => setPickingIcon((open) => !open)}
              className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#FF6A00] hover:underline"
            >
              Icon
              <ChevronDown className={`h-3 w-3 transition-transform ${pickingIcon ? "rotate-180" : ""}`} />
            </button>
          </div>
          <input
            type="text"
            value={step.title}
            maxLength={CONTENT_LIMITS.stepTitle}
            onChange={(event) => onChange({ ...step, title: event.target.value })}
            placeholder="Step heading"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium outline-none focus:border-[#FF6A00] focus:ring-2 focus:ring-orange-500/20"
          />
          <input
            type="text"
            value={step.text}
            maxLength={CONTENT_LIMITS.stepText}
            onChange={(event) => onChange({ ...step, text: event.target.value })}
            placeholder="One line explaining what happens"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#FF6A00] focus:ring-2 focus:ring-orange-500/20"
          />
        </div>

        <button
          type="button"
          onClick={onRemove}
          title="Remove this step"
          className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-600"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {pickingIcon ? (
        <div className="mt-3 border-t border-gray-100 pt-3">
          <IconPicker
            label="Pick an icon for this step"
            value={step.icon}
            onChange={(icon) => {
              onChange({ ...step, icon });
              setPickingIcon(false);
            }}
          />
        </div>
      ) : null}
    </li>
  );
}

function Card({ icon: Icon, title, subtitle, children, action }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-4 py-3.5 sm:px-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-[#FF6A00]">
            <Icon className="h-4.5 w-4.5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
            <p className="mt-0.5 text-xs text-gray-500">{subtitle}</p>
          </div>
        </div>
        {action}
      </div>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** AMC Home management: customer home screen banner and "How it works" steps. */
export default function HomeManagement() {
  const [loaded, setLoaded] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const hydrate = (data) => {
    setLoaded(data);
    setForm(toHomeForm(data.content));
  };

  useEffect(() => {
    amcAdminApi
      .getSettings()
      .then(hydrate)
      .catch((error) => toast.error(errorMessage(error, "Could not load home management")));
  }, []);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const dirty = loaded && form && homeContentKey(loaded.content) !== homeContentKey(form);

  const save = async () => {
    if (!form || !loaded) return;

    const steps = form.steps
      .map((s) => ({ icon: s.icon || "wrench", title: s.title.trim(), text: s.text.trim() }))
      .filter((s) => s.title);
    if (!steps.length && form.steps.length) {
      return toast.error("Give every 'How it works' step a heading, or remove the empty ones");
    }

    const built = loaded.builtInContent || {};
    const sameStepsTitle = String(form.stepsTitle || "").trim() === String(built.stepsTitle || "").trim();

    const payload = {
      bannerImage: String(form.bannerImage || "").trim(),
      bannerLink: String(form.bannerLink || "").trim(),
      stepsTitle: sameStepsTitle ? "" : String(form.stepsTitle || "").trim(),
      ...(JSON.stringify(steps) === JSON.stringify(built.steps || []) ? {} : { steps }),
    };

    setSaving(true);
    try {
      hydrate(await amcAdminApi.saveSettings({ content: payload }));
      toast.success("Home management saved");
    } catch (error) {
      toast.error(errorMessage(error, "Could not save home management"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC · Home management"
        title="Home manage"
        description="Manage the AMC customer home screen banner and “How it works” steps."
        actions={
          <Button isLoading={saving} disabled={!dirty} onClick={save}>
            Save changes
          </Button>
        }
      />

      {!form ? (
        <div className="space-y-4">
          <div className="h-56 animate-pulse rounded-xl bg-gray-100" />
          <div className="h-72 animate-pulse rounded-xl bg-gray-100" />
        </div>
      ) : (
        <>
          <Card
            icon={ImageIcon}
            title="Home screen banner"
            subtitle="Shown at the top of the Annual Maintenance screen in the customer app. Leave empty to hide."
            action={
              <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-[#FF6A00]">
                Recommended: 1200 × 500 px (12:5)
              </span>
            }
          >
            <MediaUploadField
              label="Banner image"
              imageOnly
              folder="amc/banners"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              value={form.bannerImage}
              onChange={(value) => setField("bannerImage", value || "")}
              helperText="Recommended size: 1200 × 500 px (12:5 wide aspect ratio, max 5 MB, JPG/PNG/WebP). Leave empty to hide the banner on the AMC home screen."
            />

            {form.bannerImage ? (
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-gray-500">Customer app preview</span>
                <div className="max-w-sm overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs">
                  <img
                    src={form.bannerImage}
                    alt="AMC banner preview"
                    className="aspect-[12/5] w-full object-cover"
                  />
                </div>
              </div>
            ) : null}

            <Input
              label="Opens when tapped (optional)"
              value={form.bannerLink}
              maxLength={CONTENT_LIMITS.bannerLink}
              onChange={(e) => setField("bannerLink", e.target.value)}
              placeholder="e.g. /amc/c/home-amc or https://..."
              helperText="Optional. App route (starting with /) or web URL opened when a customer taps the banner."
            />
          </Card>

          <Card
            icon={ListOrdered}
            title="“How it works”"
            subtitle="Step-by-step guide shown below the categories on the AMC home screen."
            action={
              <button
                type="button"
                onClick={() => {
                  const built = loaded.builtInContent || {};
                  setForm((prev) => ({
                    ...prev,
                    stepsTitle: built.stepsTitle || "",
                    steps: (built.steps || []).map((step) => ({
                      icon: step?.icon || "wrench",
                      title: step?.title || "",
                      text: step?.text || "",
                    })),
                  }));
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to standard
              </button>
            }
          >
            <Input
              label="Section heading"
              value={form.stepsTitle}
              maxLength={CONTENT_LIMITS.stepsTitle}
              onChange={(e) => setField("stepsTitle", e.target.value)}
              placeholder={loaded.builtInContent?.stepsTitle}
            />

            {form.steps.length ? (
              <ol className="space-y-2">
                {form.steps.map((step, index) => (
                  <StepRow
                    key={index}
                    step={step}
                    index={index}
                    onChange={(next) => setField(
                      "steps",
                      form.steps.map((s, i) => (i === index ? next : s)),
                    )}
                    onRemove={() => setField("steps", form.steps.filter((_, i) => i !== index))}
                  />
                ))}
              </ol>
            ) : (
              <p className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2.5 text-xs text-gray-500">
                No steps — the section is hidden in the app.
              </p>
            )}

            <button
              type="button"
              disabled={form.steps.length >= MAX_STEPS}
              onClick={() => setField("steps", [...form.steps, { icon: "wrench", title: "", text: "" }])}
              className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:border-[#FF6A00] hover:text-[#FF6A00] disabled:cursor-not-allowed disabled:text-gray-400 disabled:hover:border-gray-300"
            >
              <Plus className="h-3.5 w-3.5" />
              Add step ({form.steps.length}/{MAX_STEPS})
            </button>
          </Card>
        </>
      )}
    </div>
  );
}
