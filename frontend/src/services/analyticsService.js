import api from './api';

/**
 * Fetch date-based trade trends, transaction status summary, and category analytics
 * scoped by the backend according to authenticated role (member business vs admin platform).
 * @route GET /api/dashboard/analytics
 */
export async function getTradeAnalytics(params = { days: 30 }) {
  const response = await api.get('/dashboard/analytics', {
    params: { days: params.days ?? 30 },
  });
  return response.data;
}

/**
 * Fetch platform-wide admin overview statistics (Admin only).
 * @route GET /api/dashboard/admin
 */
export async function getAdminOverviewDashboard() {
  const response = await api.get('/dashboard/admin');
  return response.data;
}

