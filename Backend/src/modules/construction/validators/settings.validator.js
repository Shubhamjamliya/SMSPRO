import { z } from 'zod';
import { ValidationError } from '../../../core/auth/errors.js';

/**
 * Settings are updated section by section — the admin UI saves one card at a time,
 * and a partial payload must never blank out a section it did not send.
 */
const stagesSchema = z.object({
  stageApprovalMode: z
    .enum(['customer_only', 'customer_or_supervisor', 'supervisor_required'])
    .optional(),
  approvalReminderDays: z.coerce.number().int().min(0).max(90).optional(),
  approvalEscalationDays: z.coerce.number().int().min(1).max(90).optional(),
  autoApproveAfterDays: z.coerce.number().int().min(0).max(365).optional(),
  delayAlertAfterDays: z.coerce.number().int().min(0).max(90).optional(),
});

const matchingSchema = z.object({
  shortlistSize: z.coerce.number().int().min(1).max(20).optional(),
  leadResponseHours: z.coerce.number().int().min(1).max(336).optional(),
  dispatchRadiusKm: z.coerce.number().min(1).max(500).optional(),
  maxDispatchWaves: z.coerce.number().int().min(1).max(10).optional(),
  lastWaveRadiusMultiplier: z.coerce.number().min(1).max(5).optional(),
  assignSlaHours: z.coerce.number().int().min(1).max(168).optional(),
});

const amcSchema = z.object({
  dispatchWaitHours: z.coerce.number().int().min(1).max(168).optional(),
  cashEnabled: z.boolean().optional(),
  taxPercent: z.coerce.number().min(0).max(50).optional(),
  adminCommissionPercent: z.coerce.number().min(0).max(60).optional(),
  advanceSharePercent: z.coerce.number().min(0).max(100).optional(),
  payoutMode: z.enum(['per_visit', 'after_all']).optional(),
  defaultAdvancePercent: z.coerce.number().min(0).max(100).optional(),
  quoteValidDays: z.coerce.number().int().min(1).max(90).optional(),
  defaultTerms: z.string().max(3000).optional(),
});

const commissionSchema = z.object({
  model: z.enum(['percentage', 'fixed', 'none']).optional(),
  value: z.coerce.number().min(0).optional(),
});

const moneySchema = z.object({
  retentionPercent: z.coerce.number().min(0).max(25).optional(),
  defectLiabilityDays: z.coerce.number().int().min(0).max(1095).optional(),
  siteVisitAcceptanceFeeEnabled: z.boolean().optional(),
  siteVisitAcceptanceFee: z.coerce.number().min(0).optional(),
});

const SEGMENTS = ['residential', 'commercial', 'budget_service', 'amc'];

const stageTemplateSchema = z.object({
  segment: z.enum(SEGMENTS),
  stages: z.array(z.object({
    name: z.string().trim().min(1, 'Every stage needs a name').max(120),
    percentage: z.coerce.number().min(0, 'A stage percentage cannot be negative').max(100),
    description: z.string().max(300).optional().default(''),
    isAdvance: z.boolean().optional().default(false),
  })).min(1, 'A stage plan needs at least one stage').max(20),
});

const quotationSchema = z.object({
  gstPercent: z.coerce.number().min(0).max(28).optional(),
  contingencyPercent: z.coerce.number().min(0).max(25).optional(),
  maxDiscountPercent: z.coerce.number().min(0).max(100).optional(),
  defaultValidDays: z.coerce.number().int().min(1).max(90).optional(),
  enforceRateBands: z.boolean().optional(),
  defaultTerms: z.string().max(5000).optional(),
  defaultExclusions: z.array(z.string().max(200)).max(40).optional(),
  stageTemplates: z.array(stageTemplateSchema).max(8).optional(),
});

