import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createConversation,
  createMessage,
  generateConversationTitle,
} from '../services/chat.js';
import { fetchGroqModels, testGroqConnection } from '../services/groq.js';
import {
  fetchOpenRouterModels,
  testOpenRouterConnection,
} from '../services/openrouter.js';
import {
  clearConversations as storageClearConversations,
  getApiKey,
  getColorSchemePreference,
  getConversations,
  getGroqApiKey,
  getGroqModelsCache,
  getModelsCache,
  getPreferences,
  getSelectedModel,
  isStorageAvailable,
  removeApiKey as storageRemoveApiKey,
  removeGroqApiKey as storageRemoveGroqApiKey,
  saveApiKey as storageSaveApiKey,
  saveColorSchemePreference,
  saveConversations,
  saveGroqApiKey as storageSaveGroqApiKey,
  saveGroqModelsCache,
  saveModelsCache,
  savePreferences as storageSavePreferences,
  saveSelectedModel as storageSaveSelectedModel,
} from '../services/storage.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { normalizeThrownError } from '../utils/errors.js';
import { pickDefaultModel } from '../utils/models.js';

const AppContext = createContext(null);

function applyColorSchemeToDocument(preference) {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  const root = document.documentElement;
  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;

  if (preference === 'light' || preference === 'dark') {
    if (meta) meta.setAttribute('content', preference);
    root.classList.toggle('dark', preference === 'dark');
    root.classList.toggle('light', preference === 'light');
  } else {
    if (meta) meta.setAttribute('content', 'light dark');
    root.classList.toggle('dark', systemDark);
    root.classList.remove('light');
  }
}

