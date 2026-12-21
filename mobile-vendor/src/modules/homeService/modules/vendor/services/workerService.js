/**
 * Worker Service
 * Handles all worker management API calls
 */

import api from "@/modules/homeService/services/api";

/**
 * Get all workers for the vendor
 * @param {Object} filters - Filter options (availability, skills, etc.)
 * @returns {Promise<Object>} Workers data with success status
 */
// SMSPRO's Home Service has no workers — the service provider does every job — so the worker
// lookups resolve to an empty team instead of calling worker endpoints that aren't mounted.
// eslint-disable-next-line no-unused-vars
export const getWorkers = async (filters = {}) => ({ success: true, data: [], workers: [] });

/**
 * Get pending/all withdrawal requests from this vendor's own workers
 * @param {Object} params - { status }
 * @returns {Promise<Object>}
 */
// eslint-disable-next-line no-unused-vars
export const getWorkerWithdrawals = async (params = {}) => ({ success: true, data: [] });

/**
 * Approve a worker's withdrawal request
 */
export const approveWorkerWithdrawal = async (withdrawalId, data = {}) => {
  try {
    const response = await api.post(`/vendors/workers/withdrawals/${withdrawalId}/approve`, data);
    return response.data;
  } catch (error) {
    console.error('Error approving worker withdrawal:', error);
    throw error;
  }
};

/**
 * Reject a worker's withdrawal request
 */
export const rejectWorkerWithdrawal = async (withdrawalId, reason) => {
  try {
    const response = await api.post(`/vendors/workers/withdrawals/${withdrawalId}/reject`, { reason });
    return response.data;
  } catch (error) {
    console.error('Error rejecting worker withdrawal:', error);
    throw error;
  }
};

/**
 * Get worker performance statistics
 * @param {string} workerId - Worker ID
 * @returns {Promise<Object>} Worker performance data
 */
export const getWorkerPerformance = async (workerId) => {
  try {
    const response = await api.get(`/vendors/workers/${workerId}/performance`);
    return response.data;
  } catch (error) {
    console.error('Error fetching worker performance:', error);
    throw error;
  }
};
