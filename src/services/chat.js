/**
 * Conversation and message shaping utilities for Nexa AI.
 */

export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function generateConversationTitle(firstMessage) {
  if (typeof firstMessage !== 'string') return 'New Chat';
  const cleaned = firstMessage
    .replace(/\s+/g, ' ')
    .replace(/[#>*_`~]/g, '')
    .trim();
  if (!cleaned) return 'New Chat';
  if (cleaned.length <= 48) return cleaned;
  const sliced = cleaned.slice(0, 48);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function createConversation({ model = '', title = 'New Chat' } = {}) {
  const now = Date.now();
  return {
    id: generateId(),
    title,
    model,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createMessage({ role, content = '', model, images, audioVoice } = {}) {
  return {
    id: generateId(),
    role,
    content,
    model,
    images: Array.isArray(images) && images.length > 0 ? images : undefined,
    audioVoice: audioVoice || undefined,
    createdAt: Date.now(),
    stopped: false,
  };
}

/**
 * Formats conversation history into the OpenAI-compatible chat completions `messages` format.
 * Supports multimodal vision messages with `images` (base64 data URLs or HTTPS URLs).
 */
export function buildApiMessages(messages, systemPrompt = '') {
  const apiMessages = [];
  const trimmedSystem = typeof systemPrompt === 'string' ? systemPrompt.trim() : '';

  if (trimmedSystem) {
    apiMessages.push({
      role: 'system',
      content: trimmedSystem,
    });
  }

  for (const msg of messages) {
    if (!msg || (msg.role !== 'user' && msg.role !== 'assistant' && msg.role !== 'system')) {
      continue;
    }
    if (msg.role === 'assistant' && (!msg.content || !msg.content.trim()) && msg.error) {
      continue;
    }

    const hasImages = msg.role === 'user' && Array.isArray(msg.images) && msg.images.length > 0;
    const text = typeof msg.content === 'string' ? msg.content : '';

    if (hasImages) {
      const parts = [];
      if (text.trim()) {
        parts.push({ type: 'text', text });
      }
      for (const img of msg.images) {
        if (img?.url && (img.url.startsWith('data:image/') || img.url.startsWith('https://'))) {
          parts.push({
            type: 'image_url',
            image_url: { url: img.url },
          });
        }
      }
      if (parts.length > 0) {
        apiMessages.push({ role: 'user', content: parts });
      }
      continue;
    }

    if (!text.trim()) {
      continue;
    }
    apiMessages.push({
      role: msg.role,
      content: text,
    });
  }

  return apiMessages;
}

/**
 * Exports conversations without any API credentials or ephemeral blob audio URLs.
 */
export function serializeConversationsForExport(conversations) {
  const safe = (conversations || []).map((c) => ({
    id: c.id,
    title: c.title,
    model: c.model,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    messages: (c.messages || []).map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      reasoning: m.reasoning || undefined,
      toolCalls: m.toolCalls || undefined,
      model: m.model,
      createdAt: m.createdAt,
    })),
  }));
  return JSON.stringify(
    {
      app: 'Nexa AI',
      exportedAt: new Date().toISOString(),
      conversations: safe,
    },
    null,
    2
  );
}
