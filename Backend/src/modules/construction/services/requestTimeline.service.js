import { NotFoundError } from '../../../core/auth/errors.js';
import { PlatformAuditLog } from '../../../core/audit/auditLog.model.js';
import { ContractorProfile } from '../models/contractorProfile.model.js';
import { ConstructionProject } from '../models/constructionProject.model.js';
import { PackageRequest } from '../models/packageRequest.model.js';

/**
 * What happened to one booking, in order, and who did it. For the office only: it names the other
 * contractors who were asked and the admin behind each quotation, neither of which the customer
 * or a contractor is shown. Built from the audit trail plus the request's own dates, so nothing
 * new is recorded for it.
 */

const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const DECLINE_REASON = {
  too_far: 'too far',
  no_capacity: 'no capacity',
  not_my_type: 'not their kind of work',
  other: 'other reason',
};

export const getRequestTimeline = async (requestId) => {
  const request = await PackageRequest.findById(requestId).lean();
  if (!request) throw new NotFoundError('Request not found');

  const entries = await PlatformAuditLog
    .find({ module: 'construction', entityType: 'package_request', entityId: request._id })
    .sort({ createdAt: 1 })
    .lean();

  // Every contractor named anywhere on this booking, looked up once.
  const contractorIds = new Set((request.offers || []).map((o) => String(o.contractorId)));
  if (request.assignedContractorId) contractorIds.add(String(request.assignedContractorId));
  entries.forEach((e) => {
    if (e.performedBy?.role === 'CONTRACTOR' && e.performedBy.userId) contractorIds.add(String(e.performedBy.userId));
    if (e.after?.contractorId) contractorIds.add(String(e.after.contractorId));
  });
  const profiles = await ContractorProfile
    .find({ _id: { $in: [...contractorIds] } })
    .select('businessName ownerName')
    .lean();
  const contractorName = new Map(profiles.map((p) => [String(p._id), p.businessName || p.ownerName || 'A contractor']));
  const nameOf = (id) => contractorName.get(String(id)) || 'A contractor';

  const actorOf = (entry) => {
    const by = entry.performedBy;
    if (by?.role === 'CONTRACTOR') return { name: nameOf(by.userId), role: 'Contractor' };
    if (by?.role === 'USER') return { name: request.contact?.name || 'The customer', role: 'Customer' };
    if (by?.name || by?.roleName) return { name: by.name || 'Admin', role: by.roleName || 'Admin' };
    return { name: 'System', role: '' };
  };

  const events = [];
  const add = (at, title, detail = '', actor = null, tone = 'neutral') => {
    if (at) events.push({ at, title, detail, actor, tone });
  };

  entries.forEach((e) => {
    const a = e.after || {};
    const at = e.createdAt;
    const actor = actorOf(e);
    switch (e.action.replace('package_request.', '')) {
      case 'created':
        add(at, 'Booked by the customer', `${a.package || request.package?.name || ''} · estimate ${money(a.estimatedCost ?? request.estimatedCost)}`, { name: request.contact?.name || 'The customer', role: 'Customer' });
        break;
      case 'paid': add(at, 'Visiting fee paid', a.amount ? money(a.amount) : '', null, 'good'); break;
      case 'payment_failed': add(at, 'Visiting fee payment failed', '', null, 'bad'); break;
      case 'dispatched': add(at, `Offered to ${a.sent ?? ''} contractor${a.sent === 1 ? '' : 's'}`.replace('  ', ' ')); break;
      case 'next_wave': add(at, 'Offered to the next group of contractors'); break;
      case 'resent_to_all': add(at, 'Sent again to every contractor nearby', '', actor); break;
      case 'redispatched': add(at, 'Sent to the next batch of contractors', '', actor); break;
      case 'awaiting_admin': add(at, 'Sent to the office to place', 'Nobody has taken it', null, 'warn'); break;
      case 'offered_by_office': add(at, `Office offered it to ${nameOf(a.contractorId)}`, '', actor); break;
      case 'accepted':
        add(at, `Accepted by ${nameOf(a.contractorId || e.performedBy?.userId)}`, a.acceptanceFee ? `Acceptance fee ${money(a.acceptanceFee)}` : '', actor, 'good');
        break;
      case 'journey_started': add(at, 'Contractor started the journey', '', actor); break;
      case 'arrival_confirmed': add(at, 'Arrival confirmed with the customer\'s OTP', '', actor, 'good'); break;
      case 'report_submitted': add(at, 'Site visit report sent', a.photos ? `${a.photos} photo${a.photos === 1 ? '' : 's'}` : '', actor, 'good'); break;
      case 'contract_sent':
        add(at, `Quotation ${a.number || ''} ${a.revision > 1 ? `revised (version ${a.revision})` : 'sent'}`.replace('  ', ' '), `${money(a.price)}${a.mode === 'itemised' ? ` · ${a.lines} line${a.lines === 1 ? '' : 's'}` : ' · lump sum'}`, actor);
        break;
      case 'contract_confirmed_by_contractor': add(at, `Contractor confirmed quotation ${a.number || ''}`.trim(), a.sentToCustomer ? 'Sent on to the customer' : '', actor, 'good'); break;
      case 'contract_declined_by_contractor': add(at, `Contractor sent quotation ${a.number || ''} back`.trim(), a.note || '', actor, 'warn'); break;
      case 'contract_accepted': add(at, `Customer accepted quotation ${a.number || ''}`.trim(), a.note || '', actor, 'good'); break;
      case 'contract_declined': add(at, `Customer declined quotation ${a.number || ''}`.trim(), a.note || '', actor, 'bad'); break;
      case 'status_changed': add(at, `Marked as ${String(a.status || '').replace(/_/g, ' ')}`, '', actor); break;
      case 'fee_refunded': add(at, 'Visiting fee refunded', a.amount ? money(a.amount) : '', actor, 'warn'); break;
      default:
        add(at, e.action.replace('package_request.', '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), '', actor);
    }
  });

  // Offers that were turned down or lapsed are not audited, so they come from the offers themselves.
  (request.offers || []).forEach((o) => {
    if (o.status === 'declined' && o.respondedAt) {
      const why = [DECLINE_REASON[o.declineReason], o.declineNote].filter(Boolean).join(': ');
      add(o.respondedAt, `${nameOf(o.contractorId)} declined`, why, { name: nameOf(o.contractorId), role: 'Contractor' }, 'warn');
    } else if (o.status === 'expired') {
      add(o.expiresAt || o.respondedAt, `${nameOf(o.contractorId)} did not answer in time`, '', null, 'warn');
    }
  });

  const project = await ConstructionProject
    .findOne({ packageRequestId: request._id })
    .select('projectNumber createdAt')
    .lean();
  if (project) add(project.createdAt, `Project ${project.projectNumber || ''} created`.trim(), '', null, 'good');

  events.sort((x, y) => new Date(x.at) - new Date(y.at));
  return {
    events,
    // The contractor now on the booking, however they came to have it.
    contractor: request.assignedContractorId ? nameOf(request.assignedContractorId) : '',
    assignedBy: request.assignedBy || '',
  };
};
