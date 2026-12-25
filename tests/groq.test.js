import { describe, expect, it } from 'vitest';
import { buildApiMessages } from '../src/services/chat.js';
import { mergeToolCallDeltas, parseSseLine, splitThinkTags } from '../src/services/sse.js';
import {
  getGroqApiKey,
  removeGroqApiKey,
  saveGroqApiKey,
} from '../src/services/storage.js';
import { executeClientTool, safeEvaluateMath } from '../src/services/tools.js';
import { STORAGE_KEYS } from '../src/utils/constants.js';
import { mapProviderError, redactSecrets } from '../src/utils/errors.js';
import {
  filterModels,
  normalizeGroqModel,
  normalizeModel,
} from '../src/utils/models.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('multi-provider Groq & capability support', () => {
  it('stores and removes Groq API key under groq_api_key separately', () => {
    const store = createMemoryStorage();
    saveGroqApiKey('  gsk_test_12345678  ', store);
    expect(store.getItem(STORAGE_KEYS.GROQ_API_KEY)).toBe('gsk_test_12345678');
    expect(STORAGE_KEYS.GROQ_API_KEY).toBe('groq_api_key');
    expect(getGroqApiKey(store)).toBe('gsk_test_12345678');
    removeGroqApiKey(store);
    expect(getGroqApiKey(store)).toBe('');
  });

  it('redacts Groq API keys and formats Groq provider errors', () => {
    const clean = redactSecrets('Failed with gsk_abcdefghijkl12345', 'gsk_abcdefghijkl12345');
    expect(clean).not.toContain('gsk_abcdefghijkl12345');
    expect(mapProviderError(401, null, { gateway: 'groq' }).message).toContain('Groq');
    expect(mapProviderError(429, null, { gateway: 'groq' }).message).toContain('Groq');
  });

  it('normalizes Groq models and detects capabilities accurately', () => {
    const whisper = normalizeGroqModel({ id: 'whisper-large-v3-turbo', owned_by: 'OpenAI' });
    expect(whisper.gateway).toBe('groq');
    expect(whisper.key).toBe('groq:whisper-large-v3-turbo');
    expect(whisper.capabilities).toEqual(['stt']);

    const tts = normalizeGroqModel({ id: 'canopylabs/orpheus-v1-english', owned_by: 'Canopy Labs' });
    expect(tts.capabilities).toEqual(['tts']);

    const reasoning = normalizeGroqModel({ id: 'deepseek-r1-distill-llama-70b', context_window: 131072 });
    expect(reasoning.capabilities).toContain('reasoning');

    const vision = normalizeGroqModel({ id: 'meta-llama/llama-4-scout-17b-16e-instruct' });
    expect(vision.capabilities).toContain('vision');
    expect(vision.capabilities).toContain('tools');

    const orModel = normalizeModel({
      id: 'openai/gpt-4o-mini',
      name: 'GPT-4o Mini',
      pricing: { prompt: '0.00000015', completion: '0.0000006' },
      architecture: { input_modalities: ['text', 'image'] },
      supported_parameters: ['tools'],
    });
    expect(orModel.capabilities).toContain('vision');
    expect(orModel.capabilities).toContain('tools');

    const combined = [whisper, tts, reasoning, vision, orModel];
    expect(filterModels(combined, { gateway: 'groq', capability: 'tts' }).map((m) => m.id)).toEqual([
      'canopylabs/orpheus-v1-english',
    ]);
    expect(filterModels(combined, { capability: 'vision' }).map((m) => m.id)).toEqual([
      'openai/gpt-4o-mini',
      'meta-llama/llama-4-scout-17b-16e-instruct',
    ]);
  });

  it('extracts reasoning deltas, think tags, and merges tool call deltas', () => {
    const line =
      'data: {"choices":[{"delta":{"reasoning":"Step 1","content":"Hi","tool_calls":[{"index":0,"id":"c1","function":{"name":"calc","arguments":"{\\"e\\":"}}]}}]}';
    const parsed = parseSseLine(line, { gateway: 'groq' });
    expect(parsed.reasoning).toBe('Step 1');
    expect(parsed.content).toBe('Hi');
    expect(parsed.toolCalls).toHaveLength(1);

    const acc = [];
    mergeToolCallDeltas(acc, parsed.toolCalls);
    mergeToolCallDeltas(acc, [{ index: 0, function: { arguments: '"1+1"}' } }]);
    expect(acc[0].function.name).toBe('calc');
    expect(acc[0].function.arguments).toBe('{"e":"1+1"}');

    const splitComplete = splitThinkTags('<think>internal plan</think>\nFinal answer');
    expect(splitComplete.reasoning).toBe('internal plan');
    expect(splitComplete.content).toBe('Final answer');

    const splitStreaming = splitThinkTags('<think>still thinking');
    expect(splitStreaming.reasoning).toBe('still thinking');
    expect(splitStreaming.content).toBe('');
  });

  it('safely evaluates arithmetic and executes client-side tools without eval', () => {
    expect(safeEvaluateMath('(12 + 8) * 3 / 4')).toBe(15);
    expect(safeEvaluateMath('2^5 - 2')).toBe(30);
    expect(() => safeEvaluateMath('alert(1)')).toThrow();
    expect(() => safeEvaluateMath('1 / 0')).toThrow();

    const calcOut = JSON.parse(executeClientTool('calculate', '{"expression":"7 * 6"}'));
    expect(calcOut.result).toBe(42);

    const jsonOut = JSON.parse(executeClientTool('format_json', '{"json":"{\\"a\\":1}"}'));
    expect(jsonOut.valid).toBe(true);
    expect(jsonOut.formatted).toContain('"a": 1');

    const timeOut = JSON.parse(executeClientTool('get_current_datetime', '{"timezone":"UTC"}'));
    expect(timeOut.timezone).toBe('UTC');
    expect(timeOut.iso).toBeTruthy();
  });

  it('builds multimodal vision message payloads and strips unsafe image URLs', () => {
    const payload = buildApiMessages([
      {
        role: 'user',
        content: 'Describe this',
        images: [
          { url: 'data:image/png;base64,iVBORw0KGgo=' },
          { url: 'javascript:alert(1)' },
        ],
      },
    ]);
    expect(payload).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Describe this' },
          { type: 'image_url', image_url: { url: 'data:image/png;base64,iVBORw0KGgo=' } },
        ],
      },
    ]);
  });
});
