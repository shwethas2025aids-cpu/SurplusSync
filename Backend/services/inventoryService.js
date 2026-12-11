const { Inventory, computeInventoryStatus } = require('../models/Inventory');
const { AppError } = require('../middleware/errorMiddleware');
const { uploadImageBuffer, deleteCloudinaryImages } = require('../config/cloudinary');
const { notifyInterestedBuyersOnStockRelease } = require('./notificationService');

const SELLER_PUBLIC_FIELDS =
  'businessName ownerName businessCategory location logo averageRating totalReviews completedTradesCount';

const SORT_MAP = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  price_asc: { sellingPrice: 1, createdAt: -1 },
  price_desc: { sellingPrice: -1, createdAt: -1 },
  quantity_desc: { availableQuantity: -1, createdAt: -1 },
  expiry_asc: { expiryDate: 1, createdAt: -1 },
};

/**
 * Escape special regex characters so user search strings cannot break RegExp.
 */
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Upload a batch of image buffers to Cloudinary and roll back any completed uploads on partial failure.
 */
async function uploadFilesSafely(files, folder) {
  if (!files || files.length === 0) {
    return [];
  }

  const uploaded = [];
  const results = await Promise.allSettled(
    files.map((file) => uploadImageBuffer(file.buffer, folder))
  );

  let firstError = null;
  for (const result of results) {
    if (result.status === 'fulfilled') {
      uploaded.push(result.value);
    } else if (!firstError) {
      firstError = result.reason;
    }
  }

  if (firstError) {
    await deleteCloudinaryImages(uploaded.map((img) => img.publicId));
    throw firstError;
  }

  return uploaded;
}

/**
 * Create a new inventory listing and upload any attached images to Cloudinary.
 */
async function createInventory(sellerId, payload, files = []) {
  const uploadedImages = await uploadFilesSafely(files, 'surplussync/inventory');

  try {
    const listing = await Inventory.create({
      ...payload,
      seller: sellerId,
      reservedQuantity: 0,
      images: uploadedImages,
    });

    return listing.populate('seller', SELLER_PUBLIC_FIELDS);
  } catch (error) {
    await deleteCloudinaryImages(uploadedImages.map((img) => img.publicId));
    throw error;
  }
}

/**
 * Search, filter, sort, and paginate publicly browsable available inventory.
 */
