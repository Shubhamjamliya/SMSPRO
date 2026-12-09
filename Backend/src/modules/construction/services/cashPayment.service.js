import crypto from 'node:crypto';
import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { ConstructionProject } from '../models/constructionProject.model.js';
import { ProjectStage } from '../models/projectStage.model.js';
import { CashPaymentRequest } from '../models/cashPaymentRequest.model.js';
import { notify, notifyAdmins } from './notify.service.js';
import { getSettings } from './settings.service.js';
import { assertPayableNow } from './paymentSchedule.service.js';
import { recordLedgerEntry } from './paymentLedger.service.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const CASH_PAYMENT_MIN_THRESHOLD = 100000; // 1 Lakh threshold
/** Waiting for the OFFICE to confirm (the original flow). */
const PENDING_OFFICE = ['pending_admin_approval', 'pending_contractor_approval'];
/** Anything still open: the office's, or an AMC cash hand-over waiting for the customer's OTP. */
const PENDING = [...PENDING_OFFICE, 'pending_otp'];

const OTP_HOURS = 24;
const MAX_OTP_ATTEMPTS = 5;

const newOtp = () => ({
  code: String(crypto.randomInt(100000, 1000000)),
  expiresAt: new Date(Date.now() + OTP_HOURS * 60 * 60 * 1000),
  attempts: 0,
});

/** Whether a project's customer may pay in cash at all, and how it is confirmed. */
export const cashPolicyFor = async (project) => {
  if (project?.segment === 'amc') {
    const settings = await getSettings();
    return { allowed: settings.amc?.cashEnabled !== false, mode: 'contractor_otp' };
  }
  return { allowed: Number(project?.agreedValue) >= CASH_PAYMENT_MIN_THRESHOLD, mode: 'office' };
};

/**
 * Customer raises a Cash Payment Request for a project.
 *
 * CONSTRUCTION (office mode): every rupee goes to the office first — the customer hands the cash to
 * the admin team, never to the contractor. An admin confirms receipt (below), and only then does the
 * money count as held for the project. Needs a project of ₹1 lakh or more.
 *
 * AMC (contractor OTP mode): the customer hands the cash to the contractor. The customer is shown a
 * 6-digit OTP; the contractor enters it in their app to confirm they were paid. No admin step.
 * Allowed at any amount while the office keeps cash switched on for AMC (Settings).
 *
 * In both: the amount cannot exceed what is still unfunded, and only the installment that is due
 * now (advance first) can be paid.
 */
