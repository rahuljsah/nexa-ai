import {
  AlertTriangle,
  Brain,
  Check,
  ChevronDown,
  Eye,
  Loader2,
  Mic,
  RefreshCw,
  Search,
  Sparkles,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import {
  filterModels,
  formatContextLength,
  getPricingLabel,
} from '../../utils/models.js';

const CAPABILITY_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'reasoning', label: 'Reasoning', icon: Brain },
  { id: 'vision', label: 'Vision', icon: Eye },
  { id: 'tools', label: 'Tools', icon: Wrench },
  { id: 'tts', label: 'TTS', icon: Volume2 },
  { id: 'stt', label: 'STT', icon: Mic },
];

const CAPABILITY_BADGE_STYLES = {
  reasoning: 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
  vision: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  tools: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
  tts: 'bg-pink-500/12 text-pink-700 dark:text-pink-300',
  stt: 'bg-teal-500/12 text-teal-700 dark:text-teal-300',
};

export function ModelSelector() {
  const {
    models,
    openRouterModels,
    groqModels,
    hasGroqApiKey,
    modelsLoading,
    modelsError,
    groqModelsError,
    refreshModels,
    activeModelId,
    activeModel,
    isActiveModelUnavailable,
    selectModel,
    modelPickerOpen,
    setModelPickerOpen,
    openSettings,
    showToast,
  } = useApp();

  const dialogRef = useRef(null);
  const searchRef = useRef(null);
  const titleId = useId();

  const [query, setQuery] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [gatewayFilter, setGatewayFilter] = useState('all');
  const [capabilityFilter, setCapabilityFilter] = useState('all');

  const freeCount = useMemo(
    () => openRouterModels.filter((m) => m.isFree).length,
    [openRouterModels]
  );
  const filteredModels = useMemo(
    () =>
      filterModels(models, {
        query,
        freeOnly,
        gateway: gatewayFilter,
        capability: capabilityFilter,
      }),
    [models, query, freeOnly, gatewayFilter, capabilityFilter]
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (modelPickerOpen) {
      if (!dialog.open) {
        dialog.showModal();
        requestAnimationFrame(() => searchRef.current?.focus());
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [modelPickerOpen]);

  const handleDialogClick = (event) => {
    if (event.target === dialogRef.current) setModelPickerOpen(false);
  };

  const handleDialogClose = (event) => {
    if (event.target === dialogRef.current) setModelPickerOpen(false);
  };

  const handleSelect = (model) => {
    selectModel(model.key || model.id);
    setModelPickerOpen(false);
    showToast(`Switched to ${model.name}`, 'info');
  };

  const handleRefresh = async () => {
    const list = await refreshModels({ force: true });
    if (list.length > 0) {
      showToast(`Refreshed ${list.length} models`, 'success');
    }
  };

  const buttonLabel = activeModel
    ? activeModel.name
    : activeModelId
      ? activeModelId.replace(/^groq:/, '')
      : modelsLoading
        ? 'Loading models…'
        : 'Select model';

  return (
    <>
      <button
        type="button"
        onClick={() => setModelPickerOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={modelPickerOpen}
        className={`inline-flex max-w-[14rem] items-center gap-2 rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors sm:max-w-[19rem] ${
          isActiveModelUnavailable
            ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300'
            : 'border-border bg-bg text-fg hover:bg-surface-hover'
        }`}
        title={isActiveModelUnavailable ? 'Selected model is unavailable — click to switch' : activeModelId}
      >
        {isActiveModelUnavailable ? (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent" />
        )}
        <span className="truncate">{buttonLabel}</span>
        {activeModel?.gateway === 'groq' && (
          <span className="hidden shrink-0 rounded-full bg-orange-500/12 px-1.5 py-0.5 text-[10px] font-medium text-orange-700 sm:inline dark:text-orange-300">
            Groq
          </span>
        )}
        {activeModel?.isFree && (
          <span className="hidden shrink-0 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 sm:inline dark:text-emerald-400">
            Free
          </span>
        )}
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        closedby="any"
        onClose={handleDialogClose}
        onClick={handleDialogClick}
        className="m-auto w-[min(94vw,44rem)] overflow-hidden rounded-2xl border border-border bg-surface-elevated p-0 text-fg shadow-2xl"
      >
        <div className="flex max-h-[84dvh] flex-col">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <h1 id={titleId} className="text-base font-semibold tracking-tight text-fg">
                Select Model
              </h1>
              <p className="mt-0.5 text-xs text-fg-muted">
                {openRouterModels.length} OpenRouter · {groqModels.length} Groq · {freeCount} free
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={modelsLoading}
                aria-label="Refresh model catalogue"
                title="Refresh model catalogue"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${modelsLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setModelPickerOpen(false)}
                aria-label="Close model selector"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="space-y-2.5 border-b border-border px-5 py-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                <label htmlFor="model-search" className="sr-only">
                  Search models
                </label>
                <input
                  id="model-search"
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by name, provider, or capability…"
                  className="w-full rounded-xl border border-border bg-bg py-2 pl-9 pr-3 text-sm text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none"
                />
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'openrouter', label: 'OpenRouter' },
                  { id: 'groq', label: 'Groq' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setGatewayFilter(tab.id);
                      if (tab.id === 'groq') setFreeOnly(false);
                    }}
                    aria-pressed={gatewayFilter === tab.id}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors ${
                      gatewayFilter === tab.id
                        ? 'border-accent bg-accent/10 text-fg'
                        : 'border-border bg-bg text-fg-muted hover:bg-surface-hover hover:text-fg'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Capability & Free chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              {gatewayFilter !== 'groq' && (
                <button
                  type="button"
                  onClick={() => setFreeOnly((prev) => !prev)}
                  aria-pressed={freeOnly}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    freeOnly
                      ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                      : 'border-border bg-bg text-fg-muted hover:bg-surface-hover hover:text-fg'
                  }`}
                >
                  <span>Free only</span>
                  <span className="tabular-nums opacity-80">{freeCount}</span>
                </button>
              )}

              {CAPABILITY_FILTERS.map((cap) => {
                const Icon = cap.icon;
                const active = capabilityFilter === cap.id;
                return (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => setCapabilityFilter(cap.id)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-accent bg-accent/10 text-fg'
                        : 'border-border bg-bg text-fg-muted hover:bg-surface-hover hover:text-fg'
                    }`}
                  >
                    {Icon && <Icon className="h-3 w-3" />}
                    <span>{cap.label}</span>
                  </button>
                );
              })}
            </div>

            {isActiveModelUnavailable && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong className="font-medium">{activeModelId}</strong> is currently unavailable.
                  Select another model below.
                </span>
              </div>
            )}
          </div>

          {/* Model List */}
          <div className="nexa-scroll flex-1 overflow-y-auto px-3 py-2">
            {gatewayFilter === 'groq' && !hasGroqApiKey && (
              <div className="m-2 rounded-xl border border-amber-500/30 bg-amber-500/8 p-4 text-center text-xs text-amber-800 dark:text-amber-300">
                <p>Add your Groq API key in Settings to load Groq models (Reasoning, Vision, Tool Use, TTS, STT).</p>
                <button
                  type="button"
                  onClick={() => {
                    setModelPickerOpen(false);
                    openSettings('api');
                  }}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-bg px-3 py-1.5 font-medium text-fg hover:bg-surface-hover"
                >
                  Open API Settings
                </button>
              </div>
            )}

            {(modelsError && gatewayFilter !== 'groq') && (
              <div className="m-2 rounded-xl border border-red-500/25 bg-red-500/5 p-3 text-xs text-red-700 dark:text-red-300">
                <p>OpenRouter: {modelsError}</p>
              </div>
            )}

            {(groqModelsError && gatewayFilter !== 'openrouter') && (
              <div className="m-2 rounded-xl border border-red-500/25 bg-red-500/5 p-3 text-xs text-red-700 dark:text-red-300">
                <p>Groq: {groqModelsError}</p>
              </div>
            )}

            {modelsLoading && models.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-sm text-fg-muted">
                <Loader2 className="h-5 w-5 animate-spin text-accent" />
                <span>Fetching live models…</span>
              </div>
            ) : filteredModels.length === 0 ? (
              <div className="py-12 text-center text-sm text-fg-muted">
                {gatewayFilter === 'groq' && !hasGroqApiKey
                  ? 'No Groq models loaded yet.'
                  : 'No models match your search or filters.'}
              </div>
            ) : (
              <ul className="space-y-1">
                {filteredModels.map((model) => {
                  const key = model.key || model.id;
                  const selected = key === activeModelId;
                  const contextLabel = formatContextLength(model.contextLength);
                  const pricingLabel = getPricingLabel(model);
                  const visibleCaps = (model.capabilities || []).filter((c) => c !== 'chat');

                  return (
                    <li key={key}>
                      <button
                        type="button"
                        onClick={() => handleSelect(model)}
                        className={`flex w-full items-start justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                          selected ? 'bg-accent/10 text-fg' : 'text-fg hover:bg-surface-hover'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-medium text-fg">{model.name}</span>
                            {model.gateway === 'groq' ? (
                              <span className="rounded-full bg-orange-500/12 px-2 py-0.5 text-[10px] font-semibold text-orange-700 dark:text-orange-300">
                                Groq
                              </span>
                            ) : model.isFree ? (
                              <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                Free
                              </span>
                            ) : (
                              <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                Paid
                              </span>
                            )}
                            {visibleCaps.map((cap) => (
                              <span
                                key={cap}
                                className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium uppercase ${
                                  CAPABILITY_BADGE_STYLES[cap] || 'bg-surface text-fg-muted'
                                }`}
                              >
                                {cap}
                              </span>
                            ))}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-fg-subtle">
                            <span>{model.provider}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate font-mono">{model.id}</span>
                            {contextLabel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{contextLabel} ctx</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{pricingLabel}</span>
                          </div>
                          {model.description && (
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-fg-muted">
                              {model.description}
                            </p>
                          )}
                        </div>
                        {selected && (
                          <Check className="mt-1 h-4 w-4 shrink-0 text-accent" aria-label="Selected" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-border bg-surface px-5 py-2.5 text-[11px] text-fg-subtle">
            Free badges apply to OpenRouter models reporting $0 pricing. Groq models use your Groq API quota directly.
          </div>
        </div>
      </dialog>
    </>
  );
}
