const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { COOKIE_NAME, verifyToken } = require('../utils/generateToken');
const { AppError } = require('./errorMiddleware');

/**
 * Extract JWT from the HttpOnly cookie or an Authorization Bearer header.
 */
function extractTokenFromRequest(req) {
  if (req.cookies && req.cookies[COOKIE_NAME]) {
    return req.cookies[COOKIE_NAME];
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  return null;
}

/**
 * Protect routes by verifying the JWT and attaching the active user to req.user.
 */
const protect = asyncHandler(async (req, res, next) => {
  const token = extractTokenFromRequest(req);

  if (!token) {
    throw new AppError('Authentication required. Please log in.', 401);
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new AppError('Authentication token has expired', 401);
    }
    throw new AppError('Invalid authentication token', 401);
  }

  const user = await User.findById(decoded.id);
  if (!user) {
    throw new AppError('User account no longer exists', 401);
  }

  if (!user.isActive) {
    throw new AppError('Account is deactivated. Contact an administrator.', 403);
  }

  req.user = user;
  next();
});

module.exports = {
  protect,
  extractTokenFromRequest,
};

