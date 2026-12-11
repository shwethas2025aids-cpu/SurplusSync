const { z } = require('zod');
const { INVENTORY_CONDITIONS, INVENTORY_STATUSES } = require('../models/Inventory');

const optionalDate = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? undefined : val),
  z.coerce.date({ invalid_type_error: 'Invalid date format' }).optional()
);

const optionalNumber = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? undefined : val),
  z.coerce.number().min(0, 'Value cannot be negative').optional()
);

const stringArrayPreprocess = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') {
    return undefined;
  }
  if (Array.isArray(val)) {
    return val;
  }
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    } catch (error) {
      return val.split(',').map((item) => item.trim()).filter(Boolean);
    }
  }
  return val;
}, z.array(z.string().trim().min(1)).optional());

const createInventorySchema = z
  .object({
    productName: z
      .string({ required_error: 'Product name is required' })
      .trim()
      .min(2, 'Product name must be at least 2 characters')
      .max(150, 'Product name cannot exceed 150 characters'),
    description: z
      .string({ required_error: 'Description is required' })
      .trim()
      .min(10, 'Description must be at least 10 characters')
      .max(2000, 'Description cannot exceed 2000 characters'),
    category: z
      .string({ required_error: 'Category is required' })
      .trim()
      .min(2, 'Category must be at least 2 characters')
      .max(100, 'Category cannot exceed 100 characters'),
    availableQuantity: z.coerce
      .number({ invalid_type_error: 'Available quantity must be a valid number' })
      .positive('Available quantity must be greater than 0'),
    unit: z
      .string({ required_error: 'Unit is required' })
      .trim()
      .min(1, 'Unit is required')
      .max(30, 'Unit cannot exceed 30 characters'),
    originalPrice: z.coerce
      .number({ invalid_type_error: 'Original price must be a valid number' })
      .min(0, 'Original price cannot be negative'),
    sellingPrice: z.coerce
      .number({ invalid_type_error: 'Selling price must be a valid number' })
      .positive('Selling price must be greater than 0'),
    condition: z.enum(INVENTORY_CONDITIONS),
    manufacturingDate: optionalDate,
    expiryDate: optionalDate,
    pickupLocation: z
      .string({ required_error: 'Pickup location is required' })
      .trim()
      .min(2, 'Pickup location must be at least 2 characters')
      .max(150, 'Pickup location cannot exceed 150 characters'),
  })
  .refine(
    (data) => {
      if (data.manufacturingDate && data.expiryDate) {
        return data.expiryDate > data.manufacturingDate;
      }
      return true;
    },
    {
      message: 'Expiry date must be later than manufacturing date',
      path: ['expiryDate'],
    }
  )
  .refine(
    (data) => {
      if (data.expiryDate) {
        return data.expiryDate > new Date();
      }
      return true;
    },
    {
      message: 'Expiry date must be in the future for a new listing',
      path: ['expiryDate'],
    }
  );

const updateInventorySchema = z
  .object({
    productName: z
      .string()
      .trim()
      .min(2, 'Product name must be at least 2 characters')
      .max(150, 'Product name cannot exceed 150 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .min(10, 'Description must be at least 10 characters')
      .max(2000, 'Description cannot exceed 2000 characters')
      .optional(),
    category: z
      .string()
      .trim()
      .min(2, 'Category must be at least 2 characters')
      .max(100, 'Category cannot exceed 100 characters')
      .optional(),
    availableQuantity: z.coerce
      .number({ invalid_type_error: 'Available quantity must be a valid number' })
      .min(0, 'Available quantity cannot be negative')
      .optional(),
    unit: z.string().trim().min(1).max(30).optional(),
    originalPrice: z.coerce
      .number({ invalid_type_error: 'Original price must be a valid number' })
      .min(0, 'Original price cannot be negative')
      .optional(),
    sellingPrice: z.coerce
      .number({ invalid_type_error: 'Selling price must be a valid number' })
      .positive('Selling price must be greater than 0')
      .optional(),
    condition: z.enum(INVENTORY_CONDITIONS).optional(),
    manufacturingDate: optionalDate,
    expiryDate: optionalDate,
    pickupLocation: z.string().trim().min(2).max(150).optional(),
    status: z.enum(['Available', 'Inactive']).optional(),
    removeImagePublicIds: stringArrayPreprocess,
  })
  .refine(
    (data) => {
      if (data.manufacturingDate && data.expiryDate) {
        return data.expiryDate > data.manufacturingDate;
      }
      return true;
    },
    {
      message: 'Expiry date must be later than manufacturing date',
      path: ['expiryDate'],
    }
  );

const inventoryQuerySchema = z.object({
  search: z.string().trim().max(100, 'Search term too long').optional(),
  category: z.string().trim().max(100, 'Category filter too long').optional(),
  location: z.string().trim().max(100, 'Location filter too long').optional(),
  condition: z.enum(INVENTORY_CONDITIONS).optional(),
  status: z.enum(INVENTORY_STATUSES).optional(),
  minPrice: optionalNumber,
  maxPrice: optionalNumber,
  minQuantity: optionalNumber,
  sortBy: z
    .enum(['newest', 'oldest', 'price_asc', 'price_desc', 'quantity_desc', 'expiry_asc'])
    .optional()
    .default('newest'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

module.exports = {
  createInventorySchema,
  updateInventorySchema,
  inventoryQuerySchema,
};

