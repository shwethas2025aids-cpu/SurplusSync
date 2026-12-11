import { z } from 'zod';

/**
 * Matches sendMessageSchema in Backend/validation/messageValidation.js
 */
export const sendMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(2000, 'Message cannot exceed 2000 characters'),
});

/**
 * Matches ACTIVITY_TYPES in Backend/models/Activity.js
 */
export const ACTIVITY_TYPES = [
  'INVENTORY_CREATED',
  'INVENTORY_UPDATED',
  'REQUIREMENT_CREATED',
  'REQUIREMENT_UPDATED',
  'REQUEST_SENT',
  'REQUEST_ACCEPTED',
  'REQUEST_REJECTED',
  'COUNTER_OFFER_SUBMITTED',
  'RESERVATION_CONFIRMED',
  'RESERVATION_CANCELLED',
  'RESERVATION_EXPIRED',
  'TRANSACTION_CREATED',
  'TRANSACTION_UPDATED',
  'TRANSACTION_COMPLETED',
  'TRANSACTION_CANCELLED',
  'NEW_MESSAGE',
  'REVIEW_SUBMITTED',
  'REVIEW_MODERATED',
  'INVENTORY_ALERT',
  'ACCOUNT_STATUS_CHANGED',
];

