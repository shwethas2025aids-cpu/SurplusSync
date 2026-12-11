import api from './api';

/**
 * Build a multipart/form-data payload for create/update inventory endpoints.
 * Omits empty optional fields so backend Zod optional preprocessing stays clean.
 */
function buildInventoryFormData(payload, files = [], removeImagePublicIds = []) {
  const formData = new FormData();

  const scalarFields = [
    'productName',
    'description',
    'category',
    'availableQuantity',
    'unit',
    'originalPrice',
    'sellingPrice',
    'condition',
    'manufacturingDate',
    'expiryDate',
    'pickupLocation',
    'status',
  ];

  for (const field of scalarFields) {
    const value = payload[field];
    if (value !== undefined && value !== null && value !== '') {
      formData.append(field, String(value));
    }
  }

  if (Array.isArray(removeImagePublicIds) && removeImagePublicIds.length > 0) {
    formData.append('removeImagePublicIds', JSON.stringify(removeImagePublicIds));
  }

  if (Array.isArray(files)) {
    for (const file of files) {
      formData.append('images', file);
    }
  }

  return formData;
}

/**
 * Strip empty query params before sending GET filters to Express Zod validation.
 */
function cleanQueryParams(params = {}) {
  const cleaned = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

/**
 * Fetch seller dashboard metrics, alerts, category breakdown, and recent activity.
 * @route GET /api/dashboard/seller
 */
export async function getSellerDashboard() {
  const response = await api.get('/dashboard/seller');
  return response.data;
}

/**
 * Fetch publicly browsable surplus inventory listings with search, filters, sorting & pagination.
 * @route GET /api/inventory
 */
export async function getMarketplaceInventory(params = {}) {
  const response = await api.get('/inventory', {
    params: cleanQueryParams(params),
  });
  return response.data;
}

/**
 * Fetch authenticated seller's inventory listings with filters, sorting, and pagination.
 * @route GET /api/inventory/my-listings
 */
export async function getMyInventoryListings(params = {}) {
  const response = await api.get('/inventory/my-listings', {
    params: cleanQueryParams(params),
  });
  return response.data;
}

/**
 * Fetch a single inventory listing with seller summary details.
 * @route GET /api/inventory/:id
 */
export async function getInventoryDetails(id) {
  const response = await api.get(`/inventory/${id}`);
  return response.data;
}

/**
 * Create a new inventory listing with optional image files (max 5, <= 5 MB each).
 * @route POST /api/inventory
 */
export async function createInventoryListing(payload, files = []) {
  const formData = buildInventoryFormData(payload, files);
  const response = await api.post('/inventory', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30000,
  });
  return response.data;
}

/**
 * Update an existing seller-owned inventory listing and manage Cloudinary images.
 * @route PUT /api/inventory/:id
 */
export async function updateInventoryListing(
  id,
  payload,
  files = [],
  removeImagePublicIds = []
) {
  const formData = buildInventoryFormData(payload, files, removeImagePublicIds);
  const response = await api.put(`/inventory/${id}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30000,
  });
  return response.data;
}

/**
 * Toggle listing status between 'Available' and 'Inactive' when unreserved.
 * @route PUT /api/inventory/:id
 */
export async function toggleInventoryStatus(id, nextStatus) {
  const response = await api.put(`/inventory/${id}`, { status: nextStatus });
  return response.data;
}

/**
 * Delete a seller-owned inventory listing and clean up its Cloudinary images.
 * @route DELETE /api/inventory/:id
 */
export async function deleteInventoryListing(id) {
  const response = await api.delete(`/inventory/${id}`);
  return response.data;
}

