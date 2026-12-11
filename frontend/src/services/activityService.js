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
 * Fetch paginated workspace activity feed scoped strictly to the authenticated user.
 * @route GET /api/activities
 */
export async function getMyActivities(params = {}) {
  const response = await api.get('/activities', {
    params: cleanParams(params),
  });
  return response.data;
}

