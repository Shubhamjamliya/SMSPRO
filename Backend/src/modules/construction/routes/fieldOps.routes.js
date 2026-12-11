import express from 'express';
import { authMiddleware, checkPermission } from '../../../core/auth/auth.middleware.js';
import { requireRoles } from '../../../core/roles/role.middleware.js';
import {
  listZonesController,
  getZoneController,
  createZoneController,
  updateZoneController,
  deleteZoneController,
  listProfessionsController,
  getProfessionController,
  createProfessionController,
  updateProfessionController,
  deleteProfessionController,
  updateContractorFieldOpsController,
  previewMatchController,
} from '../controllers/fieldOps.controller.js';

/**
 * Zones and professions are one feature serving two modules, so the routes are built
 * here once and mounted twice — under /construction/admin and under /amc/admin — each
 * time with that module's own permission keys.
 *
 * Mounting the same handlers rather than duplicating them is what keeps the two panels
 * from drifting apart: a rule added to dispatch applies to both the moment it lands.
 */
export const buildFieldOpsRoutes = ({ zonesKey, professionsKey }) => {
  const router = express.Router();
  const adminAuth = [authMiddleware, requireRoles('ADMIN', 'EMPLOYEE')];

  // ---------------- zones ----------------
  router.get('/zones', ...adminAuth, checkPermission(zonesKey, 'view'), listZonesController);
  router.post('/zones', ...adminAuth, checkPermission(zonesKey, 'create'), createZoneController);
  router.get('/zones/:id', ...adminAuth, checkPermission(zonesKey, 'view'), getZoneController);
  router.put('/zones/:id', ...adminAuth, checkPermission(zonesKey, 'edit'), updateZoneController);
  router.delete('/zones/:id', ...adminAuth, checkPermission(zonesKey, 'delete'), deleteZoneController);

  // ------------- professions -------------
  router.get('/professions', ...adminAuth, checkPermission(professionsKey, 'view'), listProfessionsController);
  router.post('/professions', ...adminAuth, checkPermission(professionsKey, 'create'), createProfessionController);
  router.get('/professions/:id', ...adminAuth, checkPermission(professionsKey, 'view'), getProfessionController);
  router.put('/professions/:id', ...adminAuth, checkPermission(professionsKey, 'edit'), updateProfessionController);
  router.delete('/professions/:id', ...adminAuth, checkPermission(professionsKey, 'delete'), deleteProfessionController);

  /**
   * A contractor's coverage. Gated on the professions key rather than the contractor
   * key, because this is the same editing act as building the profession list — and
   * whoever defines the trades is who decides who holds them.
   */
  router.put(
    '/contractors/:id/coverage',
    ...adminAuth,
    checkPermission(professionsKey, 'edit'),
    updateContractorFieldOpsController,
  );

  /** "Who would get this job?" — a dry run, so the office can debug an empty dispatch. */
  router.get('/match-preview', ...adminAuth, checkPermission(professionsKey, 'view'), previewMatchController);

  return router;
};
