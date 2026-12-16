/*
 * What the chat and its server (src/pages/api/chat.ts, to come) say to each other, shared by both so
 * neither can drift: a conversation goes up, and the answer comes back as server-sent events, one at a
 * time as it's written.
 */

/** Who said it */
export type Role = 'user' | 'assistant';

export interface Message {
  readonly role: Role;
  readonly content: string;
}

/** The parts of the page an answer can come from, the portfolio's sections (i18n/ui.ts) */
export const sources = ['story', 'timeline', 'projects', 'contact'] as const;
export type Source = (typeof sources)[number];

export const isSource = (value: unknown): value is Source => sources.some((source) => source === value);

/** Why there's no answer: too many questions for now, or something went wrong */
export type ChatError = 'limit' | 'failed';

/** What the server sends back, one event at a time, as the answer is written */
export type ChatEvent =
  | { readonly type: 'delta'; readonly text: string }
  | { readonly type: 'sources'; readonly sources: readonly Source[] }
  | { readonly type: 'done' }
  | { readonly type: 'error'; readonly code: ChatError };

/** How much of a conversation goes up: its last messages, and a question at most this long */
export const limits = { messages: 10, question: 500 } as const;

/** An event as the server writes it to the stream */
export const writeEvent = (event: ChatEvent): string => `data: ${JSON.stringify(event)}\n\n`;

const toEvent = (value: unknown): ChatEvent | null => {
  if (typeof value !== 'object' || value === null || !('type' in value)) return null;
  switch (value.type) {
    case 'delta':
      return 'text' in value && typeof value.text === 'string' ? { type: 'delta', text: value.text } : null;
    case 'sources': {
      const listed: unknown = 'sources' in value ? value.sources : null;
      const items: readonly unknown[] = Array.isArray(listed) ? listed : [];
      return { type: 'sources', sources: items.filter(isSource) };
    }
    case 'done':
      return { type: 'done' };
    case 'error':
      return 'code' in value && (value.code === 'limit' || value.code === 'failed') ? { type: 'error', code: value.code } : null;
    default:
      return null;
  }
};

/** An event as the page reads it from the stream: one block of it, or null if it isn't one it knows */
export const readEvent = (block: string): ChatEvent | null => {
  const data = block
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trimStart())
    .join('\n');
  if (data === '') return null;
  try {
    return toEvent(JSON.parse(data));
  } catch {
    return null;
  }
};
