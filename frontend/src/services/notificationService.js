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
 * Fetch paginated notifications and unreadCount for the authenticated user.
 * @route GET /api/notifications
 */
export async function getNotifications(params = {}) {
  const response = await api.get('/notifications', {
    params: cleanParams(params),
  });
  return response.data;
}

/**
 * Mark a single notification as read (owner only).
 * @route PATCH /api/notifications/:id/read
 */
export async function markNotificationRead(id) {
  const response = await api.patch(`/notifications/${id}/read`);
  return response.data;
}

/**
 * Mark all notifications as read for the authenticated user.
 * @route PATCH /api/notifications/read-all
 */
export async function markAllNotificationsRead() {
  const response = await api.patch('/notifications/read-all');
  return response.data;
}

