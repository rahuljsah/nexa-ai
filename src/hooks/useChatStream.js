import { useCallback, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext.jsx';
import {
  buildApiMessages,
  createMessage,
  generateConversationTitle,
} from '../services/chat.js';
import { streamChatCompletion } from '../services/openrouter.js';
import { normalizeThrownError } from '../utils/errors.js';
import { pickDefaultModel } from '../utils/models.js';

/**
 * Manages live OpenRouter streaming requests with AbortController cancellation,
 * progressive chunk updates (single assistant message), retry, regenerate, and edit-and-resend.
 */
export function useChatStream() {
  const {
    apiKey,
    hasApiKey,
    models,
    modelsById,
    activeModelId,
    activeConversation,
    conversationsRef,
    preferences,
    ensureConversation,
    appendMessages,
    updateMessage,
    replaceMessagesFrom,
    setIsStreaming,
    setStreamingConversationId,
    openSettings,
    showToast,
  } = useApp();

  const abortControllerRef = useRef(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const runAssistantStream = useCallback(
    async ({ conversationId, historyMessages, modelId, assistantMessageId }) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsStreaming(true);
      setStreamingConversationId(conversationId);

      const modelMeta = modelsById.get(modelId);
      const isFreeModel = Boolean(modelMeta?.isFree);
      const apiMessages = buildApiMessages(historyMessages, preferences.systemPrompt);

      try {
        const result = await streamChatCompletion({
          apiKey,
          model: modelId,
          messages: apiMessages,
          isFreeModel,
          signal: controller.signal,
          onChunk: (_delta, fullText) => {
            updateMessage(conversationId, assistantMessageId, {
              content: fullText,
              error: undefined,
              errorAction: undefined,
            });
          },
        });

        if (result.aborted) {
          updateMessage(conversationId, assistantMessageId, (prev) => ({
            ...prev,
            stopped: true,
          }));
        } else {
          updateMessage(conversationId, assistantMessageId, {
            content: result.text,
            stopped: false,
            error: undefined,
            errorAction: undefined,
          });
        }
      } catch (err) {
        const normalized = normalizeThrownError(err, apiKey);
        if (normalized.code === 'ABORTED') {
          updateMessage(conversationId, assistantMessageId, (prev) => ({
            ...prev,
            stopped: true,
          }));
        } else {
          updateMessage(conversationId, assistantMessageId, (prev) => ({
            ...prev,
            error: normalized.message,
            errorAction: normalized.action || 'retry',
          }));
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsStreaming(false);
        setStreamingConversationId(null);
      }
    },
    [
      apiKey,
      modelsById,
      preferences.systemPrompt,
      setIsStreaming,
      setStreamingConversationId,
      updateMessage,
    ]
  );

  const sendMessage = useCallback(
    async (rawText) => {
      const content = typeof rawText === 'string' ? rawText.trim() : '';
      if (!content) {
        showToast('Please enter a message before sending.', 'warning');
        return false;
      }

      if (!hasApiKey) {
        showToast('Connect your OpenRouter API key in Settings to start chatting.', 'warning');
        openSettings('api');
        return false;
      }

      const modelId = activeModelId || preferences.defaultModel || pickDefaultModel(models);
      if (!modelId) {
        showToast('Please select a model first.', 'warning');
        return false;
      }

      const conv = ensureConversation(content);
      const isFirstMessage = conv.messages.length === 0;
      const userMsg = createMessage({ role: 'user', content });
      const assistantMsg = createMessage({ role: 'assistant', content: '', model: modelId });

      const nextHistory = [...conv.messages, userMsg];

      appendMessages(conv.id, [userMsg, assistantMsg], {
        titleUpdate: isFirstMessage ? generateConversationTitle(content) : undefined,
      });

      await runAssistantStream({
        conversationId: conv.id,
        historyMessages: nextHistory,
        modelId,
        assistantMessageId: assistantMsg.id,
      });

      return true;
    },
    [
      hasApiKey,
      activeModelId,
      preferences.defaultModel,
      models,
      ensureConversation,
      appendMessages,
      runAssistantStream,
      openSettings,
      showToast,
    ]
  );

  const regenerateMessage = useCallback(
    async (assistantMessageId) => {
      if (!activeConversation) return;
      if (!hasApiKey) {
        showToast('Connect your OpenRouter API key in Settings to start chatting.', 'warning');
        openSettings('api');
        return;
      }

      const currentConv = conversationsRef.current.find((c) => c.id === activeConversation.id);
      if (!currentConv) return;

      const idx = currentConv.messages.findIndex((m) => m.id === assistantMessageId);
      if (idx === -1) return;

      const historyBefore = currentConv.messages.slice(0, idx);
      if (historyBefore.length === 0) return;

      const modelId =
        activeModelId ||
        currentConv.model ||
        preferences.defaultModel ||
        pickDefaultModel(models);

      if (!modelId) {
        showToast('Please select a model first.', 'warning');
        return;
      }

      const freshAssistant = createMessage({
        role: 'assistant',
        content: '',
        model: modelId,
      });

      replaceMessagesFrom(currentConv.id, [...historyBefore, freshAssistant]);

      await runAssistantStream({
        conversationId: currentConv.id,
        historyMessages: historyBefore,
        modelId,
        assistantMessageId: freshAssistant.id,
      });
    },
    [
      activeConversation,
      hasApiKey,
      conversationsRef,
      activeModelId,
      preferences.defaultModel,
      models,
      replaceMessagesFrom,
      runAssistantStream,
      openSettings,
      showToast,
    ]
  );

  const editAndResend = useCallback(
    async (userMessageId, updatedContent) => {
      if (!activeConversation) return;
      const trimmed = typeof updatedContent === 'string' ? updatedContent.trim() : '';
      if (!trimmed) {
        showToast('Message cannot be empty.', 'warning');
        return;
      }
      if (!hasApiKey) {
        showToast('Connect your OpenRouter API key in Settings to start chatting.', 'warning');
        openSettings('api');
        return;
      }

      const currentConv = conversationsRef.current.find((c) => c.id === activeConversation.id);
      if (!currentConv) return;

      const idx = currentConv.messages.findIndex((m) => m.id === userMessageId);
      if (idx === -1) return;

      const historyBefore = currentConv.messages.slice(0, idx);
      const editedUserMsg = {
        ...currentConv.messages[idx],
        content: trimmed,
        createdAt: Date.now(),
      };
      const modelId =
        activeModelId ||
        currentConv.model ||
        preferences.defaultModel ||
        pickDefaultModel(models);

      if (!modelId) {
        showToast('Please select a model first.', 'warning');
        return;
      }

      const freshAssistant = createMessage({
        role: 'assistant',
        content: '',
        model: modelId,
      });

      replaceMessagesFrom(currentConv.id, [...historyBefore, editedUserMsg, freshAssistant]);

      await runAssistantStream({
        conversationId: currentConv.id,
        historyMessages: [...historyBefore, editedUserMsg],
        modelId,
        assistantMessageId: freshAssistant.id,
      });
    },
    [
      activeConversation,
      hasApiKey,
      conversationsRef,
      activeModelId,
      preferences.defaultModel,
      models,
      replaceMessagesFrom,
      runAssistantStream,
      openSettings,
      showToast,
    ]
  );

  return {
    sendMessage,
    stopGeneration,
    regenerateMessage,
    editAndResend,
  };
}
