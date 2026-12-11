const mongoose = require('mongoose');
const User = require('../models/User');
const { Transaction } = require('../models/Transaction');
const Review = require('../models/Review');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorMiddleware');
const { createNotification } = require('../services/notificationService');
const { logActivityForParticipants } = require('../services/activityService');

/**
 * Recompute averageRating and totalReviews on a seller's User profile
 * strictly from visible (non-hidden) Review documents.
 */
async function recalculateSellerRating(sellerId) {
  const objectSellerId = new mongoose.Types.ObjectId(String(sellerId));
  const stats = await Review.aggregate([
    { $match: { seller: objectSellerId, isHidden: false } },
    {
      $group: {
        _id: '$seller',
        averageRating: { $avg: '$rating' },
        totalReviews: { $sum: 1 },
      },
    },
  ]);

  const summary = stats[0]
    ? {
        averageRating: Number(stats[0].averageRating.toFixed(2)),
        totalReviews: stats[0].totalReviews,
      }
    : { averageRating: 0, totalReviews: 0 };

  await User.findByIdAndUpdate(sellerId, { $set: summary });
  return summary;
}

/**
 * @desc    Submit a seller review after a completed transaction
 * @route   POST /api/reviews
 * @access  Private (Member with buyer or both capability)
 */
const createReview = asyncHandler(async (req, res) => {
  const { transactionId, rating, comment } = req.body;

  const transaction = await Transaction.findById(transactionId);
  if (!transaction) {
    throw new AppError('Transaction not found', 404);
  }

  if (transaction.buyer.toString() !== req.user._id.toString()) {
    throw new AppError('Only the buyer of this transaction can leave a review.', 403);
  }

  if (transaction.seller.toString() === req.user._id.toString()) {
    throw new AppError('You cannot review your own business account.', 400);
  }

  if (transaction.status !== 'Completed') {
    throw new AppError('Reviews can only be submitted after a transaction is Completed.', 400);
  }

  const existingReview = await Review.findOne({ transaction: transaction._id });
  if (existingReview) {
    throw new AppError('A review has already been submitted for this transaction.', 409);
  }

  let review;
  try {
    review = await Review.create({
      buyer: req.user._id,
      seller: transaction.seller,
      transaction: transaction._id,
      rating,
      comment,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new AppError('A review has already been submitted for this transaction.', 409);
    }
    throw error;
  }

  const ratingSummary = await recalculateSellerRating(transaction.seller);

  await review.populate([
    { path: 'buyer', select: 'businessName ownerName location logo' },
    { path: 'seller', select: 'businessName ownerName location averageRating totalReviews' },
  ]);

  try {
    await Promise.all([
      createNotification({
        recipient: transaction.seller,
        type: 'NEW_REVIEW',
        title: `New ${rating}-star business review`,
        message: `${req.user.businessName} left a ${rating}/5 review on your completed trade.`,
        relatedEntity: { entityType: 'Transaction', entityId: transaction._id },
        dedupeKey: `NEW_REVIEW:${review._id}`,
      }),
      logActivityForParticipants([req.user._id, transaction.seller], {
        actor: req.user._id,
        type: 'REVIEW_SUBMITTED',
        title: 'Business review submitted',
        description: `${req.user.businessName} rated the transaction ${rating}/5 stars.`,
        relatedEntity: { entityType: 'Transaction', entityId: transaction._id },
      }),
    ]);
  } catch (err) {
    // Non-blocking notification
  }

  res.status(201).json({
    success: true,
    message: 'Review submitted successfully',
    data: {
      review,
      sellerRatingSummary: ratingSummary,
    },
  });
});

/**
 * @desc    View visible reviews and rating summary for a seller business
 * @route   GET /api/reviews/business/:sellerId
 * @access  Public
 */
const getBusinessReviews = asyncHandler(async (req, res) => {
  const { sellerId } = req.params;
  const { page = 1, limit = 10 } = req.query;

  const seller = await User.findOne({ _id: sellerId, role: 'member' }).select(
    'businessName ownerName location averageRating totalReviews logo'
  );
  if (!seller) {
    throw new AppError('Business account not found', 404);
  }

  const filter = { seller: sellerId, isHidden: false };
  const skip = (page - 1) * limit;

  const [items, total, distributionAgg] = await Promise.all([
    Review.find(filter)
      .populate('buyer', 'businessName ownerName location logo')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Review.countDocuments(filter),
    Review.aggregate([
      { $match: { seller: new mongoose.Types.ObjectId(String(sellerId)), isHidden: false } },
      { $group: { _id: '$rating', count: { $sum: 1 } } },
    ]),
  ]);

  const ratingBreakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const row of distributionAgg) {
    ratingBreakdown[row._id] = row.count;
  }

  res.status(200).json({
    success: true,
    message: 'Business reviews fetched successfully',
    data: {
      business: seller,
      ratingBreakdown,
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
  recalculateSellerRating,
  createReview,
  getBusinessReviews,
};

