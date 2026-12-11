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
 * Fetch ranked rule-based matching inventory listings and split-fulfillment plan
 * for a buyer requirement. Never modifies inventory stock.
 * @route GET /api/matching/requirement/:requirementId
 */
export async function getMatchesForRequirement(requirementId, params = {}) {
  const response = await api.get(`/matching/requirement/${requirementId}`, {
    params: cleanParams(params),
  });
  return response.data;
}

/**
 * Reverse matching: fetch open buyer requirements compatible with a seller's listing.
 * Exposes non-sensitive requirement summaries to the listing owner seller only.
 * @route GET /api/matching/inventory/:inventoryId
 */
export async function getMatchesForInventory(inventoryId, params = {}) {
  const response = await api.get(`/matching/inventory/${inventoryId}`, {
    params: cleanParams(params),
  });
  return response.data;
}

