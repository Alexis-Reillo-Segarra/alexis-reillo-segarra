/*
 * The bot's clips, played (components/BotFace.astro, wherever a face shows). They were acted and rendered
 * in Blender (src/data/bot.ts); this only chooses which plays when, as a game does with its animations:
 *
 *   - each face settles in a loop: idle, pleased (hover), thinking, or reading out an answer;
 *   - to go from one to another it plays the clips in between, each starting on the pose the last ended
 *     on (idle → think-in → thinking → answer-in → answering → answer-out → idle), so nothing jumps;
 *   - a passing act (hello, a greeting, being lost) plays once and goes back to where it was going;
 *   - cutting in on a loop mid-way, it cuts where the loop is calm, at its first pose; if it isn't, the
 *     new clip fades in over it, quickly.
 *
 * Every clip is fetched once and kept, so a cut doesn't wait on the network. For anyone who asks for less
 * motion the face stays still, at rest.
 *
 * And it watches the pointer when it passes close by. A video can't, so its look sheet does it: a frame
 * rendered for each way it can turn its head, as a ball turns, the eyes going round it (src/data/bot.ts),
 * the one for where the pointer is shown over the clip, moving from one to the next on a spring. Its middle frame is the idle's first, so
 * going back to the clip is a cut no one sees.
 */
import { clips, look, rest, type ClipName, type Pose } from '../data/bot';

/** What the chat is doing, as the face shows it */
export type Mood = 'idle' | 'thinking' | 'answering' | 'error' | 'greeting';

/** The loops a face settles in */
type Steady = 'idle' | 'hover' | 'thinking' | 'answering';

const loops = { idle: 'idle', hover: 'hover', thinking: 'thinking', answering: 'answering' } as const satisfies Record<
  Steady,
  ClipName
>;

/** How long a clip fades in over another, cutting in where it isn't calm, in ms */
const FADE = 140;

/** Watching the pointer: from how near (in heads, from the head's middle) to how far, and how long the
 * pointer can stay still before it gets back to its clip (and its blinking) a while, in ms */
const WATCH = { near: 0.55, far: 3.2, still: 2500, rest: 1500 } as const;

/** What the bot does down in the corner, before anyone opens the chat */
const corner = ['hello', 'idle', 'hover-in', 'hover', 'hover-out'] as const satisfies readonly ClipName[];

interface Face {
  readonly root: HTMLElement;
  readonly videos: readonly [HTMLVideoElement, HTMLVideoElement];
  /** Which of the two shows */
  shown: 0 | 1;
  /** What's playing, if anything is yet */
  clip: ClipName | null;
  /** What plays after it, in order */
  queue: ClipName[];
  /** The loop it's on its way to */
  steady: Steady;
  /** Asleep (hidden away): nothing plays until it wakes */
  asleep: boolean;
  /** A cut in progress, which the next waits for */
  cutting: Promise<void>;
  /** Its look sheet, its four layers, and whether it shows */
  readonly look: HTMLElement | null;
  readonly layers: readonly HTMLElement[];
  showing: boolean;
  /** Watching the pointer: since when, where it's looking and where to, and not again until when */
  watching: boolean;
  since: number;
  gaze: { x: number; y: number; vx: number; vy: number };
  aim: { x: number; y: number };
  resting: number;
}

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const names = Object.keys(clips).filter((name): name is ClipName => Object.hasOwn(clips, name));

/* ---------------------------------------------------------------- the clips, fetched once */

const sources = new Map<ClipName, Promise<string>>();

const source = (name: ClipName): Promise<string> => {
  let found = sources.get(name);
  if (!found) {
    found = fetch(clips[name].url)
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(response.statusText))))
      .then((blob) => URL.createObjectURL(blob))
      // Fetched or not, the video can still go to the address itself
      .catch(() => clips[name].url);
    sources.set(name, found);
  }
  return found;
};

/** Once a frame of it is on the screen */
const painted = (video: HTMLVideoElement): Promise<void> =>
  new Promise((resolve) => {
    if ('requestVideoFrameCallback' in video) {
      video.requestVideoFrameCallback(() => {
        resolve();
      });
    } else {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    }
  });

/* ---------------------------------------------------------------- one face */

