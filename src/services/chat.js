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

export function createMessage({ role, content = '', model } = {}) {
  return {
    id: generateId(),
    role,
    content,
    model,
    createdAt: Date.now(),
    stopped: false,
  };
}

/**
 * Formats conversation history into the OpenRouter chat completions `messages` format.
 * Excludes empty errored assistant placeholders so context stays clean.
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
    if (typeof msg.content !== 'string' || !msg.content.trim()) {
      continue;
    }
    apiMessages.push({
      role: msg.role,
      content: msg.content,
    });
  }

  return apiMessages;
}

/**
 * Exports conversations without any API credentials.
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
