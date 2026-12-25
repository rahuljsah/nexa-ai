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
import {
  fetchOpenRouterModels,
  testOpenRouterConnection,
} from '../services/openrouter.js';
import {
  clearConversations as storageClearConversations,
  getApiKey,
  getColorSchemePreference,
  getConversations,
  getModelsCache,
  getPreferences,
  getSelectedModel,
  isStorageAvailable,
  removeApiKey as storageRemoveApiKey,
  saveApiKey as storageSaveApiKey,
  saveColorSchemePreference,
  saveConversations,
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
  // Storage health check
  const [storageAvailable] = useState(() => isStorageAvailable());

  // API key state (never logged or placed inside conversations)
  const [apiKey, setApiKeyState] = useState(() => getApiKey());
  const [connectionStatus, setConnectionStatus] = useState(() =>
    getApiKey() ? 'saved' : 'unconfigured'
  ); // 'unconfigured' | 'saved' | 'testing' | 'connected' | 'error'
  const [connectionInfo, setConnectionInfo] = useState(null);
  const [connectionError, setConnectionError] = useState('');

  // Preferences & Theme
  const [preferences, setPreferencesState] = useState(() => getPreferences());
  const [themePreference, setThemePreferenceState] = useState(() => getColorSchemePreference());
  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
      : false
  );

  // Models catalogue state
  const initialCache = useMemo(() => getModelsCache(), []);
  const [models, setModels] = useState(() => initialCache?.models ?? []);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState('');
  const [modelsLastFetched, setModelsLastFetched] = useState(() => initialCache?.fetchedAt ?? null);
  const [selectedModelId, setSelectedModelIdState] = useState(() => getSelectedModel());

  // Conversations state
  const [conversations, setConversations] = useState(() => getConversations());
  const [activeConversationId, setActiveConversationId] = useState(null);

  // Streaming status tracker (shared across UI)
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingConversationId, setStreamingConversationId] = useState(null);

  // UI overlays
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('general');
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const modelsAbortRef = useRef(null);

  // Keep refs to avoid stale closures during async streaming updates
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;

  const showToast = useCallback((message, variant = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, variant });
    toastTimerRef.current = setTimeout(() => setToast(null), 3600);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  // Theme application & system preference listener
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

  // Sync theme & API key across browser tabs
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

  // Two-state comfort toggle following Modern Web Guidance:
  // If toggling to the current system preference, clear the stored override.
  const toggleTheme = useCallback(() => {
    const target = effectiveTheme === 'dark' ? 'light' : 'dark';
    const systemScheme = systemPrefersDark ? 'dark' : 'light';
    if (target === systemScheme) {
      setThemePreference('system');
    } else {
      setThemePreference(target);
    }
  }, [effectiveTheme, systemPrefersDark, setThemePreference]);

  // Persist conversations whenever they change (debounce omitted for simplicity; writes are small)
  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  // Fetch models dynamically from OpenRouter
  const refreshModels = useCallback(async ({ force = false } = {}) => {
    if (!force) {
      const cached = getModelsCache();
      if (cached?.isFresh && cached.models.length > 0) {
        setModels(cached.models);
        setModelsLastFetched(cached.fetchedAt);
        setModelsError('');
        return cached.models;
      }
    }

    modelsAbortRef.current?.abort();
    const controller = new AbortController();
    modelsAbortRef.current = controller;

    setModelsLoading(true);
    setModelsError('');

    try {
      const fetched = await fetchOpenRouterModels({ signal: controller.signal });
      const now = Date.now();
      setModels(fetched);
      setModelsLastFetched(now);
      saveModelsCache(fetched, undefined, now);

      // Ensure a default model is selected if none is saved yet.
      setSelectedModelIdState((prev) => {
        if (prev) return prev;
        const preferredDefault = getPreferences().defaultModel;
        const candidate =
          preferredDefault && fetched.some((m) => m.id === preferredDefault)
            ? preferredDefault
            : pickDefaultModel(fetched);
        if (candidate) storageSaveSelectedModel(candidate);
        return candidate;
      });

      return fetched;
    } catch (err) {
      if (err?.code === 'ABORTED' || err?.name === 'AbortError') return [];
      const normalized = normalizeThrownError(err);
      setModelsError(normalized.message);
      return [];
    } finally {
      setModelsLoading(false);
    }
  }, []);

  // Load models on initial mount (uses cache if fresh)
  useEffect(() => {
    refreshModels({ force: false });
    return () => modelsAbortRef.current?.abort();
  }, [refreshModels]);

  // Select model and persist
  const selectModel = useCallback(
    (modelId) => {
      const trimmed = typeof modelId === 'string' ? modelId.trim() : '';
      setSelectedModelIdState(trimmed);
      storageSaveSelectedModel(trimmed);

      // Also update the active conversation's model so switching mid-chat sticks.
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

  // Active conversation & active model metadata
  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const activeModelId = activeConversation?.model || selectedModelId || '';

  const modelsById = useMemo(() => {
    const map = new Map();
    for (const m of models) map.set(m.id, m);
    return map;
  }, [models]);

  const activeModel = activeModelId ? modelsById.get(activeModelId) || null : null;
  const isActiveModelUnavailable = Boolean(
    activeModelId && models.length > 0 && !modelsById.has(activeModelId)
  );

  // API Key actions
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

  // Preferences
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
        conv.id === conversationId
          ? { ...conv, messages, updatedAt: Date.now() }
          : conv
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
      // Storage
      storageAvailable,
      // API key
      apiKey,
      hasApiKey: Boolean(apiKey),
      connectionStatus,
      connectionInfo,
      connectionError,
      saveApiKey,
      removeApiKey,
      testConnection,
      // Preferences & Theme
      preferences,
      updatePreferences,
      themePreference,
      effectiveTheme,
      setThemePreference,
      toggleTheme,
      // Models
      models,
      modelsById,
      modelsLoading,
      modelsError,
      modelsLastFetched,
      refreshModels,
      selectedModelId,
      activeModelId,
      activeModel,
      isActiveModelUnavailable,
      selectModel,
      // Conversations
      conversations,
      conversationsRef,
      activeConversationId,
      activeConversation,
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
      connectionStatus,
      connectionInfo,
      connectionError,
      saveApiKey,
      removeApiKey,
      testConnection,
      preferences,
      updatePreferences,
      themePreference,
      effectiveTheme,
      setThemePreference,
      toggleTheme,
      models,
      modelsById,
      modelsLoading,
      modelsError,
      modelsLastFetched,
      refreshModels,
      selectedModelId,
      activeModelId,
      activeModel,
      isActiveModelUnavailable,
      selectModel,
      conversations,
      activeConversationId,
      activeConversation,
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
