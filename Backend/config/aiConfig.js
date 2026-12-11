/**
 * Centralized configuration for the optional external AI provider.
 * API keys are read strictly from server environment variables and never exposed to clients.
 */
function getAIConfig() {
  const apiKey = (process.env.AI_API_KEY || '').trim();
  const apiUrl = (process.env.AI_API_URL || 'https://api.openai.com/v1/chat/completions').trim();
  const model = (process.env.AI_MODEL || 'gpt-4o-mini').trim();

  const parsedTimeout = Number(process.env.AI_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout >= 1000 ? parsedTimeout : 15000;

  const parsedMaxTokens = Number(process.env.AI_MAX_TOKENS);
  const maxTokens =
    Number.isFinite(parsedMaxTokens) && parsedMaxTokens >= 50 && parsedMaxTokens <= 2000
      ? parsedMaxTokens
      : 600;

  return {
    apiKey,
    apiUrl,
    model,
    timeoutMs,
    maxTokens,
    isConfigured: Boolean(apiKey && apiUrl && model),
  };
}

/**
 * Check whether external AI credentials are configured.
 * @returns {boolean}
 */
function isAIConfigured() {
  return getAIConfig().isConfigured;
}

module.exports = {
  getAIConfig,
  isAIConfigured,
};