/** The everyday half of material supply. The money half has its own schema, route and permission. */
const materialSupplySchema = z.object({
  rules: z.array(z.object({
    segment: z.enum(['residential', 'commercial', 'budget_service']),
    companyEnabled: z.boolean().optional().default(false),
    customerEnabled: z.boolean().optional().default(false),
    defaultSupplier: z.enum(['contractor', 'company', 'customer']).optional().default('contractor'),
  })).max(3).optional(),
  contractorSuggestions: z.boolean().optional(),
  askCustomerAtBooking: z.boolean().optional(),
  recipeWastagePercent: z.coerce.number().min(0).max(50).optional(),
  deliveryPhotoRequired: z.boolean().optional(),
  deliveryOtp: z.boolean().optional(),
  deliveryIssueReasons: z.array(z.string().max(120)).max(20).optional(),
  selfRegistration: z.boolean().optional(),
  supplierPriceList: z.boolean().optional(),
  supplierPriceValidDays: z.coerce.number().int().min(0).max(365).optional(),
  sendBookingsToSuppliers: z.boolean().optional(),
  supplierSearchKm: z.coerce.number().min(1).max(500).optional(),
  suppliersPerRound: z.coerce.number().int().min(1).max(20).optional(),
  supplierRounds: z.coerce.number().int().min(1).max(10).optional(),
  supplierReplyHours: z.coerce.number().min(1).max(72).optional(),
  firstAccept: z.boolean().optional(),
  firstAcceptMinutes: z.coerce.number().int().min(2).max(240).optional(),
  firstAcceptMaxTotal: z.coerce.number().min(0).max(100000000).optional(),
  supplierReplySort: z.enum(['price', 'distance', 'date']).optional(),
  supplierDocuments: z.array(z.string().max(120)).max(10).optional(),
  orderTerms: z.string().trim().max(3000).optional(),
  orderMessage: z.string().trim().min(1, 'The order message cannot be empty').max(2000).optional(),
  // All three together: a section is merged one level deep, so a partial `terms` would drop the rest.
  terms: z.object({
    contractor: z.string().trim().max(2000),
    company: z.string().trim().max(2000),
    customer: z.string().trim().max(2000),
  }).optional(),
});

const materialSupplyMoneySchema = z.object({
  discountBearer: z.enum(['shared', 'company']).optional(),
  contractorSeesCompanyPrices: z.boolean().optional(),
  commissionOnCompanyMaterial: z.boolean().optional(),
  fundedWarningPercent: z.coerce.number().min(0).max(100).optional(),
  minMarginPercent: z.coerce.number().min(0).max(100).optional(),
  bookingAdvancePercent: z.coerce.number().min(0).max(100).optional(),
  supplierWallet: z.boolean().optional(),
  walletHoldHours: z.coerce.number().int().min(0).max(720).optional(),
  // Lets a price through unchecked, so it sits with the money rules.
  supplierPriceAutoPercent: z.coerce.number().min(0).max(20).optional(),
});

const settingsSchema = z.object({
  materialSupply: materialSupplySchema.optional(),
  quotation: quotationSchema.optional(),
  stages: stagesSchema.optional(),
  matching: matchingSchema.optional(),
  amc: amcSchema.optional(),
  commission: commissionSchema.optional(),
  money: moneySchema.optional(),
  // Both hours together, or a half-saved pair could close calling altogether.
  videoCalls: z.object({
    segments: z.array(z.enum(['residential', 'commercial', 'budget_service'])).max(3).optional(),
    fromHour: z.coerce.number().int().min(0).max(23).optional(),
    toHour: z.coerce.number().int().min(1).max(24).optional(),
    maxMinutes: z.coerce.number().int().min(5).max(90).optional(),
  }).refine((v) => (v.fromHour === undefined) === (v.toHour === undefined), 'Send both calling hours')
    .refine((v) => v.fromHour === undefined || v.fromHour < v.toHour, 'Calling hours must end after they start').optional(),
  dailyUpdates: z.object({
    segments: z.array(z.enum(['residential', 'commercial', 'budget_service'])).max(3).optional(),
    minPhotos: z.coerce.number().int().min(0).max(10).optional(),
    officeChecksFirst: z.boolean().optional(),
    remind: z.boolean().optional(),
    reminderHour: z.coerce.number().int().min(6).max(22).optional(),
    offDays: z.array(z.coerce.number().int().min(0).max(6)).max(7).optional(),
    problemReasons: z.array(z.string().max(80)).max(20).optional(),
  }).optional(),
  notifications: z.object({ weeklyDigestEnabled: z.boolean().optional() }).optional(),
  siteReport: z.object({
    siteConditionOptions: z.array(z.string().max(60)).max(20).optional(),
    // Blank lines typed in the admin box are dropped before they can fail the number check.
    durationOptions: z.preprocess(
      (v) => (Array.isArray(v) ? v.filter((x) => String(x).trim() !== '') : v),
      z.array(z.coerce.number().int().min(1).max(3650)).max(12).optional(),
    ),
  }).optional(),
  slas: z.object({
    visitWithinHours: z.coerce.number().int().min(1).max(720).optional(),
    quoteWithinHours: z.coerce.number().int().min(1).max(720).optional(),
    payoutWithinHours: z.coerce.number().int().min(1).max(720).optional(),
  }).optional(),
  documentTypes: z.array(z.string().max(120)).max(40).optional(),
});

