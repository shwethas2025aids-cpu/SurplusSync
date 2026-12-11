const asyncHandler = require('../utils/asyncHandler');
const inventoryService = require('../services/inventoryService');
const { logActivity } = require('../services/activityService');

/**
 * @desc    Create a new surplus inventory listing
 * @route   POST /api/inventory
 * @access  Private (Member with seller or both capability)
 */
const createInventory = asyncHandler(async (req, res) => {
  const listing = await inventoryService.createInventory(req.user._id, req.body, req.files || []);

  try {
    await logActivity({
      user: req.user._id,
      actor: req.user._id,
      type: 'INVENTORY_CREATED',
      title: 'Inventory listing created',
      description: `Listed ${listing.availableQuantity} ${listing.unit} of "${listing.productName}".`,
      relatedEntity: { entityType: 'Inventory', entityId: listing._id },
    });
  } catch (err) {
    // Non-blocking activity log
  }

  res.status(201).json({
    success: true,
    message: 'Inventory listing created successfully',
    data: {
      inventory: listing,
    },
  });
});

/**
 * @desc    Browse and search available inventory listings with filters, sorting, and pagination
 * @route   GET /api/inventory
 * @access  Public
 */
const getAllInventory = asyncHandler(async (req, res) => {
  const result = await inventoryService.listPublicInventory(req.query);

  res.status(200).json({
    success: true,
    message: 'Inventory listings fetched successfully',
    data: result,
  });
});

/**
 * @desc    Get authenticated seller's own inventory listings
 * @route   GET /api/inventory/my-listings
 * @access  Private (Member with seller or both capability)
 */
const getMyListings = asyncHandler(async (req, res) => {
  const result = await inventoryService.listSellerInventory(req.user._id, req.query);

  res.status(200).json({
    success: true,
    message: 'Seller inventory listings fetched successfully',
    data: result,
  });
});

/**
 * @desc    Get single inventory listing details
 * @route   GET /api/inventory/:id
 * @access  Public
 */
const getInventoryById = asyncHandler(async (req, res) => {
  const listing = await inventoryService.getInventoryById(req.params.id);

  res.status(200).json({
    success: true,
    message: 'Inventory listing fetched successfully',
    data: {
      inventory: listing,
    },
  });
});

/**
 * @desc    Update an inventory listing (owner seller only)
 * @route   PUT /api/inventory/:id
 * @access  Private (Owner seller)
 */
const updateInventory = asyncHandler(async (req, res) => {
  const listing = await inventoryService.updateInventory(
    req.params.id,
    req.user._id,
    req.body,
    req.files || []
  );

  try {
    await logActivity({
      user: req.user._id,
      actor: req.user._id,
      type: 'INVENTORY_UPDATED',
      title: 'Inventory listing updated',
      description: `Updated listing "${listing.productName}" (status: ${listing.status}).`,
      relatedEntity: { entityType: 'Inventory', entityId: listing._id },
    });
  } catch (err) {
    // Non-blocking activity log
  }

  res.status(200).json({
    success: true,
    message: 'Inventory listing updated successfully',
    data: {
      inventory: listing,
    },
  });
});

/**
 * @desc    Delete an inventory listing (owner seller only)
 * @route   DELETE /api/inventory/:id
 * @access  Private (Owner seller)
 */
const deleteInventory = asyncHandler(async (req, res) => {
  await inventoryService.deleteInventory(req.params.id, req.user._id);

  res.status(200).json({
    success: true,
    message: 'Inventory listing deleted successfully',
    data: null,
  });
});

module.exports = {
  createInventory,
  getAllInventory,
  getMyListings,
  getInventoryById,
  updateInventory,
  deleteInventory,
};

