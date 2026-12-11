const User = require('../models/User');
const { Message, buildConversationKey } = require('../models/Message');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorMiddleware');
const { sendPrivateMessage } = require('../services/messageService');

/**
 * @desc    Send a private message to another active business user
 * @route   POST /api/messages
 * @access  Private
 */
const sendMessage = asyncHandler(async (req, res) => {
  const { receiverId, content, relatedRequestId, relatedInventoryId } = req.body;

  const message = await sendPrivateMessage({
    sender: req.user,
    receiverId,
    content,
    relatedRequestId,
    relatedInventoryId,
  });

  res.status(201).json({
    success: true,
    message: 'Message sent successfully',
    data: {
      message,
    },
  });
});

/**
 * @desc    List authenticated user's private conversations with latest message and unread counts
 * @route   GET /api/messages/conversations
 * @access  Private
 */
const getConversations = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const recentMessages = await Message.find({
    $or: [{ sender: userId }, { receiver: userId }],
  })
    .sort({ createdAt: -1 })
    .populate([
      { path: 'sender', select: 'businessName ownerName location logo isActive' },
      { path: 'receiver', select: 'businessName ownerName location logo isActive' },
    ]);

  const conversationMap = new Map();

  for (const msg of recentMessages) {
    const key = msg.conversationKey;
    const isSenderMe = msg.sender._id.toString() === userId.toString();
    const partner = isSenderMe ? msg.receiver : msg.sender;

    if (!conversationMap.has(key)) {
      conversationMap.set(key, {
        conversationKey: key,
        participant: partner,
        lastMessage: {
          _id: msg._id,
          content: msg.content,
          sender: msg.sender._id,
          receiver: msg.receiver._id,
          isRead: msg.isRead,
          createdAt: msg.createdAt,
        },
        unreadCount: 0,
      });
    }

    if (!isSenderMe && !msg.isRead) {
      conversationMap.get(key).unreadCount += 1;
    }
  }

  const conversations = Array.from(conversationMap.values());

  res.status(200).json({
    success: true,
    message: 'Conversations fetched successfully',
    data: {
      conversations,
    },
  });
});

/**
 * @desc    Get paginated message history between the authenticated user and another user
 * @route   GET /api/messages/:userId
 * @access  Private (Conversation participants only)
 */
const getConversationWithUser = asyncHandler(async (req, res) => {
  const targetUserId = req.params.userId;

  if (String(req.user._id) === String(targetUserId)) {
    throw new AppError('Cannot open a private conversation with yourself.', 400);
  }

  const targetUser = await User.findById(targetUserId).select(
    'businessName ownerName location logo isActive'
  );
  if (!targetUser) {
    throw new AppError('User not found', 404);
  }

  const { page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;
  const conversationKey = buildConversationKey(req.user._id, targetUserId);

  // Scoped strictly to conversationKey between authenticated user and targetUserId
  const [items, total] = await Promise.all([
    Message.find({ conversationKey })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate([
        { path: 'sender', select: 'businessName ownerName location logo' },
        { path: 'receiver', select: 'businessName ownerName location logo' },
      ]),
    Message.countDocuments({ conversationKey }),
  ]);

  // Mark incoming messages from targetUser as read
  await Message.updateMany(
    {
      conversationKey,
      sender: targetUserId,
      receiver: req.user._id,
      isRead: false,
    },
    { $set: { isRead: true, readAt: new Date() } }
  );

  res.status(200).json({
    success: true,
    message: 'Conversation history fetched successfully',
    data: {
      participant: targetUser,
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    },
  });
});

module.exports = {
  sendMessage,
  getConversations,
  getConversationWithUser,
};

