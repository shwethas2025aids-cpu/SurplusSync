const { z } = require('zod');
const { INVENTORY_CONDITIONS } = require('../models/Inventory');
const { REQUIREMENT_STATUSES } = require('../models/BuyerRequirement');

const createRequirementSchema = z
  .object({
    productName: z
      .string({ required_error: 'Product name is required' })
      .trim()
      .min(2, 'Product name must be at least 2 characters')
      .max(150, 'Product name cannot exceed 150 characters'),
    category: z
      .string({ required_error: 'Category is required' })
      .trim()
      .min(2, 'Category must be at least 2 characters')
      .max(100, 'Category cannot exceed 100 characters'),
    description: z
      .string({ required_error: 'Description is required' })
      .trim()
      .min(10, 'Description must be at least 10 characters')
      .max(2000, 'Description cannot exceed 2000 characters'),
    requiredQuantity: z.coerce
      .number({ invalid_type_error: 'Required quantity must be a valid number' })
      .positive('Required quantity must be greater than 0'),
    unit: z
      .string({ required_error: 'Unit is required' })
      .trim()
      .min(1, 'Unit is required')
      .max(30, 'Unit cannot exceed 30 characters'),
    targetPrice: z.coerce
      .number({ invalid_type_error: 'Target price must be a valid number' })
      .positive('Target price must be greater than 0')
      .optional(),
    maximumBudget: z.coerce
      .number({ invalid_type_error: 'Maximum budget must be a valid number' })
      .positive('Maximum budget must be greater than 0')
      .optional(),
    preferredLocation: z
      .string({ required_error: 'Preferred location is required' })
      .trim()
      .min(2, 'Preferred location must be at least 2 characters')
      .max(150, 'Preferred location cannot exceed 150 characters'),
    maxDistanceKm: z.coerce
      .number({ invalid_type_error: 'Maximum distance must be a valid number' })
      .min(0, 'Maximum distance cannot be negative')
      .optional()
      .default(100),
    minimumCondition: z.enum(INVENTORY_CONDITIONS).optional().default('Fair'),
    requiredByDate: z.coerce
      .date({ invalid_type_error: 'Required-by date must be a valid date' })
      .refine((date) => date > new Date(), {
        message: 'Required-by date must be in the future',
      }),
  })
  .refine((data) => data.targetPrice !== undefined || data.maximumBudget !== undefined, {
    message: 'Either targetPrice (per unit) or maximumBudget (total) is required',
    path: ['targetPrice'],
  });

const updateRequirementSchema = z.object({
  productName: z.string().trim().min(2).max(150).optional(),
  category: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().min(10).max(2000).optional(),
  requiredQuantity: z.coerce
    .number({ invalid_type_error: 'Required quantity must be a valid number' })
    .positive('Required quantity must be greater than 0')
    .optional(),
  unit: z.string().trim().min(1).max(30).optional(),
  targetPrice: z.coerce
    .number({ invalid_type_error: 'Target price must be a valid number' })
    .positive('Target price must be greater than 0')
    .optional(),
  maximumBudget: z.coerce
    .number({ invalid_type_error: 'Maximum budget must be a valid number' })
    .positive('Maximum budget must be greater than 0')
    .optional(),
  preferredLocation: z.string().trim().min(2).max(150).optional(),
  maxDistanceKm: z.coerce
    .number({ invalid_type_error: 'Maximum distance must be a valid number' })
    .min(0, 'Maximum distance cannot be negative')
    .optional(),
  minimumCondition: z.enum(INVENTORY_CONDITIONS).optional(),
  requiredByDate: z.coerce
    .date({ invalid_type_error: 'Required-by date must be a valid date' })
    .optional(),
  status: z.enum(['Open', 'Closed']).optional(),
});

const requirementQuerySchema = z.object({
  search: z.string().trim().max(100, 'Search term too long').optional(),
  category: z.string().trim().max(100, 'Category filter too long').optional(),
  status: z.enum(REQUIREMENT_STATUSES).optional(),
  sortBy: z.enum(['newest', 'oldest', 'date_asc']).optional().default('newest'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

const matchingQuerySchema = z.object({
  minScore: z.coerce.number().min(0).max(100).optional().default(15),
  location: z.string().trim().max(100, 'Location filter too long').optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  fulfillmentType: z.enum(['all', 'Full', 'Partial']).optional().default('all'),
  sortBy: z
    .enum(['score_desc', 'price_asc', 'price_desc', 'quantity_desc'])
    .optional()
    .default('score_desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

module.exports = {
  createRequirementSchema,
  updateRequirementSchema,
  requirementQuerySchema,
  matchingQuerySchema,
};

