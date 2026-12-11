const { AppError } = require('./errorMiddleware');

/**
 * Restrict route access to users with one of the specified account roles ('admin', 'member').
 * Must run after the `protect` middleware.
 * @param  {...string} allowedRoles
 */
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError('Access denied. You do not have permission to perform this action.', 403)
      );
    }

    return next();
  };
}

/**
 * Restrict trading actions to member accounts configured with matching buyer/seller capability.
 * Supports 'buyer', 'seller', or 'both' within a single business account.
 * @param {'buyer'|'seller'} requiredCapability
 */
function authorizeTradingCapability(requiredCapability) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }

    if (req.user.role !== 'member') {
      return next(new AppError('Only member business accounts can perform trading actions.', 403));
    }

    const { tradingRole } = req.user;
    if (tradingRole !== 'both' && tradingRole !== requiredCapability) {
      return next(
        new AppError(
          `Your business account is configured for ${tradingRole} activity only and cannot perform ${requiredCapability} actions.`,
          403
        )
      );
    }

    return next();
  };
}

module.exports = {
  authorizeRoles,
  authorizeTradingCapability,
};

