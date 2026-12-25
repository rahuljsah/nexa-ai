import {
  APP_NAME,
  OPENROUTER_CHAT_URL,
  OPENROUTER_KEY_INFO_URL,
  OPENROUTER_MODELS_URL,
} from '../utils/constants.js';
import { AppError, mapOpenRouterError, normalizeThrownError } from '../utils/errors.js';
import { normalizeModel } from '../utils/models.js';

function getAppHeaders(apiKey) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Title': APP_NAME,
  };
  if (typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null') {
    headers['HTTP-Referer'] = window.location.origin;
  }
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

/**
 * Fetches the live model catalogue from OpenRouter.
 * Does not transmit the user's API key because `/models` is a public endpoint.
 */
export async function fetchOpenRouterModels({ signal } = {}) {
  try {
    const response = await fetch(OPENROUTER_MODELS_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });

    if (!response.ok) {
      let payload = null;
      try {
        payload = await response.json();
      } catch {
        /* ignore non-JSON body */
      }
      throw mapOpenRouterError(response.status, payload);
    }

    const json = await response.json();
    const rawList = Array.isArray(json?.data) ? json.data : [];
    const models = rawList.map(normalizeModel).filter(Boolean);

    if (models.length === 0) {
      throw new AppError('OpenRouter returned an empty model catalogue. Please try refreshing.', {
        code: 'EMPTY_MODELS',
        action: 'retry',
      });
    }

    return models;
  } catch (err) {
    throw normalizeThrownError(err);
  }
}

/**
 * Validates the user's OpenRouter API key against `/api/v1/auth/key`.
 * Does not consume any completion tokens or expose the key in the returned object.
 */
export async function testOpenRouterConnection(apiKey, { signal } = {}) {
  const trimmed = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!trimmed) {
    throw new AppError('Enter an OpenRouter API key before testing the connection.', {
      code: 'MISSING_API_KEY',
      action: 'settings',
    });
  }

  try {
    const response = await fetch(OPENROUTER_KEY_INFO_URL, {
      method: 'GET',
      headers: getAppHeaders(trimmed),
      signal,
    });

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      /* ignore non-JSON body */
    }

    if (!response.ok) {
      throw mapOpenRouterError(response.status, payload, { apiKey: trimmed });
    }

    const data = payload?.data || {};
    return {
      ok: true,
      label: typeof data.label === 'string' ? data.label : '',
      usage: Number.isFinite(Number(data.usage)) ? Number(data.usage) : null,
      limit: data.limit !== null && data.limit !== undefined && Number.isFinite(Number(data.limit))
        ? Number(data.limit)
        : null,
      isFreeTier: Boolean(data.is_free_tier),
    };
  } catch (err) {
    throw normalizeThrownError(err, trimmed);
  }
}

/**
 * Parses a single Server-Sent Event `data:` line from OpenRouter's streaming response.
 * Returns `{ done, content, error }`.
 */
export function parseSseLine(rawLine, { isFreeModel = false, apiKey = '' } = {}) {
  const line = rawLine.trim();
  if (!line || line.startsWith(':')) {
    return { skip: true };
  }
  if (!line.startsWith('data:')) {
    return { skip: true };
  }

  const data = line.slice(5).trim();
  if (!data) {
    return { skip: true };
  }
  if (data === '[DONE]') {
    return { done: true };
  }

  let parsed;
  try {
    parsed = JSON.parse(data);
  } catch {
    return { skip: true };
  }

  if (parsed?.error) {
    const status = Number(parsed.error.code) || 500;
    return {
      error: mapOpenRouterError(status, parsed, { isFreeModel, apiKey }),
    };
  }

  const choice = parsed?.choices?.[0];
  const deltaContent = choice?.delta?.content;

  if (typeof deltaContent === 'string' && deltaContent.length > 0) {
    return { content: deltaContent };
  }

  // Some providers send content as an array of text parts.
  if (Array.isArray(deltaContent)) {
    const text = deltaContent
      .map((part) => (typeof part === 'string' ? part : typeof part?.text === 'string' ? part.text : ''))
      .join('');
    if (text) {
      return { content: text };
    }
  }

  // Fallback for non-delta chunks.
  if (typeof choice?.message?.content === 'string' && choice.message.content.length > 0) {
    return { content: choice.message.content };
  }

  return { skip: true };
}

