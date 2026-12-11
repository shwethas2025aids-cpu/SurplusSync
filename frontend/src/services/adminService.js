import api from './api';

function cleanParams(params = {}) {
  const cleaned = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

/**
 * Fetch admin platform overview statistics.
 * @route GET /api/admin/overview
 */
export async function getAdminOverview() {
  const response = await api.get('/admin/overview');
  return response.data;
}

/**
 * Fetch paginated platform users with search, role, tradingRole, and isActive filters.
 * @route GET /api/admin/users
 */
export async function getAdminUsers(params = {}) {
  const response = await api.get('/admin/users', {
    params: cleanParams(params),
  });
  return response.data;
}

/**
 * Fetch detailed user profile and listing/transaction counts for admin inspection.
 * @route GET /api/admin/users/:id
 */
export async function getAdminUserDetails(userId) {
  const response = await api.get(`/admin/users/${userId}`);
  return response.data;
}

/**
 * Activate or deactivate a user account safely (backend blocks self-lockout).
 * @route PATCH /api/admin/users/:id/status
 */
export async function updateAdminUserStatus(userId, { isActive, reason = '' }) {
  const response = await api.patch(`/admin/users/${userId}/status`, {
    isActive: Boolean(isActive),
    reason: reason.trim(),
  });
  return response.data;
}

/**
 * Fetch all platform inventory listings with optional search, category, status filters.
 * @route GET /api/admin/inventory
 */
export async function getAdminInventory(params = {}) {
  const response = await api.get('/admin/inventory', {
    params: cleanParams(params),
  });
  return response.data;
}

/**
 * Administratively remove an inventory listing (fails cleanly if reservedQuantity > 0).
 * @route DELETE /api/admin/inventory/:id
 */
export async function deleteAdminInventory(inventoryId) {
  const response = await api.delete(`/admin/inventory/${inventoryId}`);
  return response.data;
}

/**
 * Fetch paginated platform transactions and summaryByStatus breakdown.
 * @route GET /api/admin/transactions
 */
export async function getAdminTransactions(params = {}) {
  const response = await api.get('/admin/transactions', {
    params: cleanParams(params),
  });
  return response.data;
}

/**
 * Fetch all reviews (published and hidden) for admin moderation.
 * @route GET /api/admin/reviews
 */
export async function getAdminReviews(params = {}) {
  const response = await api.get('/admin/reviews', {
    params: cleanParams(params),
  });
  return response.data;
}

/**
 * Hide or restore a review and recalculate seller rating.
 * @route PATCH /api/admin/reviews/:id/moderate
 */
export async function moderateAdminReview(reviewId, { isHidden, moderationNote = '' }) {
  const response = await api.patch(`/admin/reviews/${reviewId}/moderate`, {
    isHidden: Boolean(isHidden),
    moderationNote: moderationNote.trim(),
  });
  return response.data;
}

/**
 * Permanently delete an inappropriate review and recalculate seller rating.
 * @route DELETE /api/admin/reviews/:id
 */
export async function deleteAdminReview(reviewId) {
  const response = await api.delete(`/admin/reviews/${reviewId}`);
  return response.data;
}

/**
 * Fetch paginated platform-wide activity audit logs.
 * @route GET /api/admin/activities
 */
export async function getAdminActivities(params = {}) {
  const response = await api.get('/admin/activities', {
    params: cleanParams(params),
  });
  return response.data;
}

