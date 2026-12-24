import { ValidationError, NotFoundError } from '../../../core/auth/errors.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { createOrUpdateOtp, verifyOtp } from '../../../core/otp/otp.service.js';
import { SecurityTag } from '../models/securityTag.model.js';
import { SecurityAsset } from '../models/securityAsset.model.js';
import { SecurityRegistration } from '../models/securityRegistration.model.js';
import { normalizeTagCode, isWellFormedTagCode, formatTagCode, normalizePhone, phoneVariants } from '../utils/code.util.js';
import { nextSequence } from './settings.service.js';
import { createSelfAsset } from './asset.service.js';
import { notifyUser } from './notify.service.js';
import { assertEmailFree, hashPassword, saveCredential } from './radar.service.js';

/**
 * Personal-QR requests. Every personal QR is approved by an admin first.
 * See SecurityRegistration for the two ways a request comes in.
 */

const findUserByPhone = (ten) => FoodUser.findOne({ phone: { $in: phoneVariants(ten) } }).select('_id name phone').lean();

const hasPersonalQr = async (userId) => {
  if (!userId) return false;
  const self = await SecurityAsset.findOne({ ownerId: userId, type: 'self', status: 'active' }).select('_id').lean();
  if (!self) return false;
  return Boolean(await SecurityTag.exists({ assetId: self._id, status: { $in: ['active', 'paused'] } }));
};

/** A number can have one personal QR, and one request waiting at a time. */
const assertCanRequest = async (phone, userId) => {
  const user = userId ? { _id: userId } : await findUserByPhone(phone);
  if (await hasPersonalQr(user?._id)) throw new ValidationError('This number already has a personal QR.');
  const waiting = await SecurityRegistration.exists({
    status: 'pending',
    $or: [{ phone }, ...(user?._id ? [{ userId: user._id }] : [])],
  });
  if (waiting) throw new ValidationError('A personal QR request for this number is already waiting for approval.');
  return user;
};

const serialize = (r) => ({
  id: String(r._id),
  regNo: r.regNo,
  source: r.source,
  name: r.name,
  phone: r.phone,
  address: r.address,
  location: r.location?.lat != null && r.location?.lng != null ? { lat: r.location.lat, lng: r.location.lng } : null,
  trustedPhone: r.trustedPhone || '',
  email: r.email || '',
  status: r.status,
  reviewNote: r.reviewNote,
  createdAt: r.createdAt,
  reviewedAt: r.reviewedAt,
});

/** Holds a blank printed QR for this request. Throws when it is no longer blank. */
const reserveTag = async (rawCode) => {
  const code = normalizeTagCode(rawCode);
  if (!isWellFormedTagCode(code)) throw new ValidationError('This is not a valid QR.');
  const tag = await SecurityTag.findOneAndUpdate(
    { code, status: 'unassigned' },
    { $set: { status: 'reserved' } },
    { new: true },
  ).lean();
  if (!tag) throw new ValidationError('This QR is already in use. Each QR can be linked only once.');
  return tag;
};

const releaseTag = (tagId) =>
  SecurityTag.updateOne({ _id: tagId, status: 'reserved' }, { $set: { status: 'unassigned', registrationId: null } });

const createRequest = async ({ source, tag, userId, name, phone, address, trustedPhone = '', location = null, email = '', passwordHash = '', req }) => {
  try {
    const reg = await SecurityRegistration.create({
      regNo: await nextSequence('security_registration', 'REG'),
      source,
      tagId: tag?._id || null,
      userId: userId || null,
      name,
      phone,
      address,
      trustedPhone,
      location: location || { lat: null, lng: null },
      email,
      passwordHash,
      ip: req?.ip || '',
      userAgent: String(req?.get?.('user-agent') || '').slice(0, 400),
    });
    if (tag) await SecurityTag.updateOne({ _id: tag._id }, { $set: { registrationId: reg._id } });
    return reg.toObject();
  } catch (error) {
    if (tag) await releaseTag(tag._id);
    throw error;
  }
};

