import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

export const SOCKET_BASE_URL =
  import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000';

/**
 * Central Axios instance configured for the SurplusSync Express backend.
 * Uses `withCredentials: true` so HttpOnly JWT cookies are sent automatically.
 */
const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let unauthorizedHandler = null;
let roleMismatchSyncHandler = null;

/**
 * Register a callback invoked when a protected endpoint responds with HTTP 401.
 * Allows AuthContext to clear expired client session state cleanly.
 * @param {(() => void)|null} handler
 */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

/**
 * Register a callback invoked when a trading-capability / role 403 occurs so AuthContext
 * can re-sync with /api/auth/me in case another tab overwrote the shared HttpOnly cookie.
 * @param {(() => void)|null} handler
 */
export function setRoleMismatchSyncHandler(handler) {
  roleMismatchSyncHandler = typeof handler === 'function' ? handler : null;
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = error?.config?.url || '';
    const isAuthAttempt =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/me');

    if (status === 401 && !isAuthAttempt && unauthorizedHandler) {
      unauthorizedHandler();
    }

    if (status === 403 && !isAuthAttempt && roleMismatchSyncHandler) {
      roleMismatchSyncHandler();
    }

    return Promise.reject(error);
  }
);

/**
 * Extract a clear, user-friendly error message from an Axios error.
 * @param {unknown} error
 * @param {string} [fallback='Something went wrong. Please try again.']
 * @returns {string}
 */
export function extractErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (axios.isAxiosError(error)) {
    if (error.response?.data?.message) {
      return error.response.data.message;
    }
    if (error.code === 'ECONNABORTED') {
      return 'Request timed out while contacting the SurplusSync server.';
    }
    if (!error.response) {
      return 'Unable to connect to the SurplusSync backend API.';
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

/**
 * Extract field-level validation errors returned by the Express/Zod backend (`errors: [{ field, message }]`).
 * @param {unknown} error
 * @returns {Record<string, string>}
 */
export function extractFieldErrors(error) {
  const map = {};
  if (axios.isAxiosError(error) && Array.isArray(error.response?.data?.errors)) {
    for (const item of error.response.data.errors) {
      if (item?.field && item?.message && !map[item.field]) {
        map[item.field] = item.message;
      }
    }
  }
  return map;
}

/**
 * Verify real backend API and MongoDB health via GET /api/health.
 * Never returns a fabricated connected state.
 */
export async function checkApiHealth() {
  const response = await api.get('/health');
  return response.data;
}

export default api;

