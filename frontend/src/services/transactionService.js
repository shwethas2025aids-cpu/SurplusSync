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

function cleanPickupDetails(details = {}) {
  const cleaned = {};
  if (details.location?.trim()) cleaned.location = details.location.trim();
  if (details.instructions?.trim()) cleaned.instructions = details.instructions.trim();
  if (details.scheduledDate) cleaned.scheduledDate = details.scheduledDate;
  if (details.referenceCode?.trim()) cleaned.referenceCode = details.referenceCode.trim();
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

/**
 * Create a transaction from an eligible Buyer Confirmed purchase request.
 * Uses manual B2B fulfillment tracking; no online payment processing.
 * @route POST /api/transactions
 */
export async function createTransaction({ purchaseRequestId, pickupDetails }) {
  const body = { purchaseRequestId };
  const cleanedPickup = cleanPickupDetails(pickupDetails);
  if (cleanedPickup) {
    body.pickupDetails = cleanedPickup;
  }

  const response = await api.post('/transactions', body);
  return response.data;
}

/**
 * List all transactions involving the authenticated user.
 * @route GET /api/transactions
 */
export async function getAllMyTransactions(params = {}) {
  const response = await api.get('/transactions', {
    params: cleanParams(params),
  });
  return response.data;
}

/**
 * List authenticated buyer's transactions.
 * @route GET /api/transactions/buyer
 */
export async function getBuyerTransactions(params = {}) {
  const response = await api.get('/transactions/buyer', {
    params: cleanParams(params),
  });
  return response.data;
}

/**
 * List authenticated seller's transactions.
 * @route GET /api/transactions/seller
 */
export async function getSellerTransactions(params = {}) {
  const response = await api.get('/transactions/seller', {
    params: cleanParams(params),
  });
  return response.data;
}

/**
 * Fetch split-fulfillment transactions and summary for one buyer requirement.
 * @route GET /api/transactions/requirement/:requirementId
 */
export async function getTransactionsByRequirement(requirementId) {
  const response = await api.get(`/transactions/requirement/${requirementId}`);
  return response.data;
}

/**
 * Fetch details for a single transaction (buyer, seller, or admin only).
 * @route GET /api/transactions/:id
 */
export async function getTransactionById(id) {
  const response = await api.get(`/transactions/${id}`);
  return response.data;
}

/**
 * Seller updates fulfillment status along valid transitions
 * (Confirmed -> Preparing -> Ready for Pickup -> Dispatched -> Delivered).
 * @route PATCH /api/transactions/:id/status
 */
export async function updateTransactionStatus(id, { status, note = '', pickupDetails }) {
  const body = { status, note };
  const cleanedPickup = cleanPickupDetails(pickupDetails);
  if (cleanedPickup) {
    body.pickupDetails = cleanedPickup;
  }

  const response = await api.patch(`/transactions/${id}/status`, body);
  return response.data;
}

/**
 * Buyer confirms delivery and completes the transaction, settling reserved stock once.
 * @route PATCH /api/transactions/:id/confirm-delivery
 */
export async function confirmDeliveryAndComplete(id, note = '') {
  const response = await api.patch(`/transactions/${id}/confirm-delivery`, { note });
  return response.data;
}

/**
 * Pre-dispatch cancellation (Confirmed, Preparing, or Ready for Pickup) by buyer or seller.
 * Releases reserved stock back to available inventory once.
 * @route PATCH /api/transactions/:id/cancel
 */
export async function cancelTransaction(id, reason = '') {
  const response = await api.patch(`/transactions/${id}/cancel`, {
    note: reason,
    reason,
  });
  return response.data;
}

