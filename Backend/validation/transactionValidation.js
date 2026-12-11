const mongoose = require('mongoose');
const { z } = require('zod');
const { TRANSACTION_STATUSES } = require('../models/Transaction');

const objectIdString = z
  .string({ required_error: 'ID is required' })
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), {
    message: 'Invalid ObjectId format',
  });

const createTransactionSchema = z.object({
  purchaseRequestId: objectIdString,
  pickupDetails: z
    .object({
      location: z.string().trim().max(200).optional(),
      instructions: z.string().trim().max(1000).optional(),
      scheduledDate: z.coerce.date().optional(),
      referenceCode: z.string().trim().max(100).optional(),
    })
    .optional(),
});

const updateTransactionStatusSchema = z.object({
  status: z.enum(['Preparing', 'Ready for Pickup', 'Dispatched', 'Delivered']),
  note: z.string().trim().max(1000).optional().default(''),
  pickupDetails: z
    .object({
      location: z.string().trim().max(200).optional(),
      instructions: z.string().trim().max(1000).optional(),
      scheduledDate: z.coerce.date().optional(),
      referenceCode: z.string().trim().max(100).optional(),
    })
    .optional(),
});

const transactionNoteSchema = z.object({
  note: z.string().trim().max(1000).optional().default(''),
  reason: z.string().trim().max(1000).optional().default(''),
});

const transactionQuerySchema = z.object({
  status: z.enum(TRANSACTION_STATUSES).optional(),
  role: z.enum(['buyer', 'seller']).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

module.exports = {
  createTransactionSchema,
  updateTransactionStatusSchema,
  transactionNoteSchema,
  transactionQuerySchema,
};

