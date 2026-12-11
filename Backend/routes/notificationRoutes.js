const express = require('express');
const {
  getMyNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} = require('../controllers/notificationController');
const { protect } = require('../middleware/authMiddleware');
const { validate, validateObjectId } = require('../middleware/validateMiddleware');
const { notificationQuerySchema } = require('../validation/messageValidation');

const router = express.Router();

router.use(protect);

router.get('/', validate(notificationQuerySchema, 'query'), getMyNotifications);

// Declared before /:id/read
router.put('/read-all', markAllNotificationsAsRead);
router.patch('/read-all', markAllNotificationsAsRead);

router.put('/:id/read', validateObjectId('id'), markNotificationAsRead);
router.patch('/:id/read', validateObjectId('id'), markNotificationAsRead);

module.exports = router;

