import { describe, expect, it } from 'vitest';
import { parseSseLine } from '../src/services/openrouter.js';
import { mapOpenRouterError, redactSecrets } from '../src/utils/errors.js';

describe('OpenRouter SSE parsing & error handling', () => {
  it('skips blank lines and SSE keep-alive comments', () => {
    expect(parseSseLine('')).toEqual({ skip: true });
    expect(parseSseLine(': OPENROUTER PROCESSING')).toEqual({ skip: true });
    expect(parseSseLine('event: ping')).toEqual({ skip: true });
  });

  it('detects [DONE] termination chunk', () => {
    expect(parseSseLine('data: [DONE]')).toEqual({ done: true });
  });

  it('extracts delta content chunks cleanly', () => {
    const line =
      'data: {"choices":[{"delta":{"content":"Hello, world!"}}]}';
    expect(parseSseLine(line)).toEqual({ content: 'Hello, world!' });
  });

  it('extracts inline SSE stream errors safely', () => {
    const line =
      'data: {"error":{"code":429,"message":"Rate limit exceeded for sk-or-v1-abcdefgh123456"}}';
    const result = parseSseLine(line, {
      isFreeModel: true,
      apiKey: 'sk-or-v1-abcdefgh123456',
    });
    expect(result.error).toBeDefined();
    expect(result.error.code).toBe('RATE_LIMIT');
    expect(result.error.message).not.toContain('sk-or-v1-abcdefgh123456');
  });

  it('redacts secrets and maps HTTP status codes to friendly errors', () => {
    const cleaned = redactSecrets(
      'Authorization: Bearer sk-or-v1-1234567890abcdef failed',
      'sk-or-v1-1234567890abcdef'
    );
    expect(cleaned).not.toContain('sk-or-v1-1234567890abcdef');

    expect(mapOpenRouterError(401, null).code).toBe('INVALID_API_KEY');
    expect(mapOpenRouterError(402, null).code).toBe('INSUFFICIENT_CREDITS');
    expect(mapOpenRouterError(404, null).code).toBe('MODEL_UNAVAILABLE');
    expect(mapOpenRouterError(429, null, { isFreeModel: true }).message).toContain(
      'free model'
    );
    expect(mapOpenRouterError(503, null).code).toBe('SERVICE_ERROR');
  });
});
