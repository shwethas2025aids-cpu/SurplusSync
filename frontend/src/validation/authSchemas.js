import { z } from 'zod';

/**
 * Zod validation schema matching Backend/validation/authValidation.js (`registerSchema`).
 */
export const registerSchema = z.object({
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
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password cannot exceed 128 characters'),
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

/**
 * Zod validation schema matching Backend/validation/authValidation.js (`loginSchema`).
 */
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  password: z
    .string()
    .min(1, 'Password is required'),
});

