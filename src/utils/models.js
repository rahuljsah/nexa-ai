/**
 * Helpers for normalizing, inspecting, filtering, and formatting multi-provider model metadata
 * (OpenRouter & Groq). No hardcoded model catalogue is used.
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
 */
export function isModelFree(model) {
  if (!model || !model.pricing) return false;
  const promptPrice = parseNonNegativePrice(model.pricing.prompt);
  const completionPrice = parseNonNegativePrice(model.pricing.completion);
  return promptPrice === 0 && completionPrice === 0;
}

const PROVIDER_DISPLAY_NAMES = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google',
  'meta-llama': 'Meta',
  meta: 'Meta',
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
  groq: 'Groq',
  canopylabs: 'Canopy Labs',
  playai: 'PlayAI',
};

export function getProviderName(modelId, ownedBy = '') {
  if (typeof ownedBy === 'string' && ownedBy.trim()) {
    const mapped = PROVIDER_DISPLAY_NAMES[ownedBy.trim().toLowerCase()];
    if (mapped) return mapped;
  }
  if (typeof modelId !== 'string' || !modelId.includes('/')) {
    if (typeof modelId === 'string' && /^whisper/i.test(modelId)) return 'OpenAI';
    if (typeof modelId === 'string' && /^(llama|meta)/i.test(modelId)) return 'Meta';
    if (typeof modelId === 'string' && /^gemma/i.test(modelId)) return 'Google';
    if (typeof modelId === 'string' && /^mixtral/i.test(modelId)) return 'Mistral AI';
    return 'Other';
  }
  const slug = modelId.split('/')[0].trim();
  const mapped = PROVIDER_DISPLAY_NAMES[slug.toLowerCase()];
  if (mapped) return mapped;
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * Infers model capabilities (`reasoning`, `vision`, `tools`, `tts`, `stt`, `chat`)
 * from explicit API metadata and standard model naming conventions.
 */
export function detectModelCapabilities(raw, gateway = 'openrouter') {
  const id = String(raw?.id || '').toLowerCase();
  const name = String(raw?.name || '').toLowerCase();
  const desc = String(raw?.description || '').toLowerCase();
  const caps = new Set();

  // Speech-to-Text (STT)
  if (id.includes('whisper') || id.includes('distil-whisper')) {
    caps.add('stt');
    return Array.from(caps);
  }

  // Text-to-Speech (TTS)
  if (id.includes('orpheus') || id.includes('playai-tts') || /\btts\b/.test(id)) {
    caps.add('tts');
    return Array.from(caps);
  }

  // Reasoning
  if (
    /deepseek-r1|\bqwq\b|\bo1\b|\bo3\b|\bo4-mini|reasoning|think|gpt-oss|qwen3|r1-distill/.test(
      `${id} ${name}`
    ) ||
    (Array.isArray(raw?.supported_parameters) && raw.supported_parameters.includes('reasoning'))
  ) {
    caps.add('reasoning');
  }

  // Vision
  const inputModalities = raw?.architecture?.input_modalities;
  if (
    (Array.isArray(inputModalities) && inputModalities.includes('image')) ||
    /vision|llava|llama-4-(scout|maverick)|pixtral|gpt-4o|gpt-4\.1|gemini|claude-3|claude-4|qwen.*vl/.test(
      id
    )
  ) {
    caps.add('vision');
  }

  // Tool use / Function calling
  if (
    (Array.isArray(raw?.supported_parameters) && raw.supported_parameters.includes('tools')) ||
    (gateway === 'groq' &&
      /llama-3\.3|llama-3\.1|llama-4|gpt-oss|qwen|kimi|compound|mixtral|gemma2/.test(id) &&
      !id.includes('guard'))
  ) {
    caps.add('tools');
  }

  // Moderation / prompt guard models are excluded from default chat
  if (!id.includes('guard')) {
    caps.add('chat');
  }

  return Array.from(caps);
}

/**
 * Generates a unique composite key for a model so identical IDs across gateways never collide.
 */
export function getModelKey(gateway, id) {
  return gateway === 'groq' ? `groq:${id}` : id;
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
    key: id,
    gateway: 'openrouter',
    name,
    provider: getProviderName(id),
    description,
    contextLength: Number.isFinite(Number(raw.context_length)) ? Number(raw.context_length) : null,
    isFree: free,
    hasKnownPricing,
    promptPrice,
    completionPrice,
    capabilities: detectModelCapabilities(raw, 'openrouter'),
    created: Number.isFinite(Number(raw.created)) ? Number(raw.created) : 0,
  };
}

/**
 * Normalizes a raw Groq `/openai/v1/models` entry into the same unified model shape.
 */
export function normalizeGroqModel(raw) {
  if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (raw.active === false) return null;

  const id = raw.id.trim();
  const capabilities = detectModelCapabilities(raw, 'groq');
  const displayName = id
    .split('/')
    .pop()
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const contextLength = Number.isFinite(Number(raw.context_window))
    ? Number(raw.context_window)
    : Number.isFinite(Number(raw.context_length))
      ? Number(raw.context_length)
      : null;

  return {
    id,
    key: getModelKey('groq', id),
    gateway: 'groq',
    name: displayName,
    provider: getProviderName(id, raw.owned_by),
    description: '',
    contextLength,
    isFree: false,
    hasKnownPricing: false,
    promptPrice: null,
    completionPrice: null,
    capabilities,
    created: Number.isFinite(Number(raw.created)) ? Number(raw.created) : 0,
  };
}

/**
 * Formats pricing summary for display.
 */
export function getPricingLabel(model) {
  if (!model) return 'Pricing unknown';
  if (model.gateway === 'groq') return 'Groq quota / usage';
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
 * Picks a sensible default chat model from the dynamically fetched list.
 */
export function pickDefaultModel(models) {
  if (!Array.isArray(models) || models.length === 0) return '';

  const chatModels = models.filter(
    (m) => !m.capabilities || m.capabilities.includes('chat') || (!m.capabilities.includes('tts') && !m.capabilities.includes('stt'))
  );
  const pool = chatModels.length > 0 ? chatModels : models;

  const freeModels = pool.filter((m) => m.isFree);
  if (freeModels.length > 0) {
    const ranked = [...freeModels].sort((a, b) => {
      const aScore = (a.contextLength || 0) >= 32000 ? 1 : 0;
      const bScore = (b.contextLength || 0) >= 32000 ? 1 : 0;
      if (aScore !== bScore) return bScore - aScore;
      return (b.created || 0) - (a.created || 0);
    });
    return ranked[0].key || ranked[0].id;
  }

  return pool[0].key || pool[0].id;
}

/**
 * Filters and sorts models based on search query, gateway, free-only flag, and capability.
 */
export function filterModels(
  models,
  { query = '', freeOnly = false, gateway = 'all', capability = 'all' } = {}
) {
  if (!Array.isArray(models)) return [];
  const q = query.trim().toLowerCase();

  return models
    .filter((model) => {
      if (gateway !== 'all' && (model.gateway || 'openrouter') !== gateway) return false;
      if (freeOnly && !model.isFree) return false;
      if (capability !== 'all') {
        const caps = model.capabilities || ['chat'];
        if (!caps.includes(capability)) return false;
      }
      if (!q) return true;
      return (
        model.name.toLowerCase().includes(q) ||
        model.id.toLowerCase().includes(q) ||
        model.provider.toLowerCase().includes(q) ||
        (model.description || '').toLowerCase().includes(q) ||
        (model.capabilities || []).some((c) => c.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}