/** At rest, a picture: before anything plays, if nothing can, or for less motion */
const atRest = (face: Face): void => {
  const [first, second] = face.videos;
  first.poster = rest.src;
  first.classList.add('is-shown');
  second.classList.remove('is-shown');
};

/* ---------------------------------------------------------------- watching the pointer */

const clamp = (n: number, most: number): number => Math.min(most, Math.max(0, n));

/** Where a frame of the sheet is, as a background position */
const at = (col: number, row: number): string =>
  `${String((col / (look.cols - 1)) * 100)}% ${String((row / (look.rows - 1)) * 100)}%`;

/**
 * Shows a way of looking, in the head's units (x right, y up), between the sheet's frames: the four
 * nearest, one over another, each as opaque as its share of a bilinear mix. Laid one over another, the
 * second shows by how far across it is, the third and fourth so that each ends up with its share
 */
const draw = (face: Face, x: number, y: number): void => {
  const u = clamp(((x / look.reach.x + 1) / 2) * (look.cols - 1), look.cols - 1);
  const v = clamp(((1 - y / look.reach.y) / 2) * (look.rows - 1), look.rows - 1);
  const c0 = Math.floor(u);
  const r0 = Math.floor(v);
  const c1 = Math.min(c0 + 1, look.cols - 1);
  const r1 = Math.min(r0 + 1, look.rows - 1);
  const fx = u - c0;
  const fy = v - r0;
  const both = fx * fy;
  const shares = [1, fx, both < 1 ? ((1 - fx) * fy) / (1 - both) : 0, both];
  const frames = [at(c0, r0), at(c1, r0), at(c0, r1), at(c1, r1)];
  face.layers.forEach((layer, i) => {
    layer.style.backgroundPosition = frames[i] ?? frames[0] ?? '50% 50%';
    layer.style.opacity = String(shares[i] ?? 0);
  });
};

const hideLook = (face: Face): void => {
  if (!face.look || !face.showing) return;
  face.showing = false;
  face.watching = false;
  face.look.classList.remove('is-shown');
};

/** Its eyes after where the pointer is, a frame at a time, until they're back in the middle */
const follow = (face: Face): void => {
  let last = performance.now();
  const step = (now: number): void => {
    if (!face.showing || !face.look) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (face.watching && now - face.since > WATCH.still) {
      // The pointer still a while: back to its clip a while, to blink
      face.watching = false;
      face.resting = now + WATCH.rest;
    }
    const aim = face.watching ? face.aim : { x: 0, y: 0 };
    const { gaze } = face;
    // The head turning as a ball would: quick, with a little weight, settling without a wobble
    gaze.vx += ((aim.x - gaze.x) * 260 - gaze.vx * 30) * dt;
    gaze.vy += ((aim.y - gaze.y) * 260 - gaze.vy * 30) * dt;
    gaze.x += gaze.vx * dt;
    gaze.y += gaze.vy * dt;
    draw(face, gaze.x, gaze.y);
    if (!face.watching && Math.hypot(gaze.x / look.reach.x, gaze.y / look.reach.y) < 0.05 && Math.hypot(gaze.vx, gaze.vy) < 4) {
      // Back in the middle, the idle's first frame: the idle from there
      draw(face, 0, 0);
      void cut(face, 'idle', false);
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};

/** Whether the pointer is close enough to watch, and where it is to it */
const consider = (face: Face, x: number, y: number, now: number): void => {
  const box = face.root.getBoundingClientRect();
  if (box.width === 0 || !face.look) return;
  const dx = x - (box.left + box.width / 2);
  const dy = y - (box.top + box.height / 2);
  const far = Math.hypot(dx, dy) / box.width;
  const free = !face.asleep && face.steady === 'idle' && face.clip === 'idle' && now > face.resting;
  const close = far > WATCH.near && far < (face.watching ? WATCH.far * 1.15 : WATCH.far);
  if (free && close) {
    // Toward the pointer, all the way unless it's very near the middle
    const reach = Math.min(1, Math.max(0.55, far / 1.2));
    const length = Math.hypot(dx, dy);
    face.aim = { x: (dx / length) * look.reach.x * reach, y: (-dy / length) * look.reach.y * reach };
    // When the pointer last moved
    face.since = now;
    if (!face.watching) {
      face.watching = true;
      if (!face.showing) {
        face.showing = true;
        face.gaze = { x: 0, y: 0, vx: 0, vy: 0 };
        const image = `url("${face.look.dataset.sheet ?? ''}")`;
        for (const layer of face.layers) layer.style.backgroundImage = image;
        draw(face, 0, 0);
        face.look.classList.add('is-shown');
        face.look.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE, easing: 'ease-out' });
        follow(face);
      }
    }
  } else if (face.watching) face.watching = false;
};

