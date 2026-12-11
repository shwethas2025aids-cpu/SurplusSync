import api from './api';

/**
 * Fetch buyer dashboard metrics scoped strictly to the authenticated buyer.
 * @route GET /api/dashboard/buyer
 */
export async function getBuyerDashboard() {
  const response = await api.get('/dashboard/buyer');
  return response.data;
}

/**
 * Fetch recent buyer requirements to show live fulfillment progress on BuyerDashboard.
 * @route GET /api/requirements
 */
export async function getBuyerRequirementsSummary(params = { limit: 5, page: 1 }) {
  const response = await api.get('/requirements', { params });
  return response.data;
}

/**
 * Fetch recent buyer transactions to display active fulfillment counts and statuses.
 * @route GET /api/transactions/buyer
 */
export async function getBuyerTransactionsSummary(params = { limit: 10, page: 1 }) {
  const response = await api.get('/transactions/buyer', { params });
  return response.data;
}

