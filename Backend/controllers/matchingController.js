const asyncHandler = require('../utils/asyncHandler');
const matchingService = require('../services/matchingService');

/**
 * @desc    Find ranked matching inventory listings for a buyer requirement
 * @route   GET /api/matching/requirement/:requirementId
 * @route   GET /api/matching/:requirementId
 * @access  Private (Owner buyer)
 */
const getMatchesForRequirement = asyncHandler(async (req, res) => {
  const result = await matchingService.findMatchesForRequirement(
    req.params.requirementId,
    req.user._id,
    req.query
  );

  res.status(200).json({
    success: true,
    message: 'Matching inventory listings calculated successfully',
    data: result,
  });
});

/**
 * @desc    Find ranked matching buyer requirements for a seller's inventory listing
 * @route   GET /api/matching/inventory/:inventoryId
 * @access  Private (Owner seller)
 */
const getMatchesForInventory = asyncHandler(async (req, res) => {
  const result = await matchingService.findMatchesForInventory(
    req.params.inventoryId,
    req.user._id,
    req.query
  );

  res.status(200).json({
    success: true,
    message: 'Matching buyer requirements calculated successfully',
    data: result,
  });
});

module.exports = {
  getMatchesForRequirement,
  getMatchesForInventory,
};

