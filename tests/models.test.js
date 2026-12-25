import { describe, expect, it } from 'vitest';
import {
  filterModels,
  formatContextLength,
  getPricingLabel,
  getProviderName,
  isModelFree,
  normalizeModel,
  pickDefaultModel,
} from '../src/utils/models.js';

describe('model utilities', () => {
  it('identifies genuinely free models strictly from pricing metadata', () => {
    expect(isModelFree({ pricing: { prompt: '0', completion: '0' } })).toBe(true);
    expect(isModelFree({ pricing: { prompt: 0, completion: '0.0' } })).toBe(true);
    // Paid models
    expect(isModelFree({ pricing: { prompt: '0.000001', completion: '0' } })).toBe(false);
    expect(isModelFree({ pricing: { prompt: '0', completion: '0.000002' } })).toBe(false);
    // Missing or dynamic routing pricing (-1)
    expect(isModelFree({ pricing: { prompt: '-1', completion: '-1' } })).toBe(false);
    expect(isModelFree({ pricing: {} })).toBe(false);
    expect(isModelFree(null)).toBe(false);
  });

  it('derives human-readable provider names', () => {
    expect(getProviderName('openai/gpt-4o')).toBe('OpenAI');
    expect(getProviderName('anthropic/claude-3.5-sonnet')).toBe('Anthropic');
    expect(getProviderName('google/gemini-2.0-flash-exp:free')).toBe('Google');
    expect(getProviderName('custom-vendor/my-model')).toBe('Custom Vendor');
    expect(getProviderName('standalone')).toBe('Other');
  });

  it('formats context lengths and pricing labels', () => {
    expect(formatContextLength(128000)).toBe('128K');
    expect(formatContextLength(1000000)).toBe('1M');
    expect(formatContextLength(1500000)).toBe('1.5M');
    expect(formatContextLength(null)).toBe(null);

    const free = normalizeModel({
      id: 'meta-llama/llama-3:free',
      name: 'Llama 3 Free',
      pricing: { prompt: '0', completion: '0' },
      context_length: 64000,
    });
    expect(free.isFree).toBe(true);
    expect(getPricingLabel(free)).toBe('Free');

    const paid = normalizeModel({
      id: 'openai/gpt-4o-mini',
      name: 'GPT-4o Mini',
      pricing: { prompt: '0.00000015', completion: '0.0000006' },
      context_length: 128000,
    });
    expect(paid.isFree).toBe(false);
    expect(getPricingLabel(paid)).toBe('$0.15 in / $0.6 out per 1M');
  });

  it('filters models by query and free-only flag, prioritizing free models', () => {
    const models = [
      normalizeModel({
        id: 'openai/gpt-4o',
        name: 'GPT-4o',
        description: 'Flagship multimodal model',
        pricing: { prompt: '0.0000025', completion: '0.00001' },
      }),
      normalizeModel({
        id: 'deepseek/deepseek-r1:free',
        name: 'DeepSeek R1 Free',
        description: 'Reasoning model',
        pricing: { prompt: '0', completion: '0' },
        context_length: 64000,
        created: 100,
      }),
      normalizeModel({
        id: 'google/gemma-3:free',
        name: 'Gemma 3 Free',
        description: 'Open lightweight model',
        pricing: { prompt: '0', completion: '0' },
        context_length: 32000,
        created: 200,
      }),
    ];

    const freeOnly = filterModels(models, { freeOnly: true });
    expect(freeOnly.map((m) => m.id)).toEqual([
      'deepseek/deepseek-r1:free',
      'google/gemma-3:free',
    ]);

    const searched = filterModels(models, { query: 'reasoning' });
    expect(searched.map((m) => m.id)).toEqual(['deepseek/deepseek-r1:free']);

    expect(pickDefaultModel(models)).toBe('google/gemma-3:free');
  });
});
