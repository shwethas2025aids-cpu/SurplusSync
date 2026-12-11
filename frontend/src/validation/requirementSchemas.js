import { z } from 'zod';
import { INVENTORY_CONDITIONS } from './inventorySchemas.js';

/**
 * Matches REQUIREMENT_STATUSES in Backend/models/BuyerRequirement.js
 */
export const REQUIREMENT_STATUSES = [
  'Open',
  'Partially Fulfilled',
  'Fulfilled',
  'Closed',
  'Expired',
];

/**
 * Matches sortBy enum in Backend/validation/requirementValidation.js
 */
export const REQUIREMENT_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'date_asc', label: 'Earliest Required-By Date' },
];

/**
 * Matches matchingQuerySchema sortBy enum in Backend/validation/requirementValidation.js
 */
export const MATCHING_SORT_OPTIONS = [
  { value: 'score_desc', label: 'Highest Match Score' },
  { value: 'price_asc', label: 'Lowest Price' },
  { value: 'price_desc', label: 'Highest Price' },
  { value: 'quantity_desc', label: 'Highest Available Stock' },
];

const optionalPositiveNumber = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? undefined : val),
  z.coerce
    .number({ error: 'Must be a valid number' })
    .positive('Value must be greater than 0')
    .optional()
);

const baseRequirementFields = {
  productName: z
    .string()
    .trim()
    .min(2, 'Product name must be at least 2 characters')
    .max(150, 'Product name cannot exceed 150 characters'),
  category: z
    .string()
    .trim()
    .min(2, 'Category must be at least 2 characters')
    .max(100, 'Category cannot exceed 100 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(2000, 'Description cannot exceed 2000 characters'),
  requiredQuantity: z.coerce
    .number({ error: 'Required quantity must be a valid number' })
    .positive('Required quantity must be greater than 0'),
  unit: z
    .string()
    .trim()
    .min(1, 'Unit is required')
    .max(30, 'Unit cannot exceed 30 characters'),
  targetPrice: optionalPositiveNumber,
  maximumBudget: optionalPositiveNumber,
  preferredLocation: z
    .string()
    .trim()
    .min(2, 'Preferred location must be at least 2 characters')
    .max(150, 'Preferred location cannot exceed 150 characters'),
  maxDistanceKm: z.preprocess(
    (val) => (val === '' || val === null || val === undefined ? 100 : val),
    z.coerce
      .number({ error: 'Maximum distance must be a valid number' })
      .min(0, 'Maximum distance cannot be negative')
  ),
  minimumCondition: z.enum(INVENTORY_CONDITIONS, {
    error: 'Please select a valid minimum condition',
  }),
};

export const createRequirementSchema = z
  .object({
    ...baseRequirementFields,
    requiredByDate: z
      .string()
      .trim()
      .min(1, 'Required-by date is required')
      .refine((val) => !Number.isNaN(new Date(val).getTime()), {
        message: 'Please provide a valid date',
      })
      .refine((val) => new Date(val) > new Date(), {
        message: 'Required-by date must be in the future',
      }),
  })
  .refine(
    (data) => data.targetPrice !== undefined || data.maximumBudget !== undefined,
    {
      message: 'Please enter either Target Price (per unit) or Maximum Budget (total)',
      path: ['targetPrice'],
    }
  );

export const editRequirementSchema = z
  .object({
    ...baseRequirementFields,
    requiredByDate: z
      .string()
      .trim()
      .min(1, 'Required-by date is required')
      .refine((val) => !Number.isNaN(new Date(val).getTime()), {
        message: 'Please provide a valid date',
      }),
    status: z.enum(['Open', 'Closed']).optional(),
  })
  .refine(
    (data) => data.targetPrice !== undefined || data.maximumBudget !== undefined,
    {
      message: 'Please enter either Target Price (per unit) or Maximum Budget (total)',
      path: ['targetPrice'],
    }
  );
