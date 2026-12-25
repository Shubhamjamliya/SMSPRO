import { ValidationError } from '../../../core/auth/errors.js';
import { getSettings, updateSettings } from './settings.service.js';
import { contractorAmountOf, contractorValueOf } from '../utils/supplySplit.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** The kinds of project the platform takes contractor commission on. */
export const COMMISSION_SEGMENTS = [
  { segment: 'residential', label: 'Residential' },
  { segment: 'commercial', label: 'Commercial' },
  { segment: 'budget_service', label: 'Budget Friendly' },
  { segment: 'amc', label: 'AMC' },
];

/**
 * The rule that applies to a project of this type: the admin's rule for the type if there
 * is one, otherwise the default rule. The result is copied onto the project when it is
 * created, so later changes never reach a contractor who already agreed to the old terms.
 */
export const resolveCommissionRule = (settings, segment) => {
  const commission = settings?.commission || {};
  const own = (commission.rules || []).find((r) => r.segment === segment);
  const source = own || commission;
  return {
    model: source.model || 'percentage',
    value: Number(source.value) || 0,
  };
};

/**
 * Commission on one stage, taken from the contractor's payout.
 *   percentage — a share of the stage amount
 *   fixed      — a flat amount for the whole project, spread across stages by their size
 *
 * On a job with company material it is worked out on the contractor's part only, unless the
 * quotation was made with "count company material" switched on.
 */
export const stageCommission = (project, stage) => {
  const rule = project.commission || {};
  const value = Number(rule.value) || 0;
  const wholeStage = project.supply?.commissionOnCompanyMaterial === true;
  const amount = wholeStage ? Number(stage.amount) || 0 : contractorAmountOf(stage);
  const jobValue = wholeStage ? Number(project.agreedValue) || 0 : contractorValueOf(project);
  // Commission is on what the contractor earns, not on the GST collected inside the stage amount.
  const taxRatio = Number(project.taxRatio) || 0;
  const earned = round2(amount * (1 - taxRatio));
  if (rule.model === 'percentage') return round2((earned * value) / 100);
  if (rule.model === 'fixed' && jobValue > 0) {
    return round2((value * amount) / jobValue);
  }
  return 0;
};

/** For the admin page: every project type with the rule that applies to it right now. */
export const getCommissionRules = async () => {
  const settings = await getSettings({ force: true });
  return {
    default: {
      model: settings.commission?.model || 'percentage',
      value: Number(settings.commission?.value) || 0,
    },
    rules: COMMISSION_SEGMENTS.map((s) => {
      const own = (settings.commission?.rules || []).find((r) => r.segment === s.segment);
      const rule = resolveCommissionRule(settings, s.segment);
      return { ...s, ...rule, isCustom: Boolean(own) };
    }),
  };
};

export const setCommissionRules = async ({ default: fallback, rules }, reqUser = null) => {
  const seen = new Set();
  const cleaned = (rules || []).map((r) => {
    if (!COMMISSION_SEGMENTS.some((s) => s.segment === r.segment)) {
      throw new ValidationError('Unknown project type');
    }
    if (seen.has(r.segment)) throw new ValidationError('Each project type can only have one rule');
    seen.add(r.segment);
    const model = ['percentage', 'fixed', 'none'].includes(r.model) ? r.model : null;
    if (!model) throw new ValidationError('Choose percentage, fixed or none for each project type');
    const value = model === 'none' ? 0 : Number(r.value);
    if (!Number.isFinite(value) || value < 0) throw new ValidationError('Commission cannot be negative');
    if (model === 'percentage' && value > 100) throw new ValidationError('A percentage cannot be above 100');
    return { segment: r.segment, model, value };
  });

  const patch = { commission: { rules: cleaned } };
  if (fallback) {
    const model = ['percentage', 'fixed', 'none'].includes(fallback.model) ? fallback.model : 'percentage';
    const value = model === 'none' ? 0 : Number(fallback.value) || 0;
    if (model === 'percentage' && value > 100) throw new ValidationError('A percentage cannot be above 100');
    patch.commission.model = model;
    patch.commission.value = value;
  }
  await updateSettings(patch, reqUser);

  return getCommissionRules();
};
