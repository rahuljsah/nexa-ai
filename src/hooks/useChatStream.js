import { useCallback, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext.jsx';
import {
  buildApiMessages,
  createMessage,
  generateConversationTitle,
} from '../services/chat.js';
import { generateGroqSpeech, streamGroqChatCompletion } from '../services/groq.js';
import { streamChatCompletion } from '../services/openrouter.js';
import { CLIENT_TOOLS, executeClientTool } from '../services/tools.js';
import { normalizeThrownError } from '../utils/errors.js';
import { pickDefaultModel } from '../utils/models.js';

function resolveModelInfo(modelKey, modelsById) {
  const meta = modelsById.get(modelKey) || null;
  if (meta) {
    return {
      gateway: meta.gateway || 'openrouter',
      rawModelId: meta.id,
      meta,
    };
  }
  if (typeof modelKey === 'string' && modelKey.startsWith('groq:')) {
    return {
      gateway: 'groq',
      rawModelId: modelKey.slice(5),
      meta: null,
    };
  }
  return {
    gateway: 'openrouter',
    rawModelId: modelKey,
    meta: null,
  };
}

/**
 * Manages live multi-provider streaming (OpenRouter & Groq), reasoning extraction,
 * vision attachments, client-side tool-calling loops, and Groq TTS speech generation.
 */
export function useChatStream() {
  const {
    apiKey,
    hasApiKey,
    groqApiKey,
    hasGroqApiKey,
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
    setMessageAudioUrl,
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

  const ensureProviderKey = useCallback(
    (gateway) => {
      if (gateway === 'groq' && !hasGroqApiKey) {
        showToast('Connect your Groq API key in Settings to use Groq models.', 'warning');
        openSettings('api');
        return false;
      }
      if (gateway === 'openrouter' && !hasApiKey) {
        showToast('Connect your OpenRouter API key in Settings to start chatting.', 'warning');
        openSettings('api');
        return false;
      }
      return true;
    },
    [hasApiKey, hasGroqApiKey, openSettings, showToast]
  );

  const runAssistantTurn = useCallback(
    async ({ conversationId, historyMessages, modelKey, assistantMessageId, promptText }) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const { gateway, rawModelId, meta } = resolveModelInfo(modelKey, modelsById);
      const activeKey = gateway === 'groq' ? groqApiKey : apiKey;
      const isFreeModel = Boolean(meta?.isFree);
      const caps = meta?.capabilities || [];

      setIsStreaming(true);
      setStreamingConversationId(conversationId);

      try {
        // --- Groq Text-to-Speech (TTS) ---
        if (gateway === 'groq' && caps.includes('tts')) {
          const voice =
            rawModelId.toLowerCase().includes('arabic') &&
            ['autumn', 'diana', 'hannah', 'austin', 'daniel', 'troy'].includes(preferences.ttsVoice)
              ? 'fahad'
              : preferences.ttsVoice || 'autumn';
          const result = await generateGroqSpeech({
            apiKey: activeKey,
            model: rawModelId,
            input: promptText,
            voice,
            signal: controller.signal,
          });
          setMessageAudioUrl(assistantMessageId, result.audioUrl);
          updateMessage(conversationId, assistantMessageId, {
            content: `Generated audio clip using **${voice}** voice.`,
            audioVoice: voice,
            stopped: false,
            error: undefined,
            errorAction: undefined,
          });
          return;
        }

        // --- STT Model guard ---
        if (caps.includes('stt')) {
          updateMessage(conversationId, assistantMessageId, {
            error: 'Speech-to-text models require an audio clip. Use the microphone or audio upload button in the message bar.',
            errorAction: 'retry',
          });
          return;
        }

        // --- Chat / Reasoning / Vision / Tool Use Loop ---
        const useTools = Boolean(preferences.enableTools && caps.includes('tools'));
        let apiMessages = buildApiMessages(historyMessages, preferences.systemPrompt);
        let accumulatedToolCalls = [];
        let lastReasoning = '';
        const MAX_TOOL_ROUNDS = 3;

        for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
          const streamFn = gateway === 'groq' ? streamGroqChatCompletion : streamChatCompletion;
          const result = await streamFn({
            apiKey: activeKey,
            model: rawModelId,
            messages: apiMessages,
            tools: useTools && round < MAX_TOOL_ROUNDS ? CLIENT_TOOLS : undefined,
            isFreeModel,
            signal: controller.signal,
            onChunk: ({ content, reasoning }) => {
              updateMessage(conversationId, assistantMessageId, {
                content: content || '',
                reasoning: reasoning || lastReasoning || undefined,
                toolCalls: accumulatedToolCalls.length > 0 ? [...accumulatedToolCalls] : undefined,
                error: undefined,
                errorAction: undefined,
              });
            },
          });

          if (result.reasoning) {
            lastReasoning = lastReasoning
              ? `${lastReasoning}\n\n${result.reasoning}`
              : result.reasoning;
          }

          if (result.aborted) {
            updateMessage(conversationId, assistantMessageId, (prev) => ({
              ...prev,
              stopped: true,
            }));
            return;
          }

          const calls = Array.isArray(result.toolCalls) ? result.toolCalls : [];
          if (useTools && calls.length > 0 && round < MAX_TOOL_ROUNDS) {
            const executed = calls.map((call) => {
              const name = call.function?.name || '';
              const args = call.function?.arguments || '';
              const output = executeClientTool(name, args);
              return {
                id: call.id,
                name,
                arguments: args,
                result: output,
              };
            });
            accumulatedToolCalls = [...accumulatedToolCalls, ...executed];

            updateMessage(conversationId, assistantMessageId, {
              content: result.text || '',
              reasoning: lastReasoning || undefined,
              toolCalls: [...accumulatedToolCalls],
            });

            apiMessages = [
              ...apiMessages,
              {
                role: 'assistant',
                content: result.text || null,
                tool_calls: calls,
              },
              ...executed.map((item) => ({
                role: 'tool',
                tool_call_id: item.id,
                name: item.name,
                content: item.result,
              })),
            ];
            continue;
          }

          updateMessage(conversationId, assistantMessageId, {
            content: result.text,
            reasoning: lastReasoning || undefined,
            toolCalls: accumulatedToolCalls.length > 0 ? [...accumulatedToolCalls] : undefined,
            stopped: false,
            error: undefined,
            errorAction: undefined,
          });
          return;
        }
      } catch (err) {
        const normalized = normalizeThrownError(err, activeKey, { gateway });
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
      groqApiKey,
      modelsById,
      preferences.systemPrompt,
      preferences.enableTools,
      preferences.ttsVoice,
      setMessageAudioUrl,
      setIsStreaming,
      setStreamingConversationId,
      updateMessage,
    ]
  );

  const sendMessage = useCallback(
    async (rawText, { images = [] } = {}) => {
      const content = typeof rawText === 'string' ? rawText.trim() : '';
      if (!content && images.length === 0) {
        showToast('Please enter a message before sending.', 'warning');
        return false;
      }

      const modelKey = activeModelId || preferences.defaultModel || pickDefaultModel(models);
      if (!modelKey) {
        showToast('Please select a model first.', 'warning');
        return false;
      }

      const { gateway, meta } = resolveModelInfo(modelKey, modelsById);
      if (!ensureProviderKey(gateway)) return false;

      const conv = ensureConversation(content || 'Image analysis');
      const isFirstMessage = conv.messages.length === 0;
      const userMsg = createMessage({
        role: 'user',
        content,
        images: images.length > 0 ? images : undefined,
      });
      const assistantMsg = createMessage({
        role: 'assistant',
        content: '',
        model: modelKey,
        audioVoice: meta?.capabilities?.includes('tts') ? preferences.ttsVoice : undefined,
      });

      const nextHistory = [...conv.messages, userMsg];

      appendMessages(conv.id, [userMsg, assistantMsg], {
        titleUpdate: isFirstMessage
          ? generateConversationTitle(content || 'Image analysis')
          : undefined,
      });

      await runAssistantTurn({
        conversationId: conv.id,
        historyMessages: nextHistory,
        modelKey,
        assistantMessageId: assistantMsg.id,
        promptText: content,
      });

      return true;
    },
    [
      activeModelId,
      preferences.defaultModel,
      preferences.ttsVoice,
      models,
      modelsById,
      ensureProviderKey,
      ensureConversation,
      appendMessages,
      runAssistantTurn,
      showToast,
    ]
  );

  const regenerateMessage = useCallback(
    async (assistantMessageId) => {
      if (!activeConversation) return;
      const currentConv = conversationsRef.current.find((c) => c.id === activeConversation.id);
      if (!currentConv) return;

      const idx = currentConv.messages.findIndex((m) => m.id === assistantMessageId);
      if (idx === -1) return;

      const historyBefore = currentConv.messages.slice(0, idx);
      if (historyBefore.length === 0) return;

      const modelKey =
        activeModelId ||
        currentConv.model ||
        preferences.defaultModel ||
        pickDefaultModel(models);

      if (!modelKey) {
        showToast('Please select a model first.', 'warning');
        return;
      }

      const { gateway } = resolveModelInfo(modelKey, modelsById);
      if (!ensureProviderKey(gateway)) return;

      const lastUser = [...historyBefore].reverse().find((m) => m.role === 'user');
      const freshAssistant = createMessage({ role: 'assistant', content: '', model: modelKey });

      replaceMessagesFrom(currentConv.id, [...historyBefore, freshAssistant]);

      await runAssistantTurn({
        conversationId: currentConv.id,
        historyMessages: historyBefore,
        modelKey,
        assistantMessageId: freshAssistant.id,
        promptText: lastUser?.content || '',
      });
    },
    [
      activeConversation,
      conversationsRef,
      activeModelId,
      preferences.defaultModel,
      models,
      modelsById,
      ensureProviderKey,
      replaceMessagesFrom,
      runAssistantTurn,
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

      const currentConv = conversationsRef.current.find((c) => c.id === activeConversation.id);
      if (!currentConv) return;

      const idx = currentConv.messages.findIndex((m) => m.id === userMessageId);
      if (idx === -1) return;

      const modelKey =
        activeModelId ||
        currentConv.model ||
        preferences.defaultModel ||
        pickDefaultModel(models);

      if (!modelKey) {
        showToast('Please select a model first.', 'warning');
        return;
      }

      const { gateway } = resolveModelInfo(modelKey, modelsById);
      if (!ensureProviderKey(gateway)) return;

      const historyBefore = currentConv.messages.slice(0, idx);
      const editedUserMsg = {
        ...currentConv.messages[idx],
        content: trimmed,
        createdAt: Date.now(),
      };
      const freshAssistant = createMessage({ role: 'assistant', content: '', model: modelKey });

      replaceMessagesFrom(currentConv.id, [...historyBefore, editedUserMsg, freshAssistant]);

      await runAssistantTurn({
        conversationId: currentConv.id,
        historyMessages: [...historyBefore, editedUserMsg],
        modelKey,
        assistantMessageId: freshAssistant.id,
        promptText: trimmed,
      });
    },
    [
      activeConversation,
      conversationsRef,
      activeModelId,
      preferences.defaultModel,
      models,
      modelsById,
      ensureProviderKey,
      replaceMessagesFrom,
      runAssistantTurn,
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
