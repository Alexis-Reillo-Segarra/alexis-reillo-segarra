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
import { setMood, sleep, wake } from './bot';
import type { Lang, Section } from '../i18n/ui';
import { limits, readEvent, type ChatEvent, type Message } from '../utils/chat';
import { spring } from '../utils/spring';

const one = <T extends HTMLElement>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector)!;

/** Where the window is: shut, growing out of the bot, open, or going back into it */
let phase: 'closed' | 'opening' | 'open' | 'closing' = 'closed';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lang = document.documentElement.lang as Lang;

/* ---------------------------------------------------------------- where the answers come from */

type Ask = (messages: Message[], signal: AbortSignal) => AsyncGenerator<ChatEvent>;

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
      yield readEvent(buffer.slice(0, end));
      buffer = buffer.slice(end + 2);
      end = buffer.indexOf('\n\n');
    }
  }
};

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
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
};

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
};

const rehearsing = ['rehearse', 'error', 'limit'].includes(new URLSearchParams(location.search).get('chat') ?? '');
const ask: Ask = import.meta.env.DEV && rehearsing ? rehearse : live;

/* ---------------------------------------------------------------- the window */

const dialog = one<HTMLDialogElement>('[data-chat]');
const windowBox = one('[data-chat-window]', dialog);
const log = one('[data-chat-log]', dialog);
const form = one<HTMLFormElement>('[data-chat-form]', dialog);
const input = one<HTMLTextAreaElement>('[data-chat-input]', dialog);
const send = one<HTMLButtonElement>('[data-chat-send]', dialog);
const status = one('[data-chat-status]', dialog);
const avatar = one('[data-chat-face]', dialog);
const face = one('[data-face]', avatar);
const note = one('.note', dialog);
const links = one<HTMLTemplateElement>('[data-chat-sources]', dialog);
const slots = { hello: one('[data-chat-slot="hello"]', dialog), bar: one('[data-chat-slot="bar"]', dialog) };
const bot = one('[data-bot]');
const botFace = one('[data-face]', bot);
/** What it says, in the page's language */
const said = dialog.dataset;

const history: Message[] = [];
let asking: AbortController | null = null;

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const empty = () => dialog.hasAttribute('data-empty');

/** The face over its slot: the middle before the conversation, by the title once there is one */
const placeFace = () => {
  const slot = empty() ? slots.hello : slots.bar;
  avatar.style.left = `${slot.offsetLeft}px`;
  avatar.style.top = `${slot.offsetTop}px`;
  avatar.style.width = `${slot.offsetWidth}px`;
};

/** Moves things from where they were to where they are now on a spring (they're already there; this
 * only shows the way). Those that change size too, `growing`, grow or shrink on the way */
const flip = (elements: HTMLElement[], growing: HTMLElement[], change: () => void) => {
  const before = elements.map((element) => element.getBoundingClientRect());
  change();
  if (still) return;
  const { easing, duration } = spring(260, 26);
  elements.forEach((element, i) => {
    const was = before[i];
    const now = element.getBoundingClientRect();
    if (now.width === 0 || now.height === 0) return;
    const dx = was.left - now.left;
    const dy = was.top - now.top;
    const scale = growing.includes(element) ? was.width / now.width : 1;
    element.animate(
      [
        { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
        { transformOrigin: '0 0', transform: 'none' },
      ],
      { duration, easing },
    );
  });
};

// The dot that stands in for the cursor (scripts/site.ts): open, the window is drawn over everything
// else on the page, so the dot goes in with it
const dot = () => document.querySelector('.cursor');

/** The window, as a transform from where the bot is */
const fromBot = (to: DOMRect) => {
  const from = botFace.getBoundingClientRect();
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  return `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})`;
};

const open = () => {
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
  const round = `${to.width / 2}px / ${to.height / 2}px`;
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
const shut = () => {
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

const close = () => {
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
  const round = `${to.width / 2}px / ${to.height / 2}px`;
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
one('[data-chat-close]', dialog).addEventListener('click', close);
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

const stick = () => log.scrollHeight - log.scrollTop - log.clientHeight < 48;
const down = () => {
  log.scrollTop = log.scrollHeight;
};

const message = (role: 'user' | 'bot', text: string) => {
  const item = document.createElement('li');
  item.className = `msg ${role}`;
  const who = document.createElement('span');
  who.className = 'sr-only';
  who.textContent = `${role === 'user' ? said.you : said.assistant}: `;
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
const cite = (item: HTMLElement, from: Section[]) => {
  if (from.length === 0) return;
  const line = document.createElement('p');
  line.className = 'sources';
  line.append(`${said.sources}: `);
  from.forEach((section, i) => {
    if (i > 0) line.append(' · ');
    const copy = document.importNode(one(`[data-source="${section}"]`, links.content), true);
    copy.addEventListener('click', close);
    line.append(copy);
  });
  item.append(line);
};

const busy = (on: boolean) => {
  dialog.toggleAttribute('data-busy', on);
  send.setAttribute('aria-label', on ? said.stop! : said.send!);
  send.disabled = !on && input.value.trim() === '';
};

// As tall as what's written in it: one line (its own height in the stylesheet) until there's more
const fit = () => {
  input.style.height = '';
  if (input.value.includes('\n') || input.scrollHeight > input.clientHeight + 2) {
    input.style.height = `${input.scrollHeight}px`;
  }
};

const converse = async (question: string) => {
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
  let from: Section[] = [];
  let failed: 'limit' | 'failed' | null = null;
  try {
    for await (const event of ask(history.slice(-limits.messages), asking.signal)) {
      if (event.type === 'delta') {
        if (text === '') setMood('answering');
        const was = stick();
        text += event.text;
        answer.text.textContent = text;
        if (was) down();
      } else if (event.type === 'sources') from = event.sources;
      else failed = event.code;
    }
  } catch (error) {
    // Stopped: what's there stays. Anything else went wrong
    if (!(error instanceof DOMException && error.name === 'AbortError')) failed = 'failed';
  }
  answer.item.classList.remove('is-writing');
  if (failed && text === '') {
    answer.item.classList.add('error');
    answer.text.textContent = failed === 'limit' ? said.limit! : said.error!;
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
