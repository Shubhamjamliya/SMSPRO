import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { PackageRequest } from '../../construction/models/packageRequest.model.js';
import { saveVisitReport, sendContract } from '../../construction/services/packageVisit.service.js';
import { getSettings } from '../../construction/services/settings.service.js';
import { notify } from '../../construction/services/notify.service.js';
import { AmcService } from '../models/amcService.model.js';
import { AmcPackage } from '../models/amcPackage.model.js';
import { planVisitDates } from './amcVisit.service.js';
import { toAdminQuote } from './amcQuote.view.js';

export { toAdminQuote, toCustomerQuote } from './amcQuote.view.js';

/**
 * The AMC quotation: the contractor measures, the rate card prices, the office decides.
 *
 *   contractor  -> lists every space (type + length x width + how many) and sends it
 *   rate card   -> turns each space into a price: base price up to the base size,
 *                  plus a per-sq.ft rate for the part beyond it (set by the admin per
 *                  service type and tier; the contractor never sees a rupee figure)
 *   office      -> may change, delete or add lines and set the discount and advance %,
 *                  then approves, which sends the customer a contract for the total
 */

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const audit = (action, extra) => recordAudit({
  module: 'amc',
  entityType: 'quotation',
  ...extra,
  action,
});

const stageOf = (doc) => doc?.visit?.stage || 'assigned';

/** Settings the office can change: advance %, how long a quotation stays open, the terms text. */
export const getAmcDefaults = async () => {
  const s = await getSettings();
  const amc = s.amc || {};
  return {
    advancePercent: Number.isFinite(Number(amc.defaultAdvancePercent)) ? Number(amc.defaultAdvancePercent) : 50,
    validDays: Number(amc.quoteValidDays) || 7,
    terms: String(amc.defaultTerms || '').trim() || DEFAULT_AMC_TERMS,
  };
};

export const DEFAULT_AMC_TERMS =
  '1. The price covers the maintenance work and the scheduled visits listed in this quotation.\n'
  + '2. The advance is due now; any balance opens once every scheduled maintenance visit is completed.\n'
  + '3. Visit dates are planned evenly across the plan period and can be rescheduled by the office; you will be told before each one.\n'
  + '4. Work outside the spaces and services listed here is quoted and agreed separately in writing.';

// ---------- Rate card ----------

/**
 * The plan behind a booking, and the rate card that prices it: this plan's service type, at this
 * plan's tier — or the type's "other" rows when that tier has none of its own.
 */
export const loadRateCard = async (request) => {
  const pkg = await AmcPackage
    .findOne({ _id: request.package?.packageId })
    .select('name tier serviceTypeId totalVisits durationMonths terms')
    .lean();
  if (!pkg) throw new ValidationError('The AMC plan for this booking no longer exists');
  if (!pkg.serviceTypeId) {
    throw new ValidationError('This plan has no service type yet. The office must choose one before it can be quoted.');
  }
  const type = await AmcService.findOne({ _id: pkg.serviceTypeId }).select('name rateCards pricingMode unitLabel').lean();
  if (!type) throw new ValidationError('The service type of this plan no longer exists');

  const rows = type.rateCards || [];
  const own = rows.filter((r) => r.tier === pkg.tier);
  const rates = own.length ? own : rows.filter((r) => r.tier === 'other');
  if (!rates.length) {
    throw new ValidationError(`No rates are set for ${type.name} (${pkg.tier}). The office must add a rate card first.`);
  }
  return {
    plan: pkg,
    serviceTypeId: type._id,
    serviceTypeName: type.name,
    pricingMode: type.pricingMode || 'area',
    unitLabel: type.unitLabel || 'item',
    tier: pkg.tier,
    rates,
  };
};

const findRate = (rates, spaceType) => rates.find((r) => r.spaceType.toLowerCase() === String(spaceType || '').trim().toLowerCase());

/**
 * How a rate prices: 'area' = a base price up to a base size plus extra per sq.ft beyond it,
 * 'sqft' = a flat price per sq.ft measured, 'unit' = a fixed price per item counted.
 * Rows saved before this existed carry no mode: a missing base size meant per item.
 */
export const rateMode = (rate) => rate?.pricing || (rate && rate.baseAreaSqft == null ? 'unit' : 'area');

/** Price of ONE space of `areaSqft` under `rate` (or of one item, when the rate is per item). */
export const unitPriceFor = (rate, areaSqft) => {
  const mode = rateMode(rate);
  if (mode === 'unit') return round2(rate.basePrice);
  if (mode === 'sqft') return round2(rate.basePrice * areaSqft);
  return round2(rate.basePrice + Math.max(0, areaSqft - rate.baseAreaSqft) * (rate.extraRatePerSqft || 0));
};

