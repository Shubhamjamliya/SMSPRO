import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Info, Save } from "lucide-react";
import { PageHeader, SectionCard } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import constructionAdminApi from "../services/adminApi";
import { CN_ADMIN_PAGE_CLASS, CN_ADMIN_SELECT_CLASS, CN_DIALOG_CONTENT_CLASS } from "../utils/adminTheme";
import { fullMoney } from "../../shared/format";

import SelectBox from "../components/SelectBox";
const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const MODELS = [
  ["percentage", "Percentage of project cost"],
  ["fixed", "Fixed amount per project"],
  ["none", "No commission"],
];

// A round example so the admin sees the effect of a rule before saving it.
const EXAMPLE_COST = 1000000;
const commissionOn = (rule, cost) => {
  const value = Number(rule.value) || 0;
  if (rule.model === "percentage") return Math.round((cost * value) / 100);
  if (rule.model === "fixed") return value;
  return 0;
};

/** A rule in words, for the "was" note and the confirmation: "5% of project cost". */
const describe = (rule) => {
  const value = Number(rule?.value) || 0;
  if (rule?.model === "percentage") return `${value}% of project cost`;
  if (rule?.model === "fixed") return `${fullMoney(value)} per project`;
  return "no commission";
};

const sameRule = (a, b) =>
  (a?.model || "percentage") === (b?.model || "percentage") && (Number(a?.value) || 0) === (Number(b?.value) || 0);

/** What is wrong with a rule, if anything: a percentage is 0 to 100, an amount cannot be negative. */
const problemWith = (rule) => {
  const value = Number(rule?.value);
  if (rule?.model === "none") return "";
  if (rule?.value === "" || Number.isNaN(value)) return "Enter a number";
  if (value < 0) return "Cannot be negative";
  if (rule.model === "percentage" && value > 100) return "A percentage cannot be more than 100";
  return "";
};

