import { resolveActionPerformerSnapshot } from '../../../core/utils/performer.js';

/**
 * The login token holds only an id and a role, so records of what the office did would say
 * "Unknown". Look the person up once, and only for requests that change something.
 */
export const attachAdminName = async (req, res, next) => {
  if (req.method === 'GET') return next();
  try {
    const who = await resolveActionPerformerSnapshot(req.user);
    if (who && who.name !== 'Unknown') {
      Object.assign(req.user, { name: who.name, email: who.email, phone: who.phone, roleName: who.roleName });
    }
  } catch {
    // A missing name must never block the action itself.
  }
  return next();
};
