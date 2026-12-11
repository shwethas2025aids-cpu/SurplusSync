const mongoose = require('mongoose');
const { z } = require('zod');
const { REQUEST_STATUSES } = require('../models/PurchaseRequest');

const objectIdString = z
  .string({ required_error: 'ID is required' })
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), {
    message: 'Invalid ObjectId format',
  });

const createRequestSchema = z.object({
  inventoryId: objectIdString,
  requirementId: objectIdString.optional().nullable(),
  requestedQuantity: z.coerce
    .number({ invalid_type_error: 'Requested quantity must be a valid number' })
    .positive('Requested quantity must be greater than 0'),
  proposedPrice: z.coerce
    .number({ invalid_type_error: 'Proposed price must be a valid number' })
    .positive('Proposed price must be greater than 0'),
  message: z
    .string()
    .trim()
    .max(1000, 'Message cannot exceed 1000 characters')
    .optional()
    .default(''),
});

const respondMessageSchema = z.object({
  message: z
    .string()
    .trim()
    .max(1000, 'Message cannot exceed 1000 characters')
    .optional()
    .default(''),
});

const counterofferSchema = z.object({
  counterOfferPrice: z.coerce
    .number({ invalid_type_error: 'Counteroffer price must be a valid number' })
    .positive('Counteroffer price must be greater than 0'),
  counterOfferQuantity: z.coerce
    .number({ invalid_type_error: 'Counteroffer quantity must be a valid number' })
    .positive('Counteroffer quantity must be greater than 0')
    .optional(),
  message: z
    .string()
    .trim()
    .max(1000, 'Message cannot exceed 1000 characters')
    .optional()
    .default(''),
});

const requestQuerySchema = z.object({
  status: z.enum(REQUEST_STATUSES).optional(),
  requirementId: objectIdString.optional(),
  inventoryId: objectIdString.optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

module.exports = {
  createRequestSchema,
  respondMessageSchema,
  counterofferSchema,
  requestQuerySchema,
};