function RuleRow({ title, subtitle, rule, saved, onChange }) {
  const commission = commissionOn(rule, EXAMPLE_COST);
  const changed = !sameRule(rule, saved);
  const problem = problemWith(rule);
  return (
    <div
      className={`grid gap-3 border-b border-gray-100 py-4 last:border-b-0 sm:grid-cols-[11rem_minmax(13rem,17rem)_7.5rem_1fr] sm:items-start ${
        changed ? "-mx-3 rounded-lg border-l-4 border-l-amber-400 bg-amber-50/50 px-3" : ""
      }`}
    >
      <div>
        <p className="text-sm font-semibold text-gray-900">
          {title}
          {changed ? (
            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">changed</span>
          ) : null}
        </p>
        {subtitle ? <p className="text-xs text-gray-500">{subtitle}</p> : null}
      </div>

      <SelectBox
        className={CN_ADMIN_SELECT_CLASS}
        value={rule.model}
        onChange={(e) => onChange({ ...rule, model: e.target.value })}
      >
        {MODELS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </SelectBox>

      {rule.model === "none" ? (
        <p className="pt-2 text-sm text-gray-400">—</p>
      ) : (
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm text-gray-500">{rule.model === "percentage" ? "%" : "₹"}</span>
            <input
              type="number"
              min="0"
              max={rule.model === "percentage" ? 100 : undefined}
              value={rule.value}
              onChange={(e) => onChange({ ...rule, value: e.target.value })}
              className={`w-full rounded-lg border px-3 py-2 text-sm tabular-nums ${problem ? "border-red-400" : "border-gray-300"}`}
            />
          </div>
          {problem ? <p className="mt-1 text-[11px] text-red-600">{problem}</p> : null}
        </div>
      )}

      <div className="text-xs text-gray-500">
        <p>
          On a {fullMoney(EXAMPLE_COST)} project the contractor pays{" "}
          <span className="font-semibold text-gray-900">{fullMoney(commission)}</span>
        </p>
        {changed ? <p className="mt-0.5 text-amber-700">Was {describe(saved)}</p> : null}
      </div>
    </div>
  );
}

/**
 * Contractor commission — what the platform keeps from the contractor, set per kind of project.
 *
 * The rule is worked out on the project cost, spread across the stages by their size, and taken
 * off the contractor's payout stage by stage. A project keeps the rule it started with, so a
 * change here only affects projects created after it.
 */
export default function ContractorCommission() {
  const [data, setData] = useState(null);
  const [rules, setRules] = useState({});
  const [fallback, setFallback] = useState({ model: "percentage", value: 0 });
  const [saved, setSaved] = useState({ rules: {}, fallback: { model: "percentage", value: 0 } });
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await constructionAdminApi.getCommissionRules();
      setData(res);
      const loadedRules = Object.fromEntries((res.rules || []).map((r) => [r.segment, { model: r.model, value: r.value }]));
      const loadedFallback = { model: res.default?.model || "percentage", value: res.default?.value ?? 0 };
      setRules(loadedRules);
      setFallback(loadedFallback);
      setSaved({ rules: loadedRules, fallback: loadedFallback });
    } catch (error) {
      toast.error(errorMessage(error, "Could not load commission rules"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    setSaving(true);
    try {
      const res = await constructionAdminApi.setCommissionRules({
        default: fallback,
        rules: (data?.rules || []).map((r) => ({
          segment: r.segment,
          model: rules[r.segment]?.model || "percentage",
          value: Number(rules[r.segment]?.value) || 0,
        })),
      });
      setData(res);
      const savedRules = Object.fromEntries((res.rules || []).map((r) => [r.segment, { model: r.model, value: r.value }]));
      const savedFallback = { model: res.default?.model || "percentage", value: res.default?.value ?? 0 };
      setRules(savedRules);
      setFallback(savedFallback);
      setSaved({ rules: savedRules, fallback: savedFallback });
      setConfirming(false);
      toast.success("Commission rules saved");
    } catch (error) {
      toast.error(errorMessage(error, "Could not save commission rules"));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !data) {
    return (
      <div className={CN_ADMIN_PAGE_CLASS}>
        <PageHeader eyebrow="Payment" title="Contractor Commission" />
        <div className="h-48 animate-pulse rounded-xl border border-gray-200 bg-gray-50" />
      </div>
    );
  }

  const rows = [
    ...(data.rules || []).map((r) => ({
      key: r.segment,
      title: r.label,
      rule: rules[r.segment] || { model: "percentage", value: 0 },
      was: saved.rules[r.segment],
    })),
    { key: "__else", title: "Anything else", rule: fallback, was: saved.fallback },
  ];
  const changes = rows.filter((row) => !sameRule(row.rule, row.was));
  const invalid = rows.some((row) => problemWith(row.rule));

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Payment"
        title="Contractor Commission"
        description="What the platform keeps from the contractor, set for each kind of project."
      />

      <SectionCard
        title="Commission by project type"
        subtitle="Taken from the project cost, deducted from the contractor's payout stage by stage."
        action={(
          <div className="flex items-center gap-3">
            {changes.length ? (
              <span className="text-xs font-semibold text-amber-700">
                {changes.length} unsaved change{changes.length === 1 ? "" : "s"}
              </span>
            ) : null}
            <Button size="sm" disabled={!changes.length || invalid} onClick={() => setConfirming(true)}>
              <Save className="mr-1.5 h-3.5 w-3.5" /> Save
            </Button>
          </div>
        )}
      >
        {(data.rules || []).map((r) => (
          <RuleRow
            key={r.segment}
            title={r.label}
            rule={rules[r.segment] || { model: "percentage", value: 0 }}
            saved={saved.rules[r.segment]}
            onChange={(next) => setRules((prev) => ({ ...prev, [r.segment]: next }))}
          />
        ))}
        <RuleRow
          title="Anything else"
          subtitle="Used when a project type has no rule above"
          rule={fallback}
          saved={saved.fallback}
          onChange={setFallback}
        />

        <p className="mt-4 flex gap-1.5 text-xs leading-relaxed text-gray-500">
          <Info className="mt-0.5 h-3 w-3 shrink-0 text-gray-400" />
          <span>
            A project keeps the commission it started with, so changing a rule here only affects
            projects created afterwards. With a fixed amount, the commission is spread across the
            stages by their size. You will see the amount to pay the contractor, after commission
            and retention, on the Payouts due tab.
          </span>
        </p>
      </SectionCard>

      <Dialog open={confirming} onOpenChange={(open) => !open && !saving && setConfirming(false)}>
        <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-md`}>
          <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
            <DialogTitle className="text-base">Save these commission changes?</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
            <ul className="space-y-2">
              {changes.map((row) => (
                <li key={row.key} className="rounded-lg border border-gray-200 px-3 py-2 text-sm">
                  <p className="font-semibold text-gray-900">{row.title}</p>
                  <p className="text-xs text-gray-500">
                    <span className="line-through">{describe(row.was)}</span>
                    <span className="mx-1.5">→</span>
                    <span className="font-semibold text-gray-900">{describe(row.rule)}</span>
                  </p>
                </li>
              ))}
            </ul>
            <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                This applies to projects created from now on. Projects already running keep the commission they started with.
              </span>
            </p>
          </div>
          <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={saving}>
              Keep editing
            </Button>
            <Button isLoading={saving} onClick={save}>
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
