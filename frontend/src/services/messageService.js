import api from './api';

/**
 * Fetch all private conversations involving the authenticated user.
 * @route GET /api/messages/conversations
 */
export async function getConversations() {
  const response = await api.get('/messages/conversations');
  return response.data;
}

/**
 * Fetch paginated message history between the authenticated user and another user.
 * Backend automatically marks incoming unread messages from `userId` as read.
 * @route GET /api/messages/:userId
 */
export async function getConversationWithUser(userId, params = { page: 1, limit: 20 }) {
  const response = await api.get(`/messages/${userId}`, { params });
  return response.data;
}

/**
 * Send a private message via REST endpoint (fallback / explicit send).
 * Backend derives sender strictly from JWT authentication.
 * @route POST /api/messages
 */
export async function sendMessageRest(payload) {
  const body = {
    receiverId: payload.receiverId,
    content: payload.content,
  };
  if (payload.relatedRequestId) body.relatedRequestId = payload.relatedRequestId;
  if (payload.relatedInventoryId) body.relatedInventoryId = payload.relatedInventoryId;

  const response = await api.post('/messages', body);
  return response.data;
}

