import { NotFoundError, ValidationError } from '../../../core/auth/errors.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { SecurityOrg } from '../models/securityOrg.model.js';
import { SecurityOrgMember } from '../models/securityOrgMember.model.js';
import { SecurityTag } from '../models/securityTag.model.js';
import { SecurityQrBatch } from '../models/securityQrBatch.model.js';
import { formatTagCode, generateTagCode, normalizePhone, phoneVariants } from '../utils/code.util.js';
import { nextSequence } from './settings.service.js';
import { tagUrl } from './asset.service.js';
import { createBatch } from './batch.service.js';
import { renderIdCardsPdf } from './sticker.service.js';

/**
 * Schools and offices. A platform admin creates the organisation, names its
 * staff (by phone), uploads its students or employees in bulk, and gives every
 * member an ID-card QR, either from a printed "Create QR's" batch or freshly
 * generated. The card QR belongs to the member, not to any user's account.
 */

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const page = (q) => {
  const limit = Math.min(Math.max(Number(q.limit) || 50, 1), 200);
  const p = Math.max(Number(q.page) || 1, 1);
  return { limit, skip: (p - 1) * limit, page: p };
};

export const MAX_IMPORT_ROWS = 2000;
export const MAX_CARDS_PER_PDF = 1000;
export const DEFAULT_KIND = { school: 'student', office: 'employee' };

const loadOrg = async (orgId) => {
  const org = await SecurityOrg.findById(orgId).lean();
  if (!org) throw new NotFoundError('Organisation not found');
  return org;
};

const serializeOrg = (org, counts = null) => ({
  id: String(org._id),
  orgNo: org.orgNo,
  type: org.type,
  name: org.name,
  address: org.address,
  phone: org.phone,
  logoUrl: org.logoUrl,
  status: org.status,
  staff: (org.staff || []).map((s) => ({ id: String(s._id), phone: s.phone, name: s.name, role: s.role, linked: Boolean(s.userId) })),
  createdAt: org.createdAt,
  ...(counts ? { counts } : {}),
});

const serializeMember = (m, tag = null) => ({
  id: String(m._id),
  kind: m.kind,
  name: m.name,
  idNo: m.idNo,
  group: m.group,
  subGroup: m.subGroup,
  phone: m.phone,
  photoUrl: m.photoUrl,
  address: m.address,
  bloodGroup: m.bloodGroup,
  medicalNotes: m.medicalNotes,
  guardians: m.guardians || [],
  pickupPersons: m.pickupPersons || [],
  status: m.status,
  tag: tag ? { id: String(tag._id), code: tag.code, displayCode: formatTagCode(tag.code), status: tag.status, url: tagUrl(tag.code), scanCount: tag.scanCount || 0 } : null,
  createdAt: m.createdAt,
});

/** Staff are matched to customer accounts by phone, now if they have one, or on their first visit. */
const withStaffAccounts = async (staff) => {
  const phones = staff.map((s) => s.phone);
  const users = phones.length
    ? await FoodUser.find({ phone: { $in: phones.flatMap(phoneVariants) } }).select('_id phone').lean()
    : [];
  const byPhone = new Map(users.map((u) => [normalizePhone(u.phone), u._id]));
  const seen = new Set();
  return staff
    .filter((s) => (seen.has(s.phone) ? false : seen.add(s.phone)))
    .map((s) => ({ phone: s.phone, name: s.name || '', role: s.role, userId: byPhone.get(s.phone) || null }));
};

const memberCounts = async (orgIds) => {
  const rows = await SecurityOrgMember.aggregate([
    { $match: { orgId: { $in: orgIds }, status: 'active' } },
    { $group: { _id: '$orgId', members: { $sum: 1 }, withQr: { $sum: { $cond: [{ $ifNull: ['$tagId', false] }, 1, 0] } } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), { members: r.members, withQr: r.withQr, withoutQr: r.members - r.withQr }]));
};

const emptyCounts = { members: 0, withQr: 0, withoutQr: 0 };

// ==================== Organisations ====================

