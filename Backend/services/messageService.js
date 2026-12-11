const User = require('../models/User');
const { Message, buildConversationKey } = require('../models/Message');
const { AppError } = require('../middleware/errorMiddleware');
const { createNotification } = require('./notificationService');
const { logActivity } = require('./activityService');

const USER_CHAT_FIELDS = 'businessName ownerName location logo isActive';

/**
 * Validate receiver, persist a private message in MongoDB, emit it to both users' private rooms,
 * and create a real-time NEW_MESSAGE notification + activity entry.
 */
async function sendPrivateMessage({
  sender,
  receiverId,
  content,
  relatedRequestId = null,
  relatedInventoryId = null,
  emitFn = null,
}) {
  if (String(sender._id) === String(receiverId)) {
    throw new AppError('You cannot send a private message to yourself.', 400);
  }

  const receiver = await User.findById(receiverId).select(USER_CHAT_FIELDS);
  if (!receiver) {
    throw new AppError('Recipient business account not found.', 404);
  }

  if (!receiver.isActive) {
    throw new AppError('Cannot send messages to a deactivated business account.', 403);
  }

  const conversationKey = buildConversationKey(sender._id, receiver._id);

  const message = await Message.create({
    sender: sender._id,
    receiver: receiver._id,
    conversationKey,
    content: content.trim(),
    relatedRequest: relatedRequestId || null,
    relatedInventory: relatedInventoryId || null,
  });

  await message.populate([
    { path: 'sender', select: 'businessName ownerName location logo' },
    { path: 'receiver', select: 'businessName ownerName location logo' },
  ]);

  // Emit message to receiver and sender's private rooms (lazy require avoids circular import)
  const emitToUser = emitFn || require('../sockets/socketManager').emitToUser;
  emitToUser(receiver._id, 'message:new', { message });
  emitToUser(sender._id, 'message:sent', { message });

  try {
    await Promise.all([
      createNotification({
        recipient: receiver._id,
        type: 'NEW_MESSAGE',
        title: `New message from ${sender.businessName}`,
        message: message.content.slice(0, 120),
        relatedEntity: {
          entityType: 'Message',
          entityId: message._id,
        },
      }),
      logActivity({
        user: sender._id,
        actor: sender._id,
        type: 'NEW_MESSAGE',
        title: `Message sent to ${receiver.businessName}`,
        description: `Sent a private message to ${receiver.businessName}.`,
        relatedEntity: {
          entityType: 'Message',
          entityId: message._id,
        },
      }),
    ]);
  } catch (sideEffectError) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('Failed to record message notification/activity:', sideEffectError.message);
    }
  }

  return message;
}

module.exports = {
  sendPrivateMessage,
};

