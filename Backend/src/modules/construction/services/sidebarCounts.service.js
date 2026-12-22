import { ContractorProfile } from '../models/contractorProfile.model.js';
import { MaterialRequest } from '../models/materialRequest.model.js';
import { PackageRequest } from '../models/packageRequest.model.js';
import { ProjectDispute } from '../models/projectDispute.model.js';
import { countOverdue } from './sla.service.js';

/**
 * The little numbers beside the admin sidebar entries: only what is WAITING ON THE OFFICE, so a
 * number means "something to do here" and goes away when it is done. A total of everything ever
 * booked would never reach zero and would soon be ignored.
 *
 * Kept light on purpose (a handful of counts, no per-row data): the sidebar asks every minute.
 */

const SEGMENT_KEY = { residential: 'residential', commercial: 'commercial', budget_service: 'budget' };

const flag = (condition) => ({ $sum: { $cond: [condition, 1, 0] } });

export const getSidebarCounts = async () => {
  const stage = { $ifNull: ['$visit.stage', 'assigned'] };
  const noContractor = { $eq: [{ $ifNull: ['$assignedContractorId', null] }, null] };
  const contractStatus = { $ifNull: ['$contract.status', 'none'] };
  const open = { $and: [{ $ne: ['$payment.status', 'refunded'] }, { $ne: ['$status', 'lost'] }] };

  const [bySegment, materials, disputes, contractors, overdue, activeContractors, suspendedContractors] = await Promise.all([
    PackageRequest.aggregate([
      { $match: { status: { $ne: 'awaiting_payment' } } },
      {
        $group: {
          _id: '$package.segment',
          // Paid bookings nobody has taken: the office has to place them.
          requests: flag({
            $and: [noContractor, open, { $in: ['$dispatch.state', ['awaiting_admin', 'unassigned', 'no_contractors']] }],
          }),
          // The contractor's report is in and no price has been sent yet.
          quotations: flag({ $and: [{ $eq: [stage, 'report_submitted'] }, { $eq: [contractStatus, 'none'] }] }),
        },
      },
    ]),
    MaterialRequest.countDocuments({ status: 'new' }),
    ProjectDispute.countDocuments({ status: { $in: ['open', 'under_review'] }, isDeleted: { $ne: true } }),
    ContractorProfile.countDocuments({ status: 'pending_approval', isDeleted: { $ne: true } }),
    countOverdue(),
    // Approved and not suspended: the contractors who can take bookings.
    ContractorProfile.countDocuments({ status: 'approved', isActive: { $ne: false }, isDeleted: { $ne: true } }),
    // Approved but switched off by the office.
    ContractorProfile.countDocuments({ status: 'approved', isActive: false, isDeleted: { $ne: true } }),
  ]);

  const counts = {
    'residential.requests': 0,
    'residential.quotations': 0,
    'commercial.requests': 0,
    'commercial.quotations': 0,
    'budget.requests': 0,
    'budget.quotations': 0,
    'materials.requests': materials,
    disputes,
    contractorApprovals: contractors,
    contractorsActive: activeContractors,
    contractorsSuspended: suspendedContractors,
    payoutsDue: overdue.payouts,
  };
  bySegment.forEach((row) => {
    const key = SEGMENT_KEY[row._id];
    if (!key) return;
    counts[`${key}.requests`] = row.requests;
    counts[`${key}.quotations`] = row.quotations;
  });
  return { counts };
};
