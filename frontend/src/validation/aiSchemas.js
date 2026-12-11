import { z } from 'zod';

/**
 * Matches MAX_PROMPT_LENGTH in Backend/validation/aiValidation.js
 */
export const AI_MAX_PROMPT_LENGTH = 2000;

export const assistantQuestionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, 'Question must be at least 3 characters')
    .max(
      AI_MAX_PROMPT_LENGTH,
      `Question cannot exceed ${AI_MAX_PROMPT_LENGTH} characters`
    ),
  context: z
    .string()
    .trim()
    .max(
      AI_MAX_PROMPT_LENGTH,
      `Context cannot exceed ${AI_MAX_PROMPT_LENGTH} characters`
    )
    .optional()
    .default(''),
});

export const improveDescriptionInputSchema = z.object({
  productName: z
    .string()
    .trim()
    .min(2, 'Enter a product name (at least 2 characters) before requesting AI help')
    .max(150, 'Product name cannot exceed 150 characters'),
  category: z.string().trim().max(100).optional().default(''),
  condition: z.string().trim().max(50).optional().default(''),
  currentDescription: z
    .string()
    .trim()
    .min(
      10,
      'Enter at least 10 characters in Product Description before using AI enhancement'
    )
    .max(
      AI_MAX_PROMPT_LENGTH,
      `Description cannot exceed ${AI_MAX_PROMPT_LENGTH} characters`
    ),
  keyDetails: z.string().trim().max(500).optional().default(''),
});

export const suggestCategoryInputSchema = z.object({
  productName: z
    .string()
    .trim()
    .min(2, 'Enter a product name (at least 2 characters) first')
    .max(150, 'Product name cannot exceed 150 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Enter at least 10 characters in Description for category suggestion')
    .max(
      AI_MAX_PROMPT_LENGTH,
      `Description cannot exceed ${AI_MAX_PROMPT_LENGTH} characters`
    ),
});

export const summarizeInventoryInputSchema = z.object({
  productName: z.string().trim().min(2).max(150),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters to summarize')
    .max(AI_MAX_PROMPT_LENGTH),
});

export const summarizeRequirementInputSchema = z.object({
  productName: z
    .string()
    .trim()
    .min(2, 'Enter a product name (at least 2 characters) first')
    .max(150, 'Product name cannot exceed 150 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Enter at least 10 characters in Description before summarizing')
    .max(
      AI_MAX_PROMPT_LENGTH,
      `Description cannot exceed ${AI_MAX_PROMPT_LENGTH} characters`
    ),
});