/**
 * Streams a chat completion directly from OpenRouter using Server-Sent Events.
 * Calls `onChunk(deltaText, fullText)` progressively for each content token.
 */
export async function streamChatCompletion({
  apiKey,
  model,
  messages,
  isFreeModel = false,
  signal,
  onChunk,
}) {
  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!trimmedKey) {
    throw new AppError('Connect your OpenRouter API key in Settings to start chatting.', {
      code: 'MISSING_API_KEY',
      action: 'settings',
    });
  }
  if (!model) {
    throw new AppError('Please select a model before sending a message.', {
      code: 'MISSING_MODEL',
      action: 'models',
    });
  }

  let response;
  try {
    response = await fetch(OPENROUTER_CHAT_URL, {
      method: 'POST',
      headers: getAppHeaders(trimmedKey),
      body: JSON.stringify({
        model,
        messages,
        stream: true,
      }),
      signal,
    });
  } catch (err) {
    throw normalizeThrownError(err, trimmedKey);
  }

  if (!response.ok) {
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      /* ignore non-JSON body */
    }
    throw mapOpenRouterError(response.status, payload, {
      isFreeModel,
      apiKey: trimmedKey,
    });
  }

  const contentType = response.headers.get('content-type') || '';

  // Handle unexpected non-streaming JSON response gracefully.
  if (contentType.includes('application/json') && !contentType.includes('event-stream')) {
    const json = await response.json();
    if (json?.error) {
      throw mapOpenRouterError(Number(json.error.code) || 500, json, {
        isFreeModel,
        apiKey: trimmedKey,
      });
    }
    const text = json?.choices?.[0]?.message?.content;
    if (typeof text === 'string' && text.length > 0) {
      onChunk?.(text, text);
      return { text, aborted: false };
    }
    throw new AppError('The model returned an empty response. Please try again.', {
      code: 'EMPTY_RESPONSE',
      action: 'retry',
    });
  }

  if (!response.body) {
    throw new AppError('Streaming is not supported in this browser response.', {
      code: 'STREAM_UNSUPPORTED',
      action: 'retry',
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';
  let receivedDone = false;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      // Keep trailing incomplete line in the buffer until the next chunk arrives.
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const result = parseSseLine(line, { isFreeModel, apiKey: trimmedKey });
        if (result.skip) continue;
        if (result.done) {
          receivedDone = true;
          break;
        }
        if (result.error) {
          throw result.error;
        }
        if (result.content) {
          fullText += result.content;
          onChunk?.(result.content, fullText);
        }
      }

      if (receivedDone) {
        break;
      }
    }

    // Flush any remaining decoded bytes and buffered line.
    buffer += decoder.decode();
    if (!receivedDone && buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        const result = parseSseLine(line, { isFreeModel, apiKey: trimmedKey });
        if (result.skip) continue;
        if (result.done) {
          receivedDone = true;
          break;
        }
        if (result.error) {
          throw result.error;
        }
        if (result.content) {
          fullText += result.content;
          onChunk?.(result.content, fullText);
        }
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { text: fullText, aborted: true };
    }
    throw normalizeThrownError(err, trimmedKey);
  } finally {
    try {
      await reader.cancel();
    } catch {
      /* reader already closed */
    }
  }

  if (!fullText) {
    throw new AppError(
      'The model returned an empty response or the stream ended unexpectedly. Please retry.',
      { code: 'EMPTY_RESPONSE', action: 'retry' }
    );
  }

  return { text: fullText, aborted: false };
}
