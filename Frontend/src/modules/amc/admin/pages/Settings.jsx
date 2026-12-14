import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Radar, FileSignature, Banknote, HandCoins, MessageSquareText, RotateCcw,
} from "lucide-react";
import { PageHeader } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import amcAdminApi from "../services/amcAdminApi";
import { CN_ADMIN_PAGE_CLASS } from "@/modules/construction/admin/utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/** The server's own caps (amc.controller.js CONTENT_LIMITS) — over-long text is refused, not trimmed. */
const CONTENT_LIMITS = {
  homeSubtitle: 160,
  serviceFooterNote: 400,
};

/**
 * A stable, order-independent fingerprint of the copy, so Save only lights up on a real
 * change. Comparing the objects directly would depend on key order from the API.
 */
const contentKey = (content = {}) => JSON.stringify({
  homeSubtitle: content.homeSubtitle || "",
  serviceFooterNote: content.serviceFooterNote || "",
});

const toContentForm = (content = {}) => ({
  homeSubtitle: content.homeSubtitle || "",
  serviceFooterNote: content.serviceFooterNote || "",
});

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
      instantHours: String(data.instant?.windowHours ?? 4),
      instantCharge: String(data.instant?.charge ?? 0),
      instantShare: String(data.instant?.contractorShare ?? 0),
      slotMinutes: String(data.instant?.slotMinutes ?? 60),
      openTime: data.instant?.openTime || "09:00",
      closeTime: data.instant?.closeTime || "20:00",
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
    || String(loaded.instant?.windowHours ?? 4) !== form.instantHours
    || String(loaded.instant?.charge ?? 0) !== form.instantCharge
    || String(loaded.instant?.contractorShare ?? 0) !== form.instantShare
    || String(loaded.instant?.slotMinutes ?? 60) !== form.slotMinutes
    || (loaded.instant?.openTime || "09:00") !== form.openTime
    || (loaded.instant?.closeTime || "20:00") !== form.closeTime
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
    const windowHours = Number(form.instantHours);
    if (!Number.isInteger(windowHours) || windowHours < 0 || windowHours > 12) return toast.error("Instant time: 0 to 12 hours");
    const charge = Number(form.instantCharge);
    const contractorShare = Number(form.instantShare);
    if (!(charge >= 0 && charge <= 10000)) return toast.error("Instant charge: ₹0 to ₹10,000");
    if (!(contractorShare >= 0 && contractorShare <= charge)) return toast.error("Contractor share cannot be more than the instant charge");
    const slotMinutes = Number(form.slotMinutes);
    if (!Number.isInteger(slotMinutes) || slotMinutes < 15 || slotMinutes > 240) return toast.error("Slot length: 15 to 240 minutes");
    const { openTime, closeTime } = form;
    if (!openTime || !closeTime || openTime >= closeTime) return toast.error("Closing time must be after opening time");
    const advance = Number(form.advancePercent);
    if (!(advance >= 0 && advance <= 100)) return toast.error("Advance must be between 0 and 100%");
    const tax = Number(form.taxPercent);
    const share = Number(form.commissionPercent);
    const upfront = Number(form.advanceSharePercent);
    if (!(tax >= 0 && tax <= 50)) return toast.error("GST must be between 0 and 50%");
    if (!(share >= 0 && share <= 60)) return toast.error("Admin share must be between 0 and 60%");
    if (tax + share >= 95) return toast.error("GST and the admin share together must be less than 95%");
    if (!(upfront >= 0 && upfront <= 100)) return toast.error("Contractor share of the advance: 0 to 100%");
    const valid = Number(form.validDays);
    if (!Number.isInteger(valid) || valid < 1 || valid > 90) return toast.error("Quotation validity: 1 to 90 days");

    const contentDirty = contentKey(loaded.content) !== contentKey(form.content);
    const built = loaded.builtInContent || {};
    /** A field left at the built-in wording is stored as empty, which means "keep falling back". */
    const same = (key) => String(form.content[key] || "").trim() === String(built[key] || "").trim();
    const asTyped = (key) => (same(key) ? "" : String(form.content[key] || "").trim());
    const sparseContent = {
      homeSubtitle: asTyped("homeSubtitle"),
      serviceFooterNote: asTyped("serviceFooterNote"),
    };

    setSaving(true);
    try {
      hydrate(await amcAdminApi.saveSettings({
        dispatch: { radiusKm: radius, waitHours: hours },
        cash: { enabled: form.cashEnabled },
        instant: { windowHours, charge, contractorShare, slotMinutes, openTime, closeTime },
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
            title="Instant and slot booking"
            subtitle="For customers who want someone now, or at a time they pick. Booked slots start only after the instant time."
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                label="Visits open from"
                type="time"
                value={form.openTime}
                onChange={(e) => set("openTime", e.target.value)}
                helperText="The first slot starts at this time."
              />
              <Input
                label="Visits close at"
                type="time"
                value={form.closeTime}
                onChange={(e) => set("closeTime", e.target.value)}
                helperText="The last slot finishes by this time."
              />
              <Input
                label="One slot is (minutes)"
                type="number"
                min={15}
                max={240}
                step={15}
                value={form.slotMinutes}
                onChange={(e) => set("slotMinutes", e.target.value)}
                helperText="30, 60, 90…"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                label="Reach within (hours)"
                type="number"
                min={0}
                max={12}
                value={form.instantHours}
                onChange={(e) => set("instantHours", e.target.value)}
                helperText="With 4, at 12 o'clock the first slot is 4 PM."
              />
              <Input
                label="Instant charge (₹)"
                type="number"
                min={0}
                value={form.instantCharge}
                onChange={(e) => set("instantCharge", e.target.value)}
                helperText="Paid by the customer on top of the fee."
              />
              <Input
                label="Contractor gets (₹)"
                type="number"
                min={0}
                value={form.instantShare}
                onChange={(e) => set("instantShare", e.target.value)}
                helperText="Added to the contractor's pay for that visit."
              />
            </div>
            <p className="rounded-xl bg-gray-50 px-3 py-2.5 text-sm text-gray-700">
              Customer pays <b>₹{Number(form.instantCharge) || 0}</b> extra · contractor gets{" "}
              <b>₹{Number(form.instantShare) || 0}</b> · platform keeps{" "}
              <b>₹{Math.max(0, (Number(form.instantCharge) || 0) - (Number(form.instantShare) || 0))}</b>
            </p>
          </Card>

          <Card
            icon={HandCoins}
            title="Contractor payout"
            subtitle="How the contractor is paid from what the customer pays. These rules are frozen onto each contract when it starts, so changing them only affects new contracts."
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                label="GST (%) — included in the price"
                type="number"
                min={0}
                max={50}
                step="0.5"
                value={form.taxPercent}
                onChange={(e) => set("taxPercent", e.target.value)}
                helperText="Used by the GST report; also taken from a contract total."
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
                  <div className="flex justify-between"><dt className="text-gray-600">GST</dt><dd className="tabular-nums">− {inr(example.tax)}</dd></div>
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