export const createCashPaymentRequest = async (customerId, { projectId, stageId = null, amount, notes = '' }) => {
  const project = await ConstructionProject.findOne({ _id: projectId, customerId, isDeleted: { $ne: true } });
  if (!project) throw new ValidationError('Project not found');
  if (['cancelled', 'closed'].includes(project.status)) {
    throw new ValidationError('This project is closed');
  }

  const policy = await cashPolicyFor(project);
  if (project.segment === 'amc') {
    if (!policy.allowed) {
      throw new ValidationError('Cash payment is not available for this plan right now. Please pay online.');
    }
  } else if (project.agreedValue < CASH_PAYMENT_MIN_THRESHOLD) {
    throw new ValidationError(
      `Cash payment is only available for projects with an agreed value of ₹${CASH_PAYMENT_MIN_THRESHOLD.toLocaleString('en-IN')} (1 Lakh) or more. For projects under 1 Lakh, please use online payment.`,
    );
  }

  const requestedAmount = round2(amount);
  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
    throw new ValidationError('Enter a valid cash payment amount greater than zero');
  }

  if (policy.mode === 'contractor_otp') {
    const open = await CashPaymentRequest.exists({ projectId: project._id, status: 'pending_otp' });
    if (open) {
      throw new ValidationError('You already have a cash payment waiting for your contractor. Finish it, or cancel it first.');
    }
  }

  const pending = await CashPaymentRequest.aggregate([
    { $match: { projectId: project._id, status: { $in: PENDING } } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const pendingTotal = round2(pending[0]?.total || 0);
  const outstanding = round2(project.agreedValue - project.fundedAmount - pendingTotal);
  if (outstanding <= 0) {
    throw new ValidationError('This project is already fully funded, or the remaining amount is already covered by pending cash requests');
  }
  if (requestedAmount > outstanding) {
    throw new ValidationError(
      `Only ₹${outstanding.toLocaleString('en-IN')} is still needed to fund this project.`,
    );
  }
  // Advance first, then each installment in turn (cash awaiting confirmation counts as covered).
  await assertPayableNow(project, requestedAmount);

  const viaOtp = policy.mode === 'contractor_otp';
  const cashRequest = await CashPaymentRequest.create({
    projectId: project._id,
    stageId: stageId || null,
    customerId,
    contractorId: project.contractorId,
    amount: requestedAmount,
    mode: policy.mode,
    status: viaOtp ? 'pending_otp' : 'pending_admin_approval',
    ...(viaOtp ? { otp: newOtp() } : {}),
    notes,
  });

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: project._id,
    action: 'cash_payment.requested',
    after: { requestId: cashRequest._id, amount: requestedAmount, mode: policy.mode },
  });

  if (viaOtp) {
    notify({
      ownerType: 'CONTRACTOR',
      ownerId: String(project.contractorId),
      source: 'PROJECT_STATUS',
      title: 'Cash to collect',
      message: `Your customer will pay ₹${requestedAmount.toLocaleString('en-IN')} in cash for ${project.projectNumber}. Collect it, then enter the OTP the customer gives you.`,
      link: '/contractor/dashboard',
      metadata: { projectId: String(project._id), requestId: String(cashRequest._id), amount: requestedAmount },
    }).catch(() => {});

    const view = cashRequest.toObject();
    return {
      cashRequest: { ...view, otp: { code: view.otp.code, expiresAt: view.otp.expiresAt } },
      message: 'Cash request raised. Give the OTP shown below to your contractor when you hand over the cash.',
    };
  }

  notifyAdmins({
    source: 'PAYMENT_RELEASED',
    title: 'Cash payment to confirm',
    message: `A customer says they paid ₹${requestedAmount.toLocaleString('en-IN')} in cash for ${project.projectNumber}. Confirm once you have received it.`,
    link: '/admin/construction/payments/user',
    metadata: { projectId: String(project._id), requestId: String(cashRequest._id), amount: requestedAmount },
  }).catch(() => {});

  return {
    cashRequest: cashRequest.toObject(),
    message: 'Cash payment request raised. The office will confirm once the cash is received.',
  };
};

/**
 * Cash is confirmed received: it now counts as money held for the project, an unfunded project
 * starts, and the books record it. Shared by the office's confirmation and the contractor's OTP one.
 * When the CONTRACTOR collected it, they already hold the money — it is remembered on the project so
 * the office does not pay it to them a second time when a stage is released.
 */
const applyConfirmedCash = async (cashRequest, project, performer, { collectedByContractor = false } = {}) => {
  project.fundedAmount = round2(project.fundedAmount + cashRequest.amount);
  project.cashFundedAmount = round2((project.cashFundedAmount || 0) + cashRequest.amount);
  if (collectedByContractor) {
    project.contractorCashHeld = round2((project.contractorCashHeld || 0) + cashRequest.amount);
  }

  await recordLedgerEntry({
    projectId: project._id,
    category: 'funded',
    direction: 'in',
    method: 'cash',
    amount: cashRequest.amount,
    reference: `cash_fund_${cashRequest._id}`,
    reason: collectedByContractor
      ? `${project.projectNumber} — cash collected by the contractor (OTP confirmed)`
      : `${project.projectNumber} — cash confirmed received`,
    source: { model: 'CashPaymentRequest', id: cashRequest._id },
    performedBy: performer,
  });

  if (project.status === 'awaiting_funding' && project.fundedAmount > 0) {
    project.status = 'active';
    project.startedAt = project.startedAt || new Date();
    // The first stage becomes workable the moment there is money behind it.
    await ProjectStage.updateOne(
      { projectId: project._id, sequence: 1, status: 'pending' },
      {
        $set: { status: 'in_progress' },
        $push: { statusHistory: { status: 'in_progress', reason: 'Project funded (cash received)', at: new Date() } },
      },
    );
  }
  project.lastActivityAt = new Date();
  await project.save();

  // AMC: cash the contractor kept counts towards what they have earned (the advance share, etc.).
  if (project.segment === 'amc') {
    const { settleAmcPayouts } = await import('../../amc/services/amcPayout.service.js');
    await settleAmcPayouts(project._id);
  }
};

