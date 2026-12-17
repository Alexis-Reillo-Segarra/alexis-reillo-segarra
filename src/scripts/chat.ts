/*
 * The chat (components/Chat.astro). Clicking the bot, the window grows out of its head into the middle of
 * the page on a spring, the head's colour giving way to the window's, as macOS opens an app from the
 * Dock; closing it, it goes back in. The bot's face in the window greets, then shows what the answer is
 * doing (scripts/bot.ts): thinking until the first words come, reading them out, lost if they don't.
 *
 * The conversation is kept only here, while the page is open: nothing is stored, in the browser or
 * anywhere else. Each question goes to the server with the last few messages before it, and the answer
 * comes back word by word (utils/chat.ts).
 */
import { botBox, setMood, sleep, wake } from './bot';
import type { Lang } from '../i18n/ui';
import { limits, readEvent, type ChatError, type ChatEvent, type Message, type Source } from '../utils/chat';
import { spring } from '../utils/spring';

type Kind<T extends Element> = abstract new () => T;

const one = <T extends Element>(selector: string, kind: Kind<T>, root: ParentNode = document): T | null => {
  const found = root.querySelector(selector);
  return found instanceof kind ? found : null;
};

/** Where the window is: shut, growing out of the bot, open, or going back into it */
type Phase = 'closed' | 'opening' | 'open' | 'closing';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lang: Lang = document.documentElement.lang === 'es' ? 'es' : 'en';

/* ---------------------------------------------------------------- where the answers come from */

type Ask = (messages: readonly Message[], signal: AbortSignal) => AsyncGenerator<ChatEvent>;

/** The server, its answer as it's written */
const live: Ask = async function* (messages, signal) {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ lang, messages }),
    signal,
  });
  if (response.status === 429) {
    yield { type: 'error', code: 'limit' };
    return;
  }
  if (!response.ok || !response.body) {
    yield { type: 'error', code: 'failed' };
    return;
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let end = buffer.indexOf('\n\n');
    while (end >= 0) {
      const event = readEvent(buffer.slice(0, end));
      buffer = buffer.slice(end + 2);
      if (event) yield event;
      end = buffer.indexOf('\n\n');
    }
  }
};

const pause = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(timer);
        reject(new DOMException('Stopped', 'AbortError'));
      },
      { once: true },
    );
  });

/** Only in `npm run dev`, asked for: an answer to see the chat with, not a real one, and nothing spent.
 * ?chat=rehearse answers; ?chat=error and ?chat=limit show how it fails */
const rehearsal = {
  es: 'Esto es una respuesta de prueba: el chat todavía no está conectado a OpenAI. Cuando lo esté, aquí llegará la respuesta de verdad, palabra a palabra, con las partes de la web de las que sale debajo.',
  en: "This is a test answer: the chat isn't connected to OpenAI yet. Once it is, the real answer will come in here, word by word, with the parts of the site it came from underneath.",
} as const satisfies Record<Lang, string>;

const rehearse: Ask = async function* (_, signal) {
  const mode = new URLSearchParams(location.search).get('chat');
  await pause(1100, signal);
  if (mode === 'error' || mode === 'limit') {
    yield { type: 'error', code: mode === 'error' ? 'failed' : 'limit' };
    return;
  }
  yield { type: 'sources', sources: ['story', 'timeline'] };
  for (const word of rehearsal[lang].split(/(?<= )/)) {
    await pause(25 + Math.random() * 55, signal);
    yield { type: 'delta', text: word };
  }
  yield { type: 'done' };
};

const rehearsing = ['rehearse', 'error', 'limit'].includes(new URLSearchParams(location.search).get('chat') ?? '');
const ask: Ask = import.meta.env.DEV && rehearsing ? rehearse : live;

/* ---------------------------------------------------------------- the window */

const dialog = one('[data-chat]', HTMLDialogElement);
const windowBox = dialog ? one('[data-chat-window]', HTMLElement, dialog) : null;
const log = dialog ? one('[data-chat-log]', HTMLOListElement, dialog) : null;
const form = dialog ? one('[data-chat-form]', HTMLFormElement, dialog) : null;
const input = dialog ? one('[data-chat-input]', HTMLTextAreaElement, dialog) : null;
const send = dialog ? one('[data-chat-send]', HTMLButtonElement, dialog) : null;
const status = dialog ? one('[data-chat-status]', HTMLElement, dialog) : null;
const avatar = dialog ? one('[data-chat-face]', HTMLElement, dialog) : null;
const face = avatar ? avatar.querySelector('[data-face]') : null;
const note = dialog ? one('.note', HTMLElement, dialog) : null;
const links = dialog ? one('[data-chat-sources]', HTMLTemplateElement, dialog) : null;
const bot = one('[data-bot]', HTMLButtonElement);

