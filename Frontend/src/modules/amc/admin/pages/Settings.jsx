import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Radar, FileSignature, Banknote, HandCoins, MessageSquareText, Plus, Trash2, ChevronDown, RotateCcw,
} from "lucide-react";
import { PageHeader } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import amcAdminApi from "../services/amcAdminApi";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";
import IconPicker from "../components/IconPicker";
import { serviceIcon } from "../../shared/serviceIcons";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/** The server's own caps (amc.controller.js CONTENT_LIMITS) — over-long text is refused, not trimmed. */
const CONTENT_LIMITS = {
  homeSubtitle: 160,
  bannerEyebrow: 40,
  bannerTitle: 160,
  bannerSubtitle: 300,
  stepsTitle: 80,
  serviceFooterNote: 400,
  badge: 40,
  stepTitle: 80,
  stepText: 240,
};
const MAX_BADGES = 6;
const MAX_STEPS = 8;

/**
 * A stable, order-independent fingerprint of the copy, so Save only lights up on a real
 * change. Comparing the objects directly would depend on key order from the API.
 */
const contentKey = (content = {}) => JSON.stringify({
  homeSubtitle: content.homeSubtitle || "",
  bannerEyebrow: content.bannerEyebrow || "",
  bannerTitle: content.bannerTitle || "",
  bannerSubtitle: content.bannerSubtitle || "",
  badges: (content.badges || []).map((badge) => String(badge || "")),
  stepsTitle: content.stepsTitle || "",
  steps: (content.steps || []).map((step) => [step?.icon || "", step?.title || "", step?.text || ""]),
  serviceFooterNote: content.serviceFooterNote || "",
});

/** Deep-copied so editing a step never writes through to `loaded` and kills the dirty check. */
const toContentForm = (content = {}) => ({
  homeSubtitle: content.homeSubtitle || "",
  bannerEyebrow: content.bannerEyebrow || "",
  bannerTitle: content.bannerTitle || "",
  bannerSubtitle: content.bannerSubtitle || "",
  badges: (content.badges || []).map((badge) => String(badge || "")),
  stepsTitle: content.stepsTitle || "",
  steps: (content.steps || []).map((step) => ({
    icon: step?.icon || "wrench",
    title: step?.title || "",
    text: step?.text || "",
  })),
  serviceFooterNote: content.serviceFooterNote || "",
});

/** One "how it works" step. The icon grid stays folded away so the list reads as a list. */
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
            placeholder="One line explaining this step (optional)"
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

