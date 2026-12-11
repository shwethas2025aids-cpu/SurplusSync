const User = require('../models/User');
const { Inventory } = require('../models/Inventory');
const { PurchaseRequest } = require('../models/PurchaseRequest');
const { Transaction } = require('../models/Transaction');
const Review = require('../models/Review');
const { Activity } = require('../models/Activity');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorMiddleware');
const { deleteCloudinaryImages } = require('../config/cloudinary');
const { createNotification } = require('../services/notificationService');
const { logActivity } = require('../services/activityService');
const { recalculateSellerRating } = require('./reviewController');
const { buildPlatformOverview } = require('./dashboardController');

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * @desc    Admin platform overview statistics
 * @route   GET /api/admin/overview
 * @access  Private (Admin only)
 */
const getAdminOverview = asyncHandler(async (req, res) => {
  const overview = await buildPlatformOverview();

  res.status(200).json({
    success: true,
    message: 'Admin platform overview fetched successfully',
    data: overview,
  });
});

/**
 * @desc    List all platform users with search, filters, and pagination (never exposes passwords)
 * @route   GET /api/admin/users
 * @access  Private (Admin only)
 */
const getAllUsers = asyncHandler(async (req, res) => {
  const { search, role, tradingRole, isActive, page = 1, limit = 10 } = req.query;

  const filter = {};
  if (role) filter.role = role;
  if (tradingRole) filter.tradingRole = tradingRole;
  if (isActive !== undefined) filter.isActive = isActive;
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { businessName: regex },
      { ownerName: regex },
      { email: regex },
      { location: regex },
    ];
  }

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    message: 'Users fetched successfully',
    data: {
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    },
  });
});

/**
 * @desc    View a specific user's details and trade/listing counts
 * @route   GET /api/admin/users/:id
 * @access  Private (Admin only)
 */
const getUserDetails = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    throw new AppError('User account not found', 404);
  }

  const [listingsCount, transactionsCount] = await Promise.all([
    Inventory.countDocuments({ seller: user._id }),
    Transaction.countDocuments({ $or: [{ buyer: user._id }, { seller: user._id }] }),
  ]);

  res.status(200).json({
    success: true,
    message: 'User details fetched successfully',
    data: {
      user,
      stats: {
        listingsCount,
        transactionsCount,
      },
    },
  });
});

/**
 * @desc    Activate or deactivate a user account safely (prevents admin self-lockout)
 * @route   PUT /api/admin/users/:id/status
 * @route   PATCH /api/admin/users/:id/status
 * @access  Private (Admin only)
 */
const updateUserStatus = asyncHandler(async (req, res) => {
  const { isActive, reason } = req.body;
  const targetUser = await User.findById(req.params.id);

  if (!targetUser) {
    throw new AppError('User account not found', 404);
  }

  // Prevent administrators from deactivating or locking themselves out
  if (targetUser._id.toString() === req.user._id.toString()) {
    throw new AppError('Administrators cannot deactivate or modify their own access status.', 400);
  }

  // Prevent accidentally deactivating the last active admin
  if (targetUser.role === 'admin' && isActive === false) {
    const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: true });
    if (activeAdminCount <= 1) {
      throw new AppError('Cannot deactivate the last remaining active administrator.', 400);
    }
  }

  targetUser.isActive = isActive;
  await targetUser.save();

  if (!isActive) {
    await Inventory.updateMany(
      { seller: targetUser._id, status: 'Available' },
      { $set: { status: 'Inactive' } }
    );
  }

  try {
    await Promise.all([
      createNotification({
        recipient: targetUser._id,
        type: 'ADMIN_ACTION',
        title: isActive ? 'Account activated' : 'Account deactivated',
        message: isActive
          ? 'Your SurplusSync business account has been reactivated by an administrator.'
          : `Your SurplusSync business account was deactivated by an administrator${reason ? `: ${reason}` : '.'}`,
        relatedEntity: { entityType: 'User', entityId: targetUser._id },
      }),
      logActivity({
        user: targetUser._id,
        actor: req.user._id,
        type: 'ACCOUNT_STATUS_CHANGED',
        title: isActive ? 'Account activated by admin' : 'Account deactivated by admin',
        description: `Administrator set account active status to ${isActive}${reason ? ` (${reason})` : ''}.`,
        relatedEntity: { entityType: 'User', entityId: targetUser._id },
      }),
    ]);
  } catch (err) {
    // Non-blocking notification
  }

  res.status(200).json({
    success: true,
    message: `User account ${isActive ? 'activated' : 'deactivated'} successfully`,
    data: {
      user: targetUser,
    },
  });
});

