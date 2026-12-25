import {
  AlertTriangle,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Pencil,
  RotateCcw,
  Settings,
  Sparkles,
  Volume2,
  Wrench,
} from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { formatMessageTime } from '../../utils/date.js';
import { NexaLogo } from '../Common/NexaLogo.jsx';
import { MarkdownContent } from './MarkdownContent.jsx';

function MessageItemBase({
  message,
  isLastAssistant = false,
  isCurrentlyStreaming = false,
  onRegenerate,
  onEditAndResend,
}) {
  const { modelsById, audioUrls, openSettings, setModelPickerOpen, isStreaming } = useApp();
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [showReasoning, setShowReasoning] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const editRef = useRef(null);

  useEffect(() => {
    if (editing && editRef.current) {
      editRef.current.focus();
      editRef.current.setSelectionRange(draft.length, draft.length);
    }
  }, [editing, draft.length]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard denied */
    }
  };

  const handleStartEdit = () => {
    setDraft(message.content);
    setEditing(true);
  };

  const handleSaveEdit = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setEditing(false);
    onEditAndResend?.(message.id, trimmed);
  };

  const handleEditKeyDown = (event) => {
    if (event.key === 'Escape') {
      setEditing(false);
      setDraft(message.content);
    } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) return;
      handleSaveEdit();
    }
  };

  const timeLabel = formatMessageTime(message.createdAt);

  if (message.role === 'user') {
    return (
      <article className="group mx-auto flex w-full max-w-3xl flex-col items-end gap-1.5 px-4 py-3 sm:px-6">
        {editing ? (
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-surface-elevated p-3 shadow-sm">
            <label htmlFor={`edit-${message.id}`} className="sr-only">
              Edit message
            </label>
            <textarea
              id={`edit-${message.id}`}
              ref={editRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleEditKeyDown}
              rows={3}
              className="nexa-composer-input w-full rounded-lg bg-transparent text-[0.95rem] leading-relaxed text-fg outline-none"
            />
            <div className="mt-2.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setDraft(message.content);
                }}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={!draft.trim()}
                className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                Save &amp; Resend
              </button>
            </div>
          </div>
        ) : (
          <>
            {Array.isArray(message.images) && message.images.length > 0 && (
              <div className="flex max-w-[85%] flex-wrap justify-end gap-2">
                {message.images.map((img) => (
                  <img
                    key={img.id || img.url}
                    src={img.url}
                    alt={img.name || 'Attached image'}
                    className="max-h-48 max-w-[14rem] rounded-xl border border-border object-cover"
                  />
                ))}
              </div>
            )}
            {message.content && (
              <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-user-bubble px-4 py-2.5 text-[0.95rem] leading-relaxed text-fg sm:max-w-[75%]">
                {message.content}
              </div>
            )}
            <div className="flex items-center gap-1 pr-1 text-xs text-fg-subtle opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
              {timeLabel && <span className="mr-1 tabular-nums">{timeLabel}</span>}
              {message.content && (
                <>
                  <button
                    type="button"
                    onClick={handleCopy}
                    aria-label="Copy message"
                    title="Copy message"
                    className="rounded-md p-1 transition-colors hover:bg-surface-hover hover:text-fg"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleStartEdit}
                    disabled={isStreaming}
                    aria-label="Edit and resend message"
                    title="Edit and resend"
                    className="rounded-md p-1 transition-colors hover:bg-surface-hover hover:text-fg disabled:opacity-40"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </article>
    );
  }

  // Assistant message
  const modelMeta = message.model ? modelsById.get(message.model) : null;
  const modelLabel =
    modelMeta?.name || (message.model ? message.model.replace(/^groq:/, '') : 'Assistant');
  const audioUrl = audioUrls[message.id] || null;
  const hasReasoning = Boolean(message.reasoning && message.reasoning.trim());
  const hasToolCalls = Array.isArray(message.toolCalls) && message.toolCalls.length > 0;
  const showThinking =
    isCurrentlyStreaming && !message.content && !hasReasoning && !hasToolCalls && !message.error;

  return (
    <article className="group mx-auto flex w-full max-w-3xl gap-3 px-4 py-4 sm:gap-3.5 sm:px-6">
      <div className="mt-0.5 shrink-0">
        <NexaLogo size={26} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-fg-subtle">
          <span className="font-medium text-fg-muted">{modelLabel}</span>
          {modelMeta?.gateway === 'groq' && (
            <span className="rounded-full bg-orange-500/12 px-1.5 py-0.5 text-[10px] font-medium text-orange-700 dark:text-orange-300">
              Groq
            </span>
          )}
          {modelMeta?.isFree && (
            <span className="rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
              Free
            </span>
          )}
          {timeLabel && <span className="tabular-nums">{timeLabel}</span>}
        </div>

        {/* Collapsible Reasoning / Thinking Block */}
        {hasReasoning && (
          <div className="mb-2.5 rounded-xl border border-border bg-surface/60">
            <button
              type="button"
              onClick={() => setShowReasoning((prev) => !prev)}
              aria-expanded={showReasoning}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-fg-muted transition-colors hover:text-fg"
            >
              <Brain className="h-3.5 w-3.5 text-violet-500" />
              <span>{isCurrentlyStreaming && !message.content ? 'Thinking…' : 'Reasoning'}</span>
              {showReasoning ? (
                <ChevronDown className="ml-auto h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="ml-auto h-3.5 w-3.5" />
              )}
            </button>
            {showReasoning && (
              <div className="border-t border-border px-3 py-2.5 text-xs leading-relaxed text-fg-muted whitespace-pre-wrap">
                {message.reasoning}
              </div>
            )}
          </div>
        )}

        {/* Collapsible Tool Calls */}
        {hasToolCalls && (
          <div className="mb-2.5 rounded-xl border border-border bg-surface/60">
            <button
              type="button"
              onClick={() => setShowTools((prev) => !prev)}
              aria-expanded={showTools}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-fg-muted transition-colors hover:text-fg"
            >
              <Wrench className="h-3.5 w-3.5 text-indigo-500" />
              <span>
                Used {message.toolCalls.length} tool{message.toolCalls.length === 1 ? '' : 's'}
              </span>
              {showTools ? (
                <ChevronDown className="ml-auto h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="ml-auto h-3.5 w-3.5" />
              )}
            </button>
            {showTools && (
              <div className="space-y-2 border-t border-border px-3 py-2.5 font-mono text-[11px] text-fg-muted">
                {message.toolCalls.map((tc, i) => (
                  <div key={tc.id || i} className="rounded-lg bg-bg p-2 border border-border">
                    <div className="font-semibold text-fg">{tc.name}</div>
                    {tc.arguments && <div className="mt-1 opacity-80">in: {tc.arguments}</div>}
                    {tc.result && <div className="mt-0.5 text-emerald-700 dark:text-emerald-400">out: {tc.result}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {showThinking ? (
          <div className="flex items-center gap-2 py-1 text-sm text-fg-muted">
            <span className="inline-flex gap-1" aria-hidden="true">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent [animation-delay:300ms]" />
            </span>
            <span>Generating response…</span>
          </div>
        ) : (
          message.content && (
            <MarkdownContent
              content={message.content}
              isStreaming={isCurrentlyStreaming}
            />
          )
        )}

        {/* Inline Audio Player for Groq TTS */}
        {audioUrl ? (
          <div className="mt-3 flex flex-wrap items-center gap-2.5 rounded-xl border border-border bg-surface p-2.5">
            <Volume2 className="h-4 w-4 shrink-0 text-pink-500" />
            <audio controls src={audioUrl} className="h-9 min-w-[200px] flex-1" />
            <a
              href={audioUrl}
              download={`nexa-speech-${message.audioVoice || 'audio'}.wav`}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs font-medium text-fg transition-colors hover:bg-surface-hover"
            >
              <Download className="h-3.5 w-3.5" />
              WAV
            </a>
          </div>
        ) : (
          message.audioVoice &&
          !isCurrentlyStreaming &&
          !message.error && (
            <p className="mt-2 text-xs italic text-fg-subtle">
              Generated audio clips are kept in memory for the current session only. Click Regenerate to recreate it.
            </p>
          )
        )}

        {message.stopped && !isCurrentlyStreaming && (
          <p className="mt-2 text-xs italic text-fg-subtle">Response stopped by user.</p>
        )}

        {message.error && (
          <div
            role="alert"
            className="mt-2 rounded-xl border border-red-500/25 bg-red-500/5 px-3.5 py-3 text-sm text-red-700 dark:text-red-300"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="leading-snug">{message.error}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {message.errorAction === 'settings' && (
                    <button
                      type="button"
                      onClick={() => openSettings('api')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-bg px-2.5 py-1.5 text-xs font-medium text-fg transition-colors hover:bg-surface-hover"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Open Settings
                    </button>
                  )}
                  {message.errorAction === 'models' && (
                    <button
                      type="button"
                      onClick={() => setModelPickerOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-bg px-2.5 py-1.5 text-xs font-medium text-fg transition-colors hover:bg-surface-hover"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Switch Model
                    </button>
                  )}
                  {!isStreaming && (
                    <button
                      type="button"
                      onClick={() => onRegenerate?.(message.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs font-medium text-fg transition-colors hover:bg-surface-hover"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Retry
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {!isCurrentlyStreaming && (message.content || message.error) && (
          <div
            className={`mt-2 flex items-center gap-1 text-xs text-fg-subtle transition-opacity ${
              isLastAssistant
                ? 'opacity-100'
                : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100'
            }`}
          >
            {message.content && (
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copy response"
                title="Copy response"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors hover:bg-surface-hover hover:text-fg"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => onRegenerate?.(message.id)}
              disabled={isStreaming}
              aria-label="Regenerate response"
              title="Regenerate response"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors hover:bg-surface-hover hover:text-fg disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Regenerate</span>
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

export const MessageItem = memo(MessageItemBase);