export const listOrgs = async (q = {}) => {
  const { limit, skip, page: p } = page(q);
  const filter = {};
  if (q.type === 'school' || q.type === 'office') filter.type = q.type;
  if (q.status === 'active' || q.status === 'inactive') filter.status = q.status;
  const term = String(q.search || '').trim();
  if (term) filter.$or = [{ name: new RegExp(escapeRegex(term), 'i') }, { orgNo: new RegExp(`^${escapeRegex(term)}`, 'i') }];

  const [orgs, total] = await Promise.all([
    SecurityOrg.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    SecurityOrg.countDocuments(filter),
  ]);
  const counts = await memberCounts(orgs.map((o) => o._id));
  return { total, page: p, orgs: orgs.map((o) => serializeOrg(o, counts.get(String(o._id)) || emptyCounts)) };
};

export const getOrg = async (orgId) => {
  const org = await loadOrg(orgId);
  const counts = await memberCounts([org._id]);
  const groups = await SecurityOrgMember.distinct('group', { orgId: org._id, status: 'active' });
  return { ...serializeOrg(org, counts.get(String(org._id)) || emptyCounts), groups: groups.filter(Boolean).sort() };
};

export const createOrg = async (data, reqUser) => {
  const org = await SecurityOrg.create({
    orgNo: await nextSequence('security_org', 'ORG'),
    type: data.type,
    name: data.name,
    address: data.address || '',
    phone: data.phone || '',
    logoUrl: data.logoUrl || '',
    staff: await withStaffAccounts(data.staff || []),
  });
  recordAudit({ module: 'security', entityType: 'SecurityOrg', entityId: org._id, action: 'create', after: { type: org.type, name: org.name }, reqUser });
  return getOrg(org._id);
};

export const updateOrg = async (orgId, data, reqUser) => {
  const org = await loadOrg(orgId);
  const set = {};
  ['name', 'address', 'phone', 'logoUrl', 'status'].forEach((k) => {
    if (data[k] !== undefined) set[k] = data[k];
  });
  if (data.staff) set.staff = await withStaffAccounts(data.staff);
  await SecurityOrg.updateOne({ _id: org._id }, { $set: set });
  recordAudit({ module: 'security', entityType: 'SecurityOrg', entityId: org._id, action: 'update', after: { ...set, staff: set.staff?.length }, reqUser });
  return getOrg(org._id);
};

// ==================== Members ====================

export const listMembers = async (orgId, q = {}) => {
  const org = await loadOrg(orgId);
  const { limit, skip, page: p } = page(q);
  const filter = { orgId: org._id, status: q.status === 'inactive' ? 'inactive' : 'active' };
  if (q.group) filter.group = String(q.group);
  if (q.qr === 'with') filter.tagId = { $ne: null };
  if (q.qr === 'without') filter.tagId = null;
  const term = String(q.search || '').trim();
  if (term) {
    const phone = normalizePhone(term);
    filter.$or = [
      { name: new RegExp(escapeRegex(term), 'i') },
      { idNo: new RegExp(`^${escapeRegex(term)}`, 'i') },
      ...(phone ? [{ phone }, { 'guardians.phone': phone }] : []),
    ];
  }
  const [members, total] = await Promise.all([
    SecurityOrgMember.find(filter).sort({ group: 1, subGroup: 1, name: 1 }).skip(skip).limit(limit).lean(),
    SecurityOrgMember.countDocuments(filter),
  ]);
  const tags = await SecurityTag.find({ _id: { $in: members.map((m) => m.tagId).filter(Boolean) } }).select('code status scanCount').lean();
  const byId = new Map(tags.map((t) => [String(t._id), t]));
  return { total, page: p, members: members.map((m) => serializeMember(m, m.tagId ? byId.get(String(m.tagId)) : null)) };
};

const loadMember = async (orgId, memberId) => {
  const member = await SecurityOrgMember.findOne({ _id: memberId, orgId }).lean();
  if (!member) throw new NotFoundError('Member not found');
  return member;
};

export const createMember = async (orgId, data, reqUser) => {
  const org = await loadOrg(orgId);
  const member = await SecurityOrgMember.create({ ...data, kind: data.kind || DEFAULT_KIND[org.type], orgId: org._id });
  recordAudit({ module: 'security', entityType: 'SecurityOrgMember', entityId: member._id, action: 'create', after: { orgId: String(org._id), name: member.name }, reqUser });
  return serializeMember(member.toObject());
};

export const updateMember = async (orgId, memberId, data, reqUser) => {
  const member = await loadMember(orgId, memberId);
  const { status, ...rest } = data;
  await SecurityOrgMember.updateOne({ _id: member._id }, { $set: rest });
  if (status && status !== member.status) await setMemberStatus(member, status);
  recordAudit({ module: 'security', entityType: 'SecurityOrgMember', entityId: member._id, action: 'update', after: data, reqUser });
  const fresh = await SecurityOrgMember.findById(member._id).lean();
  const tag = fresh.tagId ? await SecurityTag.findById(fresh.tagId).select('code status scanCount').lean() : null;
  return serializeMember(fresh, tag);
};