/**
 * @desc    List all inventory listings across the platform
 * @route   GET /api/admin/inventory
 * @access  Private (Admin only)
 */
const getAllInventory = asyncHandler(async (req, res) => {
  const { search, category, status, page = 1, limit = 10 } = req.query;

  const filter = {};
  if (status) filter.status = status;
  if (category) filter.category = new RegExp(`^${escapeRegex(category)}$`, 'i');
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ productName: regex }, { description: regex }, { pickupLocation: regex }];
  }

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Inventory.find(filter)
      .populate('seller', 'businessName ownerName email location isActive')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Inventory.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    message: 'Platform inventory fetched successfully',
    data: {
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    },
  });
});

/**
 * @desc    Remove an inventory listing by admin (if no active reserved stock)
 * @route   DELETE /api/admin/inventory/:id
 * @access  Private (Admin only)
 */
const deleteInventoryByAdmin = asyncHandler(async (req, res) => {
  const listing = await Inventory.findById(req.params.id);
  if (!listing) {
    throw new AppError('Inventory listing not found', 404);
  }

  if (listing.reservedQuantity > 0) {
    throw new AppError(
      'Cannot delete inventory listing while stock is actively reserved.',
      400
    );
  }

  const publicIds = listing.images.map((img) => img.publicId);
  const sellerId = listing.seller;
  const productName = listing.productName;

  await listing.deleteOne();
  await deleteCloudinaryImages(publicIds);

  // Close any dangling unreserved requests referencing the deleted listing
  await PurchaseRequest.updateMany(
    {
      inventory: listing._id,
      status: { $in: ['Pending', 'Counter Offered'] },
      reservedStockQuantity: 0,
    },
    {
      $set: { status: 'Cancelled' },
      $push: {
        negotiationHistory: {
          action: 'Cancelled',
          status: 'Cancelled',
          actor: req.user._id,
          actorRole: 'system',
          message: 'Inventory listing was removed by an administrator.',
        },
      },
    }
  );

  try {
    await createNotification({
      recipient: sellerId,
      type: 'ADMIN_ACTION',
      title: 'Inventory listing removed by admin',
      message: `Your listing "${productName}" was removed by a platform administrator.`,
      relatedEntity: { entityType: 'Inventory', entityId: listing._id },
    });
  } catch (err) {
    // Non-blocking notification
  }

  res.status(200).json({
    success: true,
    message: 'Inventory listing deleted by administrator',
    data: null,
  });
});

/**
 * @desc    List all transactions and summary totals across the platform
 * @route   GET /api/admin/transactions
 * @access  Private (Admin only)
 */
const getAllTransactions = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 10 } = req.query;

  const filter = {};
  if (status) filter.status = status;

  const skip = (page - 1) * limit;

  const [items, total, summaryAgg] = await Promise.all([
    Transaction.find(filter)
      .populate('buyer', 'businessName ownerName location')
      .populate('seller', 'businessName ownerName location')
      .populate('inventory', 'productName category unit')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Transaction.countDocuments(filter),
    Transaction.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' },
        },
      },
    ]),
  ]);

  res.status(200).json({
    success: true,
    message: 'Platform transactions fetched successfully',
    data: {
      items,
      summaryByStatus: summaryAgg.map((row) => ({
        status: row._id,
        count: row.count,
        totalAmount: Number((row.totalAmount || 0).toFixed(2)),
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    },
  });
});

/**
 * @desc    List all reviews (including hidden) for admin moderation
 * @route   GET /api/admin/reviews
 * @access  Private (Admin only)
 */
const getAllReviews = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Review.find({})
      .populate('buyer', 'businessName ownerName')
      .populate('seller', 'businessName ownerName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Review.countDocuments({}),
  ]);

  res.status(200).json({
    success: true,
    message: 'Reviews fetched successfully',
    data: {
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    },
  });
});