// ---------- From the public scan page (no login) ----------

/** Step 1: text an OTP to the number they typed. With Firebase OTP the browser sends it instead. */
export const sendScanOtp = async (rawCode, rawPhone) => {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new ValidationError('Enter a valid 10-digit mobile number');
  const code = normalizeTagCode(rawCode);
  const tag = isWellFormedTagCode(code) ? await SecurityTag.findOne({ code }).select('status').lean() : null;
  if (!tag || tag.status !== 'unassigned') throw new ValidationError('This QR is already in use. Each QR can be linked only once.');
  await assertCanRequest(phone, null);
  await createOrUpdateOtp(phone);
  return { sent: true };
};

/** Step 2: verify the OTP, hold the QR and queue the request for an admin. */
export const registerFromScan = async (rawCode, { name, phone: rawPhone, address, trustedPhone, email, password, lat, lng, otp, firebaseToken }, req) => {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new ValidationError('Enter a valid 10-digit mobile number');
  const check = await verifyOtp(phone, String(otp || ''), { firebaseToken });
  if (!check?.valid) throw new ValidationError(check?.reason === 'OTP expired' ? 'The OTP has expired. Please request a new one.' : 'The OTP is not correct.');

  const user = await assertCanRequest(phone, null);
  await assertEmailFree(email, user?._id);
  const passwordHash = await hashPassword(password);
  const tag = await reserveTag(rawCode);
  const location = lat != null && lng != null ? { lat, lng } : null;
  const reg = await createRequest({ source: 'scan', tag, userId: user?._id, name, phone, address, trustedPhone, location, email, passwordHash, req });
  recordAudit({ module: 'security', entityType: 'SecurityRegistration', entityId: reg._id, action: 'create', after: { source: 'scan', code: tag.code, phone } });
  return { submitted: true, regNo: reg.regNo };
};

// ---------- From the app (signed in) ----------

/** "Register yourself": the phone is the account's own, so no OTP. A scanned printed QR is optional. */
export const requestFromApp = async (userId, { name, address, trustedPhone = '', email = '', password = '', code }, req) => {
  const user = await FoodUser.findById(userId).select('phone name').lean();
  const phone = normalizePhone(user?.phone);
  if (!phone) throw new ValidationError('Add a mobile number to your profile first.');
  if (trustedPhone && trustedPhone === phone) throw new ValidationError('The trusted person needs a different number from yours');
  await assertCanRequest(phone, userId);
  if (email) await assertEmailFree(email, userId);
  const passwordHash = password ? await hashPassword(password) : '';
  const tag = code ? await reserveTag(code) : null;
  const reg = await createRequest({ source: tag ? 'scan' : 'app', tag, userId, name, phone, address, trustedPhone, email, passwordHash, req });
  recordAudit({ module: 'security', entityType: 'SecurityRegistration', entityId: reg._id, action: 'create', after: { source: reg.source, code: tag?.code }, reqUser: { userId } });
  return serialize(reg);
};

/**
 * Runs when the user opens QR Security. A request made on the scan page before
 * they had an account is matched to them by phone; if it was already approved,
 * their personal QR is created now.
 */
export const syncForUser = async (userId) => {
  const user = await FoodUser.findById(userId).select('phone').lean();
  const phone = normalizePhone(user?.phone);
  if (!phone) return;
  await SecurityRegistration.updateMany({ phone, userId: null }, { $set: { userId } });
  const waiting = await SecurityRegistration.findOne({ userId, status: 'approved', assetId: null }).sort({ reviewedAt: -1 }).select('+passwordHash');
  if (waiting) await activate(waiting, userId);
};

export const myLatestRequest = async (userId) => {
  const reg = await SecurityRegistration.findOne({ userId }).sort({ createdAt: -1 }).lean();
  return reg ? serialize(reg) : null;
};