if (dialog && windowBox && log && form && input && send && status && avatar && note && links && bot) {
  const botFace = bot.querySelector('[data-face]');
  const said = dialog.dataset;
  const slots = {
    hello: one('[data-chat-slot="hello"]', HTMLElement, dialog),
    bar: one('[data-chat-slot="bar"]', HTMLElement, dialog),
  };
  const history: Message[] = [];
  let phase: Phase = 'closed';
  let asking: AbortController | null = null;

  const css = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const empty = (): boolean => dialog.hasAttribute('data-empty');

  /** The face over its slot: the middle before the conversation, by the title once there is one */
  const placeFace = (): void => {
    const slot = empty() ? slots.hello : slots.bar;
    if (!slot) return;
    avatar.style.left = `${String(slot.offsetLeft)}px`;
    avatar.style.top = `${String(slot.offsetTop)}px`;
    avatar.style.width = `${String(slot.offsetWidth)}px`;
  };

  /** Moves things from where they were to where they are now on a spring (they're already there; this
   * only shows the way). Those that change size too, `growing`, grow or shrink on the way */
  const flip = (elements: readonly HTMLElement[], growing: readonly HTMLElement[], change: () => void): void => {
    const before = elements.map((element) => element.getBoundingClientRect());
    change();
    if (still) return;
    const { easing, duration } = spring(260, 26);
    elements.forEach((element, i) => {
      const was = before[i];
      if (!was) return;
      const now = element.getBoundingClientRect();
      if (now.width === 0 || now.height === 0) return;
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      const scale = growing.includes(element) ? was.width / now.width : 1;
      element.animate(
        [
          { transformOrigin: '0 0', transform: `translate(${String(dx)}px, ${String(dy)}px) scale(${String(scale)})` },
          { transformOrigin: '0 0', transform: 'none' },
        ],
        { duration, easing },
      );
    });
  };

  // The dot that stands in for the cursor (scripts/site.ts): open, the window is drawn over everything
  // else on the page, so the dot goes in with it
  const dot = (): HTMLElement | null => one('.cursor', HTMLElement);

  /** Where to grow from and go back into: the bot's head, or the middle of the corner it's in */
  const origin = (): DOMRect => botBox() ?? new DOMRect(innerWidth - 60, innerHeight - 60, 40, 40);

  /** The window, as a transform from where the bot is */
  const fromBot = (to: DOMRect): string => {
    const from = origin();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    return `translate(${String(dx)}px, ${String(dy)}px) scale(${String(from.width / to.width)}, ${String(from.height / to.height)})`;
  };

  const open = (): void => {
    if (phase !== 'closed') return;
    phase = 'opening';
    dialog.classList.remove('is-closing');
    dialog.showModal();
    const cursor = dot();
    if (cursor) dialog.append(cursor);
    placeFace();
    sleep(botFace);
    wake(face, 'greeting');
    bot.classList.add('is-away');
    const to = dialog.getBoundingClientRect();
    if (still) {
      phase = 'open';
      return;
    }
    // Out of the bot's head on a spring, past where it stops and back; round, in the head's colour, to
    // begin with, then the window
    const { easing, duration } = spring(180, 21);
    const round = `${String(to.width / 2)}px / ${String(to.height / 2)}px`;
    dialog.animate([{ transform: fromBot(to) }, { transform: 'none' }], { duration, easing });
    // The spring is quick to begin with: the head stays a head for the first of it, and is the window by
    // the time it's most of the way there
    dialog.animate(
      [
        { borderRadius: round, backgroundColor: css('--ink'), borderColor: 'transparent', boxShadow: 'none' },
        { borderRadius: '14px' },
      ],
      { duration: duration * 0.3, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' },
    );
    windowBox
      .animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: duration * 0.18, easing: 'ease-out', fill: 'backwards' })
      .finished.then(() => {
        if (phase === 'opening') phase = 'open';
      })
      .catch(() => undefined);
  };

  /** Everything as it was with the window shut */
  const shut = (): void => {
    for (const animation of dialog.getAnimations({ subtree: true })) animation.cancel();
    if (dialog.open) dialog.close();
    dialog.classList.remove('is-closing');
    const cursor = dot();
    if (cursor) document.body.append(cursor);
    sleep(face);
    bot.classList.remove('is-away');
    wake(botFace, null);
    phase = 'closed';
  };

  const close = (): void => {
    if (phase === 'closed' || phase === 'closing') return;
    phase = 'closing';
    dialog.classList.add('is-closing');
    if (still) {
      shut();
      return;
    }
    // Back into the bot's head, quicker and quicker, as macOS puts a window away, the head's colour
    // coming back as it gets there
    const to = dialog.getBoundingClientRect();
    const round = `${String(to.width / 2)}px / ${String(to.height / 2)}px`;
    windowBox.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-in', fill: 'forwards' });
    dialog
      .animate(
        [
          { transform: 'none', borderRadius: '14px', backgroundColor: css('--bg') },
          { borderRadius: round, backgroundColor: css('--bg'), offset: 0.35 },
          { transform: fromBot(to), borderRadius: round, backgroundColor: css('--ink'), borderColor: 'transparent', boxShadow: 'none' },
        ],
        { duration: 340, easing: 'cubic-bezier(0.55, 0, 0.8, 0.2)', fill: 'forwards' },
      )
      .finished.then(shut)
      .catch(() => undefined);
  };

  bot.addEventListener('click', open);
  one('[data-chat-close]', HTMLButtonElement, dialog)?.addEventListener('click', close);
  // Esc: put away, not just shut
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  // Shut some other way (a second Esc can't be stopped): everything as it was
  dialog.addEventListener('close', () => {
    if (phase !== 'closed') shut();
  });
  // A click on the dimmed page around it
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });
  addEventListener('resize', () => {
    if (dialog.open) placeFace();
  });

  /* -------------------------------------------------------------- the conversation */

  const stick = (): boolean => log.scrollHeight - log.scrollTop - log.clientHeight < 48;
  const down = (): void => {
    log.scrollTop = log.scrollHeight;
  };

  const message = (role: 'user' | 'bot', text: string): { item: HTMLLIElement; text: HTMLSpanElement } => {
    const item = document.createElement('li');
    item.className = `msg ${role}`;
    const who = document.createElement('span');
    who.className = 'sr-only';
    who.textContent = `${(role === 'user' ? said.you : said.assistant) ?? ''}: `;
    const body = document.createElement('span');
    body.className = 'text';
    body.textContent = text;
    item.append(who, body);
    const was = stick();
    log.append(item);
    if (was || role === 'user') down();
    return { item, text: body };
  };

  /** Under an answer, the parts of the page it came from */
  const cite = (item: HTMLElement, from: readonly Source[]): void => {
    const found = from.flatMap((source) => {
      const link = links.content.querySelector(`[data-source="${source}"]`);
      return link instanceof HTMLAnchorElement ? [link] : [];
    });
    if (found.length === 0) return;
    const line = document.createElement('p');
    line.className = 'sources';
    line.append(`${said.sources ?? ''}: `);
    found.forEach((link, i) => {
      if (i > 0) line.append(' · ');
      const copy = document.importNode(link, true);
      copy.addEventListener('click', close);
      line.append(copy);
    });
    item.append(line);
  };

  const busy = (on: boolean): void => {
    dialog.toggleAttribute('data-busy', on);
    send.setAttribute('aria-label', (on ? said.stop : said.send) ?? '');
    send.disabled = !on && input.value.trim() === '';
  };

  // As tall as what's written in it: one line (its own height in the stylesheet) until there's more
  const fit = (): void => {
    input.style.height = '';
    if (input.value.includes('\n') || input.scrollHeight > input.clientHeight + 2) {
      input.style.height = `${String(input.scrollHeight)}px`;
    }
  };

  const converse = async (question: string): Promise<void> => {
    if (empty()) {
      flip([avatar, form, note], [avatar], () => {
        dialog.removeAttribute('data-empty');
        placeFace();
      });
    }
    history.push({ role: 'user', content: question });
    message('user', question);
    const answer = message('bot', '');
    answer.item.classList.add('is-writing');
    setMood('thinking');
    busy(true);
    asking = new AbortController();
    let text = '';
    let from: readonly Source[] = [];
    let failed: ChatError | null = null;
    try {
      for await (const event of ask(history.slice(-limits.messages), asking.signal)) {
        switch (event.type) {
          case 'delta': {
            if (text === '') setMood('answering');
            const was = stick();
            text += event.text;
            answer.text.textContent = text;
            if (was) down();
            break;
          }
          case 'sources':
            from = event.sources;
            break;
          case 'done':
            break;
          case 'error':
            failed = event.code;
            break;
        }
      }
    } catch (error) {
      // Stopped: what's there stays. Anything else went wrong
      if (!(error instanceof DOMException && error.name === 'AbortError')) failed = 'failed';
    }
    answer.item.classList.remove('is-writing');
    if (failed !== null && text === '') {
      answer.item.classList.add('error');
      answer.text.textContent = (failed === 'limit' ? said.limit : said.error) ?? '';
      setMood('error');
    } else {
      if (text !== '') history.push({ role: 'assistant', content: text });
      cite(answer.item, from);
      setMood('idle');
    }
    status.textContent = answer.text.textContent;
    asking = null;
    busy(false);
    if (stick()) down();
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (asking) {
      asking.abort();
      return;
    }
    const question = input.value.trim().slice(0, limits.question);
    if (question === '') return;
    input.value = '';
    fit();
    void converse(question);
  });
  input.addEventListener('input', () => {
    fit();
    if (!asking) send.disabled = input.value.trim() === '';
  });
  // Enter sends; Shift+Enter is a new line
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
}
