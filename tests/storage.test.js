import { describe, expect, it } from 'vitest';
import {
  buildApiMessages,
  generateConversationTitle,
  serializeConversationsForExport,
} from '../src/services/chat.js';
import {
  getApiKey,
  getConversations,
  getModelsCache,
  getSelectedModel,
  removeApiKey,
  saveApiKey,
  saveConversations,
  saveModelsCache,
  saveSelectedModel,
} from '../src/services/storage.js';
import { STORAGE_KEYS } from '../src/utils/constants.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

describe('storage service', () => {
  it('stores and removes API key under exact key openrouter_api_key', () => {
    const store = createMemoryStorage();
    expect(getApiKey(store)).toBe('');

    saveApiKey('  sk-or-v1-test-key  ', store);
    expect(store.getItem(STORAGE_KEYS.API_KEY)).toBe('sk-or-v1-test-key');
    expect(STORAGE_KEYS.API_KEY).toBe('openrouter_api_key');
    expect(getApiKey(store)).toBe('sk-or-v1-test-key');

    removeApiKey(store);
    expect(getApiKey(store)).toBe('');
  });

  it('recovers cleanly from corrupted conversation JSON', () => {
    const store = createMemoryStorage();
    store.setItem(STORAGE_KEYS.CONVERSATIONS, '{not valid json');
    expect(getConversations(store)).toEqual([]);
  });

  it('sanitizes conversations and never stores API keys inside conversation records', () => {
    const store = createMemoryStorage();
    saveConversations(
      [
        {
          id: 'conv-1',
          title: 'Test Chat',
          model: 'openai/gpt-4o-mini',
          apiKey: 'sk-or-v1-secret-should-be-dropped',
          createdAt: 1000,
          updatedAt: 2000,
          messages: [
            { id: 'm1', role: 'user', content: 'Hello', createdAt: 1000 },
            { id: 'm2', role: 'assistant', content: 'Hi there!', createdAt: 1500 },
          ],
        },
      ],
      store
    );

    const raw = store.getItem(STORAGE_KEYS.CONVERSATIONS);
    expect(raw).not.toContain('sk-or-v1-secret-should-be-dropped');

    const loaded = getConversations(store);
    expect(loaded).toHaveLength(1);
    expect(loaded[0].title).toBe('Test Chat');
    expect(loaded[0].messages).toHaveLength(2);

    const exported = serializeConversationsForExport(loaded);
    expect(exported).not.toContain('apiKey');
  });

  it('persists selected model and handles cache freshness TTL', () => {
    const store = createMemoryStorage();
    saveSelectedModel('google/gemma-3:free', store);
    expect(getSelectedModel(store)).toBe('google/gemma-3:free');

    saveModelsCache([{ id: 'a/b' }], store, 1000);
    expect(getModelsCache(store, 1500).isFresh).toBe(true);
    expect(getModelsCache(store, 1000 + 2 * 60 * 60 * 1000).isFresh).toBe(false);
  });

  it('formats conversation titles and API message payloads cleanly', () => {
    expect(generateConversationTitle('Explain quantum computing simply.')).toBe(
      'Explain quantum computing simply.'
    );
    expect(generateConversationTitle('   ').length).toBeGreaterThan(0);

    const payload = buildApiMessages(
      [
        { role: 'user', content: 'Hi' },
        { role: 'assistant', content: '', error: 'Failed' },
        { role: 'assistant', content: 'Hello!' },
        { role: 'user', content: 'Next question' },
      ],
      'Be concise.'
    );
    expect(payload).toEqual([
      { role: 'system', content: 'Be concise.' },
      { role: 'user', content: 'Hi' },
      { role: 'assistant', content: 'Hello!' },
      { role: 'user', content: 'Next question' },
    ]);
  });
});
