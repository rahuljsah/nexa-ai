import {
  DEFAULT_PREFERENCES,
  MODELS_CACHE_TTL_MS,
  STORAGE_KEYS,
} from '../utils/constants.js';

/**
 * Safe wrapper around browser localStorage.
 * Handles unavailable storage (private browsing, blocked site data, quota exceeded)
 * and corrupted JSON without throwing.
 *
 * Security note: API keys (`openrouter_api_key`, `groq_api_key`) are stored strictly
 * separated from conversation objects and caches.
 */

function getStorage(customStorage) {
  if (customStorage) return customStorage;
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function isStorageAvailable(customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return false;
  try {
    const testKey = '__nexa_storage_test__';
    storage.setItem(testKey, '1');
    storage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

function readJson(key, fallback, customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value, customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function readRawKey(storageKey, customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return '';
  try {
    const value = storage.getItem(storageKey);
    return typeof value === 'string' ? value.trim() : '';
  } catch {
    return '';
  }
}

function writeRawKey(storageKey, key, customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return false;
  const trimmed = typeof key === 'string' ? key.trim() : '';
  try {
    if (!trimmed) {
      storage.removeItem(storageKey);
    } else {
      storage.setItem(storageKey, trimmed);
    }
    return true;
  } catch {
    return false;
  }
}

function deleteRawKey(storageKey, customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return false;
  try {
    storage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}

// --- OpenRouter API Key (`openrouter_api_key`) ---

export const getApiKey = (customStorage) => readRawKey(STORAGE_KEYS.API_KEY, customStorage);
export const saveApiKey = (key, customStorage) => writeRawKey(STORAGE_KEYS.API_KEY, key, customStorage);
export const removeApiKey = (customStorage) => deleteRawKey(STORAGE_KEYS.API_KEY, customStorage);

// --- Groq API Key (`groq_api_key`) ---

export const getGroqApiKey = (customStorage) => readRawKey(STORAGE_KEYS.GROQ_API_KEY, customStorage);
export const saveGroqApiKey = (key, customStorage) => writeRawKey(STORAGE_KEYS.GROQ_API_KEY, key, customStorage);
export const removeGroqApiKey = (customStorage) => deleteRawKey(STORAGE_KEYS.GROQ_API_KEY, customStorage);

// --- Conversations (never store API keys or ephemeral blob URLs inside records) ---

function sanitizeToolCalls(list) {
  if (!Array.isArray(list)) return undefined;
  const clean = list
    .filter((tc) => tc && typeof tc.name === 'string')
    .map((tc) => ({
      id: typeof tc.id === 'string' ? tc.id : '',
      name: tc.name,
      arguments: typeof tc.arguments === 'string' ? tc.arguments : '',
      result: typeof tc.result === 'string' ? tc.result : '',
    }));
  return clean.length > 0 ? clean : undefined;
}

function sanitizeMessage(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const role =
    msg.role === 'user' || msg.role === 'assistant' || msg.role === 'system'
      ? msg.role
      : null;
  if (!role) return null;

  return {
    id: typeof msg.id === 'string' ? msg.id : crypto.randomUUID(),
    role,
    content: typeof msg.content === 'string' ? msg.content : '',
    reasoning: typeof msg.reasoning === 'string' && msg.reasoning ? msg.reasoning : undefined,
    toolCalls: sanitizeToolCalls(msg.toolCalls),
    audioVoice: typeof msg.audioVoice === 'string' && msg.audioVoice ? msg.audioVoice : undefined,
    model: typeof msg.model === 'string' ? msg.model : undefined,
    createdAt: Number.isFinite(msg.createdAt) ? msg.createdAt : Date.now(),
    stopped: Boolean(msg.stopped),
    error: typeof msg.error === 'string' ? msg.error : undefined,
    errorAction:
      msg.errorAction === 'settings' || msg.errorAction === 'models' || msg.errorAction === 'retry'
        ? msg.errorAction
        : undefined,
  };
}

function sanitizeConversation(conv) {
  if (!conv || typeof conv !== 'object' || typeof conv.id !== 'string') return null;
  const messages = Array.isArray(conv.messages)
    ? conv.messages.map(sanitizeMessage).filter(Boolean)
    : [];
  const createdAt = Number.isFinite(conv.createdAt) ? conv.createdAt : Date.now();
  const updatedAt = Number.isFinite(conv.updatedAt) ? conv.updatedAt : createdAt;

  return {
    id: conv.id,
    title: typeof conv.title === 'string' && conv.title.trim() ? conv.title.trim() : 'New Chat',
    model: typeof conv.model === 'string' ? conv.model : '',
    messages,
    createdAt,
    updatedAt,
  };
}

export function getConversations(customStorage) {
  const data = readJson(STORAGE_KEYS.CONVERSATIONS, [], customStorage);
  if (!Array.isArray(data)) return [];
  return data
    .map(sanitizeConversation)
    .filter(Boolean)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveConversations(conversations, customStorage) {
  const safeList = Array.isArray(conversations)
    ? conversations.map(sanitizeConversation).filter(Boolean)
    : [];
  return writeJson(STORAGE_KEYS.CONVERSATIONS, safeList, customStorage);
}

export function clearConversations(customStorage) {
  return deleteRawKey(STORAGE_KEYS.CONVERSATIONS, customStorage);
}

// --- Selected Model ---

export const getSelectedModel = (customStorage) =>
  readRawKey(STORAGE_KEYS.SELECTED_MODEL, customStorage);
export const saveSelectedModel = (modelId, customStorage) =>
  writeRawKey(STORAGE_KEYS.SELECTED_MODEL, modelId, customStorage);

// --- Models Cache ---

function readCache(storageKey, customStorage, now = Date.now()) {
  const data = readJson(storageKey, null, customStorage);
  if (!data || !Array.isArray(data.models) || !Number.isFinite(data.fetchedAt)) {
    return null;
  }
  return {
    models: data.models,
    fetchedAt: data.fetchedAt,
    isFresh: now - data.fetchedAt < MODELS_CACHE_TTL_MS,
  };
}

function writeCache(storageKey, models, customStorage, now = Date.now()) {
  if (!Array.isArray(models)) return false;
  return writeJson(storageKey, { models, fetchedAt: now }, customStorage);
}

export const getModelsCache = (customStorage, now) =>
  readCache(STORAGE_KEYS.MODELS_CACHE, customStorage, now);
export const saveModelsCache = (models, customStorage, now) =>
  writeCache(STORAGE_KEYS.MODELS_CACHE, models, customStorage, now);

export const getGroqModelsCache = (customStorage, now) =>
  readCache(STORAGE_KEYS.GROQ_MODELS_CACHE, customStorage, now);
export const saveGroqModelsCache = (models, customStorage, now) =>
  writeCache(STORAGE_KEYS.GROQ_MODELS_CACHE, models, customStorage, now);

// --- User Preferences ---

export function getPreferences(customStorage) {
  const data = readJson(STORAGE_KEYS.PREFERENCES, null, customStorage);
  if (!data || typeof data !== 'object') return { ...DEFAULT_PREFERENCES };
  return {
    systemPrompt: typeof data.systemPrompt === 'string' ? data.systemPrompt : '',
    defaultModel: typeof data.defaultModel === 'string' ? data.defaultModel : '',
    sendWithEnter:
      typeof data.sendWithEnter === 'boolean'
        ? data.sendWithEnter
        : DEFAULT_PREFERENCES.sendWithEnter,
    enableTools:
      typeof data.enableTools === 'boolean'
        ? data.enableTools
        : DEFAULT_PREFERENCES.enableTools,
    ttsVoice:
      typeof data.ttsVoice === 'string' && data.ttsVoice.trim()
        ? data.ttsVoice.trim()
        : DEFAULT_PREFERENCES.ttsVoice,
  };
}

export function savePreferences(prefs, customStorage) {
  return writeJson(STORAGE_KEYS.PREFERENCES, { ...DEFAULT_PREFERENCES, ...(prefs || {}) }, customStorage);
}

// --- Color Scheme ---

export function getColorSchemePreference(customStorage) {
  const val = readRawKey(STORAGE_KEYS.COLOR_SCHEME, customStorage);
  return val === 'light' || val === 'dark' ? val : 'system';
}

export function saveColorSchemePreference(scheme, customStorage) {
  if (scheme === 'light' || scheme === 'dark') {
    return writeRawKey(STORAGE_KEYS.COLOR_SCHEME, scheme, customStorage);
  }
  return deleteRawKey(STORAGE_KEYS.COLOR_SCHEME, customStorage);
}