/** Whether a loop is calm now: at its first pose, where another clip can start without a jump */
const calm = (face: Face): boolean => {
  if (face.clip === null) return true;
  const video = face.videos[face.shown];
  const t = video.currentTime % clips[face.clip].seconds;
  return clips[face.clip].calm.some(([start, end]) => t >= start && t <= end);
};

/** Shows a clip from its start, cutting straight to it, or fading it in over what was there */
const cut = (face: Face, name: ClipName, fade: boolean): Promise<void> => {
  face.cutting = face.cutting.then(async () => {
    const next = face.shown === 0 ? 1 : 0;
    const video = face.videos[next];
    const before = face.videos[face.shown];
    video.src = await source(name);
    video.loop = clips[name].loop;
    face.clip = name;
    try {
      await video.play();
    } catch {
      atRest(face);
      return;
    }
    await painted(video);
    video.classList.add('is-shown');
    face.shown = next;
    if (fade) await video.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE, easing: 'ease-out' }).finished;
    before.classList.remove('is-shown');
    before.pause();
    before.removeAttribute('src');
    hideLook(face);
  });
  return face.cutting;
};

/** The clips that take a pose to a loop: those in between, then the loop */
const way = (from: Pose, to: Steady): ClipName[] => {
  const goal = clips[loops[to]].from;
  // Breadth first, through the clips that go from one pose to another
  const seen = new Set<Pose>([from]);
  const paths: { pose: Pose; path: ClipName[] }[] = [{ pose: from, path: [] }];
  while (paths.length > 0) {
    const here = paths.shift();
    if (!here) break;
    if (here.pose === goal) return [...here.path, loops[to]];
    for (const name of names) {
      const clip = clips[name];
      if (clip.loop || clip.from !== here.pose || clip.to === clip.from || seen.has(clip.to)) continue;
      seen.add(clip.to);
      paths.push({ pose: clip.to, path: [...here.path, name] });
    }
  }
  // No way there: from rest, faded in
  return from === 'rest' ? [loops[to]] : way('rest', to);
};

/** Plays what's next in the queue, or works out the way to where it's going */
const onward = (face: Face, fade: boolean): void => {
  if (face.asleep) return;
  const pose = face.clip === null ? 'none' : clips[face.clip].to;
  const next = face.queue.shift() ?? way(pose, face.steady).at(0);
  if (next === undefined) return;
  if (face.queue.length === 0 && next !== loops[face.steady]) face.queue = way(clips[next].to, face.steady);
  void cut(face, next, fade || (face.clip !== null && clips[next].from !== clips[face.clip].to));
};

/** Where it should settle: from a loop it goes now, after anything that's playing once */
const settle = (face: Face, steady: Steady): void => {
  if (face.steady === steady) return;
  face.steady = steady;
  if (still || face.clip === null || !clips[face.clip].loop) {
    face.queue = [];
    return;
  }
  face.queue = way(clips[face.clip].from, steady);
  onward(face, !calm(face));
};

/** A passing act (a greeting, being lost), now, and then on to where it was going */
const act = (face: Face, name: ClipName): void => {
  if (still || face.asleep || face.clip === null) return;
  face.queue = [name];
  if (clips[face.clip].loop) onward(face, !calm(face) || clips[face.clip].from !== clips[name].from);
};

const faces: Face[] = Array.from(document.querySelectorAll('[data-face]')).flatMap((root) => {
  if (!(root instanceof HTMLElement)) return [];
  const [first, second] = Array.from(root.querySelectorAll('video'));
  if (!first || !second) return [];
  const sheet = root.querySelector('[data-look]');
  const face: Face = {
    root,
    videos: [first, second],
    shown: 0,
    clip: null,
    queue: [],
    steady: 'idle',
    asleep: false,
    cutting: Promise.resolve(),
    look: sheet instanceof HTMLElement ? sheet : null,
    layers: sheet ? Array.from(sheet.children).filter((layer) => layer instanceof HTMLElement) : [],
    showing: false,
    watching: false,
    since: 0,
    gaze: { x: 0, y: 0, vx: 0, vy: 0 },
    aim: { x: 0, y: 0 },
    resting: 0,
  };
  for (const video of face.videos) {
    // A clip played once, over: on to the next, from the pose it ended on
    video.addEventListener('ended', () => {
      if (video === face.videos[face.shown]) onward(face, false);
    });
  }
  return [face];
});

