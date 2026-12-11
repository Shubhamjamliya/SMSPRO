import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';

/**
 * Zones and professions, validated by hand rather than through zod, to match the rest
 * of the construction validators and to keep the polygon rules readable.
 */

const str = (value, { max, field, required = false, upper = false }) => {
  const text = String(value ?? '').trim();
  if (!text) {
    if (required) throw new ValidationError(`${field} is required`);
    return '';
  }
  if (text.length > max) throw new ValidationError(`${field} is ${max} characters at most`);
  return upper ? text.toUpperCase() : text;
};

const objectIdList = (value, field) => {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new ValidationError(`${field} must be a list`);
  const ids = [];
  for (const entry of value) {
    const id = String(entry || '').trim();
    if (!id) continue;
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ValidationError(`${field} contains an invalid id`);
    ids.push(id);
  }
  // De-duplicated so ticking a category twice in the UI cannot double-count it.
  return [...new Set(ids)];
};

const boolish = (value, fallback = undefined) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  const text = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(text)) return true;
  if (['false', '0', 'no', 'off'].includes(text)) return false;
  throw new ValidationError('Expected true or false');
};

const num = (value, { field, min, max, allowNull = true }) => {
  if (value === undefined) return undefined;
  if (value === null || value === '') {
    if (allowNull) return null;
    throw new ValidationError(`${field} is required`);
  }
  const n = Number(value);
  if (!Number.isFinite(n)) throw new ValidationError(`${field} must be a number`);
  if (min != null && n < min) throw new ValidationError(`${field} must be at least ${min}`);
  if (max != null && n > max) throw new ValidationError(`${field} must be at most ${max}`);
  return n;
};

/**
 * A GeoJSON Polygon ring from the map editor.
 *
 * Checked properly because a malformed ring is accepted by Mongo and then quietly
 * matches nothing — the zone would look saved and route no work, which is far harder
 * to diagnose than a rejected save.
 */
const polygon = (value) => {
  if (value === undefined) return undefined;
  if (value === null) return null;

  const rings = Array.isArray(value?.coordinates) ? value.coordinates : value;
  if (!Array.isArray(rings) || !rings.length) throw new ValidationError('Draw the zone on the map');

  const cleaned = rings.map((ring) => {
    if (!Array.isArray(ring) || ring.length < 3) {
      throw new ValidationError('A zone outline needs at least 3 points');
    }
    const points = ring.map((pair) => {
      if (!Array.isArray(pair) || pair.length < 2) throw new ValidationError('Each zone point needs a longitude and a latitude');
      const lng = Number(pair[0]);
      const lat = Number(pair[1]);
      if (!Number.isFinite(lng) || Math.abs(lng) > 180) throw new ValidationError('A zone point has an invalid longitude');
      if (!Number.isFinite(lat) || Math.abs(lat) > 90) throw new ValidationError('A zone point has an invalid latitude');
      return [lng, lat];
    });
    // GeoJSON requires the ring to be closed; the map editor usually omits the repeat.
    const [first] = points;
    const last = points[points.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) points.push([...first]);
    if (points.length < 4) throw new ValidationError('A zone outline needs at least 3 distinct points');
    return points;
  });

  return { type: 'Polygon', coordinates: cleaned };
};

const assertLocatable = (merged) => {
  const hasPolygon = Array.isArray(merged.geometry?.coordinates) && merged.geometry.coordinates.length > 0;
  const hasCircle = merged.radiusEnabled === true && Number(merged.radiusKm) > 0
    && merged.center?.lat != null && merged.center?.lng != null;
  if (!hasPolygon && !hasCircle) {
    throw new ValidationError('Draw the zone on the map, or set a centre point and a radius');
  }
};

