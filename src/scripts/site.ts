/*
 * What every page does (layouts/Base.astro). Each part is optional: what a page lacks is skipped, and what
 * moves stays still for anyone who asks for less motion.
 */
import { facts } from '../data/content';
import { ageOn, dayIn, isBirthday, parseDay } from '../utils/age';

type Kind<T extends Element> = abstract new () => T;

const one = <T extends Element>(selector: string, kind: Kind<T>, root: ParentNode = document): T | null => {
  const found = root.querySelector(selector);
  return found instanceof kind ? found : null;
};

const all = <T extends Element>(selector: string, kind: Kind<T>, root: ParentNode = document): T[] =>
  Array.from(root.querySelectorAll(selector)).filter((found): found is T => found instanceof kind);

const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer: fine)').matches;
const sections = all('[data-section]', HTMLElement);

const go = (section: HTMLElement) => {
  section.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
};

/* ---------------------------------------------------------------- where you are */

const links = all('[data-nav] a', HTMLAnchorElement);
const here = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      for (const link of links) {
        if (link.hash === `#${entry.target.id}`) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      }
    }
  },
  { rootMargin: '-40% 0px -55% 0px' },
);
for (const section of sections) here.observe(section);
// Before any section reaches that band (the top of the page, on a short screen), it's the first one
links.at(0)?.setAttribute('aria-current', 'true');

/* ---------------------------------------------------------------- the time in Alicante */

const clock = one('[data-clock]', HTMLElement);
if (clock) {
  const locale = root.lang === 'en' ? 'en-US' : 'es-ES';
  const format = new Intl.DateTimeFormat(locale, { timeZone: facts.timeZone, hour: '2-digit', minute: '2-digit' });
  const tick = () => {
    clock.textContent = format.format(new Date());
  };
  tick();
  setInterval(tick, 15_000);
}

/* ---------------------------------------------------------------- your age, and your birthday */

// When the age turns over on the day, in ms from the page opening: once it has typed itself in. And how
// long after that the new figure lands, when the party starts
const TURN_AT = 1500;
const LANDS = 500;

// The age shown as it was the day before, each figure that changes on a reel with the new one above the
// old: the reel drops a figure, the new one pushing the old one out below (styles/global.css). Read out,
// it's the new age
const turnOver = (field: HTMLElement, from: number, to: number): HTMLElement => {
  const width = Math.max(String(from).length, String(to).length);
  const before = String(from).padStart(width);
  const after = String(to).padStart(width);
  const said = document.createElement('span');
  said.className = 'sr-only';
  said.textContent = after;
  const seen = document.createElement('span');
  seen.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < width; i++) {
    const was = before.charAt(i);
    const now = after.charAt(i);
    if (was === now) {
      seen.append(now);
      continue;
    }
    const reel = document.createElement('span');
    reel.className = 'turn-reel';
    const next = document.createElement('span');
    next.textContent = now;
    const last = document.createElement('span');
    last.textContent = was;
    reel.append(next, last);
    const figure = document.createElement('span');
    figure.className = 'turn';
    figure.append(reel);
    seen.append(figure);
  }
  field.replaceChildren(said, seen);
  setTimeout(
    () => {
      field.classList.add('is-turning');
    },
    Math.max(0, TURN_AT - performance.now()),
  );
  return seen;
};