/**
 * Admin confirms the office received the cash. The amount now counts as money held
 * for the project (funded), and an unfunded project starts.
 */
export const approveCashPaymentByAdmin = async (requestId, { reqUser = null, receiptReference = '' } = {}) => {
  const cashRequest = await CashPaymentRequest.findById(requestId);
  if (!cashRequest) throw new ValidationError('Cash payment request not found');
  if (cashRequest.mode === 'contractor_otp') {
    throw new ValidationError('This cash goes to the contractor and is confirmed by the customer\'s OTP — it does not need the office.');
  }
  if (!PENDING_OFFICE.includes(cashRequest.status)) {
    throw new ValidationError(`This request is already ${cashRequest.status}`);
  }

  const project = await ConstructionProject.findOne({ _id: cashRequest.projectId, isDeleted: { $ne: true } });
  if (!project) throw new ValidationError('Project not found');
  if (['cancelled', 'closed'].includes(project.status)) {
    throw new ValidationError('This project is closed');
  }

  const outstanding = round2(project.agreedValue - project.fundedAmount);
  if (cashRequest.amount > outstanding) {
    throw new ValidationError(
      `Only ₹${outstanding.toLocaleString('en-IN')} is still unfunded on this project — reject this request or ask the customer to raise the right amount.`,
    );
  }

  const performer = extractPerformer(reqUser);
  cashRequest.status = 'approved';
  cashRequest.adminApprovedAt = new Date();
  cashRequest.adminApprovedBy = performer;
  cashRequest.receiptReference = String(receiptReference || '').trim();
  await cashRequest.save();

  await applyConfirmedCash(cashRequest, project, performer);

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: project._id,
    action: 'cash_payment.approved',
    after: { requestId: cashRequest._id, amount: cashRequest.amount, fundedTotal: project.fundedAmount },
    performedBy: performer,
  });

  return { cashRequest: cashRequest.toObject(), project: project.toObject() };
};

/**
 * AMC: the contractor enters the OTP the customer gave them along with the cash. A right code confirms
 * the payment on the spot — the advance counts as paid and the project starts. A wrong code is counted,
 * and after a few the customer has to generate a new one.
 */
