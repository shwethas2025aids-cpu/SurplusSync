const { Notification } = require('../models/Notification');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorMiddleware');
const { emitToUser } = require('../sockets/socketManager');

/**
 * @desc    Get paginated notifications for the authenticated user
 * @route   GET /api/notifications
 * @access  Private
 */
const getMyNotifications = asyncHandler(async (req, res) => {
  const { isRead, type, page = 1, limit = 20 } = req.query;

  const filter = { recipient: req.user._id };
  if (isRead !== undefined) filter.isRead = isRead;
  if (type) filter.type = type;

  const skip = (page - 1) * limit;

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: req.user._id, isRead: false }),
  ]);

  res.status(200).json({
    success: true,
    message: 'Notifications fetched successfully',
    data: {
      items,
      unreadCount,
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
 * @desc    Mark a single notification as read (owner only)
 * @route   PUT /api/notifications/:id/read
 * @route   PATCH /api/notifications/:id/read
 * @access  Private
 */
const markNotificationAsRead = asyncHandler(async (req, res) => {
  const existing = await Notification.findById(req.params.id);
  if (!existing) {
    throw new AppError('Notification not found', 404);
  }

  if (existing.recipient.toString() !== req.user._id.toString()) {
    throw new AppError('You are not authorized to update another user’s notification.', 403);
  }

  if (!existing.isRead) {
    existing.isRead = true;
    existing.readAt = new Date();
    await existing.save();

    emitToUser(req.user._id, 'notification:read', {
      notificationId: String(existing._id),
      readAt: existing.readAt,
    });
  }

  res.status(200).json({
    success: true,
    message: 'Notification marked as read',
    data: {
      notification: existing,
    },
  });
});

/**
 * @desc    Mark all notifications as read for the authenticated user
 * @route   PUT /api/notifications/read-all
 * @route   PATCH /api/notifications/read-all
 * @access  Private
 */
const markAllNotificationsAsRead = asyncHandler(async (req, res) => {
  const now = new Date();
  const result = await Notification.updateMany(
    { recipient: req.user._id, isRead: false },
    { $set: { isRead: true, readAt: now } }
  );

  emitToUser(req.user._id, 'notification:all_read', { readAt: now });

  res.status(200).json({
    success: true,
    message: 'All notifications marked as read',
    data: {
      modifiedCount: result.modifiedCount || 0,
      readAt: now,
    },
  });
});

module.exports = {
  getMyNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
};

