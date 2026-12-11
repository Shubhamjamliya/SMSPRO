import { sendResponse } from '../../../utils/response.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { updateAvailability } from '../services/contractorAuth.service.js';

export const updateAvailabilityController = asyncHandler(async (req, res) => {
  const contractor = await updateAvailability(req.user.userId, req.body);
  return sendResponse(res, 200, 'Availability saved', { contractor });
});
