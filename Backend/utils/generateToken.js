const jwt = require('jsonwebtoken');

const COOKIE_NAME = 'token';

/**
 * Return JWT secret from environment variables or fail loudly.
 */
function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not defined in environment variables.');
  }
  return secret;
}

/**
 * Generate a signed JWT token for an authenticated user.
 * @param {string} userId
 * @param {string} role
 * @returns {string}
 */
function generateToken(userId, role) {
  return jwt.sign(
    { id: String(userId), role },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

/**
 * Verify a JWT string and return its decoded payload.
 * @param {string} token
 * @returns {object}
 */
function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}

/**
 * Validate JWT secret strength, enforcing strong secrets in production.
 */
function validateJwtConfiguration() {
  const secret = getJwtSecret();
  if (process.env.NODE_ENV === 'production') {
    if (secret === 'replace_with_secure_secret' || secret.length < 32) {
      throw new Error(
        'JWT_SECRET must be a strong secret of at least 32 characters in production.'
      );
    }
  }
}

/**
 * Build cookie options based on development/production environment settings.
 */
function getCookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production';
  // Production cookies are always HTTPS-only secure
  const secure = isProduction ? true : process.env.COOKIE_SECURE === 'true';
  const sameSite = process.env.COOKIE_SAME_SITE || (isProduction ? 'none' : 'lax');

  return {
    httpOnly: true,
    secure,
    sameSite,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/',
  };
}

/**
 * Attach the JWT as an HttpOnly cookie on the Express response.
 */
function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, getCookieOptions());
}

/**
 * Clear the HttpOnly authentication cookie on logout.
 */
function clearAuthCookie(res) {
  const { maxAge, ...clearOptions } = getCookieOptions();
  res.clearCookie(COOKIE_NAME, clearOptions);
}

module.exports = {
  COOKIE_NAME,
  generateToken,
  verifyToken,
  validateJwtConfiguration,
  getCookieOptions,
  setAuthCookie,
  clearAuthCookie,
};

