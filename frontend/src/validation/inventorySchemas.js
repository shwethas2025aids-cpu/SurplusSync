import { z } from 'zod';

/**
 * Matches INVENTORY_CONDITIONS in Backend/models/Inventory.js
 */
export const INVENTORY_CONDITIONS = [
  'New',
  'Like New',
  'Good',
  'Fair',
  'Refurbished',
  'Near Expiry',
];

/**
 * Matches INVENTORY_STATUSES in Backend/models/Inventory.js
 */
export const INVENTORY_STATUSES = [
  'Available',
  'Partially Reserved',
  'Reserved',
  'Sold',
  'Expired',
  'Inactive',
];

/**
 * Matches sortBy enum in Backend/validation/inventoryValidation.js
 */
export const INVENTORY_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'quantity_desc', label: 'Highest Quantity' },
  { value: 'expiry_asc', label: 'Earliest Expiry' },
];

export const COMMON_INVENTORY_UNITS = [
  'units',
  'pieces',
  'boxes',
  'kg',
  'liters',
  'pallets',
  'rolls',
  'packs',
  'tons',
];

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGE_COUNT = 5;
export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Validate selected browser File objects against backend Multer upload limits.
 * @param {File[]} selectedFiles
 * @param {number} [existingKeptCount=0]
 * @returns {{ validFiles: File[], errors: string[] }}
 */
export function validateImageFiles(selectedFiles, existingKeptCount = 0) {
  const validFiles = [];
  const errors = [];
  let runningCount = existingKeptCount;

  for (const file of selectedFiles) {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type)) {
      errors.push(`"${file.name}" is not a supported image format (use JPEG, PNG, or WebP).`);
      continue;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      errors.push(`"${file.name}" exceeds the 5 MB per-image limit.`);
      continue;
    }

    if (runningCount >= MAX_IMAGE_COUNT) {
      errors.push(`Maximum of ${MAX_IMAGE_COUNT} images per listing allowed.`);
      continue;
    }

    runningCount += 1;
    validFiles.push(file);
  }

  return { validFiles, errors };
}

const optionalDateString = z
  .string()
  .trim()
  .optional()
  .refine((val) => !val || !Number.isNaN(new Date(val).getTime()), {
    message: 'Please provide a valid date',
  });

const baseInventoryFields = {
  productName: z
    .string()
    .trim()
    .min(2, 'Product name must be at least 2 characters')
    .max(150, 'Product name cannot exceed 150 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(2000, 'Description cannot exceed 2000 characters'),
  category: z
    .string()
    .trim()
    .min(2, 'Category must be at least 2 characters')
    .max(100, 'Category cannot exceed 100 characters'),
  unit: z
    .string()
    .trim()
    .min(1, 'Unit is required')
    .max(30, 'Unit cannot exceed 30 characters'),
  originalPrice: z.coerce
    .number({ error: 'Original price must be a valid number' })
    .min(0, 'Original price cannot be negative'),
  sellingPrice: z.coerce
    .number({ error: 'Selling price must be a valid number' })
    .positive('Selling price must be greater than 0'),
  condition: z.enum(INVENTORY_CONDITIONS, {
    error: 'Please select a valid product condition',
  }),
  manufacturingDate: optionalDateString,
  expiryDate: optionalDateString,
  pickupLocation: z
    .string()
    .trim()
    .min(2, 'Pickup location must be at least 2 characters')
    .max(150, 'Pickup location cannot exceed 150 characters'),
};

export const createInventorySchema = z
  .object({
    ...baseInventoryFields,
    availableQuantity: z.coerce
      .number({ error: 'Available quantity must be a valid number' })
      .positive('Available quantity must be greater than 0'),
  })
  .refine(
    (data) => {
      if (data.manufacturingDate && data.expiryDate) {
        return new Date(data.expiryDate) > new Date(data.manufacturingDate);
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
        return new Date(data.expiryDate) > new Date();
      }
      return true;
    },
    {
      message: 'Expiry date must be in the future for a new listing',
      path: ['expiryDate'],
    }
  );

export const editInventorySchema = z
  .object({
    ...baseInventoryFields,
    availableQuantity: z.coerce
      .number({ error: 'Available quantity must be a valid number' })
      .min(0, 'Available quantity cannot be negative'),
    status: z.enum(['Available', 'Inactive']).optional(),
  })
  .refine(
    (data) => {
      if (data.manufacturingDate && data.expiryDate) {
        return new Date(data.expiryDate) > new Date(data.manufacturingDate);
      }
      return true;
    },
    {
      message: 'Expiry date must be later than manufacturing date',
      path: ['expiryDate'],
    }
  );

