const { z } = require('zod');

const MAX_PROMPT_LENGTH = 2000;

const improveDescriptionSchema = z.object({
  productName: z
    .string({ required_error: 'Product name is required' })
    .trim()
    .min(2, 'Product name must be at least 2 characters')
    .max(150, 'Product name cannot exceed 150 characters'),
  category: z.string().trim().max(100).optional().default(''),
  condition: z.string().trim().max(50).optional().default(''),
  currentDescription: z
    .string({ required_error: 'Current description is required' })
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(MAX_PROMPT_LENGTH, `Description cannot exceed ${MAX_PROMPT_LENGTH} characters`),
  keyDetails: z
    .string()
    .trim()
    .max(500, 'Key details cannot exceed 500 characters')
    .optional()
    .default(''),
});

const summarizeInventorySchema = z.object({
  productName: z.string({ required_error: 'Product name is required' }).trim().min(2).max(150),
  category: z.string().trim().max(100).optional(),
  condition: z.string().trim().max(50).optional(),
  availableQuantity: z.coerce.number().min(0).optional(),
  unit: z.string().trim().max(30).optional(),
  sellingPrice: z.coerce.number().min(0).optional(),
  description: z
    .string({ required_error: 'Description is required' })
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(MAX_PROMPT_LENGTH, `Description cannot exceed ${MAX_PROMPT_LENGTH} characters`),
});

const suggestCategorySchema = z.object({
  productName: z
    .string({ required_error: 'Product name is required' })
    .trim()
    .min(2, 'Product name must be at least 2 characters')
    .max(150, 'Product name cannot exceed 150 characters'),
  description: z
    .string({ required_error: 'Description is required' })
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(MAX_PROMPT_LENGTH, `Description cannot exceed ${MAX_PROMPT_LENGTH} characters`),
});

const summarizeRequirementSchema = z.object({
  productName: z
    .string({ required_error: 'Product name is required' })
    .trim()
    .min(2, 'Product name must be at least 2 characters')
    .max(150, 'Product name cannot exceed 150 characters'),
  category: z.string().trim().max(100).optional(),
  description: z
    .string({ required_error: 'Description is required' })
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(MAX_PROMPT_LENGTH, `Description cannot exceed ${MAX_PROMPT_LENGTH} characters`),
  requiredQuantity: z.coerce.number().positive().optional(),
  unit: z.string().trim().max(30).optional(),
  targetPrice: z.coerce.number().positive().optional(),
  preferredLocation: z.string().trim().max(150).optional(),
});

const listingSuggestionsSchema = z.object({
  productName: z.string({ required_error: 'Product name is required' }).trim().min(2).max(150),
  category: z.string().trim().max(100).optional(),
  description: z
    .string({ required_error: 'Description is required' })
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(MAX_PROMPT_LENGTH, `Description cannot exceed ${MAX_PROMPT_LENGTH} characters`),
  condition: z.string().trim().max(50).optional(),
  availableQuantity: z.coerce.number().positive().optional(),
  unit: z.string().trim().max(30).optional(),
  originalPrice: z.coerce.number().min(0).optional(),
  sellingPrice: z.coerce.number().positive().optional(),
});

const assistantSchema = z.object({
  question: z
    .string({ required_error: 'Question is required' })
    .trim()
    .min(3, 'Question must be at least 3 characters')
    .max(MAX_PROMPT_LENGTH, `Question cannot exceed ${MAX_PROMPT_LENGTH} characters`),
  context: z
    .string()
    .trim()
    .max(MAX_PROMPT_LENGTH, `Context cannot exceed ${MAX_PROMPT_LENGTH} characters`)
    .optional()
    .default(''),
});

module.exports = {
  MAX_PROMPT_LENGTH,
  improveDescriptionSchema,
  summarizeInventorySchema,
  suggestCategorySchema,
  summarizeRequirementSchema,
  listingSuggestionsSchema,
  assistantSchema,
};

