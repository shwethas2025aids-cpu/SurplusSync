import { z } from 'zod';

/**
 * Matches createReviewSchema in Backend/validation/phase10Validation.js
 */
export const createReviewSchema = z.object({
  transactionId: z.string().trim().min(1, 'Completed transaction ID is required'),
  rating: z.coerce
    .number({ invalid_type_error: 'Rating must be a whole number from 1 to 5' })
    .int('Rating must be a whole number between 1 and 5')
    .min(1, 'Rating must be at least 1 star')
    .max(5, 'Rating cannot exceed 5 stars'),
  comment: z
    .string()
    .trim()
    .min(3, 'Review comment must be at least 3 characters')
    .max(1000, 'Review comment cannot exceed 1000 characters'),
});

/**
 * Matches updateProfileSchema in Backend/validation/userValidation.js
 */
export const updateProfileSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, 'Business name must be at least 2 characters')
    .max(120, 'Business name cannot exceed 120 characters'),
  ownerName: z
    .string()
    .trim()
    .min(2, 'Owner name must be at least 2 characters')
    .max(100, 'Owner name cannot exceed 100 characters'),
  phone: z
    .string()
    .trim()
    .min(7, 'Phone number must be at least 7 characters')
    .max(25, 'Phone number cannot exceed 25 characters'),
  businessCategory: z
    .string()
    .trim()
    .min(2, 'Business category must be at least 2 characters')
    .max(100, 'Business category cannot exceed 100 characters'),
  location: z
    .string()
    .trim()
    .min(2, 'Location must be at least 2 characters')
    .max(120, 'Location cannot exceed 120 characters'),
  address: z
    .string()
    .trim()
    .min(5, 'Address must be at least 5 characters')
    .max(300, 'Address cannot exceed 300 characters'),
  tradingRole: z.enum(['buyer', 'seller', 'both'], {
    error: 'Please select a valid trading capability',
  }),
  description: z
    .string()
    .trim()
    .max(1000, 'Description cannot exceed 1000 characters')
    .optional()
    .default(''),
});

export const LOGO_MAX_BYTES = 5 * 1024 * 1024;
export const ALLOWED_LOGO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

