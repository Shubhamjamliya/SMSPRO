import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Info, Save } from "lucide-react";
import { PageHeader, SectionCard } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import { Textarea } from "@/components/ui/textarea";
import constructionAdminApi from "../services/adminApi";
import { CN_ADMIN_PAGE_CLASS, CN_ADMIN_SELECT_CLASS } from "../utils/adminTheme";

import SelectBox from "../components/SelectBox";
const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const PROJECT_TYPES = [["residential", "Residential"], ["commercial", "Commercial"], ["budget_service", "Budget friendly"]];
const hourLabel = (h) => `${h % 12 || 12}:00 ${h % 24 < 12 ? "am" : "pm"}`;
const flip = (list = [], value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

/** Explains what a setting decides, so an admin is not guessing at consequences. */
function Hint({ children }) {
  return (
    <p className="mt-1.5 flex gap-1.5 text-xs leading-relaxed text-gray-500">
      <Info className="mt-0.5 h-3 w-3 shrink-0 text-gray-400" />
      <span>{children}</span>
    </p>
  );
}

function Field({ label, children, hint }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block text-sm font-medium text-gray-700">{label}</span>
      {children}
      {hint ? <Hint>{hint}</Hint> : null}
    </label>
  );
}

function Toggle({ label, checked, onChange, disabled, hint }) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          checked={Boolean(checked)}
          onChange={(e) => onChange(e.target.checked)}
          disabled={disabled}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-[#FF6A00] focus:ring-[#FF6A00]/30"
        />
        <span className="text-sm font-medium text-gray-700">{label}</span>
      </label>
      {hint ? <Hint>{hint}</Hint> : null}
    </div>
  );
}