const positive = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Turn raw lines (from the contractor or the office) into priced lines.
 * `allowOverride` lets the office type its own unit price, and add a space the rate card does not list.
 */
export const buildLines = (rawLines, rates, { allowOverride = false } = {}) => {
  if (!Array.isArray(rawLines)) throw new ValidationError('Add the spaces you measured');
  if (rawLines.length > 100) throw new ValidationError('A quotation can have at most 100 lines');

  return rawLines.map((raw, i) => {
    const n = i + 1;
    const spaceType = String(raw?.spaceType || '').trim();
    if (!spaceType) throw new ValidationError(`Line ${n}: choose the kind of space`);

    const rate = findRate(rates, spaceType);
    const perItem = rateMode(rate) === 'unit';

    const lengthFt = perItem ? null : positive(raw.lengthFt);
    const widthFt = perItem ? null : positive(raw.widthFt);
    const area = perItem ? 0 : (lengthFt && widthFt ? round2(lengthFt * widthFt) : positive(raw.areaSqft));
    if (!perItem && !area) throw new ValidationError(`Line ${n}: enter the length and width (in feet)`);

    const quantity = Math.max(1, Math.min(500, Math.round(Number(raw.quantity) || 1)));

    const typed = positive(raw.unitPrice);
    if (!rate && !(allowOverride && typed != null)) {
      throw new ValidationError(`Line ${n}: "${spaceType}" is not on the rate card`);
    }

    const computed = rate ? unitPriceFor(rate, area) : null;
    const overridden = allowOverride && typed != null && (computed == null || Math.abs(typed - computed) > 0.004);
    const unitPrice = overridden ? round2(typed) : computed;

    return {
      ...(raw._id ? { _id: raw._id } : {}),
      spaceType: rate ? rate.spaceType : spaceType,
      label: String(raw.label || '').trim().slice(0, 80),
      lengthFt: lengthFt || null,
      widthFt: widthFt || null,
      areaSqft: area,
      quantity,
      pricing: rate ? rateMode(rate) : 'area',
      baseAreaSqft: rate ? (rate.baseAreaSqft ?? null) : null,
      basePrice: rate ? rate.basePrice : null,
      extraRatePerSqft: rate ? (rate.extraRatePerSqft || 0) : null,
      unitPrice,
      priceOverridden: Boolean(overridden),
      amount: round2(unitPrice * quantity),
      note: String(raw.note || '').trim().slice(0, 200),
    };
  });
};

export const totalsFor = (lines, { discount = 0, advancePercent = 50 } = {}) => {
  const subtotal = round2(lines.reduce((sum, l) => sum + l.amount, 0));
  const safeDiscount = Math.min(subtotal, Math.max(0, round2(discount)));
  const total = round2(subtotal - safeDiscount);
  const pct = Math.min(100, Math.max(0, Number(advancePercent)));
  const percent = Number.isFinite(pct) ? pct : 50;
  return {
    subtotal,
    discount: safeDiscount,
    total,
    advancePercent: percent,
    advanceAmount: round2((total * percent) / 100),
  };
};

// ---------- Contractor ----------

const assignedAmcRequest = async (contractorId, requestId) => {
  const request = await PackageRequest
    .findOne({ _id: requestId, assignedContractorId: contractorId, 'package.segment': 'amc' })
    .lean();
  if (!request) throw new ValidationError('This request is not assigned to you');
  return request;
};

/** The contractor's own view of the quote: the kinds of space they may list (no prices) and their draft. */
export const getContractorQuoteForm = async (contractorId, requestId) => {
  const request = await assignedAmcRequest(contractorId, requestId);
  const card = await loadRateCard(request);
  const q = request.amcQuote;
  return {
    plan: { name: request.package?.name || card.plan.name, serviceType: card.serviceTypeName, tier: card.tier, pricingMode: card.pricingMode, unitLabel: card.unitLabel },
    spaceTypes: card.rates.map((r) => ({ spaceType: r.spaceType, pricing: rateMode(r), baseAreaSqft: r.baseAreaSqft ?? null })),
    draft: q && q.status !== 'none'
      ? {
        status: q.status,
        contractorNote: q.contractorNote || '',
        lines: (q.lines || []).map((l) => ({
          _id: String(l._id), spaceType: l.spaceType, label: l.label, lengthFt: l.lengthFt,
          widthFt: l.widthFt, quantity: l.quantity, note: l.note,
        })),
      }
      : null,
  };
};

