export const APP_NAME = 'Nexa AI';
export const APP_VERSION = '1.1.0';

// Override at build time with VITE_GITHUB_REPO_URL if deploying a fork.
export const GITHUB_REPO_URL =
  import.meta.env.VITE_GITHUB_REPO_URL || 'https://github.com/rahuljsah/nexa-ai';

export const OPENROUTER_API_BASE = 'https://openrouter.ai/api/v1';
export const OPENROUTER_MODELS_URL = `${OPENROUTER_API_BASE}/models`;
export const OPENROUTER_CHAT_URL = `${OPENROUTER_API_BASE}/chat/completions`;
export const OPENROUTER_KEY_INFO_URL = `${OPENROUTER_API_BASE}/auth/key`;
export const OPENROUTER_KEYS_PAGE_URL = 'https://openrouter.ai/keys';
export const OPENROUTER_DOCS_URL = 'https://openrouter.ai/docs';

export const GROQ_API_BASE = 'https://api.groq.com/openai/v1';
export const GROQ_MODELS_URL = `${GROQ_API_BASE}/models`;
export const GROQ_CHAT_URL = `${GROQ_API_BASE}/chat/completions`;
export const GROQ_TTS_URL = `${GROQ_API_BASE}/audio/speech`;
export const GROQ_STT_URL = `${GROQ_API_BASE}/audio/transcriptions`;
export const GROQ_KEYS_PAGE_URL = 'https://console.groq.com/keys';
export const GROQ_DOCS_URL = 'https://console.groq.com/docs/overview';

export const GROQ_TTS_VOICES = [
  { id: 'autumn', label: 'Autumn' },
  { id: 'diana', label: 'Diana' },
  { id: 'hannah', label: 'Hannah' },
  { id: 'austin', label: 'Austin' },
  { id: 'daniel', label: 'Daniel' },
  { id: 'troy', label: 'Troy' },
];

export const GROQ_ARABIC_TTS_VOICES = [
  { id: 'fahad', label: 'Fahad' },
  { id: 'sultan', label: 'Sultan' },
  { id: 'lulwa', label: 'Lulwa' },
  { id: 'noura', label: 'Noura' },
];

// localStorage keys — API credentials are always stored separately from conversation data.
export const STORAGE_KEYS = {
  API_KEY: 'openrouter_api_key',
  GROQ_API_KEY: 'groq_api_key',
  CONVERSATIONS: 'nexa_conversations',
  SELECTED_MODEL: 'nexa_selected_model',
  MODELS_CACHE: 'nexa_models_cache',
  GROQ_MODELS_CACHE: 'nexa_groq_models_cache',
  PREFERENCES: 'nexa_preferences',
  COLOR_SCHEME: 'color-scheme',
};

// Cache fetched models for 1 hour to avoid redundant API calls.
export const MODELS_CACHE_TTL_MS = 60 * 60 * 1000;

export const SUGGESTED_PROMPTS = [
  {
    id: 'quantum',
    title: 'Explain quantum computing simply',
    prompt: 'Explain quantum computing simply, using an everyday analogy.',
  },
  {
    id: 'python-sort',
    title: 'Write a Python program to sort an array',
    prompt: 'Write a clean Python program to sort an array with explanations and time complexity.',
  },
  {
    id: 'startup-ideas',
    title: 'Give me ideas for a startup',
    prompt: 'Give me 5 practical, low-cost startup ideas that solve real everyday problems.',
  },
  {
    id: 'explain-ai',
    title: 'Explain artificial intelligence',
    prompt: 'Explain how modern artificial intelligence and large language models work in plain English.',
  },
  {
    id: 'learn-tech',
    title: 'Help me learn a new technology',
    prompt: 'Create a 2-week roadmap to help me learn a new technology effectively from scratch.',
  },
];

export const DEFAULT_PREFERENCES = {
  systemPrompt: '',
  defaultModel: '',
  sendWithEnter: true,
  enableTools: false,
  ttsVoice: 'autumn',
};