/**
 * @desc    Hide or restore a review during admin moderation and recalculate seller rating
 * @route   PATCH /api/admin/reviews/:id/moderate
 * @access  Private (Admin only)
 */
const moderateReview = asyncHandler(async (req, res) => {
  const { isHidden, moderationNote } = req.body;

  const review = await Review.findById(req.params.id);
  if (!review) {
    throw new AppError('Review not found', 404);
  }

  review.isHidden = isHidden;
  review.moderationNote = moderationNote || '';
  review.moderatedBy = req.user._id;
  review.moderatedAt = new Date();
  await review.save();

  const updatedRating = await recalculateSellerRating(review.seller);

  try {
    await Promise.all([
      createNotification({
        recipient: review.buyer,
        type: 'ADMIN_ACTION',
        title: isHidden ? 'Review hidden by moderator' : 'Review restored by moderator',
        message: isHidden
          ? `Your review was hidden by an administrator${moderationNote ? `: ${moderationNote}` : '.'}`
          : 'Your review has been restored by an administrator.',
        relatedEntity: { entityType: 'Transaction', entityId: review.transaction },
      }),
      logActivity({
        user: review.seller,
        actor: req.user._id,
        type: 'REVIEW_MODERATED',
        title: isHidden ? 'Review hidden by admin' : 'Review restored by admin',
        description: `Admin updated review visibility (isHidden=${isHidden}).`,
        relatedEntity: { entityType: 'Transaction', entityId: review.transaction },
      }),
    ]);
  } catch (err) {
    // Non-blocking notification
  }

  res.status(200).json({
    success: true,
    message: `Review ${isHidden ? 'hidden' : 'restored'} successfully`,
    data: {
      review,
      sellerRatingSummary: updatedRating,
    },
  });
});

/**
 * @desc    Permanently delete a review and recalculate seller rating
 * @route   DELETE /api/admin/reviews/:id
 * @access  Private (Admin only)
 */
const deleteReviewByAdmin = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) {
    throw new AppError('Review not found', 404);
  }

  const sellerId = review.seller;
  const txId = review.transaction;

  await review.deleteOne();
  const updatedRating = await recalculateSellerRating(sellerId);

  try {
    await logActivity({
      user: sellerId,
      actor: req.user._id,
      type: 'REVIEW_MODERATED',
      title: 'Review removed by admin',
      description: 'Administrator permanently deleted an inappropriate review.',
      relatedEntity: { entityType: 'Transaction', entityId: txId },
    });
  } catch (err) {
    // Non-blocking
  }

  res.status(200).json({
    success: true,
    message: 'Review deleted successfully',
    data: {
      sellerRatingSummary: updatedRating,
    },
  });
});

/**
 * @desc    View paginated platform-wide activity feed
 * @route   GET /api/admin/activities
 * @access  Private (Admin only)
 */
const getPlatformActivities = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Activity.find({})
      .populate('user', 'businessName ownerName role')
      .populate('actor', 'businessName ownerName role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Activity.countDocuments({}),
  ]);

  res.status(200).json({
    success: true,
    message: 'Platform activities fetched successfully',
    data: {
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    },
  });
});

module.exports = {
  getAdminOverview,
  getAllUsers,
  getUserDetails,
  updateUserStatus,
  getAllInventory,
  deleteInventoryByAdmin,
  getAllTransactions,
  getAllReviews,
  moderateReview,
  deleteReviewByAdmin,
  getPlatformActivities,
};

