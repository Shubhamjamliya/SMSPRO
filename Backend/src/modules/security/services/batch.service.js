import { ValidationError, NotFoundError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { SecurityTag } from '../models/securityTag.model.js';
import { SecurityQrBatch } from '../models/securityQrBatch.model.js';
import { generateTagCode, formatTagCode } from '../utils/code.util.js';
import { buildZip } from '../utils/zip.util.js';
import { nextSequence } from './settings.service.js';
import { tagUrl } from './asset.service.js';
import { renderBatchPdf, renderBatchPng } from './sticker.service.js';

/**
 * Admin "Create QR's": blank, Shuzox-branded QRs to print and hand out, or to
 * share from a phone. Each one is linked by the first user who claims it.
 */

export const MAX_BATCH_SIZE = 500;

const emptyCounts = () => ({ unassigned: 0, reserved: 0, active: 0, paused: 0, revoked: 0 });

export const createBatch = async ({ count, note }, reqUser) => {
  const batch = await SecurityQrBatch.create({
    batchNo: await nextSequence('security_qr_batch', 'QRB'),
    count,
    note: note || '',
    createdBy: reqUser?.userId || null,
    createdByName: reqUser?.name || reqUser?.email || '',
  });

  // Codes are random; on the rare clash the duplicates are skipped and topped up.
  let made = 0;
  for (let attempt = 0; made < count && attempt < 5; attempt += 1) {
    const docs = Array.from({ length: count - made }, () => ({
      code: generateTagCode(),
      batchId: batch._id,
      status: 'unassigned',
      review: { status: 'approved', note: 'Printed by admin' },
    }));
    try {
      await SecurityTag.insertMany(docs, { ordered: false });
    } catch (error) {
      if (error?.code !== 11000 && !error?.writeErrors) throw error;
    }
    made = await SecurityTag.countDocuments({ batchId: batch._id });
  }
  if (made < count) throw new Error('Could not generate enough unique QR codes');

  recordAudit({ module: 'security', entityType: 'SecurityQrBatch', entityId: batch._id, action: 'create', after: { count }, reqUser });
  return { id: String(batch._id), batchNo: batch.batchNo, count };
};

export const listBatches = async (q = {}) => {
  const limit = Math.min(Math.max(Number(q.limit) || 20, 1), 100);
  const p = Math.max(Number(q.page) || 1, 1);
  const [batches, total] = await Promise.all([
    SecurityQrBatch.find().sort({ createdAt: -1 }).skip((p - 1) * limit).limit(limit).lean(),
    SecurityQrBatch.countDocuments(),
  ]);
  const counts = await SecurityTag.aggregate([
    { $match: { batchId: { $in: batches.map((b) => b._id) } } },
    { $group: { _id: { batch: '$batchId', status: '$status' }, n: { $sum: 1 } } },
  ]);
  const byBatch = new Map();
  counts.forEach(({ _id, n }) => {
    const key = String(_id.batch);
    if (!byBatch.has(key)) byBatch.set(key, emptyCounts());
    byBatch.get(key)[_id.status] = n;
  });
  return {
    total,
    page: p,
    batches: batches.map((b) => ({
      id: String(b._id),
      batchNo: b.batchNo,
      count: b.count,
      note: b.note,
      createdByName: b.createdByName,
      downloads: b.downloads,
      createdAt: b.createdAt,
      counts: byBatch.get(String(b._id)) || emptyCounts(),
    })),
  };
};

const loadBatch = async (id) => {
  const batch = await SecurityQrBatch.findById(id).lean();
  if (!batch) throw new NotFoundError('Batch not found');
  return batch;
};

const batchTags = (batchId) => SecurityTag.find({ batchId }).sort({ _id: 1 }).lean();

export const getBatch = async (id) => {
  const batch = await loadBatch(id);
  const tags = await SecurityTag.find({ batchId: batch._id })
    .sort({ _id: 1 })
    .populate('assetId', 'type label assetNo vehicle.plateNo')
    .populate('ownerId', 'name phone')
    .lean();
  return {
    id: String(batch._id),
    batchNo: batch.batchNo,
    count: batch.count,
    note: batch.note,
    createdAt: batch.createdAt,
    tags: tags.map((t, i) => ({
      id: String(t._id),
      serial: i + 1,
      code: t.code,
      displayCode: formatTagCode(t.code),
      url: tagUrl(t.code),
      status: t.status,
      claimedAt: t.claimedAt,
      scanCount: t.scanCount || 0,
      lastScannedAt: t.lastScannedAt,
      asset: t.assetId ? { type: t.assetId.type, label: t.assetId.label, assetNo: t.assetId.assetNo, plateNo: t.assetId.vehicle?.plateNo } : null,
      owner: t.ownerId ? { name: t.ownerId.name || '', phone: t.ownerId.phone || '' } : null,
    })),
  };
};

/** `format`: 'pdf' (print sheet) or 'zip' (one PNG per QR). */
export const downloadBatch = async (id, format) => {
  const batch = await loadBatch(id);
  const tags = await batchTags(batch._id);
  if (!tags.length) throw new ValidationError('This batch has no QRs');
  SecurityQrBatch.updateOne({ _id: batch._id }, { $inc: { downloads: 1 } }).catch(() => {});

  if (format === 'zip') {
    const files = [];
    // One at a time: sharp is CPU-bound and a 500-QR batch must not starve the server.
    for (let i = 0; i < tags.length; i += 1) {
      files.push({ name: `${batch.batchNo}-${String(i + 1).padStart(3, '0')}-${tags[i].code}.png`, data: await renderBatchPng(tags[i].code) });
    }
    return { buffer: buildZip(files), contentType: 'application/zip', filename: `shuzox-${batch.batchNo}.zip` };
  }
  return {
    buffer: await renderBatchPdf({ batchNo: batch.batchNo, tags }),
    contentType: 'application/pdf',
    filename: `shuzox-${batch.batchNo}.pdf`,
  };
};

/** One QR as a PNG, to send from the admin's phone. */
export const downloadBatchTag = async (batchId, tagId) => {
  const tag = await SecurityTag.findOne({ _id: tagId, batchId }).select('code').lean();
  if (!tag) throw new NotFoundError('QR not found');
  return { buffer: await renderBatchPng(tag.code), contentType: 'image/png', filename: `shuzox-${tag.code}.png` };
};
