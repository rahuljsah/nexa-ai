import { mapProviderError } from '../utils/errors.js';

/**
 * Parses a single Server-Sent Event `data:` line from OpenAI-compatible streaming APIs
 * (OpenRouter and Groq).
 * Returns `{ skip }`, `{ done }`, `{ error }`, or `{ content, reasoning, toolCalls }`.
 */
export function parseSseLine(
  rawLine,
  { gateway = 'openrouter', isFreeModel = false, apiKey = '' } = {}
) {
  const line = rawLine.trim();
  if (!line || line.startsWith(':') || !line.startsWith('data:')) {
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
      error: mapProviderError(status, parsed, { gateway, isFreeModel, apiKey }),
    };
  }

  const choice = parsed?.choices?.[0];
  const delta = choice?.delta;

  let content = '';
  if (typeof delta?.content === 'string') {
    content = delta.content;
  } else if (Array.isArray(delta?.content)) {
    content = delta.content
      .map((part) => (typeof part === 'string' ? part : typeof part?.text === 'string' ? part.text : ''))
      .join('');
  } else if (typeof choice?.message?.content === 'string') {
    content = choice.message.content;
  }

  let reasoning = '';
  if (typeof delta?.reasoning === 'string') {
    reasoning = delta.reasoning;
  } else if (typeof delta?.reasoning_content === 'string') {
    reasoning = delta.reasoning_content;
  } else if (typeof choice?.message?.reasoning === 'string') {
    reasoning = choice.message.reasoning;
  }

  const toolCalls = Array.isArray(delta?.tool_calls) ? delta.tool_calls : null;

  if (!content && !reasoning && !toolCalls) {
    return { skip: true };
  }

  return {
    content: content || undefined,
    reasoning: reasoning || undefined,
    toolCalls: toolCalls || undefined,
  };
}

/**
 * Extracts inline `<think>...</think>` blocks from streamed content so reasoning models
 * render their thought process in a clean collapsible block.
 */
export function splitThinkTags(rawText, existingReasoning = '') {
  if (typeof rawText !== 'string' || !rawText.includes('<think>')) {
    return { content: rawText || '', reasoning: existingReasoning || '' };
  }

  let reasoningParts = existingReasoning ? [existingReasoning] : [];
  let visible = rawText;

  // Complete <think>...</think> blocks
  visible = visible.replace(/<think>([\s\S]*?)<\/think>/g, (_match, inner) => {
    const trimmed = inner.trim();
    if (trimmed) reasoningParts.push(trimmed);
    return '';
  });

  // Unclosed <think>... block while streaming
  const openIdx = visible.indexOf('<think>');
  if (openIdx !== -1) {
    const inner = visible.slice(openIdx + 7).trim();
    if (inner) reasoningParts.push(inner);
    visible = visible.slice(0, openIdx);
  }

  return {
    content: visible.trimStart(),
    reasoning: reasoningParts.join('\n\n').trim(),
  };
}

/**
 * Merges streamed OpenAI-format `delta.tool_calls` fragments into complete tool call objects.
 */
export function mergeToolCallDeltas(accumulator, deltas) {
  for (const delta of deltas) {
    const idx = Number.isInteger(delta.index) ? delta.index : accumulator.length;
    if (!accumulator[idx]) {
      accumulator[idx] = {
        id: delta.id || `call_${idx}`,
        type: delta.type || 'function',
        function: {
          name: delta.function?.name || '',
          arguments: delta.function?.arguments || '',
        },
      };
    } else {
      if (delta.id) accumulator[idx].id = delta.id;
      if (delta.function?.name) accumulator[idx].function.name += delta.function.name;
      if (delta.function?.arguments) {
        accumulator[idx].function.arguments += delta.function.arguments;
      }
    }
  }
  return accumulator;
}
