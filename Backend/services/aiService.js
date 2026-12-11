const { getAIConfig } = require('../config/aiConfig');
const { AppError } = require('../middleware/errorMiddleware');

/**
 * Safely parse JSON returned by an AI model (stripping optional markdown code fences).
 */
function parseJsonResponse(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (error) {
    return null;
  }
}

/**
 * Call the configured external AI provider over HTTPS with timeout and strict error normalization.
 * Never logs or exposes API keys, user passwords, cookies, or JWTs.
 */
async function callExternalAI({ systemPrompt, userPrompt, maxTokens }) {
  const config = getAIConfig();

  if (!config.isConfigured) {
    throw new AppError(
      'External AI service is not configured. Core trading features remain fully available.',
      503
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs);

  const isGeminiEndpoint = config.apiUrl.includes('generativelanguage.googleapis.com');

  let requestUrl = config.apiUrl;
  let headers = { 'Content-Type': 'application/json' };
  let body;

  if (isGeminiEndpoint) {
    requestUrl = config.apiUrl.includes('key=')
      ? config.apiUrl
      : `${config.apiUrl}?key=${encodeURIComponent(config.apiKey)}`;
    body = JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        maxOutputTokens: maxTokens || config.maxTokens,
        temperature: 0.4,
      },
    });
  } else {
    // Standard OpenAI-compatible Chat Completions endpoint
    headers.Authorization = `Bearer ${config.apiKey}`;
    body = JSON.stringify({
      model: config.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: maxTokens || config.maxTokens,
      temperature: 0.4,
    });
  }

  let response;
  try {
    response = await fetch(requestUrl, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new AppError('AI service request timed out. Please try again later.', 504);
    }
    throw new AppError('External AI provider is unreachable right now.', 503);
  } finally {
    clearTimeout(timeoutId);
  }

  if (response.status === 429) {
    throw new AppError(
      'External AI provider rate limit or quota exceeded. Please try again later.',
      429
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new AppError('External AI provider authentication failed.', 502);
  }

  if (!response.ok) {
    const statusToReturn = response.status >= 500 ? 503 : 502;
    throw new AppError('External AI provider returned an error response.', statusToReturn);
  }

  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw new AppError('Received malformed JSON from the external AI provider.', 502);
  }

  let contentText = '';
  if (isGeminiEndpoint) {
    contentText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } else {
    contentText = data?.choices?.[0]?.message?.content || '';
  }

  if (!contentText || typeof contentText !== 'string' || !contentText.trim()) {
    throw new AppError('External AI provider returned an empty or invalid response.', 502);
  }

  return {
    text: contentText.trim(),
    model: config.model,
  };
}

/**
 * Suggest an improved B2B inventory description (advisory only; never auto-edits DB).
 */