/** A member who leaves keeps their record; their card QR goes quiet, and wakes again if they come back. */
const setMemberStatus = async (member, status) => {
  await SecurityOrgMember.updateOne({ _id: member._id }, { $set: { status } });
  if (!member.tagId) return;
  if (status === 'inactive') await SecurityTag.updateOne({ _id: member.tagId, status: 'active' }, { $set: { status: 'paused' } });
  else await SecurityTag.updateOne({ _id: member.tagId, status: 'paused' }, { $set: { status: 'active' } });
};

/**
 * Bulk upload from the school's sheet. Rows were mapped to member fields in
 * the browser and each is validated here on its own, so one bad row is
 * reported back instead of failing the upload. A row whose roll no. / employee
 * ID already exists in this organisation updates that member.
 */
export const importMembers = async (orgId, rows, parseRow, reqUser) => {
  const org = await loadOrg(orgId);
  if (!rows.length) throw new ValidationError('The file has no rows');
  if (rows.length > MAX_IMPORT_ROWS) throw new ValidationError(`Up to ${MAX_IMPORT_ROWS} rows at a time — split the file`);

  const errors = [];
  const valid = [];
  rows.forEach((raw, i) => {
    const result = parseRow({ ...raw, kind: raw?.kind || DEFAULT_KIND[org.type] });
    if (result.ok) valid.push({ row: i + 2, data: result.data }); // +2: header row, then 1-based
    else errors.push({ row: i + 2, name: String(raw?.name || '').slice(0, 60), message: result.error });
  });

  const idNos = valid.map((v) => v.data.idNo).filter(Boolean);
  const existing = idNos.length
    ? await SecurityOrgMember.find({ orgId: org._id, idNo: { $in: idNos } }).select('_id idNo kind').lean()
    : [];
  const byIdNo = new Map(existing.map((m) => [`${m.kind}|${m.idNo}`, m._id]));

  const ops = [];
  const seenInFile = new Set();
  let created = 0;
  let updated = 0;
  valid.forEach(({ row, data }) => {
    const key = data.idNo ? `${data.kind}|${data.idNo}` : '';
    if (key && seenInFile.has(key)) {
      errors.push({ row, name: data.name, message: `Roll no. / ID "${data.idNo}" appears twice in the file` });
      return;
    }
    if (key) seenInFile.add(key);
    const id = key ? byIdNo.get(key) : null;
    if (id) {
      ops.push({ updateOne: { filter: { _id: id }, update: { $set: { ...data, status: 'active' } } } });
      updated += 1;
    } else {
      ops.push({ insertOne: { document: { ...data, orgId: org._id } } });
      created += 1;
    }
  });
  if (ops.length) await SecurityOrgMember.bulkWrite(ops, { ordered: false });

  recordAudit({ module: 'security', entityType: 'SecurityOrg', entityId: org._id, action: 'import_members', after: { created, updated, failed: errors.length }, reqUser });
  return { created, updated, failed: errors.length, errors: errors.sort((a, b) => a.row - b.row).slice(0, 200) };
};

// ==================== ID-card QRs ====================

/** Moves one blank QR onto a member. False if someone else claimed it first. */
const attachTag = async (tagId, org, member) => {
  const tag = await SecurityTag.findOneAndUpdate(
    { _id: tagId, status: 'unassigned' },
    {
      $set: {
        status: member.status === 'active' ? 'active' : 'paused',
        orgId: org._id,
        orgMemberId: member._id,
        claimedAt: new Date(),
        review: { status: 'approved', at: new Date(), note: `ID card — ${org.name}` },
      },
    },
    { new: true },
  ).lean();
  if (!tag) return false;
  await SecurityOrgMember.updateOne({ _id: member._id }, { $set: { tagId: tag._id } });
  return true;
};

/**
 * Gives every active member without a QR one. From a printed batch when one is
 * chosen (its blank QRs are used in order, as far as they go); otherwise a new
 * batch of exactly the right size is generated for this organisation.
 */
