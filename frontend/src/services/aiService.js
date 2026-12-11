import axios from 'axios';
import api from './api';

// Backend AI config uses a 15s default timeout; allow 25s client-side so 504s surface cleanly.
const AI_REQUEST_CONFIG = { timeout: 25000 };

/**
 * Normalize errors returned from /api/ai/* endpoints (missing credentials, rate limits,
 * provider timeouts, invalid responses, and role restrictions).
 */
export function normalizeAIError(error) {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status || 0;
    const backendMessage = error.response?.data?.message;

    if (status === 429) {
      return {
        status: 429,
        kind: 'rate_limit',
        message:
          backendMessage ||
          'AI request limit reached. Please wait a few minutes and try again.',
      };
    }

    if (status === 503) {
      return {
        status: 503,
        kind: 'unavailable',
        message:
          backendMessage ||
          'External AI service is currently unavailable. Core marketplace features remain active.',
      };
    }

    if (status === 504 || error.code === 'ECONNABORTED') {
      return {
        status: 504,
        kind: 'timeout',
        message:
          backendMessage ||
          'AI provider took too long to respond. Please retry in a moment.',
      };
    }

    if (status === 502) {
      return {
        status: 502,
        kind: 'provider_error',
        message:
          backendMessage ||
          'Received an invalid response from the AI provider. Please try again.',
      };
    }

    if (status === 403) {
      return {
        status: 403,
        kind: 'forbidden',
        message:
          backendMessage ||
          'Your account role does not have permission for this AI workflow.',
      };
    }

    if (status === 401) {
      return {
        status: 401,
        kind: 'unauthorized',
        message: backendMessage || 'Please log in to use SurplusSync AI tools.',
      };
    }

    if (backendMessage) {
      return {
        status,
        kind: 'validation',
        message: backendMessage,
      };
    }

    if (!error.response) {
      return {
        status: 0,
        kind: 'network',
        message: 'Unable to reach the SurplusSync backend server.',
      };
    }
  }

  return {
    status: 500,
    kind: 'unknown',
    message:
      error instanceof Error && error.message
        ? error.message
        : 'Unable to complete the AI request right now.',
  };
}

function assertValidAIData(response, requiredStringField) {
  const data = response?.data?.data;
  if (!data || typeof data[requiredStringField] !== 'string') {
    throw new Error('AI service returned an unexpected response structure.');
  }
  return response.data;
}

/**
 * Advisory description copywriting improvement for sellers.
 * @route POST /api/ai/improve-description
 */
export async function improveInventoryDescription(payload) {
  const response = await api.post(
    '/ai/improve-description',
    {
      productName: payload.productName,
      category: payload.category || '',
      condition: payload.condition || '',
      currentDescription: payload.currentDescription,
      keyDetails: payload.keyDetails || '',
    },
    AI_REQUEST_CONFIG
  );
  return assertValidAIData(response, 'improvedDescription');
}

/**
 * Suggest B2B primary and alternative categories for an inventory item.
 * @route POST /api/ai/suggest-category
 */
export async function suggestInventoryCategory(payload) {
  const response = await api.post(
    '/ai/suggest-category',
    {
      productName: payload.productName,
      description: payload.description,
    },
    AI_REQUEST_CONFIG
  );
  return assertValidAIData(response, 'primaryCategory');
}

/**
 * Concisely summarize a seller's inventory listing.
 * @route POST /api/ai/summarize-inventory
 */
export async function summarizeInventory(payload) {
  const body = {
    productName: payload.productName,
    description: payload.description,
  };
  if (payload.category) body.category = payload.category;
  if (payload.condition) body.condition = payload.condition;
  if (payload.availableQuantity !== undefined && payload.availableQuantity !== '') {
    body.availableQuantity = Number(payload.availableQuantity);
  }
  if (payload.unit) body.unit = payload.unit;
  if (payload.sellingPrice !== undefined && payload.sellingPrice !== '') {
    body.sellingPrice = Number(payload.sellingPrice);
  }

  const response = await api.post('/ai/summarize-inventory', body, AI_REQUEST_CONFIG);
  return assertValidAIData(response, 'summary');
}

/**
 * Generate structured advisory listing improvements (title, description, tags, pricing guidance).
 * @route POST /api/ai/listing-suggestions
 */
export async function generateListingSuggestions(payload) {
  const body = {
    productName: payload.productName,
    description: payload.description,
  };
  if (payload.category) body.category = payload.category;
  if (payload.condition) body.condition = payload.condition;
  if (payload.availableQuantity !== undefined && payload.availableQuantity !== '') {
    const qty = Number(payload.availableQuantity);
    if (qty > 0) body.availableQuantity = qty;
  }
  if (payload.unit) body.unit = payload.unit;
  if (payload.originalPrice !== undefined && payload.originalPrice !== '') {
    body.originalPrice = Number(payload.originalPrice);
  }
  if (payload.sellingPrice !== undefined && payload.sellingPrice !== '') {
    const price = Number(payload.sellingPrice);
    if (price > 0) body.sellingPrice = price;
  }

  const response = await api.post('/ai/listing-suggestions', body, AI_REQUEST_CONFIG);
  return assertValidAIData(response, 'titleSuggestion');
}

/**
 * Summarize a buyer procurement requirement into key specs & sourcing checklist.
 * @route POST /api/ai/summarize-requirement
 */
export async function summarizeRequirement(payload) {
  const body = {
    productName: payload.productName,
    description: payload.description,
  };
  if (payload.category) body.category = payload.category;
  if (payload.requiredQuantity !== undefined && payload.requiredQuantity !== '') {
    const qty = Number(payload.requiredQuantity);
    if (qty > 0) body.requiredQuantity = qty;
  }
  if (payload.unit) body.unit = payload.unit;
  if (payload.targetPrice !== undefined && payload.targetPrice !== '') {
    const price = Number(payload.targetPrice);
    if (price > 0) body.targetPrice = price;
  }
  if (payload.preferredLocation) body.preferredLocation = payload.preferredLocation;

  const response = await api.post('/ai/summarize-requirement', body, AI_REQUEST_CONFIG);
  return assertValidAIData(response, 'summary');
}

/**
 * General SurplusSync marketplace workflow Q&A assistant.
 * Stateless per request — never stores API keys or credentials.
 * @route POST /api/ai/assistant
 */
export async function askPlatformAssistant(payload) {
  const body = {
    question: payload.question,
  };
  if (payload.context && payload.context.trim()) {
    body.context = payload.context.trim();
  }

  const response = await api.post('/ai/assistant', body, AI_REQUEST_CONFIG);
  return assertValidAIData(response, 'answer');
}

