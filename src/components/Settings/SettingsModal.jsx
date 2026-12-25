import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Github,
  Info,
  KeyRound,
  Loader2,
  Monitor,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { serializeConversationsForExport } from '../../services/chat.js';
import {
  APP_NAME,
  APP_VERSION,
  GITHUB_REPO_URL,
  GROQ_DOCS_URL,
  GROQ_KEYS_PAGE_URL,
  OPENROUTER_DOCS_URL,
  OPENROUTER_KEYS_PAGE_URL,
  STORAGE_KEYS,
} from '../../utils/constants.js';
import { ConfirmDialog } from '../Common/ConfirmDialog.jsx';
import { NexaLogo } from '../Common/NexaLogo.jsx';

const TABS = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'api', label: 'API Configuration', icon: KeyRound },
  { id: 'about', label: 'About', icon: Info },
];

function StatusBadge({ status }) {
  switch (status) {
    case 'connected':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Connected
        </span>
      );
    case 'testing':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/12 px-2.5 py-1 text-xs font-medium text-accent">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Testing…
        </span>
      );
    case 'error':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/12 px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-400">
          <XCircle className="h-3.5 w-3.5" />
          Connection failed
        </span>
      );
    case 'saved':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
          <KeyRound className="h-3.5 w-3.5" />
          Saved (not tested)
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-hover px-2.5 py-1 text-xs font-medium text-fg-muted">
          Not configured
        </span>
      );
  }
}

