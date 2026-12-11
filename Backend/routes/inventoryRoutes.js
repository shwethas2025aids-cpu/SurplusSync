const express = require('express');
const {
  createInventory,
  getAllInventory,
  getMyListings,
  getInventoryById,
  updateInventory,
  deleteInventory,
} = require('../controllers/inventoryController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles, authorizeTradingCapability } = require('../middleware/roleMiddleware');
const { validate, validateObjectId } = require('../middleware/validateMiddleware');
const { uploadInventoryImages } = require('../middleware/uploadMiddleware');
const {
  createInventorySchema,
  updateInventorySchema,
  inventoryQuerySchema,
} = require('../validation/inventoryValidation');

const router = express.Router();

// Seller's own inventory list (declared before /:id)
router.get(
  '/my-listings',
  protect,
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  validate(inventoryQuerySchema, 'query'),
  getMyListings
);

// Public / buyer inventory browsing and search
router.get('/', validate(inventoryQuerySchema, 'query'), getAllInventory);
router.get('/:id', validateObjectId('id'), getInventoryById);

// Seller-only inventory mutations
router.post(
  '/',
  protect,
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  uploadInventoryImages,
  validate(createInventorySchema),
  createInventory
);

router.put(
  '/:id',
  protect,
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  validateObjectId('id'),
  uploadInventoryImages,
  validate(updateInventorySchema),
  updateInventory
);

router.delete(
  '/:id',
  protect,
  authorizeRoles('member'),
  authorizeTradingCapability('seller'),
  validateObjectId('id'),
  deleteInventory
);

module.exports = router;

