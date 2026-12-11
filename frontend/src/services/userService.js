import api from './api';

/**
 * Fetch authenticated user's profile and business trade statistics.
 * @route GET /api/users/profile
 */
export async function getOwnProfile() {
  const response = await api.get('/users/profile');
  return response.data;
}

/**
 * Update authenticated user's permitted business profile fields and optional logo file.
 * @route PUT /api/users/profile
 */
export async function updateOwnProfile(payload, logoFile = null) {
  if (logoFile) {
    const formData = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(key, String(value));
      }
    });
    formData.append('logo', logoFile);

    const response = await api.put('/users/profile', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  }

  const response = await api.put('/users/profile', payload);
  return response.data;
}

/**
 * Deactivate the authenticated user's business profile (marks available listings Inactive).
 * Blocked if any listing has active stock reservations.
 * @route DELETE /api/users/profile
 */
export async function deactivateOwnProfile() {
  const response = await api.delete('/users/profile');
  return response.data;
}

/**
 * Fetch public business profile and trade statistics by user ID.
 * @route GET /api/users/:id
 */
export async function getPublicBusinessProfile(userId) {
  const response = await api.get(`/users/${userId}`);
  return response.data;
}

