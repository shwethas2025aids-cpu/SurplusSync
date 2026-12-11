const asyncHandler = require('../utils/asyncHandler');
const aiService = require('../services/aiService');

/**
 * @desc    Improve an inventory listing description (advisory only)
 * @route   POST /api/ai/improve-description
 * @route   POST /api/ai/suggest-description
 * @access  Private (Member with seller or both capability)
 */
const improveDescription = asyncHandler(async (req, res) => {
  const result = await aiService.improveInventoryDescription(req.body);

  res.status(200).json({
    success: true,
    message: 'Inventory description suggestions generated successfully',
    data: result,
  });
});

/**
 * @desc    Summarize an inventory listing concisely
 * @route   POST /api/ai/summarize-inventory
 * @access  Private (Member with seller or both capability)
 */
const summarizeInventory = asyncHandler(async (req, res) => {
  const result = await aiService.summarizeInventory(req.body);

  res.status(200).json({
    success: true,
    message: 'Inventory summary generated successfully',
    data: result,
  });
});

/**
 * @desc    Suggest B2B categories for an inventory item (advisory only)
 * @route   POST /api/ai/suggest-category
 * @access  Private (Member with seller or both capability)
 */
const suggestCategory = asyncHandler(async (req, res) => {
  const result = await aiService.suggestInventoryCategory(req.body);

  res.status(200).json({
    success: true,
    message: 'Category suggestions generated successfully',
    data: result,
  });
});

/**
 * @desc    Summarize a buyer requirement into structured sourcing points
 * @route   POST /api/ai/summarize-requirement
 * @access  Private (Member with buyer or both capability)
 */
const summarizeRequirement = asyncHandler(async (req, res) => {
  const result = await aiService.summarizeRequirement(req.body);

  res.status(200).json({
    success: true,
    message: 'Requirement summary generated successfully',
    data: result,
  });
});

/**
 * @desc    Generate structured advisory improvements for a listing
 * @route   POST /api/ai/listing-suggestions
 * @access  Private (Member with seller or both capability)
 */
const listingSuggestions = asyncHandler(async (req, res) => {
  const result = await aiService.generateListingSuggestions(req.body);

  res.status(200).json({
    success: true,
    message: 'Listing suggestions generated successfully',
    data: result,
  });
});

/**
 * @desc    Ask the general SurplusSync B2B marketplace assistant
 * @route   POST /api/ai/assistant
 * @access  Private (Authenticated member or admin)
 */
const assistant = asyncHandler(async (req, res) => {
  const result = await aiService.askPlatformAssistant(req.body);

  res.status(200).json({
    success: true,
    message: 'Assistant response generated successfully',
    data: result,
  });
});

module.exports = {
  improveDescription,
  summarizeInventory,
  suggestCategory,
  summarizeRequirement,
  listingSuggestions,
  assistant,
};

