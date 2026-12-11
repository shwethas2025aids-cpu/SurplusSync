import { z } from 'zod';

/**
 * Matches TRANSACTION_STATUSES in Backend/models/Transaction.js
 */
export const TRANSACTION_STATUSES = [
  'Confirmed',
  'Preparing',
  'Ready for Pickup',
  'Dispatched',
  'Delivered',
  'Completed',
  'Cancelled',
];

/**
 * Matches SELLER_TRANSITIONS in Backend/controllers/transactionController.js
 */
export const SELLER_TRANSITIONS = {
  Confirmed: ['Preparing', 'Ready for Pickup'],
  Preparing: ['Ready for Pickup', 'Dispatched'],
  'Ready for Pickup': ['Dispatched', 'Delivered'],
  Dispatched: ['Delivered'],
};

/**
 * Matches CANCELLABLE_TRANSACTION_STATUSES & COMPLETABLE_TRANSACTION_STATUSES
 */
export const CANCELLABLE_TRANSACTION_STATUSES = [
  'Confirmed',
  'Preparing',
  'Ready for Pickup',
];

export const COMPLETABLE_TRANSACTION_STATUSES = [
  'Ready for Pickup',
  'Dispatched',
  'Delivered',
];

export const TRANSACTION_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'amount_desc', label: 'Total Amount: High to Low' },
  { value: 'amount_asc', label: 'Total Amount: Low to High' },
];

const optionalPickupFields = {
  location: z.string().trim().max(200, 'Location cannot exceed 200 characters').optional(),
  instructions: z
    .string()
    .trim()
    .max(1000, 'Instructions cannot exceed 1000 characters')
    .optional(),
  scheduledDate: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || !Number.isNaN(new Date(val).getTime()), {
      message: 'Please provide a valid scheduled pickup date',
    }),
  referenceCode: z
    .string()
    .trim()
    .max(100, 'Reference code cannot exceed 100 characters')
    .optional(),
};

export const createTransactionSchema = z.object(optionalPickupFields);

export const updateFulfillmentStatusSchema = z.object({
  status: z.enum(['Preparing', 'Ready for Pickup', 'Dispatched', 'Delivered'], {
    error: 'Please choose a valid fulfillment status',
  }),
  note: z
    .string()
    .trim()
    .max(1000, 'Note cannot exceed 1000 characters')
    .optional()
    .default(''),
  ...optionalPickupFields,
});

export const transactionNoteSchema = z.object({
  note: z
    .string()
    .trim()
    .max(1000, 'Note cannot exceed 1000 characters')
    .optional()
    .default(''),
});

