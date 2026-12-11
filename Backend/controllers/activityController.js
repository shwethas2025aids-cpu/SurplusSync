const { Activity } = require('../models/Activity');
const asyncHandler = require('../utils/asyncHandler');

/**
 * @desc    Get paginated activity feed for the authenticated user
 * @route   GET /api/activities
 * @access  Private
 */
const getMyActivities = asyncHandler(async (req, res) => {
  const { type, page = 1, limit = 20 } = req.query;

  const filter = { user: req.user._id };
  if (type) {
    filter.type = type;
  }

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Activity.find(filter)
      .populate('actor', 'businessName ownerName location logo')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Activity.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    message: 'Activity feed fetched successfully',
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
  getMyActivities,
};

