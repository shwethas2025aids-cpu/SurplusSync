const { z } = require('zod');

const updateProfileSchema = z
  .object({
    businessName: z
      .string()
      .trim()
      .min(2, 'Business name must be at least 2 characters')
      .max(120, 'Business name cannot exceed 120 characters')
      .optional(),
    ownerName: z
      .string()
      .trim()
      .min(2, 'Owner name must be at least 2 characters')
      .max(100, 'Owner name cannot exceed 100 characters')
      .optional(),
    phone: z
      .string()
      .trim()
      .min(7, 'Phone number must be at least 7 characters')
      .max(25, 'Phone number cannot exceed 25 characters')
      .optional(),
    businessCategory: z
      .string()
      .trim()
      .min(2, 'Business category must be at least 2 characters')
      .max(100, 'Business category cannot exceed 100 characters')
      .optional(),
    location: z
      .string()
      .trim()
      .min(2, 'Location must be at least 2 characters')
      .max(120, 'Location cannot exceed 120 characters')
      .optional(),
    address: z
      .string()
      .trim()
      .min(5, 'Address must be at least 5 characters')
      .max(300, 'Address cannot exceed 300 characters')
      .optional(),
    tradingRole: z.enum(['buyer', 'seller', 'both']).optional(),
    description: z
      .string()
      .trim()
      .max(1000, 'Description cannot exceed 1000 characters')
      .optional(),
  })
  .strict();

module.exports = {
  updateProfileSchema,
};