/** AMC settings: how far a booking travels to find a contractor, and what a new quotation starts with. */
export default function Settings() {
  const [loaded, setLoaded] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const hydrate = (data) => {
    setLoaded(data);
    setForm({
      radiusKm: String(data.dispatch.radiusKm),
      waitHours: String(data.dispatch.waitHours),
      cashEnabled: Boolean(data.cash?.enabled),
      taxPercent: String(data.payout?.taxPercent ?? 0),
      commissionPercent: String(data.payout?.commissionPercent ?? 10),
      advanceSharePercent: String(data.payout?.advanceSharePercent ?? 0),
      payoutMode: data.payout?.mode || "per_visit",
      advancePercent: String(data.quotation.advancePercent),
      validDays: String(data.quotation.validDays),
      terms: data.quotation.terms || "",
      content: toContentForm(data.content),
    });
  };

  useEffect(() => {
    amcAdminApi
      .getSettings()
      .then(hydrate)
      .catch((e) => toast.error(errorMessage(e, "Could not load the settings")));
  }, []);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setContent = (key, value) =>
    setForm((f) => ({ ...f, content: { ...f.content, [key]: value } }));

  const dirty = loaded && form && (
    String(loaded.dispatch.radiusKm) !== form.radiusKm
    || String(loaded.dispatch.waitHours) !== form.waitHours
    || Boolean(loaded.cash?.enabled) !== form.cashEnabled
    || String(loaded.payout?.taxPercent ?? 0) !== form.taxPercent
    || String(loaded.payout?.commissionPercent ?? 10) !== form.commissionPercent
    || String(loaded.payout?.advanceSharePercent ?? 0) !== form.advanceSharePercent
    || (loaded.payout?.mode || "per_visit") !== form.payoutMode
    || String(loaded.quotation.advancePercent) !== form.advancePercent
    || String(loaded.quotation.validDays) !== form.validDays
    || (loaded.quotation.terms || "") !== form.terms
    || contentKey(loaded.content) !== contentKey(form.content)
  );

  const save = async () => {
    const radius = Number(form.radiusKm);
    if (!(radius >= 1 && radius <= 500)) return toast.error("Dispatch radius must be between 1 and 500 km");
    const hours = Number(form.waitHours);
    if (!Number.isInteger(hours) || hours < 1 || hours > 168) return toast.error("Waiting time: 1 to 168 hours");
    const advance = Number(form.advancePercent);
    if (!(advance >= 0 && advance <= 100)) return toast.error("Advance must be between 0 and 100%");
    const tax = Number(form.taxPercent);
    const share = Number(form.commissionPercent);
    const upfront = Number(form.advanceSharePercent);
    if (!(tax >= 0 && tax <= 50)) return toast.error("Tax must be between 0 and 50%");
    if (!(share >= 0 && share <= 60)) return toast.error("Admin share must be between 0 and 60%");
    if (tax + share >= 95) return toast.error("Tax and the admin share together must be less than 95%");
    if (!(upfront >= 0 && upfront <= 100)) return toast.error("Contractor share of the advance: 0 to 100%");
    const valid = Number(form.validDays);
    if (!Number.isInteger(valid) || valid < 1 || valid > 90) return toast.error("Quotation validity: 1 to 90 days");

    const contentDirty = contentKey(loaded.content) !== contentKey(form.content);
    const built = loaded.builtInContent || {};
    /** A field left at the built-in wording is stored as empty, which means "keep falling back". */
    const same = (key) => String(form.content[key] || "").trim() === String(built[key] || "").trim();
    const asTyped = (key) => (same(key) ? "" : String(form.content[key] || "").trim());
    const badges = form.content.badges.map((b) => b.trim()).filter(Boolean);
    const steps = form.content.steps
      .map((s) => ({ icon: s.icon || "wrench", title: s.title.trim(), text: s.text.trim() }))
      .filter((s) => s.title);
    if (contentDirty && !steps.length && form.content.steps.length) {
      return toast.error("Give every 'how it works' step a heading, or remove the empty ones");
    }
    const sparseContent = {
      homeSubtitle: asTyped("homeSubtitle"),
      bannerEyebrow: asTyped("bannerEyebrow"),
      bannerTitle: asTyped("bannerTitle"),
      bannerSubtitle: asTyped("bannerSubtitle"),
      stepsTitle: asTyped("stepsTitle"),
      serviceFooterNote: asTyped("serviceFooterNote"),
      // Lists left exactly as the built-in ones are omitted, so they keep falling back.
      // A cleared list is NOT omitted: an empty array is a real choice ("show none").
      ...(JSON.stringify(badges) === JSON.stringify(built.badges || []) ? {} : { badges }),
      ...(JSON.stringify(steps) === JSON.stringify(built.steps || []) ? {} : { steps }),
    };

    setSaving(true);
    try {
      hydrate(await amcAdminApi.saveSettings({
        dispatch: { radiusKm: radius, waitHours: hours },
        cash: { enabled: form.cashEnabled },
        payout: { taxPercent: tax, commissionPercent: share, advanceSharePercent: upfront, mode: form.payoutMode },
        quotation: { advancePercent: advance, validDays: valid, terms: form.terms.trim() },
        // Only sent when the wording actually changed, so saving an unrelated setting
        // does not freeze today's built-in copy into the database and shadow a later
        // improvement to it. The same reason each field is stored only when it differs.
        ...(contentDirty ? { content: sparseContent } : {}),
      }));
      toast.success("Settings saved");
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the settings"));
    } finally {
      setSaving(false);
    }
  };

  // The same arithmetic the server uses, on a ₹1,000 contract with a 50% advance and 4 visits.
  const example = (() => {
    if (!form) return null;
    const total = 1000;
    const advance = 500;
    const visits = 4;
    const tax = Math.max(0, Number(form.taxPercent) || 0);
    const share = Math.max(0, Number(form.commissionPercent) || 0);
    if (tax + share >= 95) return null;
    const pool = total * (1 - (tax + share) / 100);
    const upfront = Math.min(pool, advance * (Math.max(0, Math.min(100, Number(form.advanceSharePercent) || 0)) / 100));
    const perVisit = (pool - upfront) / visits;
    return { tax: (total * tax) / 100, share: (total * share) / 100, pool, upfront, perVisit, visits, total, advance };
  })();
  const inr = (n) => `₹${(Math.round(n * 100) / 100).toLocaleString("en-IN")}`;

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="AMC · Configuration"
        title="Settings"
        description="How bookings find a contractor, and what every new quotation starts with."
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
            icon={Radar}
            title="Booking dispatch"
            subtitle="What happens after a customer books and pays for the inspection."
          >
            <ol className="space-y-2 rounded-lg bg-gray-50 px-4 py-3 text-xs text-gray-600">
              <li><strong className="text-gray-800">1.</strong> The booking is offered to every approved contractor whose base location is within the radius below. The first to accept gets the visit.</li>
              <li><strong className="text-gray-800">2.</strong> If nobody accepts within the waiting time — or every one of them declines — it is sent to you under <em>Bookings → Requests</em> as "needs a contractor", with an alert.</li>
              <li><strong className="text-gray-800">3.</strong> You assign a contractor by hand. There is no automatic "next batch".</li>
            </ol>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Dispatch radius (km)"
                type="number"
                min={1}
                max={500}
                value={form.radiusKm}
                onChange={(e) => set("radiusKm", e.target.value)}
                helperText="Contractors whose base location is within this distance of the customer are asked."
              />
              <Input
                label="Send to admin if nobody accepts in (hours)"
                type="number"
                min={1}
                max={168}
                value={form.waitHours}
                onChange={(e) => set("waitHours", e.target.value)}
                helperText="How long contractors get to answer before it comes to you."
              />
            </div>
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
              The radius is shared with Construction. A contractor who set a shorter travel distance of their own is only
              asked inside that distance, and one with no base location is never asked.
            </p>
          </Card>

          <Card
            icon={HandCoins}
            title="Contractor payout"
            subtitle="How the contractor is paid from what the customer pays. These rules are frozen onto each contract when it starts, so changing them only affects new contracts."
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                label="Tax (%)"
                type="number"
                min={0}
                max={50}
                step="0.5"
                value={form.taxPercent}
                onChange={(e) => set("taxPercent", e.target.value)}
                helperText="Taken from the contract total."
              />
              <Input
                label="Admin share (%)"
                type="number"
                min={0}
                max={60}
                step="0.5"
                value={form.commissionPercent}
                onChange={(e) => set("commissionPercent", e.target.value)}
                helperText="Your commission, from the contract total."
              />
              <Input
                label="Contractor's share of the advance (%)"
                type="number"
                min={0}
                max={100}
                value={form.advanceSharePercent}
                onChange={(e) => set("advanceSharePercent", e.target.value)}
                helperText="Paid to the contractor as soon as the customer pays the advance."
              />
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-gray-700">When is the rest paid to the contractor?</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { value: "per_visit", title: "After every visit", text: "Each visit's amount goes to the contractor's wallet the moment that visit is completed." },
                  { value: "after_all", title: "After all visits", text: "Nothing more is paid until every visit is completed; then the visit payments are released together." },
                ].map((o) => (
                  <label
                    key={o.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${form.payoutMode === o.value ? "border-[#FF6A00] bg-[#FFF3EB]" : "border-gray-200"}`}
                  >
                    <input
                      type="radio"
                      name="payoutMode"
                      checked={form.payoutMode === o.value}
                      onChange={() => set("payoutMode", o.value)}
                      className="mt-1"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-gray-900">{o.title}</span>
                      <span className="block text-xs text-gray-500">{o.text}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {example ? (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Example — a {inr(example.total)} contract, {inr(example.advance)} advance, {example.visits} visits
                </p>
                <dl className="mt-2 space-y-1.5">
                  <div className="flex justify-between"><dt className="text-gray-600">Tax</dt><dd className="tabular-nums">− {inr(example.tax)}</dd></div>
                  <div className="flex justify-between"><dt className="text-gray-600">Admin share</dt><dd className="tabular-nums">− {inr(example.share)}</dd></div>
                  <div className="flex justify-between border-t border-gray-200 pt-1.5 font-semibold"><dt>Contractor's share</dt><dd className="tabular-nums">{inr(example.pool)}</dd></div>
                  <div className="flex justify-between"><dt className="text-gray-600">Paid when the advance is paid</dt><dd className="tabular-nums">{inr(example.upfront)}</dd></div>
                  <div className="flex justify-between"><dt className="text-gray-600">Then per visit ({example.visits} visits)</dt><dd className="tabular-nums">{inr(example.perVisit)}</dd></div>
                </dl>
                <p className="mt-2 text-xs text-gray-500">
                  A visit's payment only goes out from money the customer has really paid in. If a visit is done before the
                  customer's balance arrives, the payment waits and is released automatically when it does.
                </p>
              </div>
            ) : null}
          </Card>

          <Card
            icon={Banknote}
            title="Cash payments"
            subtitle="Whether a customer may pay the advance (or any installment) in cash instead of online."
          >
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={form.cashEnabled}
                onChange={(e) => set("cashEnabled", e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-gray-300"
              />
              <span>
                <span className="block text-sm font-semibold text-gray-900">Allow cash payment</span>
                <span className="block text-xs text-gray-500">
                  When on, the customer sees a "Pay Cash" option at any amount. Turn it off to take online payments only.
                </span>
              </span>
            </label>
            <ol className="space-y-2 rounded-lg bg-gray-50 px-4 py-3 text-xs text-gray-600">
              <li><strong className="text-gray-800">1.</strong> The customer chooses Pay Cash and gets a 6-digit OTP in their app.</li>
              <li><strong className="text-gray-800">2.</strong> They hand the cash to the contractor and tell them the OTP.</li>
              <li><strong className="text-gray-800">3.</strong> The contractor enters the OTP in their app — the payment is confirmed on the spot, with no admin step.</li>
              <li><strong className="text-gray-800">4.</strong> Since the contractor already holds that cash, it is set against their payout when a stage is released: you pay only the difference (shown under Payment control → Payouts due).</li>
            </ol>
          </Card>

          <Card
            icon={FileSignature}
            title="Quotation defaults"
            subtitle="Every AMC quotation starts with these. You can still change them on an individual quotation before approving it."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Advance (%)"
                type="number"
                min={0}
                max={100}
                value={form.advancePercent}
                onChange={(e) => set("advancePercent", e.target.value)}
                helperText="Paid by the customer to start. The rest opens after all maintenance visits are done. 100 = full advance."
              />
              <Input
                label="Quotation stays open for (days)"
                type="number"
                min={1}
                max={90}
                value={form.validDays}
                onChange={(e) => set("validDays", e.target.value)}
                helperText="How long the customer has to accept."
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Contract terms</span>
                <button
                  type="button"
                  className="text-xs font-semibold text-[#FF6A00] hover:underline"
                  onClick={() => set("terms", loaded.builtInTerms)}
                >
                  Fill with the standard terms
                </button>
              </div>
              <Textarea
                rows={7}
                value={form.terms}
                onChange={(e) => set("terms", e.target.value)}
                placeholder="Leave empty to use the standard terms"
              />
              <p className="mt-1 text-xs text-gray-500">Shown to the customer on the quotation and in the contract.</p>
            </div>
          </Card>

          <Card
            icon={MessageSquareText}
            title="Customer app wording"
            subtitle="The text around the AMC catalogue in the customer app. Leave a field empty to use our standard wording."
            action={
              <button
                type="button"
                onClick={() => set("content", toContentForm(loaded.builtInContent))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to standard
              </button>
            }
          >
            <Input
              label="Page subtitle"
              value={form.content.homeSubtitle}
              maxLength={CONTENT_LIMITS.homeSubtitle}
              onChange={(e) => setContent("homeSubtitle", e.target.value)}
              placeholder={loaded.builtInContent?.homeSubtitle}
              helperText="Under the “Annual Maintenance” heading on the AMC home screen."
            />

            <div className="space-y-4 rounded-xl border border-gray-200 bg-gray-50/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Home screen banner</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Small label"
                  value={form.content.bannerEyebrow}
                  maxLength={CONTENT_LIMITS.bannerEyebrow}
                  onChange={(e) => setContent("bannerEyebrow", e.target.value)}
                  placeholder={loaded.builtInContent?.bannerEyebrow}
                  helperText="The pill above the headline. Empty uses our standard wording."
                />
                <Input
                  label="Headline"
                  value={form.content.bannerTitle}
                  maxLength={CONTENT_LIMITS.bannerTitle}
                  onChange={(e) => setContent("bannerTitle", e.target.value)}
                  placeholder={loaded.builtInContent?.bannerTitle}
                />
              </div>
              <div>
                <span className="mb-1.5 block text-sm font-medium text-gray-700">Supporting line</span>
                <Textarea
                  rows={2}
                  value={form.content.bannerSubtitle}
                  maxLength={CONTENT_LIMITS.bannerSubtitle}
                  onChange={(e) => setContent("bannerSubtitle", e.target.value)}
                  placeholder={loaded.builtInContent?.bannerSubtitle}
                />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-700">
                    Trust badges
                    <span className="ml-1.5 text-xs font-normal text-gray-400">
                      {form.content.badges.length}/{MAX_BADGES}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={form.content.badges.length >= MAX_BADGES}
                    onClick={() => setContent("badges", [...form.content.badges, ""])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF6A00] hover:underline disabled:cursor-not-allowed disabled:text-gray-400 disabled:no-underline"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add badge
                  </button>
                </div>
                {form.content.badges.length ? (
                  <div className="space-y-2">
                    {form.content.badges.map((badge, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={badge}
                          maxLength={CONTENT_LIMITS.badge}
                          onChange={(e) => setContent(
                            "badges",
                            form.content.badges.map((b, i) => (i === index ? e.target.value : b)),
                          )}
                          placeholder="e.g. Verified technicians"
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#FF6A00] focus:ring-2 focus:ring-orange-500/20"
                        />
                        <button
                          type="button"
                          title="Remove this badge"
                          onClick={() => setContent("badges", form.content.badges.filter((_, i) => i !== index))}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-gray-300 bg-white px-3 py-2.5 text-xs text-gray-500">
                    No badges — the strip under the headline is hidden.
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">“How it works”</p>
              <Input
                label="Section heading"
                value={form.content.stepsTitle}
                maxLength={CONTENT_LIMITS.stepsTitle}
                onChange={(e) => setContent("stepsTitle", e.target.value)}
                placeholder={loaded.builtInContent?.stepsTitle}
              />
              {form.content.steps.length ? (
                <ol className="space-y-2">
                  {form.content.steps.map((step, index) => (
                    <StepRow
                      key={index}
                      step={step}
                      index={index}
                      onChange={(next) => setContent(
                        "steps",
                        form.content.steps.map((s, i) => (i === index ? next : s)),
                      )}
                      onRemove={() => setContent("steps", form.content.steps.filter((_, i) => i !== index))}
                    />
                  ))}
                </ol>
              ) : (
                <p className="rounded-lg border border-dashed border-gray-300 bg-white px-3 py-2.5 text-xs text-gray-500">
                  No steps — the section is hidden in the app.
                </p>
              )}
              <button
                type="button"
                disabled={form.content.steps.length >= MAX_STEPS}
                onClick={() => setContent("steps", [...form.content.steps, { icon: "wrench", title: "", text: "" }])}
                className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:border-[#FF6A00] hover:text-[#FF6A00] disabled:cursor-not-allowed disabled:text-gray-400 disabled:hover:border-gray-300"
              >
                <Plus className="h-3.5 w-3.5" />
                Add step ({form.content.steps.length}/{MAX_STEPS})
              </button>
            </div>

            <div>
              <span className="mb-1.5 block text-sm font-medium text-gray-700">Note under the plans</span>
              <Textarea
                rows={3}
                value={form.content.serviceFooterNote}
                maxLength={CONTENT_LIMITS.serviceFooterNote}
                onChange={(e) => setContent("serviceFooterNote", e.target.value)}
                placeholder={loaded.builtInContent?.serviceFooterNote}
              />
              <p className="mt-1 text-xs text-gray-500">
                Shown at the bottom of every service page, under the plan cards. Empty uses our standard wording.
              </p>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