const zoneFields = (body = {}, { partial = false } = {}) => {
  const dto = {};
  if (!partial || body.name !== undefined) dto.name = str(body.name, { max: 120, field: 'Zone name', required: !partial });
  if (!partial || body.code !== undefined) dto.code = str(body.code, { max: 40, field: 'Zone code', required: !partial, upper: true });
  if (body.description !== undefined) dto.description = str(body.description, { max: 600, field: 'Description' });
  if (body.city !== undefined) dto.city = str(body.city, { max: 80, field: 'City' });
  if (body.state !== undefined) dto.state = str(body.state, { max: 80, field: 'State' });

  const geo = polygon(body.geometry);
  if (geo !== undefined) dto.geometry = geo || undefined;

  const radiusEnabled = boolish(body.radiusEnabled);
  if (radiusEnabled !== undefined) dto.radiusEnabled = radiusEnabled;
  const radiusKm = num(body.radiusKm, { field: 'Radius', min: 0, max: 500 });
  if (radiusKm !== undefined) dto.radiusKm = radiusKm;

  if (body.center !== undefined) {
    const lat = num(body.center?.lat, { field: 'Centre latitude', min: -90, max: 90 });
    const lng = num(body.center?.lng, { field: 'Centre longitude', min: -180, max: 180 });
    dto.center = { lat: lat ?? null, lng: lng ?? null };
  }

  const amc = objectIdList(body.amcCategories, 'AMC categories');
  if (amc !== undefined) dto.amcCategories = amc;
  const construction = objectIdList(body.constructionCategories, 'Construction categories');
  if (construction !== undefined) dto.constructionCategories = construction;

  if (body.status !== undefined) {
    if (!['active', 'inactive'].includes(body.status)) throw new ValidationError('Status must be active or inactive');
    dto.status = body.status;
  }
  const order = num(body.displayOrder, { field: 'Display order', min: -9999, max: 9999 });
  if (order !== undefined) dto.displayOrder = order ?? 0;

  return dto;
};

export const validateCreateZoneDto = (body = {}) => {
  const dto = zoneFields(body);
  assertLocatable(dto);
  return dto;
};

/** `current` is the stored zone, so a partial edit is checked against the whole picture. */
export const validateUpdateZoneDto = (body = {}, current = {}) => {
  const dto = zoneFields(body, { partial: true });
  assertLocatable({
    geometry: dto.geometry !== undefined ? dto.geometry : current.geometry,
    radiusEnabled: dto.radiusEnabled !== undefined ? dto.radiusEnabled : current.radiusEnabled,
    radiusKm: dto.radiusKm !== undefined ? dto.radiusKm : current.radiusKm,
    center: dto.center !== undefined ? dto.center : current.center,
  });
  return dto;
};

const professionFields = (body = {}, { partial = false } = {}) => {
  const dto = {};
  if (!partial || body.name !== undefined) dto.name = str(body.name, { max: 120, field: 'Profession name', required: !partial });
  if (body.icon !== undefined) dto.icon = str(body.icon, { max: 40, field: 'Icon' }).toLowerCase() || 'wrench';
  if (body.description !== undefined) dto.description = str(body.description, { max: 600, field: 'Description' });

  const amc = objectIdList(body.amcCategories, 'AMC categories');
  if (amc !== undefined) dto.amcCategories = amc;
  const amcServices = objectIdList(body.amcSubcategories, 'AMC services');
  if (amcServices !== undefined) dto.amcSubcategories = amcServices;
  const construction = objectIdList(body.constructionCategories, 'Construction categories');
  if (construction !== undefined) dto.constructionCategories = construction;

  if (body.status !== undefined) {
    if (!['active', 'inactive'].includes(body.status)) throw new ValidationError('Status must be active or inactive');
    dto.status = body.status;
  }
  const order = num(body.displayOrder, { field: 'Display order', min: -9999, max: 9999 });
  if (order !== undefined) dto.displayOrder = order ?? 0;

  return dto;
};

/**
 * A profession that covers no category routes nothing, so it is refused on create.
 * On edit it is allowed to pass through only when the caller did not touch the lists,
 * which keeps renaming a profession from being blocked by an unrelated rule.
 */
export const validateCreateProfessionDto = (body = {}) => {
  const dto = professionFields(body);
  const total = (dto.amcCategories?.length || 0) + (dto.constructionCategories?.length || 0)
    + (dto.amcSubcategories?.length || 0);
  if (!total) throw new ValidationError('Choose at least one AMC service or Construction category for this profession');
  return dto;
};

export const validateUpdateProfessionDto = (body = {}, current = {}) => {
  const dto = professionFields(body, { partial: true });
  if (dto.amcCategories !== undefined || dto.constructionCategories !== undefined || dto.amcSubcategories !== undefined) {
    const amc = [
      ...(dto.amcSubcategories ?? current.amcSubcategories ?? []),
      ...(dto.amcCategories ?? (dto.amcSubcategories ? [] : current.amcCategories) ?? []),
    ];
    const construction = dto.constructionCategories ?? current.constructionCategories ?? [];
    if (!amc.length && !construction.length) {
      throw new ValidationError('Choose at least one AMC service or Construction category for this profession');
    }
  }
  return dto;
};

export const validateContractorFieldOpsDto = (body = {}) => {
  const dto = {};
  const professions = objectIdList(body.professions, 'Professions');
  if (professions !== undefined) dto.professions = professions;
  const zones = objectIdList(body.zones, 'Zones');
  if (zones !== undefined) dto.zones = zones;
  if (!Object.keys(dto).length) throw new ValidationError('Nothing to update');
  return dto;
};
