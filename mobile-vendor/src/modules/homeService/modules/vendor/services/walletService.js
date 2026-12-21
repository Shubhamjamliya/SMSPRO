/**
 * Wallet Service
 * Handles all wallet-related API calls
 *
 * Note: This is a structure file for backend integration.
 * Replace hsLocal calls with actual API endpoints.
 */

import api from "@/modules/homeService/services/api";

import { hsLocal } from "@/modules/homeService/lib/storage";

/**
 * Get wallet balance
 * @returns {Promise<Object>} Wallet balance details
 */
export const getWalletBalance = async () => {
  try {
    const response = await api.get('/vendors/wallet');
    return response.data.data;
  } catch (error) {
    console.error('Error fetching wallet balance:', error);
    throw error;
  }
};

/**
 * Get transaction history
 * @param {Object} filters - Filter options (type, date range, etc.)
 * @returns {Promise<Array>} Transaction history
 */
export const getTransactions = async (filters = {}) => {
  try {
    const response = await api.get('/vendors/transactions', { params: filters });
    return response.data.data;
  } catch (error) {
    console.error('Error fetching transactions:', error);
    throw error;
  }
};

/**
 * Request withdrawal
 * @param {Object} withdrawalData - Withdrawal details (amount, bankAccountId)
 * @returns {Promise<Object>} Withdrawal request
 */
export const requestWithdrawal = async (withdrawalData) => {
  try {
    const response = await api.post('/vendors/withdraw', withdrawalData);
    return response.data;
  } catch (error) {
    console.error('Error requesting withdrawal:', error);
    throw error;
  }
};

/**
 * Get withdrawal history
 * @param {Object} filters - Filter options (status, date range, etc.)
 * @returns {Promise<Array>} Withdrawal history
 */
export const getWithdrawalHistory = async (filters = {}) => {
  try {
    const response = await api.get('/vendors/wallet/withdrawals', { params: filters });
    return response.data.data;
  } catch (error) {
    console.error('Error fetching withdrawal history:', error);
    throw error;
  }
};