export function AppProvider({ children }) {
  const [storageAvailable] = useState(() => isStorageAvailable());

  // OpenRouter API key state
  const [apiKey, setApiKeyState] = useState(() => getApiKey());
  const [connectionStatus, setConnectionStatus] = useState(() =>
    getApiKey() ? 'saved' : 'unconfigured'
  );
  const [connectionInfo, setConnectionInfo] = useState(null);
  const [connectionError, setConnectionError] = useState('');

  // Groq API key state
  const [groqApiKey, setGroqApiKeyState] = useState(() => getGroqApiKey());
  const [groqConnectionStatus, setGroqConnectionStatus] = useState(() =>
    getGroqApiKey() ? 'saved' : 'unconfigured'
  );
  const [groqConnectionInfo, setGroqConnectionInfo] = useState(null);
  const [groqConnectionError, setGroqConnectionError] = useState('');

  // Preferences & Theme
  const [preferences, setPreferencesState] = useState(() => getPreferences());
  const [themePreference, setThemePreferenceState] = useState(() => getColorSchemePreference());
  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
      : false
  );

  // OpenRouter models catalogue
  const initialOrCache = useMemo(() => getModelsCache(), []);
  const [openRouterModels, setOpenRouterModels] = useState(() =>
    (initialOrCache?.models ?? []).map((m) => ({
      ...m,
      gateway: m.gateway || 'openrouter',
      key: m.key || m.id,
      capabilities: Array.isArray(m.capabilities) ? m.capabilities : ['chat'],
    }))
  );
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState('');
  const [modelsLastFetched, setModelsLastFetched] = useState(() => initialOrCache?.fetchedAt ?? null);

  // Groq models catalogue
  const initialGroqCache = useMemo(() => getGroqModelsCache(), []);
  const [groqModels, setGroqModels] = useState(() =>
    getGroqApiKey() ? initialGroqCache?.models ?? [] : []
  );
  const [groqModelsLoading, setGroqModelsLoading] = useState(false);
  const [groqModelsError, setGroqModelsError] = useState('');

  const [selectedModelId, setSelectedModelIdState] = useState(() => getSelectedModel());

  // Conversations & ephemeral audio blobs (never written to localStorage)
  const [conversations, setConversations] = useState(() => getConversations());
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [audioUrls, setAudioUrls] = useState({}); // { [messageId]: blobUrl }

  // Streaming tracker
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingConversationId, setStreamingConversationId] = useState(null);

  // UI overlays
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('general');
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const orAbortRef = useRef(null);
  const groqAbortRef = useRef(null);
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;

  // Cleanup generated object URLs on unmount
  const audioUrlsRef = useRef(audioUrls);
  audioUrlsRef.current = audioUrls;
  useEffect(() => {
    return () => {
      for (const url of Object.values(audioUrlsRef.current)) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          /* ignore */
        }
      }
    };
  }, []);

  const setMessageAudioUrl = useCallback((messageId, url) => {
    setAudioUrls((prev) => {
      if (prev[messageId] && prev[messageId] !== url) {
        try {
          URL.revokeObjectURL(prev[messageId]);
        } catch {
          /* ignore */
        }
      }
      return { ...prev, [messageId]: url };
    });
  }, []);

  const showToast = useCallback((message, variant = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, variant });
    toastTimerRef.current = setTimeout(() => setToast(null), 3800);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  // Theme application
  useEffect(() => {
    applyColorSchemeToDocument(themePreference);
  }, [themePreference, systemPrefersDark]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event) => setSystemPrefersDark(event.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Sync theme & API keys across tabs
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleStorage = (event) => {
      if (event.key === STORAGE_KEYS.COLOR_SCHEME) {
        setThemePreferenceState(getColorSchemePreference());
      } else if (event.key === STORAGE_KEYS.API_KEY) {
        const latest = getApiKey();
        setApiKeyState(latest);
        setConnectionStatus(latest ? 'saved' : 'unconfigured');
        setConnectionInfo(null);
        setConnectionError('');
      } else if (event.key === STORAGE_KEYS.GROQ_API_KEY) {
        const latest = getGroqApiKey();
        setGroqApiKeyState(latest);
        setGroqConnectionStatus(latest ? 'saved' : 'unconfigured');
        setGroqConnectionInfo(null);
        setGroqConnectionError('');
        if (!latest) setGroqModels([]);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setThemePreference = useCallback((next) => {
    const valid = next === 'light' || next === 'dark' ? next : 'system';
    saveColorSchemePreference(valid);
    setThemePreferenceState(valid);
  }, []);

  const effectiveTheme = useMemo(() => {
    if (themePreference === 'light' || themePreference === 'dark') return themePreference;
    return systemPrefersDark ? 'dark' : 'light';
  }, [themePreference, systemPrefersDark]);

  const toggleTheme = useCallback(() => {
    const target = effectiveTheme === 'dark' ? 'light' : 'dark';
    const systemScheme = systemPrefersDark ? 'dark' : 'light';
    setThemePreference(target === systemScheme ? 'system' : target);
  }, [effectiveTheme, systemPrefersDark, setThemePreference]);

  // Persist conversations
  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  // Combined live models list across OpenRouter & Groq
  const models = useMemo(
    () => [...openRouterModels, ...groqModels],
    [openRouterModels, groqModels]
  );

  const modelsById = useMemo(() => {
    const map = new Map();
    for (const m of models) {
      map.set(m.key || m.id, m);
      if (m.gateway === 'openrouter') map.set(m.id, m);
    }
    return map;
  }, [models]);

  // Fetch OpenRouter models
  const refreshOpenRouterModels = useCallback(async ({ force = false } = {}) => {
    if (!force) {
      const cached = getModelsCache();
      if (cached?.isFresh && cached.models.length > 0) {
        const normalized = cached.models.map((m) => ({
          ...m,
          gateway: m.gateway || 'openrouter',
          key: m.key || m.id,
          capabilities: Array.isArray(m.capabilities) ? m.capabilities : ['chat'],
        }));
        setOpenRouterModels(normalized);
        setModelsLastFetched(cached.fetchedAt);
        setModelsError('');
        return normalized;
      }
    }

    orAbortRef.current?.abort();
    const controller = new AbortController();
    orAbortRef.current = controller;
    setModelsLoading(true);
    setModelsError('');

    try {
      const fetched = await fetchOpenRouterModels({ signal: controller.signal });
      const now = Date.now();
      setOpenRouterModels(fetched);
      setModelsLastFetched(now);
      saveModelsCache(fetched, undefined, now);

      setSelectedModelIdState((prev) => {
        if (prev) return prev;
        const preferredDefault = getPreferences().defaultModel;
        const candidate =
          preferredDefault && fetched.some((m) => (m.key || m.id) === preferredDefault)
            ? preferredDefault
            : pickDefaultModel(fetched);
        if (candidate) storageSaveSelectedModel(candidate);
        return candidate;
      });

      return fetched;
    } catch (err) {
      if (err?.code === 'ABORTED' || err?.name === 'AbortError') return [];
      setModelsError(normalizeThrownError(err).message);
      return [];
    } finally {
      setModelsLoading(false);
    }
  }, []);

  // Fetch Groq models (requires user's Groq key)
  const refreshGroqModels = useCallback(
    async ({ force = false, keyOverride } = {}) => {
      const key = typeof keyOverride === 'string' ? keyOverride.trim() : groqApiKey;
      if (!key) {
        setGroqModels([]);
        setGroqModelsError('');
        return [];
      }

      if (!force) {
        const cached = getGroqModelsCache();
        if (cached?.isFresh && cached.models.length > 0) {
          setGroqModels(cached.models);
          setGroqModelsError('');
          return cached.models;
        }
      }

      groqAbortRef.current?.abort();
      const controller = new AbortController();
      groqAbortRef.current = controller;
      setGroqModelsLoading(true);
      setGroqModelsError('');

      try {
        const fetched = await fetchGroqModels(key, { signal: controller.signal });
        setGroqModels(fetched);
        saveGroqModelsCache(fetched);
        return fetched;
      } catch (err) {
        if (err?.code === 'ABORTED' || err?.name === 'AbortError') return [];
        const normalized = normalizeThrownError(err, key, { gateway: 'groq' });
        setGroqModelsError(normalized.message);
        return [];
      } finally {
        setGroqModelsLoading(false);
      }
    },
    [groqApiKey]
  );

  const refreshModels = useCallback(
    async ({ force = false } = {}) => {
      const [orList, gqList] = await Promise.all([
        refreshOpenRouterModels({ force }),
        groqApiKey ? refreshGroqModels({ force }) : Promise.resolve([]),
      ]);
      return [...orList, ...gqList];
    },
    [refreshOpenRouterModels, refreshGroqModels, groqApiKey]
  );

  useEffect(() => {
    refreshOpenRouterModels({ force: false });
    if (getGroqApiKey()) {
      refreshGroqModels({ force: false });
    }
    return () => {
      orAbortRef.current?.abort();
      groqAbortRef.current?.abort();
    };
  }, [refreshOpenRouterModels, refreshGroqModels]);

  const selectModel = useCallback(
    (modelKey) => {
      const trimmed = typeof modelKey === 'string' ? modelKey.trim() : '';
      setSelectedModelIdState(trimmed);
      storageSaveSelectedModel(trimmed);

      if (activeConversationId && trimmed) {
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === activeConversationId
              ? { ...conv, model: trimmed, updatedAt: Date.now() }
              : conv
          )
        );
      }
    },
    [activeConversationId]
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const activeModelId = activeConversation?.model || selectedModelId || '';
  const activeModel = activeModelId ? modelsById.get(activeModelId) || null : null;
  const activeGateway = activeModel?.gateway || (activeModelId.startsWith('groq:') ? 'groq' : 'openrouter');
  const isActiveModelUnavailable = Boolean(
    activeModelId &&
      ((activeGateway === 'openrouter' && openRouterModels.length > 0 && !modelsById.has(activeModelId)) ||
        (activeGateway === 'groq' && groqApiKey && groqModels.length > 0 && !modelsById.has(activeModelId)))
  );

  const hasApiKey = Boolean(apiKey);
  const hasGroqApiKey = Boolean(groqApiKey);
  const hasAnyApiKey = hasApiKey || hasGroqApiKey;

  // OpenRouter key actions
  const saveApiKey = useCallback((nextKey) => {
    const trimmed = typeof nextKey === 'string' ? nextKey.trim() : '';
    const ok = storageSaveApiKey(trimmed);
    setApiKeyState(trimmed);
    setConnectionStatus(trimmed ? 'saved' : 'unconfigured');
    setConnectionInfo(null);
    setConnectionError('');
    return ok;
  }, []);

  const removeApiKey = useCallback(() => {
    storageRemoveApiKey();
    setApiKeyState('');
    setConnectionStatus('unconfigured');
    setConnectionInfo(null);
    setConnectionError('');
  }, []);

  const testConnection = useCallback(
    async (keyToTest) => {
      const candidate = typeof keyToTest === 'string' ? keyToTest.trim() : apiKey;
      setConnectionStatus('testing');
      setConnectionError('');
      setConnectionInfo(null);
      try {
        const result = await testOpenRouterConnection(candidate);
        setConnectionStatus('connected');
        setConnectionInfo(result);
        return { ok: true, info: result };
      } catch (err) {
        const normalized = normalizeThrownError(err, candidate);
        setConnectionStatus('error');
        setConnectionError(normalized.message);
        return { ok: false, error: normalized.message };
      }
    },
    [apiKey]
  );

  // Groq key actions
  const saveGroqApiKey = useCallback(
    (nextKey) => {
      const trimmed = typeof nextKey === 'string' ? nextKey.trim() : '';
      const ok = storageSaveGroqApiKey(trimmed);
      setGroqApiKeyState(trimmed);
      setGroqConnectionStatus(trimmed ? 'saved' : 'unconfigured');
      setGroqConnectionInfo(null);
      setGroqConnectionError('');
      if (trimmed) {
        refreshGroqModels({ force: true, keyOverride: trimmed });
      } else {
        setGroqModels([]);
        setGroqModelsError('');
      }
      return ok;
    },
    [refreshGroqModels]
  );

  const removeGroqApiKey = useCallback(() => {
    storageRemoveGroqApiKey();
    setGroqApiKeyState('');
    setGroqConnectionStatus('unconfigured');
    setGroqConnectionInfo(null);
    setGroqConnectionError('');
    setGroqModels([]);
    setGroqModelsError('');
  }, []);

  const testGroqKey = useCallback(
    async (keyToTest) => {
      const candidate = typeof keyToTest === 'string' ? keyToTest.trim() : groqApiKey;
      setGroqConnectionStatus('testing');
      setGroqConnectionError('');
      setGroqConnectionInfo(null);
      try {
        const result = await testGroqConnection(candidate);
        setGroqConnectionStatus('connected');
        setGroqConnectionInfo({ modelCount: result.modelCount });
        setGroqModels(result.models);
        saveGroqModelsCache(result.models);
        setGroqModelsError('');
        return { ok: true, info: { modelCount: result.modelCount } };
      } catch (err) {
        const normalized = normalizeThrownError(err, candidate, { gateway: 'groq' });
        setGroqConnectionStatus('error');
        setGroqConnectionError(normalized.message);
        return { ok: false, error: normalized.message };
      }
    },
    [groqApiKey]
  );

  const updatePreferences = useCallback((patch) => {
    setPreferencesState((prev) => {
      const next = { ...prev, ...patch };
      storageSavePreferences(next);
      return next;
    });
  }, []);

  // Conversation actions
  const startNewChat = useCallback(() => {
    setActiveConversationId(null);
  }, []);

  const openConversation = useCallback((id) => {
    setActiveConversationId(id);
  }, []);

  const ensureConversation = useCallback(
    (firstMessageText) => {
      if (activeConversationId) {
        const existing = conversationsRef.current.find((c) => c.id === activeConversationId);
        if (existing) return existing;
      }
      const modelToUse =
        selectedModelId || preferences.defaultModel || pickDefaultModel(models);
      const conv = createConversation({
        model: modelToUse,
        title: generateConversationTitle(firstMessageText),
      });
      setConversations((prev) => [conv, ...prev]);
      setActiveConversationId(conv.id);
      return conv;
    },
    [activeConversationId, selectedModelId, preferences.defaultModel, models]
  );

  const renameConversation = useCallback((id, newTitle) => {
    const trimmed = typeof newTitle === 'string' ? newTitle.trim() : '';
    if (!trimmed) return;
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: trimmed, updatedAt: Date.now() } : c))
    );
  }, []);

  const deleteConversation = useCallback((id) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    setActiveConversationId((prev) => (prev === id ? null : prev));
  }, []);

  const clearAllConversations = useCallback(() => {
    storageClearConversations();
    setConversations([]);
    setActiveConversationId(null);
    setAudioUrls({});
  }, []);

  const appendMessages = useCallback((conversationId, newMessages, { titleUpdate } = {}) => {
    setConversations((prev) => {
      const idx = prev.findIndex((c) => c.id === conversationId);
      if (idx === -1) return prev;
      const target = prev[idx];
      const updated = {
        ...target,
        title: titleUpdate || target.title,
        messages: [...target.messages, ...newMessages],
        updatedAt: Date.now(),
      };
      const rest = prev.filter((c) => c.id !== conversationId);
      return [updated, ...rest];
    });
  }, []);

  const updateMessage = useCallback((conversationId, messageId, patch) => {
    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id !== conversationId) return conv;
        const messages = conv.messages.map((msg) =>
          msg.id === messageId
            ? typeof patch === 'function'
              ? patch(msg)
              : { ...msg, ...patch }
            : msg
        );
        return { ...conv, messages, updatedAt: Date.now() };
      })
    );
  }, []);

  const replaceMessagesFrom = useCallback((conversationId, messages) => {
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === conversationId ? { ...conv, messages, updatedAt: Date.now() } : conv
      )
    );
  }, []);

  const openSettings = useCallback((tab = 'general') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
  }, []);

  const value = useMemo(
    () => ({
      storageAvailable,
      // OpenRouter key
      apiKey,
      hasApiKey,
      connectionStatus,
      connectionInfo,
      connectionError,
      saveApiKey,
      removeApiKey,
      testConnection,
      // Groq key
      groqApiKey,
      hasGroqApiKey,
      groqConnectionStatus,
      groqConnectionInfo,
      groqConnectionError,
      saveGroqApiKey,
      removeGroqApiKey,
      testGroqKey,
      hasAnyApiKey,
      // Preferences & Theme
      preferences,
      updatePreferences,
      themePreference,
      effectiveTheme,
      setThemePreference,
      toggleTheme,
      // Models
      models,
      openRouterModels,
      groqModels,
      modelsById,
      modelsLoading: modelsLoading || groqModelsLoading,
      modelsError,
      groqModelsError,
      modelsLastFetched,
      refreshModels,
      refreshGroqModels,
      selectedModelId,
      activeModelId,
      activeModel,
      activeGateway,
      isActiveModelUnavailable,
      selectModel,
      // Conversations & audio
      conversations,
      conversationsRef,
      activeConversationId,
      activeConversation,
      audioUrls,
      setMessageAudioUrl,
      startNewChat,
      openConversation,
      ensureConversation,
      renameConversation,
      deleteConversation,
      clearAllConversations,
      appendMessages,
      updateMessage,
      replaceMessagesFrom,
      createMessage,
      // Streaming
      isStreaming,
      setIsStreaming,
      streamingConversationId,
      setStreamingConversationId,
      // Overlays
      settingsOpen,
      settingsTab,
      setSettingsTab,
      openSettings,
      closeSettings,
      modelPickerOpen,
      setModelPickerOpen,
      toast,
      showToast,
      dismissToast,
    }),
    [
      storageAvailable,
      apiKey,
      hasApiKey,
      connectionStatus,
      connectionInfo,
      connectionError,
      saveApiKey,
      removeApiKey,
      testConnection,
      groqApiKey,
      hasGroqApiKey,
      groqConnectionStatus,
      groqConnectionInfo,
      groqConnectionError,
      saveGroqApiKey,
      removeGroqApiKey,
      testGroqKey,
      hasAnyApiKey,
      preferences,
      updatePreferences,
      themePreference,
      effectiveTheme,
      setThemePreference,
      toggleTheme,
      models,
      openRouterModels,
      groqModels,
      modelsById,
      modelsLoading,
      groqModelsLoading,
      modelsError,
      groqModelsError,
      modelsLastFetched,
      refreshModels,
      refreshGroqModels,
      selectedModelId,
      activeModelId,
      activeModel,
      activeGateway,
      isActiveModelUnavailable,
      selectModel,
      conversations,
      activeConversationId,
      activeConversation,
      audioUrls,
      setMessageAudioUrl,
      startNewChat,
      openConversation,
      ensureConversation,
      renameConversation,
      deleteConversation,
      clearAllConversations,
      appendMessages,
      updateMessage,
      replaceMessagesFrom,
      isStreaming,
      streamingConversationId,
      settingsOpen,
      settingsTab,
      openSettings,
      closeSettings,
      modelPickerOpen,
      toast,
      showToast,
      dismissToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
