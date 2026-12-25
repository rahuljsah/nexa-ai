/**
 * Helpers for normalizing, inspecting, filtering, and formatting OpenRouter model metadata.
 * No hardcoded model catalogue is used — everything comes dynamically from OpenRouter's API.
 */

function parseNonNegativePrice(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

/**
 * Safely determines if a model is free using OpenRouter pricing metadata.
 * Returns true only when BOTH prompt and completion prices are explicitly present and equal to 0.
 * Dynamic/negative pricing (e.g. "-1" for routing models) is NOT treated as free.
 */
export function isModelFree(model) {
  if (!model || !model.pricing) return false;
  const promptPrice = parseNonNegativePrice(model.pricing.prompt);
  const completionPrice = parseNonNegativePrice(model.pricing.completion);
  return promptPrice === 0 && completionPrice === 0;
}

/**
 * Extracts a human-readable provider name from a model ID (e.g. "openai/gpt-4o" -> "OpenAI").
 */
const PROVIDER_DISPLAY_NAMES = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google',
  'meta-llama': 'Meta',
  mistralai: 'Mistral AI',
  deepseek: 'DeepSeek',
  qwen: 'Qwen',
  cohere: 'Cohere',
  xai: 'xAI',
  'x-ai': 'xAI',
  nvidia: 'NVIDIA',
  microsoft: 'Microsoft',
  openrouter: 'OpenRouter',
  perplexity: 'Perplexity',
  zhipuai: 'Zhipu AI',
  minimax: 'MiniMax',
  moonshotai: 'Moonshot AI',
};

export function getProviderName(modelId) {
  if (typeof modelId !== 'string' || !modelId.includes('/')) return 'Other';
  const slug = modelId.split('/')[0].trim();
  const mapped = PROVIDER_DISPLAY_NAMES[slug.toLowerCase()];
  if (mapped) return mapped;
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatPricePerMillion(perTokenPrice) {
  const num = parseNonNegativePrice(perTokenPrice);
  if (num === null) return null;
  const perMillion = num * 1_000_000;
  if (perMillion === 0) return '$0';
  if (perMillion < 0.01) return '<$0.01';
  if (perMillion >= 10) return `$${perMillion.toFixed(0)}`;
  if (perMillion >= 1) return `$${perMillion.toFixed(2).replace(/\.00$/, '')}`;
  return `$${perMillion.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}`;
}

export function formatContextLength(contextLength) {
  const num = Number(contextLength);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (num >= 1_000_000) {
    const val = num / 1_000_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}M`;
  }
  if (num >= 1_000) {
    return `${Math.round(num / 1_000)}K`;
  }
  return String(num);
}

/**
 * Normalizes a raw OpenRouter `/models` entry into a compact object safe for caching in localStorage.
 */
export function normalizeModel(raw) {
  if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) return null;

  const id = raw.id.trim();
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id;
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  const pricing = raw.pricing && typeof raw.pricing === 'object' ? raw.pricing : null;
  const free = isModelFree({ pricing });
  const promptPrice = parseNonNegativePrice(pricing?.prompt);
  const completionPrice = parseNonNegativePrice(pricing?.completion);
  const hasKnownPricing = promptPrice !== null && completionPrice !== null;

  return {
    id,
    name,
    provider: getProviderName(id),
    description,
    contextLength: Number.isFinite(Number(raw.context_length)) ? Number(raw.context_length) : null,
    isFree: free,
    hasKnownPricing,
    promptPrice,
    completionPrice,
    created: Number.isFinite(Number(raw.created)) ? Number(raw.created) : 0,
  };
}

/**
 * Formats pricing summary for display.
 */
export function getPricingLabel(model) {
  if (!model) return 'Pricing unknown';
  if (model.isFree) return 'Free';
  if (!model.hasKnownPricing) return 'Variable pricing';
  const prompt = formatPricePerMillion(model.promptPrice);
  const completion = formatPricePerMillion(model.completionPrice);
  if (prompt && completion) {
    return `${prompt} in / ${completion} out per 1M`;
  }
  return 'Paid model';
}

/**
 * Picks a sensible default model from the dynamically fetched list.
 * Prefers free models first, sorted by newest/popular context availability.
 */
export function pickDefaultModel(models) {
  if (!Array.isArray(models) || models.length === 0) return '';

  const freeModels = models.filter((m) => m.isFree);
  if (freeModels.length > 0) {
    // Prefer a general-purpose free model with a large context window.
    const ranked = [...freeModels].sort((a, b) => {
      const aScore = (a.contextLength || 0) >= 32000 ? 1 : 0;
      const bScore = (b.contextLength || 0) >= 32000 ? 1 : 0;
      if (aScore !== bScore) return bScore - aScore;
      return (b.created || 0) - (a.created || 0);
    });
    return ranked[0].id;
  }

  return models[0].id;
}

/**
 * Filters and sorts models based on search query and free-only flag.
 */
export function filterModels(models, { query = '', freeOnly = false } = {}) {
  if (!Array.isArray(models)) return [];
  const q = query.trim().toLowerCase();

  return models
    .filter((model) => {
      if (freeOnly && !model.isFree) return false;
      if (!q) return true;
      return (
        model.name.toLowerCase().includes(q) ||
        model.id.toLowerCase().includes(q) ||
        model.provider.toLowerCase().includes(q) ||
        model.description.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      // Free models prominently first, then alphabetically by name.
      if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}