export const confirmCashByContractor = async (contractorId, requestId, otpRaw, reqUser = null) => {
  const cashRequest = await CashPaymentRequest
    .findOne({ _id: requestId, contractorId, mode: 'contractor_otp' })
    .select('+otp.code');
  if (!cashRequest) throw new ValidationError('Cash request not found');
  if (cashRequest.status !== 'pending_otp') {
    throw new ValidationError(`This cash payment is already ${cashRequest.status}`);
  }
  if (cashRequest.otp?.expiresAt && cashRequest.otp.expiresAt < new Date()) {
    throw new ValidationError('This OTP has expired. Ask the customer to generate a new one.');
  }
  if ((cashRequest.otp?.attempts || 0) >= MAX_OTP_ATTEMPTS) {
    throw new ValidationError('Too many wrong attempts. Ask the customer to generate a new OTP.');
  }

  const given = String(otpRaw || '').replace(/\D/g, '');
  if (given.length !== 6) throw new ValidationError('Enter the 6-digit OTP');
  const expected = String(cashRequest.otp?.code || '');
  const ok = expected.length === 6
    && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) {
    await CashPaymentRequest.updateOne({ _id: cashRequest._id }, { $inc: { 'otp.attempts': 1 } });
    const left = Math.max(0, MAX_OTP_ATTEMPTS - ((cashRequest.otp?.attempts || 0) + 1));
    throw new ValidationError(left
      ? `That OTP is not right. ${left} attempt${left === 1 ? '' : 's'} left.`
      : 'Too many wrong attempts. Ask the customer to generate a new OTP.');
  }

  const project = await ConstructionProject.findOne({ _id: cashRequest.projectId, isDeleted: { $ne: true } });
  if (!project) throw new ValidationError('Project not found');
  if (['cancelled', 'closed'].includes(project.status)) throw new ValidationError('This project is closed');
  const outstanding = round2(project.agreedValue - project.fundedAmount);
  if (cashRequest.amount > outstanding + 0.005) {
    throw new ValidationError('This project no longer needs this much. Ask the customer to cancel this request and raise a new one.');
  }

  // Claim it once: a double tap or a retried request must not fund the project twice.
  const performer = extractPerformer(reqUser) || { role: 'CONTRACTOR', userId: contractorId };
  const claimed = await CashPaymentRequest.findOneAndUpdate(
    { _id: cashRequest._id, status: 'pending_otp' },
    {
      $set: {
        status: 'approved',
        collectedBy: 'contractor',
        contractorApprovedAt: new Date(),
        contractorApprovedBy: performer,
      },
      $unset: { 'otp.code': '' },
    },
    { new: true },
  );
  if (!claimed) throw new ValidationError('This cash payment was already confirmed');

  await applyConfirmedCash(claimed, project, performer, { collectedByContractor: true });

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: project._id,
    action: 'cash_payment.confirmed_by_contractor',
    after: { requestId: claimed._id, amount: claimed.amount, fundedTotal: project.fundedAmount },
    performedBy: performer,
  });

  notify({
    ownerType: 'USER',
    ownerId: String(claimed.customerId),
    source: 'PROJECT_STATUS',
    title: 'Cash payment confirmed',
    message: `Your contractor confirmed ₹${claimed.amount.toLocaleString('en-IN')} in cash for ${project.projectNumber}. Thank you.`,
    link: `/amc/projects/${project._id}?tab=payments`,
    metadata: { projectId: String(project._id), requestId: String(claimed._id) },
  }).catch(() => {});
  notifyAdmins({
    source: 'PAYMENT_RELEASED',
    title: 'Cash collected by a contractor',
    message: `₹${claimed.amount.toLocaleString('en-IN')} was paid in cash to the contractor for ${project.projectNumber} and confirmed with the customer's OTP.`,
    link: '/admin/construction/payments/user',
    metadata: { projectId: String(project._id), requestId: String(claimed._id), amount: claimed.amount },
  }).catch(() => {});

  return { cashRequest: claimed.toObject(), fundedAmount: project.fundedAmount };
};

/** Customer asks for a fresh OTP (lost it, or it expired / was locked by wrong guesses). */
export const regenerateCashOtp = async (customerId, requestId) => {
  const cashRequest = await CashPaymentRequest.findOne({ _id: requestId, customerId, mode: 'contractor_otp' });
  if (!cashRequest) throw new ValidationError('Cash payment request not found');
  if (cashRequest.status !== 'pending_otp') {
    throw new ValidationError(`This cash payment is already ${cashRequest.status}`);
  }
  const otp = newOtp();
  cashRequest.otp = otp;
  await cashRequest.save();
  return { id: String(cashRequest._id), otp: { code: otp.code, expiresAt: otp.expiresAt, attempts: 0 } };
};

