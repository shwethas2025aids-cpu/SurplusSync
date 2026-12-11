import { z } from 'zod';

/**
 * Matches REQUEST_STATUSES in Backend/models/PurchaseRequest.js
 */
export const REQUEST_STATUSES = [
  'Pending',
  'Accepted',
  'Rejected',
  'Counter Offered',
  'Buyer Confirmed',
  'Cancelled',
  'Expired',
  'Completed',
];

export const REQUEST_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'amount_desc', label: 'Total Amount: High to Low' },
  { value: 'amount_asc', label: 'Total Amount: Low to High' },
];

export const createPurchaseRequestSchema = z.object({
  requirementId: z.string().trim().optional().nullable(),
  requestedQuantity: z.coerce
    .number({ error: 'Requested quantity must be a valid number' })
    .positive('Requested quantity must be greater than 0'),
  proposedPrice: z.coerce
    .number({ error: 'Proposed unit price must be a valid number' })
    .positive('Proposed unit price must be greater than 0'),
  message: z
    .string()
    .trim()
    .max(1000, 'Message cannot exceed 1000 characters')
    .optional()
    .default(''),
});

export const counterofferSchema = z.object({
  counterOfferPrice: z.coerce
    .number({ error: 'Counteroffer price must be a valid number' })
    .positive('Counteroffer price must be greater than 0'),
  counterOfferQuantity: z.preprocess(
    (val) => (val === '' || val === null || val === undefined ? undefined : val),
    z.coerce
      .number({ error: 'Counteroffer quantity must be a valid number' })
      .positive('Counteroffer quantity must be greater than 0')
      .optional()
  ),
  message: z
    .string()
    .trim()
    .max(1000, 'Message cannot exceed 1000 characters')
    .optional()
    .default(''),
});

export const actionMessageSchema = z.object({
  message: z
    .string()
    .trim()
    .max(1000, 'Message cannot exceed 1000 characters')
    .optional()
    .default(''),
});

