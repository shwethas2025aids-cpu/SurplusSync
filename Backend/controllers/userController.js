const User = require('../models/User');
const { Inventory } = require('../models/Inventory');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorMiddleware');
const { clearAuthCookie } = require('../utils/generateToken');
const { uploadImageBuffer, deleteCloudinaryImage } = require('../config/cloudinary');

/**
 * @desc    Get authenticated user's business profile and trade statistics
 * @route   GET /api/users/profile
 * @access  Private
 */
const getOwnProfile = asyncHandler(async (req, res) => {
  const activeListingsCount = await Inventory.countDocuments({
    seller: req.user._id,
    status: { $in: ['Available', 'Partially Reserved'] },
  });

  res.status(200).json({
    success: true,
    message: 'Business profile fetched successfully',
    data: {
      user: req.user,
      stats: {
        completedTradesCount: req.user.completedTradesCount,
        averageRating: req.user.averageRating,
        totalReviews: req.user.totalReviews,
        activeListingsCount,
      },
    },
  });
});

/**
 * @desc    Update authenticated user's business profile and optional business logo
 * @route   PUT /api/users/profile
 * @access  Private
 */
const updateOwnProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) {
    throw new AppError('User account not found', 404);
  }

  const allowedFields = [
    'businessName',
    'ownerName',
    'phone',
    'businessCategory',
    'location',
    'address',
    'tradingRole',
    'description',
  ];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      user[field] = req.body[field];
    }
  }

  const previousLogoPublicId = user.logo?.publicId;
  let uploadedLogo = null;

  if (req.file) {
    uploadedLogo = await uploadImageBuffer(req.file.buffer, 'surplussync/logos');
    user.logo = uploadedLogo;
  }

  try {
    await user.save();
  } catch (error) {
    // Roll back newly uploaded logo if MongoDB save fails
    if (uploadedLogo?.publicId) {
      await deleteCloudinaryImage(uploadedLogo.publicId);
    }
    throw error;
  }

  // Delete obsolete logo only after database update succeeds
  if (uploadedLogo && previousLogoPublicId && previousLogoPublicId !== uploadedLogo.publicId) {
    await deleteCloudinaryImage(previousLogoPublicId);
  }

  res.status(200).json({
    success: true,
    message: 'Business profile updated successfully',
    data: {
      user,
    },
  });
});

/**
 * @desc    Deactivate own business profile and mark active listings inactive
 * @route   DELETE /api/users/profile
 * @access  Private
 */
const deleteOwnProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) {
    throw new AppError('User account not found', 404);
  }

  const activeReservedListing = await Inventory.findOne({
    seller: user._id,
    reservedQuantity: { $gt: 0 },
  });

  if (activeReservedListing) {
    throw new AppError(
      'Cannot deactivate profile while you have inventory with active stock reservations.',
      400
    );
  }

  user.isActive = false;
  await user.save();

  // Mark seller's available listings as Inactive so buyers cannot request them
  await Inventory.updateMany(
    { seller: user._id, status: 'Available' },
    { $set: { status: 'Inactive' } }
  );

  clearAuthCookie(res);

  res.status(200).json({
    success: true,
    message: 'Business profile deactivated successfully',
    data: null,
  });
});

/**
 * @desc    View public business details, ratings, and completed trade stats
 * @route   GET /api/users/:id
 * @access  Public
 */
const getPublicBusinessProfile = asyncHandler(async (req, res) => {
  const business = await User.findOne({
    _id: req.params.id,
    isActive: true,
    role: 'member',
  }).select(
    'businessName ownerName businessCategory location address tradingRole description logo averageRating totalReviews completedTradesCount createdAt'
  );

  if (!business) {
    throw new AppError('Business profile not found', 404);
  }

  const activeListingsCount = await Inventory.countDocuments({
    seller: business._id,
    status: { $in: ['Available', 'Partially Reserved'] },
  });

  res.status(200).json({
    success: true,
    message: 'Public business profile fetched successfully',
    data: {
      business,
      stats: {
        completedTradesCount: business.completedTradesCount,
        averageRating: business.averageRating,
        totalReviews: business.totalReviews,
        activeListingsCount,
      },
    },
  });
});

module.exports = {
  getOwnProfile,
  updateOwnProfile,
  deleteOwnProfile,
  getPublicBusinessProfile,
};
