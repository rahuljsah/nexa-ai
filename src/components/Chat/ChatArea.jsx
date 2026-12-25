import { AlertTriangle, ArrowDown } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { useAutoScroll } from '../../hooks/useAutoScroll.js';
import { MessageItem } from '../Message/MessageItem.jsx';
import { WelcomeScreen } from './WelcomeScreen.jsx';

export function ChatArea({
  onSelectPrompt,
  onRegenerate,
  onEditAndResend,
}) {
  const {
    activeConversation,
    activeModelId,
    isActiveModelUnavailable,
    isStreaming,
    streamingConversationId,
    setModelPickerOpen,
  } = useApp();

  const messages = activeConversation?.messages || [];
  const lastMessage = messages[messages.length - 1];
  const scrollDep = `${activeConversation?.id || 'new'}:${messages.length}:${lastMessage?.content?.length || 0}`;

  const { containerRef, showScrollButton, onScroll, scrollToBottom } = useAutoScroll(scrollDep);

  const isStreamingHere = isStreaming && streamingConversationId === activeConversation?.id;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {isActiveModelUnavailable && messages.length > 0 && (
        <div className="border-b border-amber-500/25 bg-amber-500/8 px-4 py-2 text-center text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" />
          Model <span className="font-mono">{activeModelId}</span> is currently unavailable.{' '}
          <button
            type="button"
            onClick={() => setModelPickerOpen(true)}
            className="font-medium underline underline-offset-2 hover:text-fg"
          >
            Switch model
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        onScroll={onScroll}
        className="nexa-scroll flex min-h-0 flex-1 flex-col overflow-y-auto"
      >
        {messages.length === 0 ? (
          <WelcomeScreen onSelectPrompt={onSelectPrompt} />
        ) : (
          <div className="flex flex-col pb-6 pt-3">
            {messages.map((message, index) => {
              const isLast = index === messages.length - 1;
              const isThisStreaming = isStreamingHere && isLast && message.role === 'assistant';
              const isLastAssistant =
                message.role === 'assistant' &&
                index === messages.map((m) => m.role).lastIndexOf('assistant');

              return (
                <MessageItem
                  key={message.id}
                  message={message}
                  isLastAssistant={isLastAssistant}
                  isCurrentlyStreaming={isThisStreaming}
                  onRegenerate={onRegenerate}
                  onEditAndResend={onEditAndResend}
                />
              );
            })}
          </div>
        )}
      </div>

      {showScrollButton && messages.length > 0 && (
        <button
          type="button"
          onClick={() => scrollToBottom('smooth')}
          aria-label="Scroll to latest message"
          className="absolute bottom-4 left-1/2 z-10 inline-flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border border-border bg-surface-elevated text-fg-muted shadow-md transition-colors hover:bg-surface-hover hover:text-fg"
        >
          <ArrowDown className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
