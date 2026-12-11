const express = require('express');
const {
  addToWatchlist,
  getWatchlist,
  removeFromWatchlist,
} = require('../controllers/watchlistController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles, authorizeTradingCapability } = require('../middleware/roleMiddleware');
const { validate, validateObjectId } = require('../middleware/validateMiddleware');
const { paginationQuerySchema } = require('../validation/messageValidation');

const router = express.Router();

router.use(protect, authorizeRoles('member'), authorizeTradingCapability('buyer'));

router.get('/', validate(paginationQuerySchema, 'query'), getWatchlist);
router.post('/:inventoryId', validateObjectId('inventoryId'), addToWatchlist);
router.delete('/:inventoryId', validateObjectId('inventoryId'), removeFromWatchlist);

module.exports = router;

