const { BuyerRequirement } = require('../models/BuyerRequirement');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorMiddleware');
const { logActivity } = require('../services/activityService');

const SORT_MAP = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  date_asc: { requiredByDate: 1 },
};

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * @desc    Create a new buyer requirement
 * @route   POST /api/requirements
 * @access  Private (Member with buyer or both capability)
 */
const createRequirement = asyncHandler(async (req, res) => {
  const payload = { ...req.body };

  if (payload.targetPrice === undefined && payload.maximumBudget !== undefined) {
    payload.targetPrice = Number((payload.maximumBudget / payload.requiredQuantity).toFixed(2));
  }
  if (payload.maximumBudget === undefined && payload.targetPrice !== undefined) {
    payload.maximumBudget = Number((payload.targetPrice * payload.requiredQuantity).toFixed(2));
  }

  const requirement = await BuyerRequirement.create({
    ...payload,
    buyer: req.user._id,
    fulfilledQuantity: 0,
    remainingQuantity: payload.requiredQuantity,
  });

  try {
    await logActivity({
      user: req.user._id,
      actor: req.user._id,
      type: 'REQUIREMENT_CREATED',
      title: 'Buyer requirement created',
      description: `Posted requirement for ${requirement.requiredQuantity} ${requirement.unit} of "${requirement.productName}".`,
      relatedEntity: { entityType: 'BuyerRequirement', entityId: requirement._id },
    });
  } catch (err) {
    // Non-blocking activity log
  }

  res.status(201).json({
    success: true,
    message: 'Buyer requirement created successfully',
    data: {
      requirement,
    },
  });
});

/**
 * @desc    Get authenticated buyer's own requirements
 * @route   GET /api/requirements
 * @route   GET /api/requirements/my-requirements
 * @access  Private (Member with buyer or both capability)
 */
const getMyRequirements = asyncHandler(async (req, res) => {
  const { search, category, status, sortBy = 'newest', page = 1, limit = 10 } = req.query;

  const filter = { buyer: req.user._id };
  if (status) filter.status = status;
  if (category) filter.category = new RegExp(`^${escapeRegex(category)}$`, 'i');
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ productName: regex }, { description: regex }, { category: regex }];
  }

  const skip = (page - 1) * limit;
  const sort = SORT_MAP[sortBy] || SORT_MAP.newest;

  const [items, total] = await Promise.all([
    BuyerRequirement.find(filter).sort(sort).skip(skip).limit(limit),
    BuyerRequirement.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    message: 'Buyer requirements fetched successfully',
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
 * @desc    Get a single buyer requirement (owner buyer only)
 * @route   GET /api/requirements/:id
 * @access  Private (Owner buyer)
 */
const getRequirementById = asyncHandler(async (req, res) => {
  const requirement = await BuyerRequirement.findById(req.params.id);
  if (!requirement) {
    throw new AppError('Buyer requirement not found', 404);
  }

  if (requirement.buyer.toString() !== req.user._id.toString()) {
    throw new AppError('You are not authorized to view another buyer’s private requirement.', 403);
  }

  res.status(200).json({
    success: true,
    message: 'Buyer requirement fetched successfully',
    data: {
      requirement,
    },
  });
});

/**
 * @desc    Update or close a buyer requirement (owner buyer only)
 * @route   PUT /api/requirements/:id
 * @access  Private (Owner buyer)
 */
const updateRequirement = asyncHandler(async (req, res) => {
  const requirement = await BuyerRequirement.findById(req.params.id);
  if (!requirement) {
    throw new AppError('Buyer requirement not found', 404);
  }

  if (requirement.buyer.toString() !== req.user._id.toString()) {
    throw new AppError('You are not authorized to modify another buyer’s requirement.', 403);
  }

  if (requirement.status === 'Fulfilled') {
    throw new AppError('Fulfilled requirements cannot be modified.', 400);
  }

  if (
    req.body.requiredQuantity !== undefined &&
    req.body.requiredQuantity < requirement.fulfilledQuantity
  ) {
    throw new AppError(
      `Required quantity (${req.body.requiredQuantity}) cannot be less than already fulfilled quantity (${requirement.fulfilledQuantity}).`,
      400
    );
  }

  const updatableFields = [
    'productName',
    'category',
    'description',
    'requiredQuantity',
    'unit',
    'targetPrice',
    'maximumBudget',
    'preferredLocation',
    'maxDistanceKm',
    'minimumCondition',
    'requiredByDate',
    'status',
  ];

  for (const field of updatableFields) {
    if (req.body[field] !== undefined) {
      requirement[field] = req.body[field];
    }
  }

  // Keep targetPrice and maximumBudget synchronized when one is changed
  if (req.body.targetPrice !== undefined && req.body.maximumBudget === undefined) {
    requirement.maximumBudget = Number(
      (requirement.targetPrice * requirement.requiredQuantity).toFixed(2)
    );
  } else if (req.body.maximumBudget !== undefined && req.body.targetPrice === undefined) {
    requirement.targetPrice = Number(
      (requirement.maximumBudget / requirement.requiredQuantity).toFixed(2)
    );
  }

  await requirement.save();

  try {
    await logActivity({
      user: req.user._id,
      actor: req.user._id,
      type: 'REQUIREMENT_UPDATED',
      title: 'Buyer requirement updated',
      description: `Updated requirement "${requirement.productName}" (status: ${requirement.status}).`,
      relatedEntity: { entityType: 'BuyerRequirement', entityId: requirement._id },
    });
  } catch (err) {
    // Non-blocking activity log
  }

  res.status(200).json({
    success: true,
    message: 'Buyer requirement updated successfully',
    data: {
      requirement,
    },
  });
});

/**
 * @desc    Delete a buyer requirement (owner buyer only)
 * @route   DELETE /api/requirements/:id
 * @access  Private (Owner buyer)
 */
const deleteRequirement = asyncHandler(async (req, res) => {
  const requirement = await BuyerRequirement.findById(req.params.id);
  if (!requirement) {
    throw new AppError('Buyer requirement not found', 404);
  }

  if (requirement.buyer.toString() !== req.user._id.toString()) {
    throw new AppError('You are not authorized to delete another buyer’s requirement.', 403);
  }

  if (requirement.fulfilledQuantity > 0) {
    throw new AppError(
      'Cannot delete a requirement that already has fulfilled contributions. Close it instead.',
      400
    );
  }

  await requirement.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Buyer requirement deleted successfully',
    data: null,
  });
});

module.exports = {
  createRequirement,
  getMyRequirements,
  getRequirementById,
  updateRequirement,
  deleteRequirement,
};

