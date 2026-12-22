import { PlatformAuditLog } from '../../../core/audit/auditLog.model.js';
import { buildPaginationOptions, buildPaginatedResult } from '../../../utils/helpers.js';

/**
 * The activity record, filtered on the server so a filter, a search or a date range covers the
 * WHOLE record and not just the page on screen. Read-only, like everything on that screen.
 *
 * The categories mirror the ones the admin page colours entries by. The first matching rule wins
 * (a visiting-fee payment is "Money", not "Bookings"), so each rule also excludes the rules before it.
 */
const P = '^(construction\\.)?package_request\\.';
const MONEY_WORDS = 'release|refund|fund|payment|payout|commission|retention|paid|hold';

const RULES = [
  { key: 'visit', re: new RegExp(`${P}(journey_started|arrival_confirmed|report_submitted)`) },
  { key: 'quotation', re: new RegExp(`${P}contract_`) },
  { key: 'money', re: new RegExp(`${P}(paid|fee_refunded|payment_failed)`) },
  { key: 'booking', re: new RegExp(P) },
  { key: 'money', re: /wallet_adjusted/ },
  { key: 'dispute', re: /dispute/i },
  { key: 'contractor', re: /^(construction\.)?contractor\.|^construction\.document/ },
  { key: 'material', re: /material/i },
  { key: 'money', re: new RegExp(MONEY_WORDS, 'i') },
  { key: 'project', re: /^(construction\.)?(project|stage)\./ },
  { key: 'quotation', re: /^(construction\.)?quotation\./ },
];

export const ACTIVITY_RULES = RULES;
export const ACTIVITY_CATEGORIES = [...new Set([...RULES.map((r) => r.key), 'other'])];

/** An entry belongs to a category when one of its rules matches and no earlier rule of another category did. */
const categoryFilter = (key) => {
  if (key === 'other') return { $and: RULES.map((r) => ({ action: { $not: r.re } })) };
  const branches = RULES
    .map((rule, i) => ({ rule, i }))
    .filter(({ rule }) => rule.key === key)
    .map(({ rule, i }) => ({
      $and: [
        { action: rule.re },
        ...RULES.slice(0, i).filter((r) => r.key !== key).map((r) => ({ action: { $not: r.re } })),
      ],
    }));
  return { $or: branches };
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const baseFilter = ({ entityType, entityId, action, from, to, q }) => {
  const filter = { module: 'construction' };
  const and = [];
  if (entityType) filter.entityType = String(entityType);
  if (/^[a-f\d]{24}$/i.test(String(entityId || ''))) filter.entityId = String(entityId);
  if (action) filter.action = String(action);

  const start = from ? new Date(from) : null;
  const end = to ? new Date(to) : null;
  if (start && !Number.isNaN(start.getTime())) filter.createdAt = { ...(filter.createdAt || {}), $gte: start };
  if (end && !Number.isNaN(end.getTime())) filter.createdAt = { ...(filter.createdAt || {}), $lte: end };

  const term = String(q || '').trim().slice(0, 80);
  if (term) {
    // "contract accepted" should find contract_accepted, and #9A0322 should find that booking.
    const loose = new RegExp(escapeRegex(term).replace(/\\?\s+/g, '[ _.]'), 'i');
    const ref = term.replace(/^#/, '');
    and.push({
      $or: [
        { action: loose },
        { 'performedBy.name': loose },
        { 'performedBy.roleName': loose },
        { 'performedBy.role': loose },
        ...(/^[a-f\d]{4,24}$/i.test(ref)
          ? [{ $expr: { $regexMatch: { input: { $toString: { $ifNull: ['$entityId', ''] } }, regex: `${escapeRegex(ref)}$`, options: 'i' } } }]
          : []),
      ],
    });
  }
  return and.length ? { ...filter, $and: and } : filter;
};

const shape = (d) => ({
  id: String(d._id),
  module: d.module,
  entityType: d.entityType,
  entityId: d.entityId ? String(d.entityId) : null,
  action: d.action,
  before: d.before ?? null,
  after: d.after ?? null,
  performedBy: d.performedBy || null,
  meta: d.meta ?? null,
  createdAt: d.createdAt,
});

export const listActivity = async (query = {}) => {
  const { page, limit, skip } = buildPaginationOptions({ ...query, limit: Math.min(Number(query.limit) || 50, 100) });
  const base = baseFilter(query);
  const category = ACTIVITY_CATEGORIES.includes(query.category) ? query.category : '';
  const filter = category ? { $and: [base, categoryFilter(category)] } : base;

  // The counts beside the filter chips follow the search and dates, but not the chip itself,
  // so they say how many each chip WOULD show.
  const [docs, total, ...counts] = await Promise.all([
    PlatformAuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    PlatformAuditLog.countDocuments(filter),
    PlatformAuditLog.countDocuments(base),
    ...ACTIVITY_CATEGORIES.map((key) => PlatformAuditLog.countDocuments({ $and: [base, categoryFilter(key)] })),
  ]);

  const [all, ...perCategory] = counts;
  const categoryCounts = Object.fromEntries(ACTIVITY_CATEGORIES.map((key, i) => [key, perCategory[i]]));
  const paged = buildPaginatedResult({ docs: docs.map(shape), total, page, limit });
  return {
    entries: paged.data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    categoryCounts: { all, ...categoryCounts },
  };
};
