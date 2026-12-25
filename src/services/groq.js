import {
  GROQ_CHAT_URL,
  GROQ_MODELS_URL,
  GROQ_STT_URL,
  GROQ_TTS_URL,
} from '../utils/constants.js';
import { AppError, mapProviderError, normalizeThrownError } from '../utils/errors.js';
import { normalizeGroqModel } from '../utils/models.js';
import { mergeToolCallDeltas, parseSseLine, splitThinkTags } from './sse.js';

function getGroqHeaders(apiKey, isJson = true) {
  const headers = {};
  if (isJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

/**
 * Fetches live models from Groq (`GET /openai/v1/models`).
 * Groq requires the user's Bearer key on this endpoint.
 */
export async function fetchGroqModels(apiKey, { signal } = {}) {
  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!trimmedKey) {
    throw new AppError('Add your Groq API key in Settings to load Groq models.', {
      code: 'MISSING_API_KEY',
      action: 'settings',
    });
  }

  try {
    const response = await fetch(GROQ_MODELS_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${trimmedKey}`,
      },
      signal,
    });

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      /* ignore non-JSON body */
    }

    if (!response.ok) {
      throw mapProviderError(response.status, payload, {
        gateway: 'groq',
        apiKey: trimmedKey,
      });
    }

    const rawList = Array.isArray(payload?.data) ? payload.data : [];
    const models = rawList.map(normalizeGroqModel).filter(Boolean);

    if (models.length === 0) {
      throw new AppError('Groq returned an empty model catalogue. Please try refreshing.', {
        code: 'EMPTY_MODELS',
        action: 'retry',
      });
    }

    return models;
  } catch (err) {
    throw normalizeThrownError(err, trimmedKey, { gateway: 'groq' });
  }
}

/**
 * Tests a Groq API key by listing models (consumes zero tokens).
 */
export async function testGroqConnection(apiKey, { signal } = {}) {
  const models = await fetchGroqModels(apiKey, { signal });
  return {
    ok: true,
    modelCount: models.length,
    models,
  };
}

/**
 * Streams a chat completion directly from Groq with support for reasoning output
 * and OpenAI-compatible function calling / tool use deltas.
 */
export async function streamGroqChatCompletion({
  apiKey,
  model,
  messages,
  tools,
  signal,
  onChunk,
}) {
  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!trimmedKey) {
    throw new AppError('Connect your Groq API key in Settings to use Groq models.', {
      code: 'MISSING_API_KEY',
      action: 'settings',
    });
  }
  if (!model) {
    throw new AppError('Please select a Groq model before sending a message.', {
      code: 'MISSING_MODEL',
      action: 'models',
    });
  }

  const body = {
    model,
    messages,
    stream: true,
  };
  if (Array.isArray(tools) && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }

  let response;
  try {
    response = await fetch(GROQ_CHAT_URL, {
      method: 'POST',
      headers: getGroqHeaders(trimmedKey, true),
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    throw normalizeThrownError(err, trimmedKey, { gateway: 'groq' });
  }

  if (!response.ok) {
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      /* ignore non-JSON body */
    }
    throw mapProviderError(response.status, payload, {
      gateway: 'groq',
      apiKey: trimmedKey,
    });
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json') && !contentType.includes('event-stream')) {
    const json = await response.json();
    if (json?.error) {
      throw mapProviderError(Number(json.error.code) || 500, json, {
        gateway: 'groq',
        apiKey: trimmedKey,
      });
    }
    const msg = json?.choices?.[0]?.message || {};
    const split = splitThinkTags(msg.content || '', msg.reasoning || msg.reasoning_content || '');
    const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    if (split.content || split.reasoning) {
      onChunk?.(split);
    }
    return {
      text: split.content,
      reasoning: split.reasoning,
      toolCalls,
      aborted: false,
    };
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
  let rawText = '';
  let rawReasoning = '';
  const toolCallsAcc = [];
  let receivedDone = false;

  const emitUpdate = () => {
    const split = splitThinkTags(rawText, rawReasoning);
    onChunk?.(split);
    return split;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const result = parseSseLine(line, { gateway: 'groq', apiKey: trimmedKey });
        if (result.skip) continue;
        if (result.done) {
          receivedDone = true;
          break;
        }
        if (result.error) throw result.error;

        if (result.content) rawText += result.content;
        if (result.reasoning) rawReasoning += result.reasoning;
        if (result.toolCalls) mergeToolCallDeltas(toolCallsAcc, result.toolCalls);

        if (result.content || result.reasoning) {
          emitUpdate();
        }
      }

      if (receivedDone) break;
    }

    buffer += decoder.decode();
    if (!receivedDone && buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        const result = parseSseLine(line, { gateway: 'groq', apiKey: trimmedKey });
        if (result.skip) continue;
        if (result.done) {
          receivedDone = true;
          break;
        }
        if (result.error) throw result.error;
        if (result.content) rawText += result.content;
        if (result.reasoning) rawReasoning += result.reasoning;
        if (result.toolCalls) mergeToolCallDeltas(toolCallsAcc, result.toolCalls);
        if (result.content || result.reasoning) emitUpdate();
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') {
      const split = splitThinkTags(rawText, rawReasoning);
      return { text: split.content, reasoning: split.reasoning, toolCalls: [], aborted: true };
    }
    throw normalizeThrownError(err, trimmedKey, { gateway: 'groq' });
  } finally {
    try {
      await reader.cancel();
    } catch {
      /* reader already closed */
    }
  }

  const finalSplit = splitThinkTags(rawText, rawReasoning);
  const completedTools = toolCallsAcc.filter(Boolean);

  if (!finalSplit.content && !finalSplit.reasoning && completedTools.length === 0) {
    throw new AppError(
      'The model returned an empty response or the stream ended unexpectedly. Please retry.',
      { code: 'EMPTY_RESPONSE', action: 'retry' }
    );
  }

  return {
    text: finalSplit.content,
    reasoning: finalSplit.reasoning,
    toolCalls: completedTools,
    aborted: false,
  };
}

/**
 * Generates spoken audio (WAV blob) from text via Groq TTS (`POST /openai/v1/audio/speech`).
 */
export async function generateGroqSpeech({ apiKey, model, input, voice = 'autumn', signal }) {
  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!trimmedKey) {
    throw new AppError('Connect your Groq API key in Settings to generate speech.', {
      code: 'MISSING_API_KEY',
      action: 'settings',
    });
  }

  let response;
  try {
    response = await fetch(GROQ_TTS_URL, {
      method: 'POST',
      headers: getGroqHeaders(trimmedKey, true),
      body: JSON.stringify({
        model,
        input,
        voice,
        response_format: 'wav',
      }),
      signal,
    });
  } catch (err) {
    throw normalizeThrownError(err, trimmedKey, { gateway: 'groq' });
  }

  if (!response.ok) {
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      /* ignore non-JSON body */
    }
    throw mapProviderError(response.status, payload, {
      gateway: 'groq',
      apiKey: trimmedKey,
    });
  }

  const blob = await response.blob();
  return {
    blob,
    audioUrl: URL.createObjectURL(blob),
    mimeType: blob.type || 'audio/wav',
  };
}

/**
 * Transcribes an audio file/recording via Groq STT (`POST /openai/v1/audio/transcriptions`).
 */
export async function transcribeGroqAudio({ apiKey, model, file, signal }) {
  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!trimmedKey) {
    throw new AppError('Connect your Groq API key in Settings to transcribe audio.', {
      code: 'MISSING_API_KEY',
      action: 'settings',
    });
  }
  if (!file) {
    throw new AppError('Please attach or record an audio file first.', {
      code: 'MISSING_AUDIO',
    });
  }

  const formData = new FormData();
  formData.append('file', file, file.name || 'recording.webm');
  formData.append('model', model || 'whisper-large-v3-turbo');
  formData.append('response_format', 'json');

  let response;
  try {
    response = await fetch(GROQ_STT_URL, {
      method: 'POST',
      headers: getGroqHeaders(trimmedKey, false),
      body: formData,
      signal,
    });
  } catch (err) {
    throw normalizeThrownError(err, trimmedKey, { gateway: 'groq' });
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    /* ignore non-JSON body */
  }

  if (!response.ok) {
    throw mapProviderError(response.status, payload, {
      gateway: 'groq',
      apiKey: trimmedKey,
    });
  }

  const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
  if (!text) {
    throw new AppError('No speech was detected in that audio clip.', {
      code: 'EMPTY_TRANSCRIPT',
      action: 'retry',
    });
  }
  return text;
}
