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
 * Security note: API keys are stored under `openrouter_api_key` strictly separated
 * from conversation objects and caches.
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

// --- API Key Management (isolated under `openrouter_api_key`) ---

export function getApiKey(customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return '';
  try {
    const value = storage.getItem(STORAGE_KEYS.API_KEY);
    return typeof value === 'string' ? value.trim() : '';
  } catch {
    return '';
  }
}

export function saveApiKey(key, customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return false;
  const trimmed = typeof key === 'string' ? key.trim() : '';
  try {
    if (!trimmed) {
      storage.removeItem(STORAGE_KEYS.API_KEY);
    } else {
      storage.setItem(STORAGE_KEYS.API_KEY, trimmed);
    }
    return true;
  } catch {
    return false;
  }
}

export function removeApiKey(customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return false;
  try {
    storage.removeItem(STORAGE_KEYS.API_KEY);
    return true;
  } catch {
    return false;
  }
}

// --- Conversations (never store API keys inside conversation records) ---

function sanitizeMessage(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const role = msg.role === 'user' || msg.role === 'assistant' || msg.role === 'system'
    ? msg.role
    : null;
  if (!role) return null;

  return {
    id: typeof msg.id === 'string' ? msg.id : crypto.randomUUID(),
    role,
    content: typeof msg.content === 'string' ? msg.content : '',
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
  const storage = getStorage(customStorage);
  if (!storage) return false;
  try {
    storage.removeItem(STORAGE_KEYS.CONVERSATIONS);
    return true;
  } catch {
    return false;
  }
}

// --- Selected Model ---

export function getSelectedModel(customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return '';
  try {
    const val = storage.getItem(STORAGE_KEYS.SELECTED_MODEL);
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

export function saveSelectedModel(modelId, customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return false;
  const trimmed = typeof modelId === 'string' ? modelId.trim() : '';
  try {
    if (!trimmed) {
      storage.removeItem(STORAGE_KEYS.SELECTED_MODEL);
    } else {
      storage.setItem(STORAGE_KEYS.SELECTED_MODEL, trimmed);
    }
    return true;
  } catch {
    return false;
  }
}

// --- Models Cache ---

export function getModelsCache(customStorage, now = Date.now()) {
  const data = readJson(STORAGE_KEYS.MODELS_CACHE, null, customStorage);
  if (!data || !Array.isArray(data.models) || !Number.isFinite(data.fetchedAt)) {
    return null;
  }
  const isFresh = now - data.fetchedAt < MODELS_CACHE_TTL_MS;
  return {
    models: data.models,
    fetchedAt: data.fetchedAt,
    isFresh,
  };
}

export function saveModelsCache(models, customStorage, now = Date.now()) {
  if (!Array.isArray(models)) return false;
  return writeJson(
    STORAGE_KEYS.MODELS_CACHE,
    {
      models,
      fetchedAt: now,
    },
    customStorage
  );
}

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
  };
}

export function savePreferences(prefs, customStorage) {
  const merged = {
    ...DEFAULT_PREFERENCES,
    ...(prefs || {}),
  };
  return writeJson(STORAGE_KEYS.PREFERENCES, merged, customStorage);
}

// --- Color Scheme ---

export function getColorSchemePreference(customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return 'system';
  try {
    const val = storage.getItem(STORAGE_KEYS.COLOR_SCHEME);
    return val === 'light' || val === 'dark' ? val : 'system';
  } catch {
    return 'system';
  }
}

export function saveColorSchemePreference(scheme, customStorage) {
  const storage = getStorage(customStorage);
  if (!storage) return false;
  try {
    if (scheme === 'light' || scheme === 'dark') {
      storage.setItem(STORAGE_KEYS.COLOR_SCHEME, scheme);
    } else {
      storage.removeItem(STORAGE_KEYS.COLOR_SCHEME);
    }
    return true;
  } catch {
    return false;
  }
}
