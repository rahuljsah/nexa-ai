import { ArrowUp, Settings, Square } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext.jsx';

export function MessageInput({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming = false,
  disabled = false,
}) {
  const { hasApiKey, openSettings, preferences } = useApp();
  const textareaRef = useRef(null);
  const lastCompositionEndRef = useRef(null);

  // Focus composer when idle on desktop
  useEffect(() => {
    if (window.matchMedia?.('(min-width: 768px)').matches) {
      textareaRef.current?.focus();
    }
  }, []);

  const canSend = value.trim().length > 0 && !isStreaming && !disabled;

  const handleKeyDown = (event) => {
    if (!preferences.sendWithEnter) return;
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();

      // IME-safe submission: ignore Enter while composing or immediately after compositionend (Safari WebKit bug 165004)
      if (event.isComposing || event.keyCode === 229) return;
      if (
        lastCompositionEndRef.current !== null &&
        Math.abs(event.timeStamp - lastCompositionEndRef.current) < 50
      ) {
        return;
      }

      if (canSend) {
        event.currentTarget.form?.requestSubmit();
      }
    }
  };

  const handleFormSubmit = (event) => {
    event.preventDefault();
    if (!canSend) return;
    onSubmit?.(value);
  };

  return (
    <div className="shrink-0 bg-bg px-3 pb-3 pt-2 sm:px-6 sm:pb-4">
      <div className="mx-auto w-full max-w-3xl">
        {!hasApiKey && (
          <div className="mb-2.5 flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/8 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            <span>Connect your OpenRouter API key in Settings to start chatting.</span>
            <button
              type="button"
              onClick={() => openSettings('api')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-bg px-2.5 py-1 font-medium text-fg transition-colors hover:bg-surface-hover"
            >
              <Settings className="h-3.5 w-3.5" />
              Settings
            </button>
          </div>
        )}

        <form
          onSubmit={handleFormSubmit}
          className="rounded-2xl border border-border bg-surface-elevated p-2 shadow-sm transition-colors focus-within:border-accent/60"
        >
          <label htmlFor="chat-composer" className="sr-only">
            Message Nexa AI
          </label>
          <textarea
            id="chat-composer"
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onCompositionEnd={(e) => {
              lastCompositionEndRef.current = e.timeStamp;
            }}
            placeholder={
              hasApiKey
                ? 'Message Nexa AI…'
                : 'Connect your OpenRouter API key in Settings to start chatting…'
            }
            disabled={disabled}
            rows={1}
            className="nexa-composer-input nexa-scroll max-h-48 w-full overflow-y-auto bg-transparent px-2.5 py-1.5 text-[0.95rem] leading-relaxed text-fg placeholder:text-fg-subtle focus:outline-none disabled:opacity-60"
          />

          <div className="mt-1 flex items-center justify-between px-1.5 pb-0.5">
            <div className="flex items-center gap-3 text-[11px] text-fg-subtle">
              <span className="hidden sm:inline">
                {preferences.sendWithEnter
                  ? 'Enter to send · Shift + Enter for new line'
                  : 'Use the send button to submit'}
              </span>
              {value.length > 0 && (
                <span className="tabular-nums">{value.length.toLocaleString()} chars</span>
              )}
            </div>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generation"
                title="Stop generation"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-fg px-3 text-xs font-medium text-bg transition-opacity hover:opacity-90"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSend}
                aria-label="Send message"
                title="Send message"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-surface-hover disabled:text-fg-subtle"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </div>
        </form>

        <p className="mt-2 text-center text-[11px] text-fg-subtle">
          Requests are sent directly from your browser to OpenRouter using your own API key.
        </p>
      </div>
    </div>
  );
}
