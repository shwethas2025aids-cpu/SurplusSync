const express = require('express');
const {
  sendMessage,
  getConversations,
  getConversationWithUser,
} = require('../controllers/messageController');
const { protect } = require('../middleware/authMiddleware');
const { validate, validateObjectId } = require('../middleware/validateMiddleware');
const { sendMessageSchema, paginationQuerySchema } = require('../validation/messageValidation');

const router = express.Router();

router.use(protect);

// Declared before /:userId
router.get('/conversations', getConversations);
router.get(
  '/:userId',
  validateObjectId('userId'),
  validate(paginationQuerySchema, 'query'),
  getConversationWithUser
);
router.post('/', validate(sendMessageSchema), sendMessage);

module.exports = router;