const trimList = (values, max) => (values || [])
  .map((v) => String(v || '').trim())
  .filter(Boolean)
  .slice(0, max);

export const validateUpdateSettingsDto = (body = {}) => {
  const result = settingsSchema.safeParse(body);
  if (!result.success) {
    const issue = result.error.errors[0];
    const where = issue.path.length ? `${issue.path.join('.')}: ` : '';
    throw new ValidationError(`${where}${issue.message}`);
  }
  const data = result.data;

  if (data.siteReport?.siteConditionOptions) {
    data.siteReport.siteConditionOptions = trimList(data.siteReport.siteConditionOptions, 20);
  }

  if (data.dailyUpdates?.problemReasons) {
    data.dailyUpdates.problemReasons = [...new Set(trimList(data.dailyUpdates.problemReasons, 20))];
  }

  if (data.documentTypes !== undefined) {
    data.documentTypes = trimList(data.documentTypes, 40);
  }

  if (data.materialSupply?.deliveryIssueReasons) {
    data.materialSupply.deliveryIssueReasons = trimList(data.materialSupply.deliveryIssueReasons, 20);
    if (!data.materialSupply.deliveryIssueReasons.length) throw new ValidationError('Keep at least one delivery reason');
  }
  if (data.materialSupply?.supplierDocuments) {
    data.materialSupply.supplierDocuments = [...new Set(trimList(data.materialSupply.supplierDocuments, 10))];
  }
  if (data.materialSupply?.orderMessage && !data.materialSupply.orderMessage.includes('{items}')) {
    throw new ValidationError('The order message must include {items}, or the supplier will not know what to send');
  }

  if (data.materialSupply?.rules) {
    const seen = new Set();
    for (const rule of data.materialSupply.rules) {
      if (seen.has(rule.segment)) throw new ValidationError(`${rule.segment} has two material supply rules`);
      seen.add(rule.segment);
      if (rule.defaultSupplier !== 'contractor' && !rule[`${rule.defaultSupplier}Enabled`]) {
        throw new ValidationError(
          `Switch on "${rule.defaultSupplier} supplies" for ${rule.segment} before making it the default`,
        );
      }
    }
  }

  if (data.quotation?.stageTemplates) {
    const seen = new Set();
    for (const template of data.quotation.stageTemplates) {
      if (seen.has(template.segment)) throw new ValidationError(`${template.segment} has two stage plans`);
      seen.add(template.segment);
      const total = template.stages.reduce((sum, s) => sum + s.percentage, 0);
      if (Math.abs(total - 100) > 0.01) {
        throw new ValidationError(`The ${template.segment} stage plan adds up to ${Math.round(total * 100) / 100}%, it must be 100%`);
      }
    }
  }
  if (data.quotation?.defaultExclusions) {
    data.quotation.defaultExclusions = data.quotation.defaultExclusions.map((s) => s.trim()).filter(Boolean);
  }
  if (data.quotation?.defaultTerms !== undefined) data.quotation.defaultTerms = data.quotation.defaultTerms.trim();

  return data;
};

export const validateMaterialSupplyMoneyDto = (body = {}) => {
  const result = materialSupplyMoneySchema.safeParse(body);
  if (!result.success) throw new ValidationError(result.error.errors[0].message);
  if (Object.keys(result.data).length === 0) throw new ValidationError('Nothing to save');
  return result.data;
};
