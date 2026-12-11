const User = require('../models/User');
const { Inventory } = require('../models/Inventory');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorMiddleware');

const SELLER_FIELDS = 'businessName ownerName location averageRating totalReviews logo isActive';

/**
 * Check if an inventory listing is currently available for purchase.
 */
function isListingPurchasable(listing) {
  if (!listing) return false;
  if (!['Available', 'Partially Reserved'].includes(listing.status)) return false;
  if (listing.expiryDate && new Date(listing.expiryDate) <= new Date()) return false;
  if ((listing.availableQuantity || 0) - (listing.reservedQuantity || 0) <= 0) return false;
  if (listing.seller && listing.seller.isActive === false) return false;
  return true;
}

/**
 * @desc    Add an inventory listing to the authenticated buyer's watchlist
 * @route   POST /api/watchlist/:inventoryId
 * @access  Private (Member with buyer or both capability)
 */
const addToWatchlist = asyncHandler(async (req, res) => {
  const { inventoryId } = req.params;

  const listing = await Inventory.findById(inventoryId);
  if (!listing) {
    throw new AppError('Inventory listing not found', 404);
  }

  if (listing.seller.toString() === req.user._id.toString()) {
    throw new AppError('You cannot add your own inventory listing to your watchlist.', 400);
  }

  const alreadySaved = req.user.watchlist.some((id) => id.toString() === inventoryId);
  if (alreadySaved) {
    throw new AppError('This inventory listing is already in your watchlist.', 409);
  }

  const updatedUser = await User.findByIdAndUpdate(
    req.user._id,
    { $addToSet: { watchlist: listing._id } },
    { returnDocument: 'after' }
  );

  res.status(201).json({
    success: true,
    message: 'Inventory listing added to watchlist',
    data: {
      inventoryId: listing._id,
      watchlistCount: updatedUser.watchlist.length,
    },
  });
});

/**
 * @desc    View authenticated buyer's watchlist with pagination, unavailability detection, and alternatives
 * @route   GET /api/watchlist
 * @access  Private (Member with buyer or both capability)
 */
const getWatchlist = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;

  const user = await User.findById(req.user._id).select('watchlist');
  const allSavedIds = (user?.watchlist || []).map((id) => id.toString());
  const total = allSavedIds.length;
  const skip = (page - 1) * limit;
  const pagedIds = allSavedIds.slice(skip, skip + limit);

  const listings = await Inventory.find({ _id: { $in: pagedIds } }).populate(
    'seller',
    SELLER_FIELDS
  );
  const listingById = new Map(listings.map((item) => [item._id.toString(), item]));

  const items = [];
  for (const savedId of pagedIds) {
    const listing = listingById.get(savedId);

    if (!listing) {
      items.push({
        inventoryId: savedId,
        inventory: null,
        isDeleted: true,
        isAvailableForPurchase: false,
        unavailableReason: 'Listing has been removed by the seller',
        alternatives: [],
      });
      continue;
    }

    const available = isListingPurchasable(listing);
    let alternatives = [];

    if (!available) {
      alternatives = await Inventory.find({
        _id: { $ne: listing._id },
        seller: { $ne: req.user._id },
        category: listing.category,
        status: { $in: ['Available', 'Partially Reserved'] },
        $expr: { $gt: [{ $subtract: ['$availableQuantity', '$reservedQuantity'] }, 0] },
        $or: [
          { expiryDate: { $exists: false } },
          { expiryDate: null },
          { expiryDate: { $gt: new Date() } },
        ],
      })
        .populate('seller', SELLER_FIELDS)
        .sort({ sellingPrice: 1 })
        .limit(3);
    }

    items.push({
      inventoryId: listing._id,
      inventory: listing,
      isDeleted: false,
      isAvailableForPurchase: available,
      unavailableReason: available
        ? null
        : `Listing is currently ${listing.status}${listing.expiryDate && new Date(listing.expiryDate) <= new Date() ? ' (expired)' : ''}`,
      alternatives,
    });
  }

  res.status(200).json({
    success: true,
    message: 'Watchlist fetched successfully',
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
 * @desc    Remove an inventory listing from the authenticated buyer's watchlist
 * @route   DELETE /api/watchlist/:inventoryId
 * @access  Private (Member with buyer or both capability)
 */
const removeFromWatchlist = asyncHandler(async (req, res) => {
  const { inventoryId } = req.params;

  const isSaved = req.user.watchlist.some((id) => id.toString() === inventoryId);
  if (!isSaved) {
    throw new AppError('Inventory listing was not found in your watchlist.', 404);
  }

  const updatedUser = await User.findByIdAndUpdate(
    req.user._id,
    { $pull: { watchlist: inventoryId } },
    { returnDocument: 'after' }
  );

  res.status(200).json({
    success: true,
    message: 'Inventory listing removed from watchlist',
    data: {
      inventoryId,
      watchlistCount: updatedUser.watchlist.length,
    },
  });
});

module.exports = {
  addToWatchlist,
  getWatchlist,
  removeFromWatchlist,
};

