import { sendResponse } from '../../../utils/response.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import * as zones from '../services/serviceZone.service.js';
import * as professions from '../services/profession.service.js';
import { ContractorProfile } from '../models/contractorProfile.model.js';
import { ValidationError } from '../../../core/auth/errors.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import {
  validateCreateZoneDto,
  validateUpdateZoneDto,
  validateCreateProfessionDto,
  validateUpdateProfessionDto,
  validateContractorFieldOpsDto,
} from '../validators/fieldOps.validator.js';

/**
 * Zones and professions — the admin surface, shared by the Construction and AMC
 * panels. Both modules mount these same handlers under their own permission key,
 * so an AMC-only administrator can manage them without being given construction
 * rights, and there is still only one implementation.
 */

// ----------------------------------------------------------------- zones

export const listZonesController = asyncHandler(async (req, res) => {
  const data = await zones.listZones(req.query);
  return sendResponse(res, 200, 'Zones', data);
});

export const getZoneController = asyncHandler(async (req, res) => {
  return sendResponse(res, 200, 'Zone', { zone: await zones.getZone(req.params.id) });
});

export const createZoneController = asyncHandler(async (req, res) => {
  const zone = await zones.createZone(validateCreateZoneDto(req.body), req.user);
  return sendResponse(res, 201, 'Zone created', { zone });
});

export const updateZoneController = asyncHandler(async (req, res) => {
  // Loaded first so a partial edit is validated against the stored shape — otherwise
  // clearing the polygon on a radius-less zone would pass and leave it unlocatable.
  const current = await zones.getZone(req.params.id);
  const zone = await zones.updateZone(req.params.id, validateUpdateZoneDto(req.body, current), req.user);
  return sendResponse(res, 200, 'Zone updated', { zone });
});

export const deleteZoneController = asyncHandler(async (req, res) => {
  return sendResponse(res, 200, 'Zone deleted', await zones.deleteZone(req.params.id, req.user));
});

// ------------------------------------------------------------ professions

export const listProfessionsController = asyncHandler(async (req, res) => {
  return sendResponse(res, 200, 'Professions', await professions.listProfessions(req.query));
});

export const getProfessionController = asyncHandler(async (req, res) => {
  return sendResponse(res, 200, 'Profession', { profession: await professions.getProfession(req.params.id) });
});

export const createProfessionController = asyncHandler(async (req, res) => {
  const profession = await professions.createProfession(validateCreateProfessionDto(req.body), req.user);
  return sendResponse(res, 201, 'Profession created', { profession });
});

export const updateProfessionController = asyncHandler(async (req, res) => {
  const current = await professions.getProfession(req.params.id);
  const profession = await professions.updateProfession(
    req.params.id,
    validateUpdateProfessionDto(req.body, current),
    req.user,
  );
  return sendResponse(res, 200, 'Profession updated', { profession });
});

export const deleteProfessionController = asyncHandler(async (req, res) => {
  return sendResponse(res, 200, 'Profession deleted', await professions.deleteProfession(req.params.id, req.user));
});

// ------------------------------------------- a contractor's zones + trades

export const updateContractorFieldOpsController = asyncHandler(async (req, res) => {
  const dto = validateContractorFieldOpsDto(req.body);
  const contractor = await ContractorProfile.findOneAndUpdate(
    { _id: req.params.id, isDeleted: { $ne: true } },
    { $set: { ...dto, updatedBy: extractPerformer(req.user) } },
    { new: true },
  )
    .select('_id businessName professions zones')
    .populate('professions', 'name icon')
    .populate('zones', 'name code')
    .lean();

  if (!contractor) throw new ValidationError('Contractor not found');
  return sendResponse(res, 200, 'Contractor coverage updated', { contractor });
});

/**
 * Who would receive a booking for this category at this pin, without creating one.
 * This is the office's answer to "why did nobody get my job?", so it returns the
 * matching reason as well as the list.
 */
export const previewMatchController = asyncHandler(async (req, res) => {
  const { module = 'construction', categoryId, lat, lng } = req.query;
  if (!categoryId) throw new ValidationError('categoryId is required');
  if (!['amc', 'construction'].includes(module)) throw new ValidationError('module must be amc or construction');

  const result = await professions.findContractorsForCategory({
    module,
    categoryId,
    lat: Number(lat),
    lng: Number(lng),
  });

  return sendResponse(res, 200, 'Match preview', {
    zone: result.zone ? { id: result.zone._id, name: result.zone.name, code: result.zone.code } : null,
    professionCount: result.professionIds.length,
    reason: result.reason,
    contractors: result.contractors.map((c) => ({
      id: c._id,
      businessName: c.businessName,
      travelRadiusKm: c.travelRadiusKm,
      zoneCount: (c.zones || []).length,
    })),
  });
});