export default function Settings() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingSection, setSavingSection] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      setSettings(await constructionAdminApi.getSettings());
    } catch (error) {
      toast.error(errorMessage(error, "Could not load settings"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const setIn = (section, key, value) => {
    setSettings((prev) => ({
      ...prev,
      [section]: { ...(prev?.[section] || {}), [key]: value },
    }));
  };

  /** Each card saves only its own section — a partial patch never blanks the rest. */
  const saveSection = async (section, label) => {
    setSavingSection(section);
    try {
      const next = await constructionAdminApi.updateSettings({ [section]: settings[section] });
      setSettings(next);
      toast.success(`${label} saved`);
    } catch (error) {
      toast.error(errorMessage(error, `Could not save ${label.toLowerCase()}`));
    } finally {
      setSavingSection(null);
    }
  };

  const SaveButton = ({ section, label }) => (
    <Button
      size="sm"
      isLoading={savingSection === section}
      disabled={Boolean(savingSection) && savingSection !== section}
      onClick={() => saveSection(section, label)}
    >
      <Save className="mr-1.5 h-3.5 w-3.5" /> Save
    </Button>
  );

  if (loading || !settings) {
    return (
      <div className={CN_ADMIN_PAGE_CLASS}>
        <PageHeader eyebrow="Construction" title="Module Settings" />
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-xl border border-gray-200 bg-gray-50" />
          ))}
        </div>
      </div>
    );
  }

  const st = settings.stages || {};
  const mt = settings.matching || {};
  const mn = settings.money || {};
  const sl = settings.slas || {};
  const nt = settings.notifications || {};
  const du = settings.dailyUpdates || {};
  const vc = settings.videoCalls || {};
  const sr = settings.siteReport || {};

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Construction"
        title="Module Settings"
        description="Only settings the platform actually uses are listed here."
      />

      {/* ---------- Stages & approval ---------- */}
      <SectionCard
        title="Stage approval"
        subtitle="Who confirms a stage is genuinely done, and what happens when the customer goes quiet."
        action={<SaveButton section="stages" label="Stage settings" />}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Who approves a completed stage"
            hint="Customer-only lets a difficult customer withhold a contractor's payment indefinitely. The escalation option keeps the customer in control but stops the abuse."
          >
            <SelectBox
              className={CN_ADMIN_SELECT_CLASS}
              value={st.stageApprovalMode || "customer_or_supervisor"}
              onChange={(e) => setIn("stages", "stageApprovalMode", e.target.value)}
            >
              <option value="customer_only">Customer only</option>
              <option value="customer_or_supervisor">Customer, escalating to your supervisor</option>
              <option value="supervisor_required">Your supervisor must approve</option>
            </SelectBox>
          </Field>

          <Input
            label="Remind the customer after (days, 0 = never)"
            type="number"
            min={0}
            max={90}
            value={st.approvalReminderDays ?? 2}
            onChange={(e) => setIn("stages", "approvalReminderDays", e.target.value)}
          />
          <Input
            label="Alert our office after (days)"
            type="number"
            min={1}
            max={90}
            value={st.approvalEscalationDays ?? 7}
            onChange={(e) => setIn("stages", "approvalEscalationDays", e.target.value)}
          />
          <Input
            label="Auto-approve after (days, 0 = never)"
            type="number"
            min={0}
            max={365}
            value={st.autoApproveAfterDays ?? 0}
            onChange={(e) => setIn("stages", "autoApproveAfterDays", e.target.value)}
          />
        </div>
      </SectionCard>

      {/* ---------- Matching ---------- */}
      <SectionCard
        title="Site visit dispatch"
        subtitle="How a paid site visit request (package, budget-friendly) reaches contractors."
        action={<SaveButton section="matching" label="Dispatch settings" />}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Shortlist size"
            type="number"
            min={1}
            max={20}
            value={mt.shortlistSize ?? 5}
            onChange={(e) => setIn("matching", "shortlistSize", e.target.value)}
            hint="How many nearby contractors are offered the request at once."
          />
          <Input
            label="Reassign if no answer in (hours)"
            type="number"
            min={1}
            max={336}
            value={mt.leadResponseHours ?? 24}
            onChange={(e) => setIn("matching", "leadResponseHours", e.target.value)}
          />
          <Input
            label="Dispatch radius (km)"
            type="number"
            min={1}
            max={500}
            value={mt.dispatchRadiusKm ?? 10}
            onChange={(e) => setIn("matching", "dispatchRadiusKm", e.target.value)}
            hint="A booking goes to approved contractors whose base location is within this distance of the customer. Applies to Construction and AMC."
          />
          <Input
            label="Automatic offer rounds"
            type="number"
            min={1}
            max={10}
            value={mt.maxDispatchWaves ?? 3}
            onChange={(e) => setIn("matching", "maxDispatchWaves", e.target.value)}
            hint="If nobody accepts, the next contractors are asked before the request comes to you. 1 = ask only once. Not used for Commercial or AMC."
          />
          <Input
            label="Last round radius (times normal)"
            type="number"
            min={1}
            max={5}
            step={0.1}
            value={mt.lastWaveRadiusMultiplier ?? 1.5}
            onChange={(e) => setIn("matching", "lastWaveRadiusMultiplier", e.target.value)}
            hint="The final round searches further out. A contractor's own travel limit still applies."
          />
          <Input
            label="Assign within (hours)"
            type="number"
            min={1}
            max={168}
            value={mt.assignSlaHours ?? 4}
            onChange={(e) => setIn("matching", "assignSlaHours", e.target.value)}
            hint="When nobody accepts, the customer is told we will confirm within this time. After it, you are alerted again."
          />
        </div>
      </SectionCard>

      {/* ---------- Deadlines ---------- */}
      <SectionCard
        title="Deadlines"
        subtitle="Anything past these is shown on the dashboard and you are alerted."
        action={<SaveButton section="slas" label="Deadlines" />}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Site visit report due within (hours)"
            type="number"
            min={1}
            max={720}
            value={sl.visitWithinHours ?? 48}
            onChange={(e) => setIn("slas", "visitWithinHours", e.target.value)}
          />
          <Input
            label="Quotation due within (hours)"
            type="number"
            min={1}
            max={720}
            value={sl.quoteWithinHours ?? 48}
            onChange={(e) => setIn("slas", "quoteWithinHours", e.target.value)}
          />
          <Input
            label="Contractor payout due within (hours)"
            type="number"
            min={1}
            max={720}
            value={sl.payoutWithinHours ?? 24}
            onChange={(e) => setIn("slas", "payoutWithinHours", e.target.value)}
          />
        </div>
      </SectionCard>

      {/* ---------- Site visit report ---------- */}
      <SectionCard
        title="Site visit report choices"
        subtitle="The tap-to-pick options on the contractor's report. They can still type their own."
        action={<SaveButton section="siteReport" label="Site visit report choices" />}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1.5 block text-sm font-medium text-gray-700">Site condition choices (one per line)</span>
            <Textarea
              rows={6}
              value={(sr.siteConditionOptions || []).join("\n")}
              onChange={(e) => setIn("siteReport", "siteConditionOptions", e.target.value.split("\n"))}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block text-sm font-medium text-gray-700">Duration choices in days (one per line)</span>
            <Textarea
              rows={6}
              value={(sr.durationOptions || []).join("\n")}
              onChange={(e) => setIn("siteReport", "durationOptions", e.target.value.split("\n"))}
            />
            <span className="mt-1 block text-xs text-gray-500">For example 7 shows as "1 week" and 30 as "1 month".</span>
          </label>
        </div>
      </SectionCard>

      {/* ---------- Daily updates ---------- */}
      <SectionCard
        title="Daily updates from site"
        subtitle="The contractor sends photos and a short note each working day. It never releases money."
        action={<SaveButton section="dailyUpdates" label="Daily updates" />}
      >
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-sm font-medium text-gray-700">Ask for daily updates on</p>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {PROJECT_TYPES.map(([key, label]) => (
                <Toggle key={key} label={label} checked={(du.segments || []).includes(key)} onChange={() => setIn("dailyUpdates", "segments", flip(du.segments, key))} />
              ))}
            </div>
            <Hint>With all three off, contractors can still save a percentage and a note.</Hint>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Fewest photos a day" type="number" min={0} max={10} value={du.minPhotos ?? 1} onChange={(e) => setIn("dailyUpdates", "minPhotos", e.target.value)} />
            <Field label="Remind the contractor at">
              <SelectBox value={String(du.reminderHour ?? 18)} onChange={(e) => setIn("dailyUpdates", "reminderHour", Number(e.target.value))} className={CN_ADMIN_SELECT_CLASS}>
                {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => (
                  <option key={h} value={h}>{hourLabel(h)}</option>
                ))}
              </SelectBox>
            </Field>
          </div>
          <Toggle label="Send the reminder when nothing has come in" checked={du.remind !== false} onChange={(v) => setIn("dailyUpdates", "remind", v)} />
          <Toggle
            label="Our office checks each update before the customer sees it"
            checked={du.officeChecksFirst}
            onChange={(v) => setIn("dailyUpdates", "officeChecksFirst", v)}
            hint="Updates then wait on the Daily Updates page until someone presses Show to customer."
          />
          <div>
            <p className="mb-2 text-sm font-medium text-gray-700">Weekly off days (no reminder)</p>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label, day) => (
                <Toggle key={label} label={label} checked={(du.offDays || []).includes(day)} onChange={() => setIn("dailyUpdates", "offDays", flip(du.offDays, day))} />
              ))}
            </div>
          </div>
          <Field label="Problems the contractor can tap (one per line)" hint="Only your office sees a problem. The contractor can also write their own.">
            <Textarea rows={5} value={(du.problemReasons || []).join("\n")} onChange={(e) => setIn("dailyUpdates", "problemReasons", e.target.value.split("\n"))} />
          </Field>
        </div>
      </SectionCard>

      {/* ---------- Video calls ---------- */}
      <SectionCard
        title="Video calls on projects"
        subtitle="The customer and the contractor can call each other while work is under way. Calls are not recorded."
        action={<SaveButton section="videoCalls" label="Video calls" />}
      >
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-sm font-medium text-gray-700">Allow video calls on</p>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {PROJECT_TYPES.map(([key, label]) => (
                <Toggle key={key} label={label} checked={(vc.segments || []).includes(key)} onChange={() => setIn("videoCalls", "segments", flip(vc.segments, key))} />
              ))}
            </div>
            <Hint>The call during a site visit is separate and always available.</Hint>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {[["fromHour", "Calls open at", 0, 9], ["toHour", "Calls close at", 1, 19]].map(([key, label, first, usual]) => (
              <Field key={key} label={label}>
                <SelectBox value={String(vc[key] ?? usual)} onChange={(e) => setIn("videoCalls", key, Number(e.target.value))} className={CN_ADMIN_SELECT_CLASS}>
                  {Array.from({ length: 24 }, (_, i) => i + first).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                </SelectBox>
              </Field>
            ))}
            <Input label="Longest call (minutes)" type="number" min={5} max={90} value={vc.maxMinutes ?? 30} onChange={(e) => setIn("videoCalls", "maxMinutes", e.target.value)} />
          </div>
        </div>
      </SectionCard>

      {/* ---------- Customer updates ---------- */}
      <SectionCard
        title="Customer updates"
        subtitle="Sent every Monday at 9 am to customers whose project is under way."
        action={<SaveButton section="notifications" label="Customer updates" />}
      >
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={nt.weeklyDigestEnabled !== false}
            onChange={(e) => setIn("notifications", "weeklyDigestEnabled", e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-[#FF6A00]"
          />
          Send the weekly progress summary
        </label>
      </SectionCard>

      {/* ---------- Money ---------- */}
      <SectionCard
        title="Money held and released"
        subtitle="Retention held back after handover, and the fee a contractor pays to accept a site visit."
        action={<SaveButton section="money" label="Money settings" />}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Retention held after handover (%)"
            type="number"
            min={0}
            max={25}
            value={mn.retentionPercent ?? 5}
            onChange={(e) => setIn("money", "retentionPercent", e.target.value)}
          />
          <Input
            label="Defect liability period (days)"
            type="number"
            min={0}
            max={1095}
            value={mn.defectLiabilityDays ?? 90}
            onChange={(e) => setIn("money", "defectLiabilityDays", e.target.value)}
          />
        </div>

        <div className="mt-4 space-y-3">
          <Toggle
            label="Charge the contractor to accept a site visit"
            checked={mn.siteVisitAcceptanceFeeEnabled === true}
            onChange={(v) => setIn("money", "siteVisitAcceptanceFeeEnabled", v)}
            hint="A minimum amount taken from the contractor's wallet the moment they accept a site visit request. If their balance is too low it goes negative and is recovered from their next payout, so it never blocks a new contractor's first job."
          />
          {mn.siteVisitAcceptanceFeeEnabled ? (
            <div className="grid gap-4 pl-6 sm:grid-cols-2">
              <Input
                label="Site visit acceptance fee (₹)"
                type="number"
                min={1}
                value={mn.siteVisitAcceptanceFee ?? 0}
                onChange={(e) => setIn("money", "siteVisitAcceptanceFee", e.target.value)}
              />
            </div>
          ) : null}
        </div>
      </SectionCard>

    </div>
  );
}