async function listPublicInventory(queryParams) {
  const {
    search,
    category,
    location,
    condition,
    status,
    minPrice,
    maxPrice,
    minQuantity,
    sortBy = 'newest',
    page = 1,
    limit = 10,
  } = queryParams;

  const filter = {};

  // Default buyer view only shows purchasable inventory
  if (status) {
    filter.status = status;
  } else {
    filter.status = { $in: ['Available', 'Partially Reserved'] };
    filter.$or = [{ expiryDate: { $exists: false } }, { expiryDate: null }, { expiryDate: { $gt: new Date() } }];
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    const searchCondition = [{ productName: regex }, { description: regex }, { category: regex }];
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: searchCondition }];
      delete filter.$or;
    } else {
      filter.$or = searchCondition;
    }
  }

  if (category) {
    filter.category = new RegExp(`^${escapeRegex(category)}$`, 'i');
  }

  if (location) {
    filter.pickupLocation = new RegExp(escapeRegex(location), 'i');
  }

  if (condition) {
    filter.condition = condition;
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.sellingPrice = {};
    if (minPrice !== undefined) filter.sellingPrice.$gte = minPrice;
    if (maxPrice !== undefined) filter.sellingPrice.$lte = maxPrice;
  }

  if (minQuantity !== undefined) {
    filter.$expr = {
      $gte: [{ $subtract: ['$availableQuantity', '$reservedQuantity'] }, minQuantity],
    };
  }

  const skip = (page - 1) * limit;
  const sort = SORT_MAP[sortBy] || SORT_MAP.newest;

  const [items, total] = await Promise.all([
    Inventory.find(filter)
      .populate('seller', SELLER_PUBLIC_FIELDS)
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Inventory.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

/**
 * Retrieve a single inventory item with seller details.
 */
async function getInventoryById(inventoryId) {
  const listing = await Inventory.findById(inventoryId).populate('seller', SELLER_PUBLIC_FIELDS);
  if (!listing) {
    throw new AppError('Inventory listing not found', 404);
  }
  return listing;
}

/**
 * List all inventory items owned by the authenticated seller.
 */
async function listSellerInventory(sellerId, queryParams) {
  const { search, category, status, sortBy = 'newest', page = 1, limit = 10 } = queryParams;

  const filter = { seller: sellerId };
  if (status) filter.status = status;
  if (category) filter.category = new RegExp(`^${escapeRegex(category)}$`, 'i');
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ productName: regex }, { description: regex }, { category: regex }];
  }

  const skip = (page - 1) * limit;
  const sort = SORT_MAP[sortBy] || SORT_MAP.newest;

  const [items, total] = await Promise.all([
    Inventory.find(filter).sort(sort).skip(skip).limit(limit),
    Inventory.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

/**
 * Update an inventory listing after verifying seller ownership and stock constraints.
 */
async function updateInventory(inventoryId, sellerId, payload, files = []) {
  const listing = await Inventory.findById(inventoryId);
  if (!listing) {
    throw new AppError('Inventory listing not found', 404);
  }

  if (listing.seller.toString() !== sellerId.toString()) {
    throw new AppError('You are not authorized to modify another seller’s inventory.', 403);
  }

  if (
    payload.availableQuantity !== undefined &&
    payload.availableQuantity < listing.reservedQuantity
  ) {
    throw new AppError(
      `Available quantity (${payload.availableQuantity}) cannot fall below currently reserved quantity (${listing.reservedQuantity}).`,
      400
    );
  }

  if (payload.status === 'Inactive' && listing.reservedQuantity > 0) {
    throw new AppError(
      'Cannot deactivate listing while stock is actively reserved.',
      400
    );
  }

  // Validate date relationship when only one date is updated
  const effectiveMfgDate =
    payload.manufacturingDate !== undefined ? payload.manufacturingDate : listing.manufacturingDate;
  const effectiveExpiryDate =
    payload.expiryDate !== undefined ? payload.expiryDate : listing.expiryDate;

  if (effectiveMfgDate && effectiveExpiryDate && effectiveExpiryDate <= effectiveMfgDate) {
    throw new AppError('Expiry date must be later than manufacturing date', 400);
  }

  // Upload any newly attached images first
  let newlyUploadedImages = [];
  if (files.length > 0) {
    const remainingCount =
      listing.images.length - (payload.removeImagePublicIds ? payload.removeImagePublicIds.length : 0);
    if (remainingCount + files.length > 5) {
      throw new AppError('An inventory listing can have at most 5 images.', 400);
    }

    newlyUploadedImages = await uploadFilesSafely(files, 'surplussync/inventory');
  }

  const previousStatus = listing.status;
  const previousUnreserved = Math.max(0, listing.availableQuantity - listing.reservedQuantity);

  const updatableFields = [
    'productName',
    'description',
    'category',
    'availableQuantity',
    'unit',
    'originalPrice',
    'sellingPrice',
    'condition',
    'manufacturingDate',
    'expiryDate',
    'pickupLocation',
    'status',
  ];

  for (const field of updatableFields) {
    if (payload[field] !== undefined) {
      listing[field] = payload[field];
    }
  }

  const removedIds = [];
  if (Array.isArray(payload.removeImagePublicIds) && payload.removeImagePublicIds.length > 0) {
    const removeSet = new Set(payload.removeImagePublicIds);
    listing.images = listing.images.filter((img) => {
      if (removeSet.has(img.publicId)) {
        removedIds.push(img.publicId);
        return false;
      }
      return true;
    });
  }

  if (newlyUploadedImages.length > 0) {
    listing.images.push(...newlyUploadedImages);
  }

  listing.status = computeInventoryStatus(listing);

  try {
    await listing.save();
  } catch (error) {
    await deleteCloudinaryImages(newlyUploadedImages.map((img) => img.publicId));
    throw error;
  }

  // Delete obsolete images from Cloudinary after DB update succeeds
  if (removedIds.length > 0) {
    await deleteCloudinaryImages(removedIds);
  }

  const newUnreserved = Math.max(0, listing.availableQuantity - listing.reservedQuantity);
  const becameAvailable =
    (['Inactive', 'Sold', 'Reserved'].includes(previousStatus) || previousUnreserved === 0) &&
    ['Available', 'Partially Reserved'].includes(listing.status) &&
    newUnreserved > 0;

  if (becameAvailable) {
    try {
      await notifyInterestedBuyersOnStockRelease(listing._id, sellerId, listing.productName);
    } catch (err) {
      // Non-blocking watchlist alert
    }
  }

  return listing.populate('seller', SELLER_PUBLIC_FIELDS);
}

/**
 * Delete a seller's inventory listing and clean up its Cloudinary images.
 */
async function deleteInventory(inventoryId, sellerId) {
  const listing = await Inventory.findById(inventoryId);
  if (!listing) {
    throw new AppError('Inventory listing not found', 404);
  }

  if (listing.seller.toString() !== sellerId.toString()) {
    throw new AppError('You are not authorized to delete another seller’s inventory.', 403);
  }

  if (listing.reservedQuantity > 0) {
    throw new AppError(
      'Cannot delete inventory listing while stock is currently reserved.',
      400
    );
  }

  const publicIds = listing.images.map((img) => img.publicId);
  await listing.deleteOne();
  await deleteCloudinaryImages(publicIds);

  return listing;
}

module.exports = {
  createInventory,
  listPublicInventory,
  getInventoryById,
  listSellerInventory,
  updateInventory,
  deleteInventory,
};
