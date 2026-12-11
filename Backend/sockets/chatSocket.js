const mongoose = require('mongoose');
const { sendMessageSchema } = require('../validation/messageValidation');
const { sendPrivateMessage } = require('../services/messageService');

/**
 * Register real-time private messaging socket handlers for an authenticated socket.
 * Always derives sender strictly from `socket.user` and ignores any client-supplied senderId.
 */
function registerChatSocket(io, socket) {
  socket.on('message:send', async (payload = {}, callback) => {
    try {
      const parsed = sendMessageSchema.safeParse(payload);
      if (!parsed.success) {
        const message = parsed.error.issues[0]?.message || 'Invalid message payload';
        if (typeof callback === 'function') {
          callback({ success: false, message });
        }
        return;
      }

      const message = await sendPrivateMessage({
        sender: socket.user,
        receiverId: parsed.data.receiverId,
        content: parsed.data.content,
        relatedRequestId: parsed.data.relatedRequestId,
        relatedInventoryId: parsed.data.relatedInventoryId,
        emitFn: (userId, eventName, data) => {
          io.to(`user:${String(userId)}`).emit(eventName, data);
        },
      });

      if (typeof callback === 'function') {
        callback({ success: true, message });
      }
    } catch (error) {
      if (typeof callback === 'function') {
        callback({ success: false, message: error.message || 'Failed to send message' });
      }
    }
  });

  socket.on('message:typing', (payload = {}) => {
    const { receiverId, isTyping } = payload;
    if (!receiverId || !mongoose.Types.ObjectId.isValid(receiverId)) {
      return;
    }
    if (String(receiverId) === socket.userId) {
      return;
    }

    io.to(`user:${String(receiverId)}`).emit('message:typing', {
      fromUserId: socket.userId,
      isTyping: Boolean(isTyping),
    });
  });
}

module.exports = {
  registerChatSocket,
};

