/**
 * Create an Error object with an explicit HTTP status code.
 */
class AppError extends Error {
  constructor(message, statusCode = 500, errors = null) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Handle requests to undefined routes with a 404 error.
 */
function notFound(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

/**
 * Centralized Express error-handling middleware.
 * Normalizes Mongoose, JWT, Zod, CORS, and operational errors into safe JSON responses.
 */
function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500);
  let message = err.message || 'Internal server error';
  let errors = err.errors || undefined;

  // Invalid MongoDB ObjectId (CastError)
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path || 'resource'} ID format`;
  }

  // MongoDB duplicate key error
  if (err.code === 11000) {
    statusCode = 409;
    const duplicateFields = err.keyValue ? Object.keys(err.keyValue).join(', ') : 'field';
    message = `Duplicate value already exists for: ${duplicateFields}`;
  }

  // Mongoose schema validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed';
    errors = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
  }

  // Malformed JSON payload from express.json()
  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Malformed JSON in request body';
  }

  // JWT verification errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token';
  }

  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Authentication token has expired';
  }

  // Zod validation errors if forwarded directly
  if (err.name === 'ZodError' && Array.isArray(err.issues)) {
    statusCode = 400;
    message = 'Validation failed';
    errors = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
  }

  const isProduction = process.env.NODE_ENV === 'production';

  // Never leak unexpected internal/database error messages in production
  if (isProduction && statusCode >= 500 && !err.isOperational) {
    message = 'Internal server error';
  }

  const responseBody = {
    success: false,
    message,
  };

  if (errors) {
    responseBody.errors = errors;
  }

  if (!isProduction && err.stack) {
    responseBody.stack = err.stack;
  }

  if (process.env.NODE_ENV !== 'test' && statusCode >= 500) {
    console.error(`[Error ${statusCode}]`, err);
  }

  res.status(statusCode).json(responseBody);
}

module.exports = {
  AppError,
  notFound,
  errorHandler,
};

