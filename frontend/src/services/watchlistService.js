import api from './api';

/**
 * Fetch paginated buyer watchlist items with availability & alternative seller listings.
 * @route GET /api/watchlist
 */
export async function getWatchlist(params = { page: 1, limit: 10 }) {
  const response = await api.get('/watchlist', { params });
  return response.data;
}

/**
 * Add an inventory listing to the buyer's watchlist (409 if already saved).
 * @route POST /api/watchlist/:inventoryId
 */
export async function addToWatchlist(inventoryId) {
  const response = await api.post(`/watchlist/${inventoryId}`);
  return response.data;
}

/**
 * Remove an inventory listing from the buyer's watchlist.
 * @route DELETE /api/watchlist/:inventoryId
 */
export async function removeFromWatchlist(inventoryId) {
  const response = await api.delete(`/watchlist/${inventoryId}`);
  return response.data;
}

