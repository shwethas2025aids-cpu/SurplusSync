const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { generateToken, setAuthCookie, clearAuthCookie } = require('../utils/generateToken');
const { AppError } = require('../middleware/errorMiddleware');

/**
 * @desc    Register a new business member account
 * @route   POST /api/auth/register
 * @access  Public (Member accounts only; public admin registration is prohibited)
 */
const register = asyncHandler(async (req, res) => {
  const {
    businessName,
    ownerName,
    email,
    password,
    phone,
    businessCategory,
    location,
    address,
    tradingRole,
    description,
  } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new AppError('An account with this email already exists', 409);
  }

  // Always enforce role: 'member' on public registration
  const user = await User.create({
    businessName,
    ownerName,
    email,
    password,
    phone,
    businessCategory,
    location,
    address,
    tradingRole,
    description,
    role: 'member',
  });

  const token = generateToken(user._id, user.role);
  setAuthCookie(res, token);

  res.status(201).json({
    success: true,
    message: 'Business account registered successfully',
    data: {
      user,
    },
  });
});

/**
 * @desc    Authenticate user and issue HttpOnly JWT cookie
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  const isPasswordMatch = await user.comparePassword(password);
  if (!isPasswordMatch) {
    throw new AppError('Invalid email or password', 401);
  }

  if (!user.isActive) {
    throw new AppError('Account is deactivated. Contact an administrator.', 403);
  }

  const token = generateToken(user._id, user.role);
  setAuthCookie(res, token);

  res.status(200).json({
    success: true,
    message: 'Logged in successfully',
    data: {
      user: user.toJSON(),
    },
  });
});

/**
 * @desc    Log out current user by clearing authentication cookie
 * @route   POST /api/auth/logout
 * @access  Public
 */
const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
    data: null,
  });
});

/**
 * @desc    Get currently authenticated user profile
 * @route   GET /api/auth/me
 * @access  Private
 */
const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Current user fetched successfully',
    data: {
      user: req.user,
    },
  });
});

module.exports = {
  register,
  login,
  logout,
  getMe,
};