const summarise = (lines) => lines
  .map((l) => `${l.label || l.spaceType}${l.label ? ` (${l.spaceType})` : ''}: ${l.areaSqft
    ? `${l.lengthFt || '-'} x ${l.widthFt || '-'} ft = ${l.areaSqft} sq.ft${l.quantity > 1 ? ` x ${l.quantity}` : ''}`
    : `${l.quantity} item${l.quantity === 1 ? '' : 's'}`}`)
  .join('\n');

/**
 * Save the quotation as a draft, or send it. Sending closes the visit report too (the same
 * step the other kinds of booking take), which is what alerts the office.
 */
export const saveContractorQuote = async (contractorId, requestId, input = {}) => {
  const request = await assignedAmcRequest(contractorId, requestId);
  const stage = stageOf(request);
  if (stage === 'report_submitted') throw new ValidationError('This quotation has already been sent to the office');
  if (stage !== 'arrived') {
    throw new ValidationError('Confirm your arrival with the customer\'s OTP before filling the quotation');
  }

  const card = await loadRateCard(request);
  const submit = Boolean(input.submit);
  const lines = buildLines(input.lines || [], card.rates);
  if (submit && !lines.length) throw new ValidationError('Add at least one space before sending');

  const photos = Array.isArray(input.photos) ? input.photos.filter(Boolean).slice(0, 20) : [];
  if (submit && !photos.length) throw new ValidationError('Add at least one site photo');
  const access = ['easy', 'moderate', 'difficult'].includes(input.access) ? input.access : '';
  if (submit && !access) throw new ValidationError('Say how easy the site is to access');
  const note = String(input.contractorNote || '').trim().slice(0, 1000);

  const defaults = await getAmcDefaults();
  const totals = totalsFor(lines, { advancePercent: request.amcQuote?.advancePercent ?? defaults.advancePercent });
  const now = new Date();
  await PackageRequest.updateOne(
    { _id: requestId },
    {
      $set: {
        amcQuote: {
          status: submit ? 'submitted' : 'draft',
          serviceTypeId: card.serviceTypeId,
          serviceTypeName: card.serviceTypeName,
          tier: card.tier,
          totalVisits: card.plan.totalVisits ?? 0,
          durationMonths: card.plan.durationMonths || 12,
          lines,
          ...totals,
          contractorNote: note,
          submittedAt: submit ? now : null,
          approvedAt: null,
          updatedBy: { userId: contractorId, role: 'CONTRACTOR', actionAt: now },
        },
      },
    },
  );

  const area = round2(lines.reduce((sum, l) => sum + l.areaSqft * l.quantity, 0));
  // The visit report is the step that moves the booking on; it carries the same facts as text.
  await saveVisitReport(contractorId, requestId, {
    submit,
    report: {
      builtUpAreaSqft: area || null,
      measurements: summarise(lines),
      siteCondition: note || 'See the room-wise list.',
      access,
      photos,
      notesForOffice: '',
    },
  });

  if (submit) {
    await audit('amc_quote.submitted', {
      entityId: requestId,
      after: { lines: lines.length, area, serviceType: card.serviceTypeName, tier: card.tier },
      performedBy: { userId: contractorId, role: 'CONTRACTOR', actionAt: now },
    });
  }
  return getContractorQuoteForm(contractorId, requestId);
};

// ---------- Office ----------

const loadForOffice = async (requestId) => {
  const request = await PackageRequest.findOne({ _id: requestId, 'package.segment': 'amc' }).lean();
  if (!request) throw new ValidationError('Request not found');
  if (!request.amcQuote || request.amcQuote.status === 'none' || request.amcQuote.status === 'draft') {
    throw new ValidationError('The contractor has not sent the quotation yet');
  }
  if (request.contract?.status === 'accepted') {
    throw new ValidationError('The customer has already accepted this quotation, so it can no longer be changed');
  }
  return request;
};

export const getAdminQuote = async (requestId) => {
  const request = await PackageRequest.findOne({ _id: requestId, 'package.segment': 'amc' }).lean();
  if (!request) throw new ValidationError('Request not found');
  const quote = toAdminQuote(request);
  if (!quote) return { quote: null, spaceTypes: [] };
  let spaceTypes = [];
  try {
    spaceTypes = (await loadRateCard(request)).rates.map((r) => ({
      spaceType: r.spaceType, pricing: rateMode(r), baseAreaSqft: r.baseAreaSqft ?? null, basePrice: r.basePrice, extraRatePerSqft: r.extraRatePerSqft || 0,
    }));
  } catch {
    /* the card was removed after the quote was sent — the office can still read and approve it */
  }
  return {
    quote,
    spaceTypes,
    plan: { name: request.package?.name || '', terms: '' },
    defaults: await getAmcDefaults(),
    visitPlan: planVisitDates(new Date(), quote.durationMonths, quote.totalVisits),
  };
};

