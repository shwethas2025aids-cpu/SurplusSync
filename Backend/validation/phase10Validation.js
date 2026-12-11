const mongoose = require('mongoose');
const { z } = require('zod');

const objectIdString = z
  .string({ required_error: 'ID is required' })
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), {
    message: 'Invalid ID format',
  });

const createReviewSchema = z.object({
  transactionId: objectIdString,
  rating: z.coerce
    .number({ invalid_type_error: 'Rating must be a number' })
    .int('Rating must be a whole number between 1 and 5')
    .min(1, 'Rating must be at least 1')
    .max(5, 'Rating cannot exceed 5'),
  comment: z
    .string({ required_error: 'Review comment is required' })
    .trim()
    .min(3, 'Review comment must be at least 3 characters')
    .max(1000, 'Review comment cannot exceed 1000 characters'),
});

const moderateReviewSchema = z.object({
  isHidden: z.boolean({ required_error: 'isHidden boolean is required' }),
  moderationNote: z
    .string()
    .trim()
    .max(500, 'Moderation note cannot exceed 500 characters')
    .optional()
    .default(''),
});

const adminUserStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'isActive boolean is required' }),
  reason: z.string().trim().max(500).optional().default(''),
});

const adminListQuerySchema = z.object({
  search: z.string().trim().max(100, 'Search term too long').optional(),
  role: z.enum(['member', 'admin']).optional(),
  tradingRole: z.enum(['buyer', 'seller', 'both']).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  status: z.string().trim().max(50).optional(),
  category: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

const analyticsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).optional().default(30),
});

module.exports = {
  createReviewSchema,
  moderateReviewSchema,
  adminUserStatusSchema,
  adminListQuerySchema,
  analyticsQuerySchema,
};

