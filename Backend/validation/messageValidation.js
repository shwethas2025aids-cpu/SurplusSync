const mongoose = require('mongoose');
const { z } = require('zod');

const objectIdString = z
  .string({ required_error: 'User ID is required' })
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), {
    message: 'Invalid ID format',
  });

const sendMessageSchema = z.object({
  receiverId: objectIdString,
  content: z
    .string({ required_error: 'Message content is required' })
    .trim()
    .min(1, 'Message content cannot be empty')
    .max(2000, 'Message content cannot exceed 2000 characters'),
  relatedRequestId: objectIdString.optional().nullable(),
  relatedInventoryId: objectIdString.optional().nullable(),
});

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

const notificationQuerySchema = paginationQuerySchema.extend({
  isRead: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  type: z.string().trim().optional(),
});

const activityQuerySchema = paginationQuerySchema.extend({
  type: z.string().trim().optional(),
});

module.exports = {
  sendMessageSchema,
  paginationQuerySchema,
  notificationQuerySchema,
  activityQuerySchema,
};