async function improveInventoryDescription({
  productName,
  category,
  condition,
  currentDescription,
  keyDetails = '',
}) {
  const systemPrompt =
    'You are a B2B surplus inventory copywriting assistant for SurplusSync. Return ONLY valid JSON with keys: "improvedDescription" (string), "highlights" (array of up to 4 concise strings), and "tips" (array of up to 3 strings). Do not invent specifications not provided by the seller.';

  const userPrompt = [
    `Product Name: ${productName}`,
    category ? `Category: ${category}` : '',
    condition ? `Condition: ${condition}` : '',
    `Current Description: ${currentDescription}`,
    keyDetails ? `Additional Notes: ${keyDetails}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const { text, model } = await callExternalAI({ systemPrompt, userPrompt });
  const parsed = parseJsonResponse(text);

  if (!parsed || typeof parsed.improvedDescription !== 'string') {
    return {
      improvedDescription: text,
      highlights: [],
      tips: [],
      model,
      advisoryOnly: true,
    };
  }

  return {
    improvedDescription: parsed.improvedDescription.trim(),
    highlights: Array.isArray(parsed.highlights) ? parsed.highlights : [],
    tips: Array.isArray(parsed.tips) ? parsed.tips : [],
    model,
    advisoryOnly: true,
  };
}

/**
 * Summarize an inventory listing concisely for buyers and catalog previews.
 */
async function summarizeInventory({
  productName,
  category,
  condition,
  availableQuantity,
  unit,
  sellingPrice,
  description,
}) {
  const systemPrompt =
    'You are a B2B inventory summarization assistant. Return ONLY valid JSON with keys: "summary" (concise 1-2 sentence string) and "keySpecs" (array of short bullet strings).';

  const userPrompt = [
    `Product: ${productName}`,
    category ? `Category: ${category}` : '',
    condition ? `Condition: ${condition}` : '',
    availableQuantity !== undefined ? `Quantity: ${availableQuantity} ${unit || 'units'}` : '',
    sellingPrice !== undefined ? `Selling Price: ${sellingPrice} per unit` : '',
    `Description: ${description}`,
  ]
    .filter(Boolean)
    .join('\n');

  const { text, model } = await callExternalAI({ systemPrompt, userPrompt, maxTokens: 350 });
  const parsed = parseJsonResponse(text);

  if (!parsed || typeof parsed.summary !== 'string') {
    return {
      summary: text,
      keySpecs: [],
      model,
      advisoryOnly: true,
    };
  }

  return {
    summary: parsed.summary.trim(),
    keySpecs: Array.isArray(parsed.keySpecs) ? parsed.keySpecs : [],
    model,
    advisoryOnly: true,
  };
}

/**
 * Suggest B2B marketplace categories for a product (advisory only).
 */
async function suggestInventoryCategory({ productName, description }) {
  const systemPrompt =
    'You categorize B2B surplus industrial and commercial inventory. Return ONLY valid JSON with keys: "primaryCategory" (string), "alternativeCategories" (array of up to 3 strings), and "reasoning" (short string).';

  const userPrompt = `Product Name: ${productName}\nDescription: ${description}`;

  const { text, model } = await callExternalAI({ systemPrompt, userPrompt, maxTokens: 300 });
  const parsed = parseJsonResponse(text);

  if (!parsed || typeof parsed.primaryCategory !== 'string') {
    throw new AppError('AI provider returned an invalid category suggestion format.', 502);
  }

  return {
    primaryCategory: parsed.primaryCategory.trim(),
    alternativeCategories: Array.isArray(parsed.alternativeCategories)
      ? parsed.alternativeCategories
      : [],
    reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning.trim() : '',
    model,
    advisoryOnly: true,
  };
}

/**
 * Summarize a buyer requirement into structured sourcing highlights.
 */
async function summarizeRequirement({
  productName,
  category,
  description,
  requiredQuantity,
  unit,
  targetPrice,
  preferredLocation,
}) {
  const systemPrompt =
    'You summarize B2B procurement requirements for sellers. Return ONLY valid JSON with keys: "summary" (concise string), "keySpecifications" (array of strings), and "sourcingChecklist" (array of strings).';

  const userPrompt = [
    `Requested Product: ${productName}`,
    category ? `Category: ${category}` : '',
    requiredQuantity !== undefined ? `Quantity: ${requiredQuantity} ${unit || 'units'}` : '',
    targetPrice !== undefined ? `Target Unit Price: ${targetPrice}` : '',
    preferredLocation ? `Preferred Location: ${preferredLocation}` : '',
    `Requirement Description: ${description}`,
  ]
    .filter(Boolean)
    .join('\n');

  const { text, model } = await callExternalAI({ systemPrompt, userPrompt, maxTokens: 400 });
  const parsed = parseJsonResponse(text);

  if (!parsed || typeof parsed.summary !== 'string') {
    return {
      summary: text,
      keySpecifications: [],
      sourcingChecklist: [],
      model,
      advisoryOnly: true,
    };
  }

  return {
    summary: parsed.summary.trim(),
    keySpecifications: Array.isArray(parsed.keySpecifications) ? parsed.keySpecifications : [],
    sourcingChecklist: Array.isArray(parsed.sourcingChecklist) ? parsed.sourcingChecklist : [],
    model,
    advisoryOnly: true,
  };
}

/**
 * Generate structured advisory listing improvements (never modifies inventory or prices automatically).
 */
async function generateListingSuggestions({
  productName,
  category,
  description,
  condition,
  availableQuantity,
  unit,
  originalPrice,
  sellingPrice,
}) {
  const systemPrompt =
    'You advise B2B surplus sellers on improving listing clarity. Return ONLY valid JSON with keys: "titleSuggestion" (string), "improvedDescription" (string), "suggestedTags" (array of up to 5 strings), "pricingGuidance" (string), and "packagingAndPickupTips" (array of up to 3 strings).';

  const userPrompt = [
    `Product Name: ${productName}`,
    category ? `Category: ${category}` : '',
    condition ? `Condition: ${condition}` : '',
    availableQuantity !== undefined ? `Available Quantity: ${availableQuantity} ${unit || 'units'}` : '',
    originalPrice !== undefined ? `Original Price: ${originalPrice}` : '',
    sellingPrice !== undefined ? `Current Selling Price: ${sellingPrice}` : '',
    `Description: ${description}`,
  ]
    .filter(Boolean)
    .join('\n');

  const { text, model } = await callExternalAI({ systemPrompt, userPrompt, maxTokens: 550 });
  const parsed = parseJsonResponse(text);

  if (!parsed || typeof parsed.titleSuggestion !== 'string') {
    throw new AppError('AI provider returned malformed structured listing suggestions.', 502);
  }

  return {
    titleSuggestion: parsed.titleSuggestion.trim(),
    improvedDescription:
      typeof parsed.improvedDescription === 'string' ? parsed.improvedDescription.trim() : description,
    suggestedTags: Array.isArray(parsed.suggestedTags) ? parsed.suggestedTags : [],
    pricingGuidance: typeof parsed.pricingGuidance === 'string' ? parsed.pricingGuidance.trim() : '',
    packagingAndPickupTips: Array.isArray(parsed.packagingAndPickupTips)
      ? parsed.packagingAndPickupTips
      : [],
    model,
    advisoryOnly: true,
  };
}

/**
 * General SurplusSync platform assistant for B2B workflow and listing questions.
 */
async function askPlatformAssistant({ question, context = '' }) {
  const systemPrompt =
    'You are the SurplusSync B2B surplus inventory marketplace assistant. Answer clearly and concisely about listing surplus stock, writing buyer requirements, negotiating offers, stock reservations, and pickup fulfillment. Never ask for or output passwords, tokens, or private credentials.';

  const userPrompt = context
    ? `Context: ${context}\n\nQuestion: ${question}`
    : `Question: ${question}`;

  const { text, model } = await callExternalAI({ systemPrompt, userPrompt, maxTokens: 500 });

  return {
    answer: text,
    model,
    advisoryOnly: true,
  };
}

module.exports = {
  callExternalAI,
  improveInventoryDescription,
  summarizeInventory,
  suggestInventoryCategory,
  summarizeRequirement,
  generateListingSuggestions,
  askPlatformAssistant,
};