export function SettingsModal() {
  const {
    settingsOpen,
    settingsTab,
    setSettingsTab,
    closeSettings,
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
    storageAvailable,
    themePreference,
    setThemePreference,
    models,
    preferences,
    updatePreferences,
    conversations,
    clearAllConversations,
    showToast,
  } = useApp();

  const dialogRef = useRef(null);
  const titleId = useId();

  const [keyInput, setKeyInput] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);

  const [groqInput, setGroqInput] = useState(groqApiKey);
  const [showGroqKey, setShowGroqKey] = useState(false);

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmRemoveKeyOpen, setConfirmRemoveKeyOpen] = useState(false);
  const [confirmRemoveGroqOpen, setConfirmRemoveGroqOpen] = useState(false);

  useEffect(() => {
    if (settingsOpen) {
      setKeyInput(apiKey);
      setShowKey(false);
      setGroqInput(groqApiKey);
      setShowGroqKey(false);
    }
  }, [settingsOpen, apiKey, groqApiKey]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (settingsOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [settingsOpen]);

  const sortedModels = useMemo(() => {
    return [...models].sort((a, b) => {
      if (a.gateway !== b.gateway) return a.gateway === 'openrouter' ? -1 : 1;
      if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [models]);

  const handleDialogClick = (event) => {
    if (event.target === dialogRef.current) closeSettings();
  };

  const handleDialogClose = (event) => {
    if (event.target === dialogRef.current) closeSettings();
  };

  const handleSaveKey = (event) => {
    event.preventDefault();
    const trimmed = keyInput.trim();
    if (!trimmed) {
      showToast('Please enter an OpenRouter API key before saving.', 'warning');
      return;
    }
    const ok = saveApiKey(trimmed);
    if (ok) {
      showToast(
        hasApiKey ? 'OpenRouter API key updated.' : 'OpenRouter API key saved in your browser.',
        'success'
      );
    } else {
      showToast('Could not save key. Browser localStorage may be blocked or full.', 'error');
    }
  };

  const handleTestConnection = async () => {
    const candidate = keyInput.trim() || apiKey;
    if (!candidate) {
      showToast('Enter an OpenRouter API key to test the connection.', 'warning');
      return;
    }
    const result = await testConnection(candidate);
    if (result.ok) {
      showToast('Connected to OpenRouter successfully.', 'success');
    } else {
      showToast(result.error || 'OpenRouter connection test failed.', 'error');
    }
  };

  const handleSaveGroqKey = (event) => {
    event.preventDefault();
    const trimmed = groqInput.trim();
    if (!trimmed) {
      showToast('Please enter a Groq API key before saving.', 'warning');
      return;
    }
    const ok = saveGroqApiKey(trimmed);
    if (ok) {
      showToast(
        hasGroqApiKey ? 'Groq API key updated. Refreshing models…' : 'Groq API key saved. Loading models…',
        'success'
      );
    } else {
      showToast('Could not save Groq key. Browser localStorage may be blocked or full.', 'error');
    }
  };

  const handleTestGroqConnection = async () => {
    const candidate = groqInput.trim() || groqApiKey;
    if (!candidate) {
      showToast('Enter a Groq API key to test the connection.', 'warning');
      return;
    }
    const result = await testGroqKey(candidate);
    if (result.ok) {
      showToast(`Connected to Groq (${result.info.modelCount} models loaded).`, 'success');
    } else {
      showToast(result.error || 'Groq connection test failed.', 'error');
    }
  };

  const handleExportHistory = () => {
    try {
      const json = serializeConversationsForExport(conversations);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `nexa-ai-conversations-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast('Conversations exported (without API keys).', 'success');
    } catch {
      showToast('Failed to export conversations.', 'error');
    }
  };

  const systemDark =
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
      : false;

  return (
    <>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        closedby="any"
        onClose={handleDialogClose}
        onClick={handleDialogClick}
        className="m-auto w-[min(94vw,46rem)] overflow-hidden rounded-2xl border border-border bg-surface-elevated p-0 text-fg shadow-2xl"
      >
        <div className="flex max-h-[86dvh] flex-col">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h1 id={titleId} className="text-base font-semibold tracking-tight">
              Settings
            </h1>
            <button
              type="button"
              onClick={closeSettings}
              aria-label="Close settings"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
            {/* Tab Navigation */}
            <nav
              aria-label="Settings sections"
              className="flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-surface/60 p-2 sm:w-48 sm:flex-col sm:border-b-0 sm:border-r sm:p-3"
            >
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const active = settingsTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSettingsTab(tab.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors sm:w-full ${
                      active
                        ? 'bg-surface-hover text-fg'
                        : 'text-fg-muted hover:bg-surface-hover/60 hover:text-fg'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Tab Panel */}
            <div className="nexa-scroll min-h-0 flex-1 overflow-y-auto p-5">
              {!storageAvailable && (
                <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                  Browser localStorage appears unavailable. Settings and conversations will only
                  persist for the current session.
                </div>
              )}

              {/* GENERAL TAB */}
              {settingsTab === 'general' && (
                <div className="space-y-6">
                  <section>
                    <h2 className="text-sm font-semibold text-fg">Theme</h2>
                    <p className="mt-0.5 text-xs text-fg-muted">
                      Choose how Nexa AI appears in your browser.
                    </p>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {[
                        {
                          value: 'system',
                          label: 'System',
                          hint: systemDark ? 'Currently dark' : 'Currently light',
                          icon: Monitor,
                        },
                        { value: 'light', label: 'Light', hint: 'Always light', icon: Sun },
                        { value: 'dark', label: 'Dark', hint: 'Always dark', icon: Moon },
                      ].map((opt) => {
                        const Icon = opt.icon;
                        const selected = themePreference === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setThemePreference(opt.value)}
                            aria-pressed={selected}
                            className={`flex flex-col items-center gap-1 rounded-xl border px-3 py-3 text-center transition-colors ${
                              selected
                                ? 'border-accent bg-accent/10 text-fg'
                                : 'border-border bg-bg text-fg-muted hover:bg-surface-hover hover:text-fg'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            <span className="text-xs font-medium">{opt.label}</span>
                            <span className="text-[10px] text-fg-subtle">{opt.hint}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section>
                    <label htmlFor="default-model-select" className="block text-sm font-semibold text-fg">
                      Default model
                    </label>
                    <p className="mt-0.5 text-xs text-fg-muted">
                      Used automatically when starting a new conversation without a saved selection.
                    </p>
                    <select
                      id="default-model-select"
                      value={preferences.defaultModel}
                      onChange={(e) => updatePreferences({ defaultModel: e.target.value })}
                      className="mt-2.5 w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs text-fg focus:border-accent focus:outline-none"
                    >
                      <option value="">Automatic (best available free model)</option>
                      {sortedModels.map((m) => (
                        <option key={m.key || m.id} value={m.key || m.id}>
                          [{m.gateway === 'groq' ? 'Groq' : m.isFree ? 'Free' : 'Paid'}]{' '}
                          {m.name} ({m.provider})
                        </option>
                      ))}
                    </select>
                  </section>

                  <section className="flex items-start justify-between gap-4">
                    <div>
                      <label htmlFor="enter-to-send" className="text-sm font-semibold text-fg">
                        Enter to send
                      </label>
                      <p className="mt-0.5 text-xs text-fg-muted">
                        Press Enter to send messages, and Shift + Enter for a new line.
                      </p>
                    </div>
                    <input
                      id="enter-to-send"
                      type="checkbox"
                      checked={preferences.sendWithEnter}
                      onChange={(e) => updatePreferences({ sendWithEnter: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded border-border accent-accent"
                    />
                  </section>

                  <section className="flex items-start justify-between gap-4">
                    <div>
                      <label htmlFor="enable-tools" className="text-sm font-semibold text-fg">
                        Enable client-side tools
                      </label>
                      <p className="mt-0.5 text-xs text-fg-muted">
                        Allow tool-capable models to call safe built-in helpers (date/time, calculator, JSON formatter).
                      </p>
                    </div>
                    <input
                      id="enable-tools"
                      type="checkbox"
                      checked={preferences.enableTools}
                      onChange={(e) => updatePreferences({ enableTools: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded border-border accent-accent"
                    />
                  </section>

                  <section>
                    <label htmlFor="system-prompt" className="block text-sm font-semibold text-fg">
                      Custom system prompt
                    </label>
                    <p className="mt-0.5 text-xs text-fg-muted">
                      Optional instructions sent as the system message in every conversation.
                    </p>
                    <textarea
                      id="system-prompt"
                      value={preferences.systemPrompt}
                      onChange={(e) => updatePreferences({ systemPrompt: e.target.value })}
                      rows={3}
                      placeholder="e.g. Answer concisely and provide practical code examples."
                      className="nexa-scroll mt-2.5 w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs leading-relaxed text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none"
                    />
                  </section>

                  <section className="border-t border-border pt-5">
                    <h2 className="text-sm font-semibold text-fg">Conversation history</h2>
                    <p className="mt-0.5 text-xs text-fg-muted">
                      {conversations.length} saved conversation{conversations.length === 1 ? '' : 's'} stored locally in your browser.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleExportHistory}
                        disabled={conversations.length === 0}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-fg transition-colors hover:bg-surface-hover disabled:opacity-45"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Export JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearOpen(true)}
                        disabled={conversations.length === 0}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/5 px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-500/12 disabled:opacity-45 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Clear history
                      </button>
                    </div>
                  </section>
                </div>
              )}

              {/* API CONFIGURATION TAB */}
              {settingsTab === 'api' && (
                <div className="space-y-6">
                  {/* OpenRouter Section */}
                  <section className="space-y-3 rounded-2xl border border-border bg-surface/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold text-fg">OpenRouter API Key</h2>
                        <p className="mt-0.5 text-xs text-fg-muted">
                          Access hundreds of free and paid models through OpenRouter.
                        </p>
                      </div>
                      <StatusBadge status={connectionStatus} />
                    </div>

                    <form onSubmit={handleSaveKey} className="space-y-2.5">
                      <div className="relative">
                        <label htmlFor="openrouter-api-key" className="sr-only">
                          OpenRouter API Key
                        </label>
                        <input
                          id="openrouter-api-key"
                          type={showKey ? 'text' : 'password'}
                          value={keyInput}
                          onChange={(e) => setKeyInput(e.target.value)}
                          placeholder="sk-or-v1-..."
                          autoComplete="off"
                          spellCheck={false}
                          className="w-full rounded-xl border border-border bg-bg py-2.5 pl-3.5 pr-10 font-mono text-xs text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowKey((prev) => !prev)}
                          aria-label={showKey ? 'Hide OpenRouter API key' : 'Show OpenRouter API key'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
                        >
                          {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          className="rounded-xl bg-accent px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
                        >
                          {hasApiKey ? 'Update key' : 'Save key'}
                        </button>
                        <button
                          type="button"
                          onClick={handleTestConnection}
                          disabled={connectionStatus === 'testing' || (!keyInput.trim() && !hasApiKey)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3.5 py-2 text-xs font-medium text-fg transition-colors hover:bg-surface-hover disabled:opacity-50"
                        >
                          {connectionStatus === 'testing' && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          <span>Test connection</span>
                        </button>
                        {hasApiKey && (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveKeyOpen(true)}
                            className="rounded-xl border border-red-500/30 bg-red-500/5 px-3.5 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-500/12 dark:text-red-400"
                          >
                            Remove key
                          </button>
                        )}
                      </div>
                    </form>

                    {connectionStatus === 'connected' && connectionInfo && (
                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3 text-xs text-emerald-800 dark:text-emerald-300">
                        <p className="font-medium">OpenRouter key verified.</p>
                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] opacity-90">
                          {connectionInfo.label && <span>Label: {connectionInfo.label}</span>}
                          {connectionInfo.usage !== null && (
                            <span>Usage: ${connectionInfo.usage.toFixed(4)}</span>
                          )}
                          {connectionInfo.limit !== null && (
                            <span>Limit: ${connectionInfo.limit.toFixed(2)}</span>
                          )}
                        </div>
                      </div>
                    )}

                    {connectionStatus === 'error' && connectionError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-500/25 bg-red-500/8 p-3 text-xs text-red-700 dark:text-red-300"
                      >
                        {connectionError}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-3 text-xs">
                      <a
                        href={OPENROUTER_KEYS_PAGE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                      >
                        Get OpenRouter key
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={OPENROUTER_DOCS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-fg-muted hover:text-fg hover:underline"
                      >
                        OpenRouter Docs
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </section>

                  {/* Groq Section */}
                  <section className="space-y-3 rounded-2xl border border-border bg-surface/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold text-fg">Groq API Key</h2>
                        <p className="mt-0.5 text-xs text-fg-muted">
                          Fast inference for Reasoning, Vision, Tool Use, TTS, and Whisper STT models.
                        </p>
                      </div>
                      <StatusBadge status={groqConnectionStatus} />
                    </div>

                    <form onSubmit={handleSaveGroqKey} className="space-y-2.5">
                      <div className="relative">
                        <label htmlFor="groq-api-key" className="sr-only">
                          Groq API Key
                        </label>
                        <input
                          id="groq-api-key"
                          type={showGroqKey ? 'text' : 'password'}
                          value={groqInput}
                          onChange={(e) => setGroqInput(e.target.value)}
                          placeholder="gsk_..."
                          autoComplete="off"
                          spellCheck={false}
                          className="w-full rounded-xl border border-border bg-bg py-2.5 pl-3.5 pr-10 font-mono text-xs text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowGroqKey((prev) => !prev)}
                          aria-label={showGroqKey ? 'Hide Groq API key' : 'Show Groq API key'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
                        >
                          {showGroqKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          className="rounded-xl bg-accent px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
                        >
                          {hasGroqApiKey ? 'Update key' : 'Save key'}
                        </button>
                        <button
                          type="button"
                          onClick={handleTestGroqConnection}
                          disabled={
                            groqConnectionStatus === 'testing' ||
                            (!groqInput.trim() && !hasGroqApiKey)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3.5 py-2 text-xs font-medium text-fg transition-colors hover:bg-surface-hover disabled:opacity-50"
                        >
                          {groqConnectionStatus === 'testing' && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          <span>Test connection</span>
                        </button>
                        {hasGroqApiKey && (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveGroqOpen(true)}
                            className="rounded-xl border border-red-500/30 bg-red-500/5 px-3.5 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-500/12 dark:text-red-400"
                          >
                            Remove key
                          </button>
                        )}
                      </div>
                    </form>

                    {groqConnectionStatus === 'connected' && groqConnectionInfo && (
                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3 text-xs text-emerald-800 dark:text-emerald-300">
                        Groq key verified · {groqConnectionInfo.modelCount} live models loaded.
                      </div>
                    )}

                    {groqConnectionStatus === 'error' && groqConnectionError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-500/25 bg-red-500/8 p-3 text-xs text-red-700 dark:text-red-300"
                      >
                        {groqConnectionError}
                      </div>
                    )}

                    <p className="text-[11px] leading-relaxed text-fg-subtle">
                      Direct browser calls go straight to{' '}
                      <code className="font-mono">api.groq.com</code>. If your browser blocks a
                      request due to CORS, you can still use Groq-hosted models via OpenRouter.
                    </p>

                    <div className="flex flex-wrap gap-3 text-xs">
                      <a
                        href={GROQ_KEYS_PAGE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                      >
                        Get Groq key
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={GROQ_DOCS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-fg-muted hover:text-fg hover:underline"
                      >
                        Groq Docs
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </section>

                  {/* Privacy Disclosure */}
                  <div className="rounded-xl border border-border bg-surface/70 p-4 text-xs leading-relaxed text-fg-muted">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      <div className="space-y-1">
                        <p className="font-semibold text-fg">Privacy &amp; BYOK Disclosure</p>
                        <p>
                          Keys are stored unencrypted in browser{' '}
                          <code className="font-mono text-[11px]">localStorage</code> under{' '}
                          <code className="font-mono text-[11px]">{STORAGE_KEYS.API_KEY}</code> and{' '}
                          <code className="font-mono text-[11px]">{STORAGE_KEYS.GROQ_API_KEY}</code>.
                          Nexa AI has no backend server and never sends your keys anywhere except
                          the selected provider. Avoid saving keys on shared computers.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ABOUT TAB */}
              {settingsTab === 'about' && (
                <div className="space-y-5 text-sm">
                  <div className="flex items-center gap-3">
                    <NexaLogo size={40} />
                    <div>
                      <h2 className="text-base font-semibold text-fg">{APP_NAME}</h2>
                      <p className="text-xs text-fg-muted">
                        Version {APP_VERSION} · Multi-Provider BYOK AI Chat Platform
                      </p>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-fg-muted">
                    Nexa AI is a static, privacy-first chat interface supporting both OpenRouter and
                    Groq directly from your browser with no custom backend or database.
                  </p>

                  <dl className="divide-y divide-border rounded-xl border border-border text-xs">
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <dt className="text-fg-muted">License</dt>
                      <dd className="font-medium text-fg">MIT Open Source</dd>
                    </div>
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <dt className="text-fg-muted">Providers</dt>
                      <dd className="font-medium text-fg">OpenRouter &amp; Groq (BYOK)</dd>
                    </div>
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <dt className="text-fg-muted">Storage</dt>
                      <dd className="font-medium text-fg">Browser localStorage</dd>
                    </div>
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <dt className="text-fg-muted">Source Code</dt>
                      <dd>
                        <a
                          href={GITHUB_REPO_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                        >
                          <Github className="h-3.5 w-3.5" />
                          GitHub Repository
                        </a>
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>
          </div>
        </div>
      </dialog>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear all conversations?"
        description="This will permanently delete all saved conversations from your browser. Your API keys will not be removed."
        confirmLabel="Clear history"
        destructive
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          clearAllConversations();
          setConfirmClearOpen(false);
          showToast('Conversation history cleared.', 'info');
        }}
      />

      <ConfirmDialog
        open={confirmRemoveKeyOpen}
        title="Remove OpenRouter API key?"
        description="Your stored OpenRouter API key will be removed from this browser. Your conversations will remain saved."
        confirmLabel="Remove key"
        destructive
        onCancel={() => setConfirmRemoveKeyOpen(false)}
        onConfirm={() => {
          removeApiKey();
          setKeyInput('');
          setConfirmRemoveKeyOpen(false);
          showToast('OpenRouter API key removed.', 'info');
        }}
      />

      <ConfirmDialog
        open={confirmRemoveGroqOpen}
        title="Remove Groq API key?"
        description="Your stored Groq API key and cached Groq models will be removed from this browser."
        confirmLabel="Remove key"
        destructive
        onCancel={() => setConfirmRemoveGroqOpen(false)}
        onConfirm={() => {
          removeGroqApiKey();
          setGroqInput('');
          setConfirmRemoveGroqOpen(false);
          showToast('Groq API key removed.', 'info');
        }}
      />
    </>
  );
}
