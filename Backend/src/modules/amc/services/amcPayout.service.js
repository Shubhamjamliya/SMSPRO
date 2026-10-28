import { recordAudit } from '../../../core/audit/audit.service.js';
import { logger } from '../../../utils/logger.js';
import { releaseHold, getHoldById } from '../../../core/wallet/hold.service.js';
import { ConstructionProject } from '../../construction/models/constructionProject.model.js';
import { getSettings } from '../../construction/services/settings.service.js';
import { recordLedgerEntry } from '../../construction/services/paymentLedger.service.js';
import { notify } from '../../construction/services/notify.service.js';
import { AmcVisit } from '../models/amcVisit.model.js';

/**
 * How an AMC contract pays the contractor.
 *
 * At the moment the contractor confirms the contract the office's rules are FROZEN onto the project
 * (`amcPayout`), so changing Settings later never re-prices a contract that is already running:
 *
 *   contract total ........................ e.g. ₹1,000
 *   - tax and the office's share (% of it) . ₹100       -> what is left is the contractor's pool (₹900)
 *   upfront share of the advance ........... e.g. 40% of a ₹500 advance = ₹200, paid when the advance is paid
 *   the rest of the pool is split evenly over the visits ... (₹900 - ₹200) / 4 = ₹175 per visit
 *
 * Every figure is kept both NET (what the contractor receives) and GROSS (what leaves the customer's
 * held money, net + the office's cut), so the gross parts always add up to exactly the contract total.
 *
 * A payout is "entitled" when the thing it pays for has happened (advance funded, a visit completed —
 * or all visits, if the office pays only at the end). What actually moves is limited to the money really
 * held for the project; anything beyond waits and is paid the moment the customer's next payment lands.
 */

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const PAYOUT_MODES = ['per_visit', 'after_all'];

/** The office's AMC payout rules, with defaults. */
export const getPayoutRules = async () => {
  const amc = (await getSettings()).amc || {};
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  return {
    taxPercent: num(amc.taxPercent, 0),
    commissionPercent: num(amc.adminCommissionPercent, 10),
    advanceSharePercent: num(amc.advanceSharePercent, 0),
    payoutMode: PAYOUT_MODES.includes(amc.payoutMode) ? amc.payoutMode : 'per_visit',
  };
};

/**
 * Work out the whole payout plan for one contract. Pure: same inputs, same plan.
 * `visits` is how many maintenance visits the contract has (0 = none scheduled).
 */
export const buildPayoutPlan = ({ total, advanceAmount, visits, rules }) => {
  const fee = Math.min(0.95, Math.max(0, (rules.taxPercent + rules.commissionPercent) / 100));
  const keep = 1 - fee;
  const poolNet = round2(total * keep);
  const upfrontNet = Math.min(poolNet, round2((Number(advanceAmount) || 0) * (rules.advanceSharePercent / 100)));
  const restNet = round2(poolNet - upfrontNet);
  const n = Math.max(0, Math.floor(Number(visits) || 0));

  // Even split over the visits; the last one takes the rounding so the parts sum exactly.
  const visitNet = [];
  if (n > 0) {
    const each = Math.floor((restNet / n) * 100) / 100;
    for (let i = 0; i < n; i += 1) visitNet.push(i === n - 1 ? round2(restNet - each * (n - 1)) : each);
  }
  const restNetNoVisits = n > 0 ? 0 : restNet;

  // Gross = what leaves the customer's money for each part. The last part takes the rounding so the
  // grosses add up to exactly the contract total.
  const parts = [upfrontNet, ...visitNet, restNetNoVisits];
  const grossParts = parts.map((net) => round2(net / keep));
  const grossSum = round2(grossParts.reduce((s, g) => s + g, 0));
  let lastIdx = grossParts.length - 1;
  while (lastIdx > 0 && grossParts[lastIdx] === 0) lastIdx -= 1;
  grossParts[lastIdx] = round2(grossParts[lastIdx] + (round2(total) - grossSum));

  return {
    taxPercent: rules.taxPercent,
    commissionPercent: rules.commissionPercent,
    advanceSharePercent: rules.advanceSharePercent,
    payoutMode: rules.payoutMode,
    feeRate: round2(fee * 10000) / 10000,
    totalGross: round2(total),
    poolNet,
    visits: n,
    upfrontNet,
    visitNet,
    restNet: restNetNoVisits,
    upfrontGross: grossParts[0],
    visitGross: grossParts.slice(1, 1 + n),
    restGross: grossParts[1 + n],
  };
};

/** The plan for a new AMC contract, from the office's current rules. */
export const planForContract = async ({ total, advanceAmount, visits }) => {
  const rules = await getPayoutRules();
  return buildPayoutPlan({ total, advanceAmount, visits, rules });
};

