const mongoose = require('mongoose');
const { AppError } = require('./errorMiddleware');

/**
 * Validate req[source] against a Zod schema and replace it with the parsed data.
 * @param {import('zod').ZodTypeAny} schema
 * @param {'body'|'query'|'params'} [source='body']
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(new AppError('Validation failed', 400, errors));
    }

    if (source === 'query') {
      // Express 5 defines req.query as a getter, so redefine it cleanly with validated values
      Object.defineProperty(req, 'query', {
        value: result.data,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    } else {
      req[source] = result.data;
    }
    return next();
  };
}

/**
 * Validate that a route parameter is a valid MongoDB ObjectId.
 * @param {string} [paramName='id']
 */
function validateObjectId(paramName = 'id') {
  return (req, res, next) => {
    const value = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(value)) {
      return next(new AppError(`Invalid ${paramName} ID format`, 400));
    }
    return next();
  };
}

/**
 * Detect MongoDB operator keys (e.g. $ne, $gt, $where, or Express 5 query keys like search[$gt]).
 */
function hasMongoOperator(value) {
  if (Array.isArray(value)) {
    return value.some((item) => hasMongoOperator(item));
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('[$') || key.includes('.$')) {
        return true;
      }
      if (hasMongoOperator(value[key])) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Reject requests containing MongoDB operator injection attempts in body, query, or params.
 */
function rejectMongoOperators(req, res, next) {
  if (hasMongoOperator(req.body) || hasMongoOperator(req.query) || hasMongoOperator(req.params)) {
    return next(new AppError('Invalid query operators in request.', 400));
  }
  return next();
}

module.exports = {
  validate,
  validateObjectId,
  rejectMongoOperators,
};

