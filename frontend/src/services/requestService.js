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
 * Buyer sends a purchase request to a seller (never reserves stock on creation).
 * @route POST /api/requests
 */
export async function createPurchaseRequest(payload) {
  const body = {
    inventoryId: payload.inventoryId,
    requirementId: payload.requirementId || null,
    requestedQuantity: Number(payload.requestedQuantity),
    proposedPrice: Number(payload.proposedPrice),
    message: payload.message || '',
  };
  const response = await api.post('/requests', body);
  return response.data;
}

/**
 * List purchase requests sent by the authenticated buyer.
 * @route GET /api/requests/sent
 */
export async function getSentRequests(params = {}) {
  const response = await api.get('/requests/sent', {
    params: cleanParams(params),
  });
  return response.data;
}

/**
 * List purchase requests received by the authenticated seller.
 * @route GET /api/requests/received
 */
export async function getReceivedRequests(params = {}) {
  const response = await api.get('/requests/received', {
    params: cleanParams(params),
  });
  return response.data;
}

/**
 * Compare all seller offers and statuses for a buyer requirement.
 * @route GET /api/requests/requirement/:requirementId/offers
 */
export async function getOffersForRequirement(requirementId) {
  const response = await api.get(`/requests/requirement/${requirementId}/offers`);
  return response.data;
}

/**
 * Fetch a single purchase request (request buyer or seller participant only).
 * @route GET /api/requests/:id
 */
export async function getRequestById(id) {
  const response = await api.get(`/requests/${id}`);
  return response.data;
}

/**
 * Fetch live reservation status & remaining expiry countdown seconds.
 * Triggers lazy backend expiration check if an Accepted reservation is overdue.
 * @route GET /api/requests/:id/reservation-status
 */
export async function getReservationStatus(id) {
  const response = await api.get(`/requests/${id}/reservation-status`);
  return response.data;
}

/**
 * Seller accepts a Pending purchase request and atomically reserves stock.
 * @route PATCH /api/requests/:id/accept
 */
export async function acceptPurchaseRequest(id, message = '') {
  const response = await api.patch(`/requests/${id}/accept`, { message });
  return response.data;
}

/**
 * Seller rejects a Pending or Counter Offered purchase request.
 * @route PATCH /api/requests/:id/reject
 */
export async function rejectPurchaseRequest(id, message = '') {
  const response = await api.patch(`/requests/${id}/reject`, { message });
  return response.data;
}

/**
 * Seller submits a price/quantity counteroffer without reserving stock.
 * @route PATCH /api/requests/:id/counteroffer
 */
export async function counterofferPurchaseRequest(id, payload) {
  const body = {
    counterOfferPrice: Number(payload.counterOfferPrice),
    message: payload.message || '',
  };
  if (
    payload.counterOfferQuantity !== undefined &&
    payload.counterOfferQuantity !== '' &&
    payload.counterOfferQuantity !== null
  ) {
    body.counterOfferQuantity = Number(payload.counterOfferQuantity);
  }
  const response = await api.patch(`/requests/${id}/counteroffer`, body);
  return response.data;
}

/**
 * Buyer accepts a seller's counteroffer and atomically reserves stock.
 * @route PATCH /api/requests/:id/accept-counteroffer
 */
export async function acceptCounteroffer(id, message = '') {
  const response = await api.patch(`/requests/${id}/accept-counteroffer`, { message });
  return response.data;
}

/**
 * Buyer rejects a seller's counteroffer.
 * @route PATCH /api/requests/:id/reject-counteroffer
 */
export async function rejectCounteroffer(id, message = '') {
  const response = await api.patch(`/requests/${id}/reject-counteroffer`, { message });
  return response.data;
}

/**
 * Buyer confirms an Accepted reservation before expiry (retains reserved stock).
 * @route PATCH /api/requests/:id/confirm
 */
export async function confirmReservation(id, message = '') {
  const response = await api.patch(`/requests/${id}/confirm`, { message });
  return response.data;
}

/**
 * Buyer cancels a Pending, Counter Offered, or Accepted request (releases stock if reserved).
 * @route PATCH /api/requests/:id/cancel
 */
export async function cancelPurchaseRequest(id, message = '') {
  const response = await api.patch(`/requests/${id}/cancel`, { message });
  return response.data;
}