/** How much is owed so far, in gross terms, given what has happened on the project. */
const entitledGross = (project, visits) => {
  const plan = project.amcPayout;
  if (!plan) return 0;
  let gross = 0;
  const advanceFunded = Number(project.fundedAmount) + 0.005 >= Number(project.amcAdvanceAmount || 0)
    && Number(project.fundedAmount) > 0;
  if (advanceFunded) gross += plan.upfrontGross;

  const open = visits.filter((v) => v.status === 'scheduled').length;
  const completed = visits.filter((v) => v.status === 'completed');
  const visitsPayable = plan.payoutMode === 'after_all' ? open === 0 : true;
  if (visitsPayable) {
    for (const v of completed) gross += plan.visitGross[v.sequence - 1] || 0;
  }
  // A contract with no visits has nothing to wait for: its remainder is paid once fully funded.
  if (plan.visits === 0 && Number(project.fundedAmount) + 0.005 >= Number(project.agreedValue)) {
    gross += plan.restGross;
  }
  return round2(gross);
};

/**
 * Pay the contractor whatever they have earned and the project can afford. Safe to call as often as
 * you like — after the advance is paid, after a visit, after the customer's next payment: it works out
 * "earned minus already paid" each time and moves only the difference. Never throws to the caller.
 */
export const settleAmcPayouts = async (projectId) => {
  try {
    let project = await ConstructionProject.findOne({ _id: projectId, isDeleted: { $ne: true } }).lean();
    if (!project || project.segment !== 'amc') return null;
    if (['cancelled'].includes(project.status)) return null;

    const visits = await AmcVisit.find({ projectId: project._id }).select('sequence status').lean();

    // A contract that started before payouts existed gets its plan now, from the office's current rules.
    if (!project.amcPayout) {
      const plan = await planForContract({
        total: project.agreedValue,
        advanceAmount: project.amcAdvanceAmount || 0,
        visits: visits.length,
      });
      await ConstructionProject.updateOne({ _id: project._id, amcPayout: null }, { $set: { amcPayout: plan } });
      project = await ConstructionProject.findById(project._id).lean();
    }
    const plan = project.amcPayout;
    const earned = entitledGross(project, visits);

    const releasedGross = round2(project.amcReleasedGross || 0);
    const cashSettled = round2(project.contractorCashSettled || 0);
    const remaining = round2(earned - releasedGross - cashSettled);
    if (remaining <= 0.005) return null;

    // Cash the customer handed the contractor directly counts as already delivered.
    const cashAvailable = Math.max(0, round2((project.contractorCashHeld || 0) - cashSettled));
    const applyCash = Math.min(cashAvailable, remaining);
    const afterCash = round2(remaining - applyCash);

    // Only money really held for this project can be paid out of it.
    let held = 0;
    if (project.holdId) {
      const hold = await getHoldById(project.holdId);
      held = Math.max(0, Number(hold?.outstanding) || 0);
    }
    const payGross = Math.min(afterCash, held);
    if (payGross <= 0.005 && applyCash <= 0.005) return null;

    const feeRate = plan.feeRate || 0;
    const feeOnPay = round2(payGross * feeRate);
    const netFromPay = round2(payGross - feeOnPay);
    // The contractor owes the office its cut of any cash they kept: take it from what they are owed now.
    const owed = round2((project.contractorFeeOwed || 0) + applyCash * feeRate);
    const credit = Math.max(0, round2(netFromPay - owed));
    const owedAfter = Math.max(0, round2(owed - netFromPay));
    const toPlatform = round2(payGross - credit);
    const netDelivered = round2((payGross + applyCash) * (1 - feeRate));

    // Claim the movement first (only if nothing else moved meanwhile), then do the side effects.
    const claimed = await ConstructionProject.findOneAndUpdate(
      {
        _id: project._id,
        amcReleasedGross: project.amcReleasedGross || 0,
        contractorCashSettled: project.contractorCashSettled || 0,
      },
      {
        $inc: {
          amcReleasedGross: payGross,
          releasedAmount: payGross,
          contractorCashSettled: applyCash,
          cashReleasedAmount: applyCash,
          amcPaidNet: netDelivered,
          amcPayoutSeq: 1,
          'commission.collectedAmount': round2(payGross * feeRate + applyCash * feeRate),
        },
        $set: { contractorFeeOwed: owedAfter, lastActivityAt: new Date() },
      },
      { new: true },
    );
    if (!claimed) return null; // someone else settled at the same moment

    const seq = claimed.amcPayoutSeq;
    const ref = `amcpay_${project._id}_${seq}`;
    try {
      if (payGross > 0.005) {
        if (credit > 0.005) {
          await releaseHold({
            holdId: project.holdId,
            amount: credit,
            reference: `${ref}_c`,
            reason: `${project.projectNumber} — AMC payout`,
            payee: { entityType: 'contractor', entityId: String(project.contractorId) },
            category: 'escrow_release',
            description: `AMC payout: ${project.projectNumber}`,
            payeeDescription: `AMC payout: ${project.projectNumber}`,
            meta: { projectId: String(project._id), kind: 'amc_payout', gross: payGross, fee: toPlatform },
          });
        }
        if (toPlatform > 0.005) {
          await releaseHold({
            holdId: project.holdId,
            amount: toPlatform,
            reference: `${ref}_p`,
            reason: `${project.projectNumber} — tax and platform share`,
            // No payee: like a stage release, the office's cut simply stays with the platform.
            payee: null,
            category: 'escrow_release',
            description: `AMC tax and platform share: ${project.projectNumber}`,
            meta: { projectId: String(project._id), kind: 'amc_fee' },
          });
        }
      }
    } catch (error) {
      // Undo the claim so a later settle retries cleanly (the reference makes a half-done retry safe).
      await ConstructionProject.updateOne(
        { _id: project._id },
        {
          $inc: {
            amcReleasedGross: -payGross,
            releasedAmount: -payGross,
            contractorCashSettled: -applyCash,
            cashReleasedAmount: -applyCash,
            amcPaidNet: -netDelivered,
            'commission.collectedAmount': -round2(payGross * feeRate + applyCash * feeRate),
          },
          $set: { contractorFeeOwed: project.contractorFeeOwed || 0 },
        },
      );
      throw error;
    }

    await recordLedgerEntry({
      projectId: project._id,
      category: 'stage_payout',
      direction: 'out',
      method: 'online',
      amount: payGross,
      commissionAmount: round2(payGross * feeRate),
      payee: { entityType: 'contractor', entityId: project.contractorId },
      reference: `${ref}_online`,
      reason: `${project.projectNumber} — AMC payout`,
    });
    await recordLedgerEntry({
      projectId: project._id,
      category: 'stage_payout',
      direction: 'out',
      method: 'cash',
      amount: applyCash,
      commissionAmount: round2(applyCash * feeRate),
      payee: { entityType: 'contractor', entityId: project.contractorId },
      reference: `${ref}_cash`,
      reason: `${project.projectNumber} — AMC payout (cash already collected by the contractor)`,
    });

    await recordAudit({
      module: 'amc',
      entityType: 'project',
      entityId: project._id,
      action: 'amc_payout.settled',
      after: { payGross, credit, toPlatform, applyCash, owedAfter, earned, releasedGross: claimed.amcReleasedGross },
    });

    if (credit > 0.005) {
      notify({
        ownerType: 'CONTRACTOR',
        ownerId: String(project.contractorId),
        source: 'PAYMENT_RELEASED',
        title: 'Payment added to your wallet',
        message: `₹${credit.toLocaleString('en-IN')} was added to your wallet for ${project.projectNumber}.`,
        link: '/contractor/amc-visits',
        metadata: { projectId: String(project._id), amount: credit },
      }).catch(() => {});
    }
    return { payGross, credit, toPlatform, applyCash, owedAfter };
  } catch (error) {
    logger.error(`[amc] payout settle failed for project ${projectId}: ${error.message}`);
    return null;
  }
};

