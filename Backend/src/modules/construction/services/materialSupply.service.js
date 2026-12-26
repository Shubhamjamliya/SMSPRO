import { getSettings, updateSettings } from './settings.service.js';

/**
 * Who supplies the material on a job, and the office's rules for it.
 *
 *   contractor - the contractor buys it and is paid for it (how every job worked before)
 *   company    - the platform buys it; the contractor is paid only for their own part
 *   customer   - the customer buys it; it is listed on the quotation but never charged
 *
 * Quotations copy the rules they were made with, so changing a setting never touches one
 * that already exists.
 */
export const SUPPLIERS = ['contractor', 'company', 'customer'];

/** AMC has its own quotation and payout, so material supply never applies to it. */
export const SUPPLY_SEGMENTS = ['residential', 'commercial', 'budget_service'];

const CONTRACTOR_ONLY = { companyEnabled: false, customerEnabled: false, defaultSupplier: 'contractor' };

/** What this kind of project allows right now. Anything not configured is contractor-only. */
export const resolveSupplyRule = (settings, segment) => {
  if (!SUPPLY_SEGMENTS.includes(segment)) return { ...CONTRACTOR_ONLY };
  const own = (settings?.materialSupply?.rules || []).find((r) => r.segment === segment);
  if (!own) return { ...CONTRACTOR_ONLY };
  const rule = {
    companyEnabled: own.companyEnabled === true,
    customerEnabled: own.customerEnabled === true,
    defaultSupplier: own.defaultSupplier || 'contractor',
  };
  if (!allowedSuppliers(rule).includes(rule.defaultSupplier)) rule.defaultSupplier = 'contractor';
  return rule;
};

export const allowedSuppliers = (rule) => [
  'contractor',
  ...(rule.companyEnabled ? ['company'] : []),
  ...(rule.customerEnabled ? ['customer'] : []),
];

/** Everything the quotation builder and the contractor's report need for one kind of project. */
export const getSupplyConfig = async (segment) => {
  const settings = await getSettings();
  const supply = settings.materialSupply || {};
  const rule = resolveSupplyRule(settings, segment);
  return {
    allowed: allowedSuppliers(rule),
    defaultSupplier: rule.defaultSupplier,
    contractorSuggestions: supply.contractorSuggestions !== false,
    discountBearer: supply.discountBearer === 'company' ? 'company' : 'shared',
    contractorSeesCompanyPrices: supply.contractorSeesCompanyPrices === true,
    commissionOnCompanyMaterial: supply.commissionOnCompanyMaterial === true,
    terms: {
      contractor: supply.terms?.contractor || '',
      company: supply.terms?.company || '',
      customer: supply.terms?.customer || '',
    },
  };
};

export const setSupplySettings = async (patch, reqUser = null) => {
  const doc = await updateSettings({ materialSupply: patch }, reqUser);
  return doc.materialSupply;
};

/** Is a customer booking this kind of project asked "with or without material"? */
const asksCustomer = (settings, segment) => settings?.materialSupply?.askCustomerAtBooking !== false
  && resolveSupplyRule(settings, segment).customerEnabled;

export const segmentsAskingCustomer = (settings) => SUPPLY_SEGMENTS.filter((segment) => asksCustomer(settings, segment));

/** The answer to keep on a booking: dropped, not refused, where the question is not asked. */
export const acceptedMaterialChoice = async (segment, choice) => (
  choice && asksCustomer(await getSettings(), segment) ? choice : ''
);

/**
 * Who the customer's answer points to. "With material" means the company: it buys at its own price,
 * where a contractor would add theirs. Where the company may not supply, it is the contractor.
 * '' when there is no answer, or the office has since switched that supplier off.
 */
export const supplierForChoice = (choice, allowed) => {
  if (choice === 'without') return allowed.includes('customer') ? 'customer' : '';
  if (choice === 'with') return allowed.includes('company') ? 'company' : 'contractor';
  return '';
};