/**
 * The office's edits: change, delete or add lines, the discount, the advance %, the term and the
 * number of visits. Always repriced on the server; any line the office did not touch keeps the rate
 * it was priced at unless its size changed.
 */
export const updateAdminQuote = async (requestId, input = {}, reqUser = null) => {
  const request = await loadForOffice(requestId);
  const q = request.amcQuote;
  const card = await loadRateCard(request).catch(() => null);

  // Lines already on the quote keep the rate they were frozen with unless the card has a row for them.
  const rates = card?.rates || [];
  const frozen = (q.lines || [])
    .filter((l) => l.basePrice != null && !rates.some((r) => r.spaceType.toLowerCase() === l.spaceType.toLowerCase()))
    .map((l) => ({ spaceType: l.spaceType, pricing: l.pricing, baseAreaSqft: l.baseAreaSqft ?? null, basePrice: l.basePrice, extraRatePerSqft: l.extraRatePerSqft || 0 }));

  const lines = buildLines(input.lines ?? q.lines.map((l) => ({
    _id: l._id, spaceType: l.spaceType, label: l.label, lengthFt: l.lengthFt, widthFt: l.widthFt,
    areaSqft: l.areaSqft, quantity: l.quantity, unitPrice: l.priceOverridden ? l.unitPrice : undefined, note: l.note,
  })), [...rates, ...frozen], { allowOverride: true });

  const totals = totalsFor(lines, {
    discount: input.discount ?? q.discount,
    advancePercent: input.advancePercent ?? q.advancePercent,
  });
  const durationMonths = Math.max(1, Math.min(60, Math.round(Number(input.durationMonths ?? q.durationMonths) || 12)));
  const totalVisits = Math.max(0, Math.min(60, Math.round(Number(input.totalVisits ?? q.totalVisits) || 0)));

  const performer = extractPerformer(reqUser);
  // A quotation the customer could still accept is withdrawn while the office changes it — otherwise they
  // could accept the old price after the office has moved on. Approving again sends the new one.
  const withdraw = request.contract?.status === 'sent'
    ? {
      'contract.status': 'cancelled',
      'contract.respondedAt': new Date(),
      'contract.responseNote': 'Being updated by the office',
    }
    : {};
  await PackageRequest.updateOne(
    { _id: requestId },
    {
      $set: {
        ...withdraw,
        'amcQuote.lines': lines,
        'amcQuote.subtotal': totals.subtotal,
        'amcQuote.discount': totals.discount,
        'amcQuote.total': totals.total,
        'amcQuote.advancePercent': totals.advancePercent,
        'amcQuote.advanceAmount': totals.advanceAmount,
        'amcQuote.durationMonths': durationMonths,
        'amcQuote.totalVisits': totalVisits,
        // Any edit has to be approved again before the customer sees it.
        'amcQuote.status': 'submitted',
        'amcQuote.approvedAt': null,
        'amcQuote.updatedBy': performer,
      },
    },
  );
  await audit('amc_quote.updated', {
    entityId: requestId,
    before: { total: q.total, lines: (q.lines || []).length },
    after: { total: totals.total, lines: lines.length, discount: totals.discount, advancePercent: totals.advancePercent },
    performedBy: performer,
  });
  return getAdminQuote(requestId);
};

const scopeText = (quote) => [
  `${quote.serviceTypeName || 'Maintenance'} — ${quote.tier ? `${quote.tier} ` : ''}yearly maintenance plan`,
  `${quote.durationMonths} months · ${quote.totalVisits} scheduled maintenance visit${quote.totalVisits === 1 ? '' : 's'}`,
  '',
  'Spaces covered:',
  ...quote.lines.map((l) => `• ${l.label || l.spaceType} (${l.spaceType}${l.areaSqft ? `, ${l.areaSqft} sq.ft` : ''})${l.quantity > 1 ? ` × ${l.quantity}` : ''} — ₹${Math.round(l.amount).toLocaleString('en-IN')}`),
  ...(quote.discount > 0 ? ['', `Discount: ₹${Math.round(quote.discount).toLocaleString('en-IN')}`] : []),
].join('\n');

/**
 * Approve: save any last edits, then send the customer a contract for the total, with the advance
 * the office chose. Safe to run again after an edit — the contract becomes a new revision.
 */