const activate = async (reg, userId) => {
  const asset = await createSelfAsset(
    userId,
    { name: reg.name, phone: reg.phone, address: reg.address, trustedPhone: reg.trustedPhone, location: reg.location },
    { tagId: reg.tagId },
  );
  if (reg.email && reg.passwordHash) {
    // An email taken since the request only skips the recovery login; the QR still goes live.
    await saveCredential(userId, { email: reg.email, passwordHash: reg.passwordHash }).catch(() => {});
    reg.passwordHash = '';
  }
  reg.userId = userId;
  reg.assetId = asset._id;
  await reg.save();
  return asset;
};

// ---------- Admin ----------

const page = (q) => {
  const limit = Math.min(Math.max(Number(q.limit) || 25, 1), 100);
  const p = Math.max(Number(q.page) || 1, 1);
  return { limit, skip: (p - 1) * limit, page: p };
};
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const adminList = async (q = {}) => {
  const { limit, skip, page: p } = page(q);
  const filter = {};
  if (['pending', 'approved', 'rejected'].includes(q.status)) filter.status = q.status;
  const term = String(q.search || '').trim();
  if (term) {
    const rx = new RegExp(escapeRegex(term), 'i');
    filter.$or = [{ name: rx }, { phone: rx }, { regNo: rx }, { address: rx }];
  }
  const [rows, total, pending] = await Promise.all([
    SecurityRegistration.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('tagId', 'code status')
      .populate('userId', 'name phone email createdAt')
      .lean(),
    SecurityRegistration.countDocuments(filter),
    SecurityRegistration.countDocuments({ status: 'pending' }),
  ]);
  return {
    total,
    pending,
    page: p,
    registrations: rows.map((r) => ({
      ...serialize(r),
      qr: r.tagId ? { code: r.tagId.code, displayCode: formatTagCode(r.tagId.code), status: r.tagId.status } : null,
      account: r.userId
        ? { id: String(r.userId._id), name: r.userId.name || '', phone: r.userId.phone || '', email: r.userId.email || '', since: r.userId.createdAt }
        : null,
      ip: r.ip,
      userAgent: r.userAgent,
      linked: Boolean(r.assetId),
    })),
  };
};

export const adminReview = async (id, { decision, note }, reqUser) => {
  const reg = await SecurityRegistration.findById(id).select('+passwordHash');
  if (!reg) throw new NotFoundError('Request not found');
  if (reg.status !== 'pending') throw new ValidationError(`This request is already ${reg.status}`);

  reg.reviewedAt = new Date();
  reg.reviewedBy = reqUser?.userId || null;
  reg.reviewNote = decision === 'reject' ? note || '' : '';

  if (decision === 'reject') {
    reg.status = 'rejected';
    await reg.save();
    // The printed QR goes back to blank so it can be used again.
    if (reg.tagId) await releaseTag(reg.tagId);
  } else {
    reg.status = 'approved';
    await reg.save();
    const user = reg.userId ? { _id: reg.userId } : await findUserByPhone(reg.phone);
    // No account yet: the QR is linked when they sign up with this number (syncForUser).
    if (user) await activate(reg, user._id);
  }

  recordAudit({ module: 'security', entityType: 'SecurityRegistration', entityId: reg._id, action: `admin_${reg.status}`, after: { note }, reqUser });

  if (reg.userId) {
    notifyUser({
      userId: reg.userId,
      source: 'SECURITY_REGISTRATION',
      title: reg.status === 'approved' ? 'Your personal QR is approved' : 'Your personal QR request was not approved',
      message: reg.status === 'approved' ? 'It is live now. Open QR Security to see it.' : note || 'Open QR Security to see why.',
      link: '/security',
      event: 'security:tag-review',
      payload: { registrationId: String(reg._id), review: reg.status },
    }).catch(() => {});
  }
  return serialize(reg.toObject());
};
