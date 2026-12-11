import api from './api';

/**
 * Register a new business member account.
 * Backend sets the HttpOnly `token` cookie and returns `{ success, message, data: { user } }`.
 * @param {object} payload
 */
export async function registerBusiness(payload) {
  const response = await api.post('/auth/register', payload);
  return response.data;
}

/**
 * Authenticate an existing user with email and password.
 * Backend sets the HttpOnly `token` cookie and returns `{ success, message, data: { user } }`.
 * @param {{ email: string, password: string }} credentials
 */
export async function loginUser(credentials) {
  const response = await api.post('/auth/login', credentials);
  return response.data;
}

/**
 * Log out the authenticated user and clear the HttpOnly cookie.
 */
export async function logoutUser() {
  const response = await api.post('/auth/logout');
  return response.data;
}

/**
 * Fetch the currently authenticated user using the active HttpOnly session cookie.
 */
export async function getCurrentUser() {
  const response = await api.get('/auth/me');
  return response.data;
}

