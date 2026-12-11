import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';
import { AmcAddon } from '../models/amcAddon.model.js';
import { AmcSubcategory } from '../models/amcSubcategory.model.js';

const alive = { isDeleted: { $ne: true } };
const MAX_LINES = 50;
const MAX_QTY = 20;

const validId = (value, label) => {
  if (!mongoose.Types.ObjectId.isValid(value)) throw new ValidationError(`${label} is not valid`);
  return value;
};

const money = (value, label) => {
  const n = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(n) || n < 0 || n > 1000000) {
    throw new ValidationError(`${label} must be a number from 0 to 10,00,000`);
  }
  return Math.round(n * 100) / 100;
};

const view = (a) => ({
  id: String(a._id),
  subcategoryId: String(a.subcategoryId),
  name: a.name,
  price: a.price,
  contractorPrice: a.contractorPrice,
  status: a.status,
});

// ---------- Office ----------

export const listAddons = async () => (await AmcAddon.find(alive).sort({ name: 1 }).lean()).map(view);

const cleanAddon = (body, { partial = false } = {}) => {
  const out = {};
  if (!partial || body.name !== undefined) {
    out.name = String(body.name || '').trim();
    if (!out.name) throw new ValidationError('Give the add-on a name');
    if (out.name.length > 120) throw new ValidationError('The name is too long');
  }
  if (!partial || body.price !== undefined) out.price = money(body.price, 'Customer price');
  if (!partial || body.contractorPrice !== undefined) out.contractorPrice = money(body.contractorPrice, 'Contractor price');
  if (body.status !== undefined) {
    if (!['active', 'inactive'].includes(body.status)) throw new ValidationError('Status is not valid');
    out.status = body.status;
  }
  return out;
};

const assertMargin = ({ price, contractorPrice }) => {
  if (contractorPrice > price) throw new ValidationError('The contractor price cannot be more than the customer price');
};

export const createAddon = async (body = {}) => {
  const subcategoryId = validId(body.subcategoryId, 'Service');
  if (!(await AmcSubcategory.exists({ _id: subcategoryId, ...alive }))) throw new ValidationError('Choose a service');
  const data = cleanAddon(body);
  assertMargin(data);
  return view(await AmcAddon.create({ ...data, subcategoryId }));
};

export const updateAddon = async (id, body = {}) => {
  const addon = await AmcAddon.findOne({ _id: validId(id, 'Add-on'), ...alive });
  if (!addon) throw new ValidationError('Add-on not found');
  addon.set(cleanAddon(body, { partial: true }));
  assertMargin(addon);
  await addon.save();
  return view(addon);
};

/** Soft delete: bookings keep their own copy of what was picked. */
export const removeAddon = async (id) => {
  const result = await AmcAddon.updateOne({ _id: validId(id, 'Add-on'), ...alive }, { $set: { isDeleted: true } });
  if (!result.matchedCount) throw new ValidationError('Add-on not found');
};

// ---------- Picking ----------

/** Active add-ons, the given service's first and the rest grouped by service. */
export const addonsFor = async (subcategoryId, { forContractor = false } = {}) => {
  const rows = await AmcAddon.find({ ...alive, status: 'active' }).sort({ name: 1 }).lean();
  const services = await AmcSubcategory.find({ _id: { $in: rows.map((r) => r.subcategoryId) }, ...alive })
    .select('name').lean();
  const names = new Map(services.map((s) => [String(s._id), s.name]));
  const item = (a) => (forContractor
    ? { id: String(a._id), name: a.name, contractorPrice: a.contractorPrice }
    : { id: String(a._id), name: a.name, price: a.price, contractorPrice: a.contractorPrice });

  const mine = [];
  const others = new Map();
  for (const a of rows) {
    const service = names.get(String(a.subcategoryId));
    if (!service) continue;
    if (String(a.subcategoryId) === String(subcategoryId)) mine.push(item(a));
    else {
      if (!others.has(service)) others.set(service, []);
      others.get(service).push(item(a));
    }
  }
  return {
    mine,
    others: [...others].sort(([a], [b]) => a.localeCompare(b)).map(([service, items]) => ({ service, items })),
  };
};

/**
 * Turn "these ids, this many" from the app into lines with names and prices read from the
 * catalogue, so no price is ever taken from the browser.
 */
export const pickAddons = async (input) => {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input) || input.length > MAX_LINES) throw new ValidationError('The add-on list is not valid');
  const wanted = new Map();
  for (const line of input) {
    const id = String(validId(line?.addonId, 'Add-on'));
    const qty = Number(line?.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) throw new ValidationError(`Quantity must be 1 to ${MAX_QTY}`);
    wanted.set(id, qty);
  }
  if (!wanted.size) return [];
  const rows = await AmcAddon.find({ _id: { $in: [...wanted.keys()] }, ...alive, status: 'active' }).lean();
  if (rows.length !== wanted.size) throw new ValidationError('An add-on is no longer available. Reload and pick again.');
  const services = await AmcSubcategory.find({ _id: { $in: rows.map((r) => r.subcategoryId) } }).select('name').lean();
  const names = new Map(services.map((s) => [String(s._id), s.name]));
  return rows.map((a) => ({
    addonId: a._id,
    serviceName: names.get(String(a.subcategoryId)) || '',
    name: a.name,
    qty: wanted.get(String(a._id)),
    price: a.price,
    contractorPrice: a.contractorPrice,
  }));
};
