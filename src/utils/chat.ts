/*
 * What the chat and its server (src/pages/api/chat.ts) say to each other: a conversation goes up, and the
 * answer comes back as server-sent events, one at a time as it's written.
 */
import type { Section } from '../i18n/ui';

export interface Message {
  role: 'user' | 'assistant';
  content: string;
}

/** What the server sends back: the answer as it's written, the parts of the page it came from, or why
 * there's none (too many questions for now, or something went wrong) */
export type ChatEvent =
  | { type: 'delta'; text: string }
  | { type: 'sources'; sources: Section[] }
  | { type: 'error'; code: 'limit' | 'failed' };

/** How much of a conversation goes up: its last messages, and a question at most this long */
export const limits = { messages: 10, question: 500 };

export const writeEvent = (event: ChatEvent) => `data: ${JSON.stringify(event)}\n\n`;
export const readEvent = (block: string): ChatEvent => JSON.parse(block.slice('data: '.length));
