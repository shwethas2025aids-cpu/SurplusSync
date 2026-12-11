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
 * Create a new buyer procurement requirement.
 * @route POST /api/requirements
 */
export async function createRequirement(payload) {
  const response = await api.post('/requirements', payload);
  return response.data;
}

/**
 * List the authenticated buyer's requirements with search, filters, sorting, and pagination.
 * @route GET /api/requirements
 */
export async function getMyRequirements(params = {}) {
  const response = await api.get('/requirements', {
    params: cleanParams(params),
  });
  return response.data;
}

/**
 * Fetch details for a single buyer requirement owned by the current buyer.
 * @route GET /api/requirements/:id
 */
export async function getRequirementById(id) {
  const response = await api.get(`/requirements/${id}`);
  return response.data;
}

/**
 * Update or close an existing buyer requirement.
 * @route PUT /api/requirements/:id
 */
export async function updateRequirement(id, payload) {
  const response = await api.put(`/requirements/${id}`, payload);
  return response.data;
}

/**
 * Close an open or partially fulfilled requirement without deleting history.
 * @route PUT /api/requirements/:id
 */
export async function closeRequirement(id) {
  const response = await api.put(`/requirements/${id}`, { status: 'Closed' });
  return response.data;
}

/**
 * Delete a buyer requirement with zero fulfilled contributions.
 * @route DELETE /api/requirements/:id
 */
export async function deleteRequirement(id) {
  const response = await api.delete(`/requirements/${id}`);
  return response.data;
}