/**
 * For each visit of a project: what it pays the contractor, and where that payment stands —
 * 'upcoming' (visit not done), 'waiting_all' (office pays only after the last visit),
 * 'waiting_funds' (done, but the customer's money to pay it from has not arrived), or 'paid'.
 */
export const visitPayouts = (project, visits) => {
  const plan = project?.amcPayout;
  const out = new Map();
  if (!plan) return out;
  const open = visits.filter((v) => v.status === 'scheduled').length;
  let cumulative = plan.upfrontNet;
  const paid = round2(project.amcPaidNet || 0);
  for (const v of [...visits].sort((a, b) => a.sequence - b.sequence)) {
    const net = plan.visitNet[v.sequence - 1] || 0;
    cumulative = round2(cumulative + net);
    let status = 'upcoming';
    if (v.status === 'cancelled') status = 'cancelled';
    else if (v.status === 'completed') {
      if (plan.payoutMode === 'after_all' && open > 0) status = 'waiting_all';
      else status = paid + 0.005 >= cumulative ? 'paid' : 'waiting_funds';
    }
    out.set(String(v._id), { amount: net, status });
  }
  return out;
};

/** What a contractor has earned on their AMC contracts, and what has reached them. */
export const contractorSummary = async (contractorId) => {
  const projects = await ConstructionProject.find({
    contractorId, segment: 'amc', amcPayout: { $ne: null }, isDeleted: { $ne: true }, status: { $ne: 'cancelled' },
  }).lean();
  if (!projects.length) return null;
  const visits = await AmcVisit.find({ projectId: { $in: projects.map((p) => p._id) } }).select('projectId sequence status').lean();
  let contractNet = 0;
  let earnedNet = 0;
  let paidNet = 0;
  for (const p of projects) {
    const mine = visits.filter((v) => String(v.projectId) === String(p._id));
    contractNet += p.amcPayout.poolNet;
    const e = entitledGross(p, mine);
    earnedNet += round2(e * (1 - (p.amcPayout.feeRate || 0)));
    paidNet += p.amcPaidNet || 0;
  }
  return {
    contractNet: round2(contractNet),
    earnedNet: round2(earnedNet),
    paidNet: round2(paidNet),
    waitingNet: round2(Math.max(0, earnedNet - paidNet)),
  };
};
