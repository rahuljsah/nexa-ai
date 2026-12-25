import {
  AlertTriangle,
  Check,
  ChevronDown,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import {
  filterModels,
  formatContextLength,
  getPricingLabel,
} from '../../utils/models.js';

export function ModelSelector() {
  const {
    models,
    modelsLoading,
    modelsError,
    refreshModels,
    activeModelId,
    activeModel,
    isActiveModelUnavailable,
    selectModel,
    modelPickerOpen,
    setModelPickerOpen,
    showToast,
  } = useApp();

  const dialogRef = useRef(null);
  const searchRef = useRef(null);
  const titleId = useId();

  const [query, setQuery] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);

  const freeCount = useMemo(() => models.filter((m) => m.isFree).length, [models]);
  const filteredModels = useMemo(
    () => filterModels(models, { query, freeOnly }),
    [models, query, freeOnly]
  );

  // Sync native <dialog> open/close state with context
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

  // Fallback light dismiss on backdrop click for browsers lacking `closedby="any"`
  const handleDialogClick = (event) => {
    if (event.target === dialogRef.current) {
      setModelPickerOpen(false);
    }
  };

  const handleSelect = (model) => {
    selectModel(model.id);
    setModelPickerOpen(false);
    showToast(`Switched to ${model.name}`, 'info');
  };

  const handleRefresh = async () => {
    const list = await refreshModels({ force: true });
    if (list.length > 0) {
      showToast(`Refreshed ${list.length} models from OpenRouter`, 'success');
    }
  };

  const buttonLabel = activeModel
    ? activeModel.name
    : activeModelId
      ? activeModelId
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
        className={`inline-flex max-w-[14rem] items-center gap-2 rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors sm:max-w-[18rem] ${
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
        onClose={() => setModelPickerOpen(false)}
        onClick={handleDialogClick}
        className="m-auto w-[min(94vw,42rem)] overflow-hidden rounded-2xl border border-border bg-surface-elevated p-0 text-fg shadow-2xl"
      >
        <div className="flex max-h-[82dvh] flex-col">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <h1 id={titleId} className="text-base font-semibold tracking-tight text-fg">
                Select Model
              </h1>
              <p className="mt-0.5 text-xs text-fg-muted">
                Live catalogue from OpenRouter · {models.length} models ({freeCount} free)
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

          {/* Search & Free Filter */}
          <div className="border-b border-border px-5 py-3">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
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
                  placeholder="Search by name, provider, or description…"
                  className="w-full rounded-xl border border-border bg-bg py-2 pl-9 pr-3 text-sm text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setFreeOnly((prev) => !prev)}
                aria-pressed={freeOnly}
                className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  freeOnly
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    : 'border-border bg-bg text-fg-muted hover:bg-surface-hover hover:text-fg'
                }`}
              >
                <span>Free only</span>
                <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px] tabular-nums">
                  {freeCount}
                </span>
              </button>
            </div>

            {isActiveModelUnavailable && (
              <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong className="font-medium">{activeModelId}</strong> is no longer in the
                  OpenRouter catalogue. Select another model below.
                </span>
              </div>
            )}
          </div>

          {/* Model List */}
          <div className="nexa-scroll flex-1 overflow-y-auto px-3 py-2">
            {modelsError && (
              <div className="m-2 rounded-xl border border-red-500/25 bg-red-500/5 p-3 text-sm text-red-700 dark:text-red-300">
                <p>{modelsError}</p>
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs font-medium text-fg hover:bg-surface-hover"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </button>
              </div>
            )}

            {modelsLoading && models.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-sm text-fg-muted">
                <Loader2 className="h-5 w-5 animate-spin text-accent" />
                <span>Fetching live models from OpenRouter…</span>
              </div>
            ) : filteredModels.length === 0 ? (
              <div className="py-12 text-center text-sm text-fg-muted">
                {query || freeOnly
                  ? 'No models match your search or filter.'
                  : 'No models available.'}
              </div>
            ) : (
              <ul className="space-y-1">
                {filteredModels.map((model) => {
                  const selected = model.id === activeModelId;
                  const contextLabel = formatContextLength(model.contextLength);
                  const pricingLabel = getPricingLabel(model);

                  return (
                    <li key={model.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(model)}
                        className={`flex w-full items-start justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                          selected
                            ? 'bg-accent/10 text-fg'
                            : 'hover:bg-surface-hover text-fg'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-fg">{model.name}</span>
                            {model.isFree ? (
                              <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                Free
                              </span>
                            ) : (
                              <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                Paid
                              </span>
                            )}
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

          {/* Footer note */}
          <div className="border-t border-border bg-surface px-5 py-2.5 text-[11px] text-fg-subtle">
            Models marked <strong className="font-medium text-emerald-700 dark:text-emerald-400">Free</strong>{' '}
            report zero prompt and completion pricing on OpenRouter and may have rate limits. Paid models bill your own OpenRouter balance.
          </div>
        </div>
      </dialog>
    </>
  );
}