export const issueQrs = async (orgId, { batchId, group, memberIds }, reqUser) => {
  const org = await loadOrg(orgId);
  const filter = { orgId: org._id, status: 'active', tagId: null };
  if (group) filter.group = group;
  if (memberIds?.length) filter._id = { $in: memberIds };
  const members = await SecurityOrgMember.find(filter).sort({ group: 1, subGroup: 1, name: 1 }).lean();
  if (!members.length) return { issued: 0, missing: 0, message: 'Everyone already has a QR' };

  let sourceBatchId = batchId;
  if (sourceBatchId) {
    if (!(await SecurityQrBatch.exists({ _id: sourceBatchId }))) throw new NotFoundError('Batch not found');
  } else {
    const batch = await createBatch({ count: members.length, note: `${org.name} — ID cards` }, reqUser);
    sourceBatchId = batch.id;
  }

  const blanks = await SecurityTag.find({ batchId: sourceBatchId, status: 'unassigned' }).sort({ _id: 1 }).select('_id').lean();
  let issued = 0;
  let next = 0;
  for (const member of members) {
    let done = false;
    while (!done && next < blanks.length) done = await attachTag(blanks[next++]._id, org, member);
    if (!done) break;
    issued += 1;
  }

  const missing = members.length - issued;
  recordAudit({ module: 'security', entityType: 'SecurityOrg', entityId: org._id, action: 'issue_qrs', after: { issued, missing, batchId: String(sourceBatchId) }, reqUser });
  return {
    issued,
    missing,
    message: missing ? `${issued} QRs issued. The batch ran out — ${missing} members still need one.` : `${issued} QRs issued`,
  };
};

/**
 * A lost or damaged card: the old QR stops working at once and the member gets
 * a new one, so a found card cannot be used to pose as the school.
 */
export const reissueQr = async (orgId, memberId, reqUser) => {
  const org = await loadOrg(orgId);
  const member = await loadMember(org._id, memberId);
  if (member.tagId) {
    await SecurityTag.updateOne({ _id: member.tagId }, { $set: { status: 'revoked', revokedReason: 'ID card replaced' } });
  }
  let tag = null;
  for (let attempt = 0; !tag && attempt < 5; attempt += 1) {
    try {
      tag = await SecurityTag.create({
        code: generateTagCode(),
        status: member.status === 'active' ? 'active' : 'paused',
        orgId: org._id,
        orgMemberId: member._id,
        claimedAt: new Date(),
        review: { status: 'approved', at: new Date(), note: `ID card — ${org.name}` },
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }
  }
  if (!tag) throw new Error('Could not generate a unique QR code');
  if (member.tagId) await SecurityTag.updateOne({ _id: member.tagId }, { $set: { replacedBy: tag._id } });
  await SecurityOrgMember.updateOne({ _id: member._id }, { $set: { tagId: tag._id } });
  recordAudit({ module: 'security', entityType: 'SecurityOrgMember', entityId: member._id, action: 'reissue_qr', after: { code: tag.code }, reqUser });
  return { code: tag.code, displayCode: formatTagCode(tag.code) };
};

/** Printable ID cards (PDF) for the members that have a QR. */
export const idCardsPdf = async (orgId, { group, memberIds }) => {
  const org = await loadOrg(orgId);
  const filter = { orgId: org._id, status: 'active', tagId: { $ne: null } };
  if (group) filter.group = group;
  if (memberIds?.length) filter._id = { $in: memberIds };
  const members = await SecurityOrgMember.find(filter).sort({ group: 1, subGroup: 1, name: 1 }).limit(MAX_CARDS_PER_PDF + 1).lean();
  if (!members.length) throw new ValidationError('No members with a QR to print. Issue QRs first.');
  if (members.length > MAX_CARDS_PER_PDF) throw new ValidationError(`Up to ${MAX_CARDS_PER_PDF} cards per PDF — print one class at a time`);

  const tags = await SecurityTag.find({ _id: { $in: members.map((m) => m.tagId) }, status: { $in: ['active', 'paused'] } }).select('code').lean();
  const codes = new Map(tags.map((t) => [String(t._id), t.code]));
  const cards = members.filter((m) => codes.has(String(m.tagId))).map((m) => ({ member: m, code: codes.get(String(m.tagId)) }));

  const safeName = org.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || org.orgNo;
  return {
    buffer: await renderIdCardsPdf({ org, cards }),
    contentType: 'application/pdf',
    filename: `id-cards-${safeName}${group ? `-${group.replace(/[^A-Za-z0-9]+/g, '-')}` : ''}.pdf`,
  };
};
