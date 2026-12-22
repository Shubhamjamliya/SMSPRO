import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { ConstructionBrand } from '../models/constructionBrand.model.js';
import { ConstructionMaterial } from '../models/constructionMaterial.model.js';
import { tidy } from '../validators/material.validator.js';

const alive = { isDeleted: { $ne: true } };
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** What "the same brand" means: "UltraTech", "ultratech" and "Ultra  Tech" are one thing only if spaces match, so we collapse spaces and ignore case. */
export const brandKey = (name) => tidy(name).toLowerCase();

const audit = (action, extra) => recordAudit({
  module: 'construction',
  entityType: 'brand',
  ...extra,
  action,
});

const findByName = (name, excludeId) => ConstructionBrand.findOne({
  nameKey: brandKey(name),
  ...alive,
  ...(excludeId ? { _id: { $ne: excludeId } } : {}),
});

/** The brand with this name, created if there is none yet. */
const findOrCreate = async (name, performer = null) => {
  const existing = await findByName(name);
  if (existing) return existing;
  const created = await ConstructionBrand.create({
    name: tidy(name),
    nameKey: brandKey(name),
    createdBy: performer,
    updatedBy: performer,
  });
  await audit('brand.created', { entityId: created._id, after: { name: created.name, source: 'material' }, performedBy: performer });
  return created;
};

/**
 * Materials that were saved before brands were records carry their brand as plain text only. Give
 * each distinct name a brand record and link the materials to it. Safe to run any number of times:
 * it only touches materials that have a brand name and no brand record.
 */
let backfill = null;
export const backfillBrandsFromMaterials = () => {
  if (!backfill) {
    backfill = (async () => {
      const names = await ConstructionMaterial.distinct('brand', { ...alive, brandId: null, brand: { $nin: ['', null] } });
      for (const raw of names) {
        if (!tidy(raw)) continue;
        const brand = await findOrCreate(raw);
        await ConstructionMaterial.updateMany(
          { ...alive, brandId: null, brand: raw },
          { $set: { brandId: brand._id, brand: brand.name } },
        );
      }
    })().catch((error) => {
      backfill = null; // try again next time
      throw error;
    });
  }
  return backfill;
};

export const listBrands = async ({ search, status } = {}) => {
  await backfillBrandsFromMaterials();

  const filter = { ...alive };
  if (status === 'active' || status === 'inactive') filter.status = status;
  if (typeof search === 'string' && search.trim()) filter.name = new RegExp(escapeRegex(search.trim()), 'i');

  const [brands, counts] = await Promise.all([
    ConstructionBrand.find(filter).sort({ displayOrder: 1, name: 1 }).lean(),
    ConstructionMaterial.aggregate([
      { $match: { ...alive, brandId: { $ne: null } } },
      { $group: { _id: '$brandId', count: { $sum: 1 } } },
    ]),
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.count]));
  return brands.map((b) => ({ ...b, materialCount: byId.get(String(b._id)) || 0 }));
};

export const createBrand = async (data, reqUser = null) => {
  if (await findByName(data.name)) throw new ValidationError(`"${data.name}" already exists`);
  const performer = extractPerformer(reqUser);
  const brand = await ConstructionBrand.create({
    ...data,
    nameKey: brandKey(data.name),
    createdBy: performer,
    updatedBy: performer,
  });
  await audit('brand.created', { entityId: brand._id, after: { name: brand.name, status: brand.status }, performedBy: performer });
  return { ...brand.toObject(), materialCount: 0 };
};

export const updateBrand = async (id, data, reqUser = null) => {
  const brand = await ConstructionBrand.findOne({ _id: id, ...alive });
  if (!brand) throw new ValidationError('Brand not found');

  const renamed = data.name !== undefined && brandKey(data.name) !== brand.nameKey;
  if (renamed && await findByName(data.name, id)) throw new ValidationError(`"${data.name}" already exists`);

  const before = { name: brand.name, status: brand.status, logo: Boolean(brand.logo) };
  const performer = extractPerformer(reqUser);
  Object.assign(brand, data, { updatedBy: performer });
  if (data.name !== undefined) brand.nameKey = brandKey(data.name);
  await brand.save();

  // The name is also kept as text on each material, so a rename must reach them.
  if (data.name !== undefined && brand.name !== before.name) {
    await ConstructionMaterial.updateMany({ brandId: brand._id }, { $set: { brand: brand.name } });
  }

  await audit('brand.updated', {
    entityId: brand._id,
    before,
    after: { name: brand.name, status: brand.status, logo: Boolean(brand.logo) },
    performedBy: performer,
  });
  const materialCount = await ConstructionMaterial.countDocuments({ ...alive, brandId: brand._id });
  return { ...brand.toObject(), materialCount };
};

export const deleteBrand = async (id, reqUser = null) => {
  const brand = await ConstructionBrand.findOne({ _id: id, ...alive });
  if (!brand) throw new ValidationError('Brand not found');

  const used = await ConstructionMaterial.countDocuments({ ...alive, brandId: brand._id });
  if (used > 0) {
    throw new ValidationError(
      `${used} material${used === 1 ? ' uses' : 's use'} this brand. Switch it off instead, or move those materials to another brand first.`,
    );
  }
  const performer = extractPerformer(reqUser);
  brand.isDeleted = true;
  brand.deletedAt = new Date();
  brand.deletedBy = performer;
  await brand.save();
  await audit('brand.deleted', { entityId: brand._id, before: { name: brand.name }, performedBy: performer });
  return { id: String(id) };
};

/**
 * Make a material's brand fields agree before it is saved.
 *   brandId given   -> the brand record decides the name (an empty id clears the brand)
 *   only `brand`    -> the older way (a typed name): find or create that brand and link it
 * A switched-off brand can be kept on a material that already has it, but not newly chosen.
 */
export const resolveMaterialBrand = async (data, reqUser = null, currentBrandId = null) => {
  const out = { ...data };

  if (out.brandId !== undefined) {
    if (!out.brandId) {
      out.brandId = null;
      out.brand = '';
      return out;
    }
    const brand = await ConstructionBrand.findOne({ _id: out.brandId, ...alive }).lean();
    if (!brand) throw new ValidationError('That brand no longer exists');
    if (brand.status === 'inactive' && String(brand._id) !== String(currentBrandId || '')) {
      throw new ValidationError(`"${brand.name}" is switched off. Switch it on to use it for a material.`);
    }
    out.brand = brand.name;
    return out;
  }

  if (out.brand !== undefined) {
    const name = tidy(out.brand);
    if (!name) {
      out.brandId = null;
      out.brand = '';
      return out;
    }
    const brand = await findOrCreate(name, extractPerformer(reqUser));
    out.brandId = brand._id;
    out.brand = brand.name;
  }
  return out;
};

/** For the customer app: each material's brand name and logo, hidden when the brand is switched off. */
export const attachBrandForCustomer = async (materials) => {
  const ids = [...new Set(materials.map((m) => m.brandId).filter(Boolean).map(String))];
  const brands = ids.length
    ? await ConstructionBrand.find({ _id: { $in: ids }, ...alive }).select('name logo status').lean()
    : [];
  const byId = new Map(brands.map((b) => [String(b._id), b]));
  return materials.map(({ brandId, ...m }) => {
    const brand = brandId ? byId.get(String(brandId)) : null;
    if (!brand) return { ...m, brandLogo: '' };
    if (brand.status === 'inactive') return { ...m, brand: '', brandLogo: '' };
    return { ...m, brand: brand.name, brandLogo: brand.logo || '' };
  });
};