/** Admin says the cash never arrived (or the amount was wrong). */
export const rejectCashPaymentByAdmin = async (requestId, { reason = '', reqUser = null } = {}) => {
  const cashRequest = await CashPaymentRequest.findById(requestId);
  if (!cashRequest) throw new ValidationError('Cash payment request not found');
  if (!PENDING.includes(cashRequest.status)) {
    throw new ValidationError(`This request is already ${cashRequest.status}`);
  }
  const rejectionReason = String(reason || '').trim();
  if (!rejectionReason) throw new ValidationError('Say why — the customer will see this');

  cashRequest.status = 'rejected';
  cashRequest.rejectionReason = rejectionReason;
  cashRequest.adminApprovedBy = extractPerformer(reqUser);
  await cashRequest.save();

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: cashRequest.projectId,
    action: 'cash_payment.rejected',
    after: { requestId: cashRequest._id, amount: cashRequest.amount, reason: rejectionReason },
  });

  return cashRequest.toObject();
};

/** Customer withdraws a request that has not been confirmed yet. */
export const cancelCashPaymentRequest = async (customerId, requestId) => {
  const cashRequest = await CashPaymentRequest.findOne({ _id: requestId, customerId });
  if (!cashRequest) throw new ValidationError('Cash payment request not found');
  if (!PENDING.includes(cashRequest.status)) {
    throw new ValidationError(`This request is already ${cashRequest.status}`);
  }
  cashRequest.status = 'cancelled';
  await cashRequest.save();
  return cashRequest.toObject();
};

/**
 * List Cash Payment Requests for Customer / Admin.
 */
export const listCashPaymentRequests = async (filter = {}) => {
  return CashPaymentRequest.find(filter)
    .populate('projectId', 'projectNumber title agreedValue')
    .populate('customerId', 'name email phone')
    .populate('contractorId', 'businessName name phone')
    .populate('stageId', 'name sequence amount')
    .sort({ createdAt: -1 })
    .lean();
};

/**
 * The customer's own requests. Unlike the office's list, a request waiting for the contractor carries
 * its OTP — it is the customer who must read it out — and nobody else ever receives it.
 */
export const listCashRequestsForCustomer = async (customerId) => {
  const rows = await CashPaymentRequest.find({ customerId })
    .select('+otp.code')
    .populate('projectId', 'projectNumber title agreedValue')
    .populate('contractorId', 'businessName name phone')
    .sort({ createdAt: -1 })
    .lean();
  return rows.map((row) => {
    const { otp, ...rest } = row;
    return row.status === 'pending_otp' && otp
      ? { ...rest, otp: { code: otp.code, expiresAt: otp.expiresAt, attempts: otp.attempts || 0 } }
      : rest;
  });
};

/** What a contractor sees: cash their customers are about to hand over, and what they recently confirmed. No codes. */
export const listCashRequestsForContractor = async (contractorId) => {
  const rows = await CashPaymentRequest
    .find({ contractorId, mode: 'contractor_otp', status: { $in: ['pending_otp', 'approved'] } })
    .populate('projectId', 'projectNumber title')
    .populate('customerId', 'name phone')
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();
  return rows.map((row) => ({
    id: String(row._id),
    status: row.status,
    amount: row.amount,
    createdAt: row.createdAt,
    confirmedAt: row.contractorApprovedAt || null,
    projectId: String(row.projectId?._id || row.projectId),
    projectNumber: row.projectId?.projectNumber || '',
    projectTitle: row.projectId?.title || '',
    customerName: row.customerId?.name || '',
    customerPhone: row.customerId?.phone || '',
    expiresAt: row.otp?.expiresAt || null,
    expired: Boolean(row.status === 'pending_otp' && row.otp?.expiresAt && row.otp.expiresAt < new Date()),
    attemptsLeft: Math.max(0, MAX_OTP_ATTEMPTS - (row.otp?.attempts || 0)),
  }));
};
