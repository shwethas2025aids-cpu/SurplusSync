const mongoose = require('mongoose');
const { Notification } = require('../models/Notification');

/**
 * Register real-time notification socket listeners for an authenticated socket.
 * All actions strictly scope queries to `socket.userId` so users cannot alter others' notifications.
 */
function registerNotificationSocket(io, socket) {
  socket.on('notification:mark_read', async (payload = {}, callback) => {
    try {
      const { notificationId } = payload;
      if (!notificationId || !mongoose.Types.ObjectId.isValid(notificationId)) {
        if (typeof callback === 'function') {
          callback({ success: false, message: 'Invalid notification ID' });
        }
        return;
      }

      const updated = await Notification.findOneAndUpdate(
        { _id: notificationId, recipient: socket.userId },
        { $set: { isRead: true, readAt: new Date() } },
        { returnDocument: 'after' }
      );

      if (!updated) {
        if (typeof callback === 'function') {
          callback({ success: false, message: 'Notification not found' });
        }
        return;
      }

      io.to(`user:${socket.userId}`).emit('notification:read', {
        notificationId: String(updated._id),
        readAt: updated.readAt,
      });

      if (typeof callback === 'function') {
        callback({ success: true, notification: updated });
      }
    } catch (error) {
      if (typeof callback === 'function') {
        callback({ success: false, message: 'Failed to mark notification as read' });
      }
    }
  });

  socket.on('notification:mark_all_read', async (callback) => {
    try {
      const now = new Date();
      await Notification.updateMany(
        { recipient: socket.userId, isRead: false },
        { $set: { isRead: true, readAt: now } }
      );

      io.to(`user:${socket.userId}`).emit('notification:all_read', { readAt: now });

      if (typeof callback === 'function') {
        callback({ success: true, readAt: now });
      }
    } catch (error) {
      if (typeof callback === 'function') {
        callback({ success: false, message: 'Failed to mark all notifications as read' });
      }
    }
  });
}

module.exports = {
  registerNotificationSocket,
};