const ageField = one('[data-age]', HTMLElement);
if (ageField) {
  let day = dayIn(facts.timeZone);
  // While `npm run dev` only: any day, to see how it looks (?fecha=2027-05-15)
  if (import.meta.env.DEV) day = parseDay(new URLSearchParams(location.search).get('fecha') ?? '') ?? day;
  const age = ageOn(facts.born, day);
  if (isBirthday(facts.born, day) && !still) {
    const figures = turnOver(ageField, age - 1, age);
    // Confetti and balloons as the new figure lands, out of the age itself (scripts/party.ts: asked for
    // now, so it's there by then, and only on the day)
    const party = import('./party');
    setTimeout(
      () => {
        const box = figures.getBoundingClientRect();
        void party.then(({ celebrate }) => {
          celebrate({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
        });
      },
      Math.max(0, TURN_AT + LANDS - performance.now()),
    );
  } else ageField.textContent = String(age);
}

/* ---------------------------------------------------------------- light and dark */

type Theme = 'light' | 'dark';

const WAVE = 1400; // ms the other theme takes to cross the page

const themeNow = (): Theme => {
  const { theme } = root.dataset;
  if (theme === 'light' || theme === 'dark') return theme;
  return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
};

// The other theme comes in as a wave from the button it was asked for with (from the middle of the
// screen if that's out of sight): the page as it's going to be, uncovered over the page as it was through
// a soft-edged circle that widens until it covers it all (styles/demo.css). At once where the browser
// can't, or less motion is asked for
const switchTheme = (from: Element | null) => {
  const next: Theme = themeNow() === 'light' ? 'dark' : 'light';
  const apply = () => {
    root.dataset.theme = next;
  };
  if (still || typeof document.startViewTransition !== 'function') {
    apply();
    return;
  }
  const box = from?.getBoundingClientRect();
  const seen = box !== undefined && box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
  const x = seen ? box.left + box.width / 2 : innerWidth / 2;
  const y = seen ? box.top + box.height / 2 : innerHeight / 2;
  // Wide enough that the solid middle of the circle (60% of it) reaches the furthest corner
  const size = (2 * Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) / 0.6;
  root.dataset.switching = '';
  const transition = document.startViewTransition(apply);
  const done = () => {
    delete root.dataset.switching;
  };
  transition.finished.then(done, done);
  transition.ready.then(
    () => {
      root.animate(
        {
          maskSize: ['0px 0px', `${String(size)}px ${String(size)}px`],
          maskPosition: [`${String(x)}px ${String(y)}px`, `${String(x - size / 2)}px ${String(y - size / 2)}px`],
        },
        { duration: WAVE, easing: 'cubic-bezier(0.4, 0, 0.25, 1)', fill: 'both', pseudoElement: '::view-transition-new(root)' },
      );
    },
    () => {
      // Skipped (another one started, or the page went away): the theme is switched all the same
    },
  );
};

const themeButton = one('[data-theme-toggle]', HTMLButtonElement);
themeButton?.addEventListener('click', () => {
  switchTheme(themeButton);
});

/* ---------------------------------------------------------------- copying the email */

const copy = (text: string, button?: HTMLElement) => {
  navigator.clipboard.writeText(text).then(
    () => {
      if (!button) return;
      button.dataset.copied = '';
      setTimeout(() => {
        delete button.dataset.copied;
      }, 1600);
    },
    () => {
      // Not allowed here: the address is still there to select
    },
  );
};
for (const button of all('[data-copy]', HTMLButtonElement)) {
  button.addEventListener('click', () => {
    copy(button.dataset.copy ?? '', button);
  });
}

/* ---------------------------------------------------------------- the cursor: a dot, and nothing else */

// Only where there's a mouse. It goes exactly where the pointer is, so a click lands where the dot shows;
// over something to press, it grows
let dot: HTMLElement | null = null;
if (fine) {
  const cursor = document.createElement('div');
  cursor.className = 'cursor';
  cursor.setAttribute('aria-hidden', 'true');
  document.body.append(cursor);
  root.classList.add('has-dot');
  dot = cursor;
  let x = -100;
  let y = -100;
  let frame = 0;
  const place = () => {
    frame = 0;
    cursor.style.transform = `translate3d(${String(x)}px, ${String(y)}px, 0)`;
  };
  // Out of sight until the pointer first moves, rather than in the corner
  place();
  addEventListener('pointermove', (event) => {
    x = event.clientX;
    y = event.clientY;
    const over = event.target instanceof Element && event.target.closest('a, button, input, [data-cursor]');
    cursor.classList.toggle('is-big', Boolean(over));
    frame ||= requestAnimationFrame(place);
  });
  document.addEventListener('pointerleave', () => {
    x = -100;
    y = -100;
    frame ||= requestAnimationFrame(place);
  });
}

/* ---------------------------------------------------------------- magnetic links */

if (fine && !still) {
  for (const link of all('[data-magnetic]', HTMLElement)) {
    link.addEventListener('pointermove', (event) => {
      const box = link.getBoundingClientRect();
      const dx = event.clientX - (box.left + box.width / 2);
      const dy = event.clientY - (box.top + box.height / 2);
      link.style.transform = `translate(${String(dx * 0.18)}px, ${String(dy * 0.3)}px)`;
    });
    link.addEventListener('pointerleave', () => {
      link.style.transform = '';
    });
  }
}

/* ---------------------------------------------------------------- a project's preview, by the cursor */

const preview = one('[data-preview]', HTMLElement);
const label = preview ? one('[data-preview-label]', HTMLElement, preview) : null;
if (preview && label && fine) {
  const at = { x: 0, y: 0 };
  const shown = { x: 0, y: 0 };
  let frame = 0;
  // The project's picture, if it has one; its name in the empty frame if not
  const pictures = all('[data-preview-image]', HTMLImageElement, preview);
  const picture = (name: string) => {
    let found = false;
    for (const image of pictures) {
      image.hidden = image.dataset.previewImage !== name;
      found ||= !image.hidden;
    }
    label.hidden = found;
    label.textContent = name;
  };
  const follow = () => {
    shown.x += (at.x - shown.x) * (still ? 1 : 0.18);
    shown.y += (at.y - shown.y) * (still ? 1 : 0.18);
    preview.style.transform = `translate3d(${String(shown.x + 24)}px, ${String(shown.y - 90)}px, 0)`;
    frame = requestAnimationFrame(follow);
  };
  for (const row of all('[data-project]', HTMLElement)) {
    row.addEventListener('pointerenter', (event) => {
      at.x = shown.x = event.clientX;
      at.y = shown.y = event.clientY;
      picture(row.dataset.project ?? '');
      preview.classList.add('is-shown');
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(follow);
    });
    row.addEventListener('pointermove', (event) => {
      at.x = event.clientX;
      at.y = event.clientY;
    });
    row.addEventListener('pointerleave', () => {
      preview.classList.remove('is-shown');
      cancelAnimationFrame(frame);
    });
  }
}

/* ---------------------------------------------------------------- Ctrl+K */

const palette = one('[data-palette]', HTMLDialogElement);
const search = palette ? one('input', HTMLInputElement, palette) : null;
if (palette && search) {
  const commands = all('[data-command]', HTMLButtonElement, palette);
  let active = 0;
  const visible = () => commands.filter((command) => !command.hidden);
  const mark = () => {
    visible().forEach((command, i) => command.classList.toggle('is-active', i === active));
  };
  const filter = () => {
    const query = search.value.trim().toLowerCase();
    for (const command of commands) command.hidden = !command.textContent.toLowerCase().includes(query);
    active = 0;
    mark();
  };
  const run = (command: HTMLButtonElement) => {
    const [kind = '', value = ''] = (command.dataset.command ?? '').split('|');
    palette.close();
    if (kind === 'go') {
      const section = sections.find((s) => s.id === value);
      if (section) go(section);
    } else if (kind === 'copy') copy(value);
    else if (kind === 'open') open(value, '_blank', 'noopener');
    else if (kind === 'link') location.assign(value);
    else if (kind === 'theme') switchTheme(themeButton);
  };
  const show = () => {
    search.value = '';
    filter();
    palette.showModal();
    // Open, it's drawn over everything else on the page: the dot goes in with it, so it still shows
    if (dot) palette.append(dot);
    search.focus();
  };
  palette.addEventListener('close', () => {
    if (dot) document.body.append(dot);
  });
  search.addEventListener('input', filter);
  search.addEventListener('keydown', (event) => {
    const list = visible();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active = (active + step + list.length) % Math.max(1, list.length);
      mark();
    } else if (event.key === 'Enter') {
      const chosen = list[active];
      if (chosen) run(chosen);
    }
  });
  for (const command of commands) {
    command.addEventListener('click', () => {
      run(command);
    });
  }
  // A click on the dimmed page around it closes it
  palette.addEventListener('click', (event) => {
    if (event.target === palette) palette.close();
  });
  for (const button of all('[data-palette-open]', HTMLButtonElement)) {
    button.addEventListener('click', show);
    // The keys as this keyboard has them, in what it shows and in what it's called (the name has to say
    // what's written on it, for anyone who works it by voice)
    const keys = navigator.userAgent.includes('Mac') ? '⌘K' : 'Ctrl K';
    button.textContent = keys;
    button.setAttribute('aria-label', `${button.dataset.label ?? ''} (${keys})`);
  }

  addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (palette.open) palette.close();
      else show();
      return;
    }
    // 1 to 4 jump to the sections, unless something is being typed
    if (palette.open || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const n = Number(event.key);
    const section = Number.isInteger(n) && n >= 1 ? sections[n - 1] : undefined;
    if (section) go(section);
  });
}