const faceIn = (element: Element | null): Face | undefined => faces.find((face) => face.root === element);

/* ---------------------------------------------------------------- what the page asks of them */

/** Starts a face: with its hello (the page's first sight of it), a greeting, or just as it was */
export const wake = (root: Element | null, first: 'hello' | 'greeting' | null): void => {
  const face = faceIn(root);
  if (!face) return;
  face.asleep = false;
  if (still) {
    atRest(face);
    return;
  }
  face.steady = 'idle';
  // What else it'll want, fetched while the first plays: down in the corner, only what it does there; the
  // chat's clips once the chat is opened (a clip not fetched yet is fetched when it's wanted, all the same)
  void source(first ?? 'idle').then(() => {
    for (const name of first === 'hello' ? corner : names) void source(name);
  });
  const was = face.clip;
  if (first === null && was === loops.idle) {
    // Idling when it was put away: it picks up where it was
    void face.videos[face.shown].play().catch(() => {
      atRest(face);
    });
    return;
  }
  // Anywhere else, on its way back to idle from there (faded, if it was put away in the middle of a clip)
  face.queue = first !== null ? [first] : was !== null && clips[was].loop ? way(clips[was].from, 'idle') : [];
  onward(face, first === null && was !== null && !clips[was].loop);
};

/** Stops a face, hidden away: it starts again with wake() */
export const sleep = (root: Element | null): void => {
  const face = faceIn(root);
  if (!face) return;
  face.asleep = true;
  face.queue = [];
  hideLook(face);
  for (const video of face.videos) video.pause();
};

/** Puts a mood on every face that's awake */
export const setMood = (mood: Mood): void => {
  for (const face of faces) {
    if (face.asleep) continue;
    if (mood === 'error' || mood === 'greeting') {
      face.steady = 'idle';
      act(face, mood);
    } else settle(face, mood);
  }
};

// The pointer, for every face to watch when it's close: only a mouse, and not for less motion
if (!still && matchMedia('(pointer: fine)').matches) {
  addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const now = performance.now();
    for (const face of faces) consider(face, event.clientX, event.clientY, now);
  });
  document.documentElement.addEventListener('pointerleave', () => {
    for (const face of faces) face.watching = false;
  });
}

/* ---------------------------------------------------------------- the bot down in the corner */

const found = document.querySelector('[data-bot]');
const bot = found instanceof HTMLButtonElement ? found : null;
const botFace = bot?.querySelector('[data-face]') ?? null;

/** Where the bot's head is on the page, for the chat to grow out of */
export const botBox = (): DOMRect | null => botFace?.getBoundingClientRect() ?? null;

if (bot) {
  bot.hidden = false;
  // It comes in once the page has (as the highlighter does)
  window.setTimeout(() => {
    wake(botFace, 'hello');
  }, 2300);
  // Pointed at, it's pleased
  bot.addEventListener('pointerenter', (event) => {
    const face = faceIn(botFace);
    if (face && event.pointerType === 'mouse' && face.steady === 'idle') settle(face, 'hover');
  });
  bot.addEventListener('pointerleave', () => {
    const face = faceIn(botFace);
    if (face?.steady === 'hover') settle(face, 'idle');
  });
}

/* ---------------------------------------------------------------- only in `npm run dev`: any mood */

// ?bot=thinking holds a mood, to see it; ?bot=cycle goes through them, a few seconds each
if (import.meta.env.DEV) {
  const asked = new URLSearchParams(location.search).get('bot') ?? '';
  const moods = ['thinking', 'answering', 'idle', 'error', 'greeting'] as const satisfies readonly Mood[];
  const mood = moods.find((one) => one === asked);
  if (mood) {
    window.setTimeout(() => {
      setMood(mood);
    }, 4600);
  } else if (asked === 'cycle') {
    let i = 0;
    window.setInterval(() => {
      setMood(moods[i % moods.length] ?? 'idle');
      i += 1;
    }, 3000);
  }
}
