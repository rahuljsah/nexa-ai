/**
 * Redacts any string that resembles an OpenRouter or Groq API key so credentials
 * never leak into error messages, UI toasts, or console output.
 */
export function redactSecrets(text, apiKey = '') {
  if (typeof text !== 'string') return '';
  let clean = text;
  if (apiKey && apiKey.length >= 6) {
    clean = clean.split(apiKey).join('[redacted]');
  }
  // Redact OpenRouter-style keys (sk-or-...), Groq-style keys (gsk_...), and bearer tokens.
  clean = clean.replace(/sk-or-[a-zA-Z0-9_-]{8,}/g, '[redacted]');
  clean = clean.replace(/gsk_[a-zA-Z0-9_-]{8,}/g, '[redacted]');
  clean = clean.replace(/Bearer\s+[a-zA-Z0-9._-]{12,}/gi, 'Bearer [redacted]');
  return clean;
}

export class AppError extends Error {
  constructor(message, { code = 'UNKNOWN', status = null, action = null } = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.action = action; // 'settings' | 'models' | 'retry' | null
  }
}

/**
 * Converts HTTP status codes, provider API error payloads, or network errors
 * into clear, user-friendly AppError instances with actionable recovery hints.
 */
export function mapProviderError(
  status,
  payload,
  { gateway = 'openrouter', isFreeModel = false, apiKey = '' } = {}
) {
  const providerLabel = gateway === 'groq' ? 'Groq' : 'OpenRouter';
  const rawMessage =
    typeof payload?.error?.message === 'string'
      ? payload.error.message
      : typeof payload?.message === 'string'
        ? payload.message
        : '';
  const safeDetail = redactSecrets(rawMessage, apiKey);
  const lower = safeDetail.toLowerCase();

  if (status === 401) {
    return new AppError(
      `Your ${providerLabel} API key is invalid or expired. Please check it in Settings.`,
      { code: 'INVALID_API_KEY', status, action: 'settings' }
    );
  }

  if (status === 402 || lower.includes('insufficient credits') || lower.includes('more credits')) {
    return new AppError(
      `Your ${providerLabel} account does not have enough credits for this model. Add credits or switch to another model.`,
      { code: 'INSUFFICIENT_CREDITS', status, action: 'models' }
    );
  }

  if (status === 403) {
    return new AppError(
      safeDetail ||
        `Access to this model or request was denied by your ${providerLabel} key settings.`,
      { code: 'FORBIDDEN', status, action: 'settings' }
    );
  }

  if (status === 404 || lower.includes('no endpoints found') || lower.includes('model not found') || lower.includes('does not exist')) {
    return new AppError(
      `The selected model is currently unavailable on ${providerLabel}. Please choose another model.`,
      { code: 'MODEL_UNAVAILABLE', status, action: 'models' }
    );
  }

  if (status === 408 || status === 504) {
    return new AppError(
      'The request timed out waiting for the model to respond. Please try again.',
      { code: 'TIMEOUT', status, action: 'retry' }
    );
  }

  if (status === 429) {
    const message =
      gateway === 'openrouter' && isFreeModel
        ? 'This free model has reached its rate limit. Wait a moment and retry, or switch to another free model.'
        : `Rate limit reached on ${providerLabel}. Please wait a moment and try again.`;
    return new AppError(message, { code: 'RATE_LIMIT', status, action: 'models' });
  }

  if (status >= 500 && status < 600) {
    return new AppError(
      `${providerLabel} or the upstream model provider is temporarily unavailable. Please retry or switch models.`,
      { code: 'SERVICE_ERROR', status, action: 'retry' }
    );
  }

  if (status === 400) {
    if (lower.includes('context') || lower.includes('token') || lower.includes('request too large')) {
      return new AppError(
        'This conversation is too long for the selected model. Try switching to a model with a larger context window or starting a new chat.',
        { code: 'CONTEXT_LENGTH', status, action: 'models' }
      );
    }
    return new AppError(
      safeDetail || 'The request could not be processed. Check your message or try another model.',
      { code: 'BAD_REQUEST', status, action: 'retry' }
    );
  }

  return new AppError(
    safeDetail || `Something went wrong while communicating with ${providerLabel}. Please try again.`,
    { code: 'API_ERROR', status, action: 'retry' }
  );
}

// Backwards-compatible alias
export function mapOpenRouterError(status, payload, options = {}) {
  return mapProviderError(status, payload, { gateway: 'openrouter', ...options });
}

export function normalizeThrownError(err, apiKey = '', { gateway = 'openrouter' } = {}) {
  if (err instanceof AppError) return err;
  if (err?.name === 'AbortError') {
    return new AppError('Generation stopped.', { code: 'ABORTED' });
  }
  if (err instanceof TypeError) {
    if (gateway === 'groq') {
      return new AppError(
        'Could not reach Groq directly from the browser. Check your internet connection or browser CORS restrictions (OpenRouter also hosts several Groq models without CORS limits).',
        { code: 'NETWORK_ERROR', action: 'models' }
      );
    }
    return new AppError(
      'Network error: unable to reach OpenRouter. Check your internet connection and try again.',
      { code: 'NETWORK_ERROR', action: 'retry' }
    );
  }
  const safeMsg = redactSecrets(err?.message || 'An unexpected error occurred.', apiKey);
  return new AppError(safeMsg, { code: 'UNKNOWN', action: 'retry' });
}