export const approveAdminQuote = async (requestId, input = {}, reqUser = null) => {
  if (input.lines || input.discount != null || input.advancePercent != null
    || input.durationMonths != null || input.totalVisits != null) {
    await updateAdminQuote(requestId, input, reqUser);
  }
  const request = await loadForOffice(requestId);
  const q = request.amcQuote;
  if (!q.lines.length) throw new ValidationError('The quotation has no lines');
  if (!(q.total > 0)) throw new ValidationError('The total must be more than zero');

  const defaults = await getAmcDefaults();
  const validDays = Math.max(1, Math.min(90, Math.round(Number(input.validDays) || defaults.validDays)));
  const terms = String(input.terms || '').trim() || defaults.terms;
  if (terms.length < 10) throw new ValidationError('Add the terms of the contract');

  const performer = extractPerformer(reqUser);
  await sendContract(requestId, {
    price: q.total,
    advanceAmount: q.advanceAmount,
    durationDays: Math.round(q.durationMonths * 30.4375),
    scope: scopeText(q),
    terms,
    validDays,
  }, reqUser);

  await PackageRequest.updateOne(
    { _id: requestId },
    { $set: { 'amcQuote.status': 'approved', 'amcQuote.approvedAt': new Date(), 'amcQuote.updatedBy': performer } },
  );
  await audit('amc_quote.approved', {
    entityId: requestId,
    after: { total: q.total, advancePercent: q.advancePercent, visits: q.totalVisits },
    performedBy: performer,
  });
  return getAdminQuote(requestId);
};

/**
 * The office cancels a quotation. The customer can no longer accept it and is told why; the contractor
 * is told too. Allowed until the contractor has confirmed (after that it is a running contract). The office
 * can still change the quotation afterwards and approve it again to send a fresh one.
 */
export const cancelAdminQuote = async (requestId, { reason = '' } = {}, reqUser = null) => {
  const request = await PackageRequest.findOne({ _id: requestId, 'package.segment': 'amc' }).lean();
  if (!request) throw new ValidationError('Request not found');
  const q = request.amcQuote;
  if (!q || ['none', 'draft'].includes(q.status)) {
    throw new ValidationError('There is nothing to cancel — the contractor has not sent a quotation yet');
  }
  if (q.status === 'cancelled') throw new ValidationError('This quotation is already cancelled');
  if (request.projectId || request.contract?.contractorConfirmation?.status === 'accepted') {
    throw new ValidationError('The contractor has already confirmed this contract, so it is running. Cancel the project instead.');
  }
  const why = String(reason || '').trim();
  if (why.length < 3) throw new ValidationError('Say why you are cancelling — the customer will see this');

  const now = new Date();
  const performer = extractPerformer(reqUser);
  const hadContract = ['sent', 'accepted'].includes(request.contract?.status);
  await PackageRequest.updateOne(
    { _id: requestId },
    {
      $set: {
        'amcQuote.status': 'cancelled',
        'amcQuote.approvedAt': null,
        'amcQuote.updatedBy': performer,
        ...(hadContract
          ? {
            'contract.status': 'cancelled',
            'contract.respondedAt': now,
            'contract.responseNote': why.slice(0, 500),
            'contract.contractorConfirmation': null,
            status: 'quoted',
          }
          : {}),
      },
    },
  );

  const ref = `#${String(requestId).slice(-6).toUpperCase()}`;
  if (hadContract) {
    notify({
      ownerType: 'USER',
      ownerId: String(request.customerId),
      source: 'PROJECT_STATUS',
      title: 'Your quotation was cancelled',
      message: `The office cancelled the quotation for ${request.package?.name || 'your plan'} (${ref}): ${why}`,
      link: `/amc/visits/${requestId}`,
      metadata: { packageRequestId: String(requestId), stage: 'quote_cancelled' },
    }).catch(() => {});
  }
  if (request.assignedContractorId) {
    notify({
      ownerType: 'CONTRACTOR',
      ownerId: String(request.assignedContractorId),
      source: 'PROJECT_STATUS',
      title: 'Quotation cancelled by the office',
      message: `The quotation for ${request.package?.name || 'the plan'} (${ref}) was cancelled: ${why}`,
      link: `/contractor/package-requests/${requestId}`,
      metadata: { packageRequestId: String(requestId) },
    }).catch(() => {});
  }
  await audit('amc_quote.cancelled', {
    entityId: requestId,
    after: { reason: why, hadContract },
    performedBy: performer,
  });
  return getAdminQuote(requestId);
};
