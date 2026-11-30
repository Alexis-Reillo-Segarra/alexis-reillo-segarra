/*
 * The meadow's sound: birdsong on a loop for as long as the meadow shows. It swells in and dies away
 * rather than starting or stopping dead, and two players overlap at the loop's seam so it never gaps.
 *
 * Browsers only let sound start from something the visitor does, so it's readied on the first pull of
 * the cord (Rope.astro) and starts on the fifth; a page that opens on the meadow waits for the first
 * click or key. Muted, it stays muted for the visit, and it goes quiet while the tab is hidden.
 */
import src from '../assets/meadow.mp3?url';

const VOLUME = 0.14; // well in the background, under whatever else is going on
const SWELL = 4; // s to come in
const FADE = 1.5; // s to die away
const SEAM = 4; // s the two players overlap where the loop comes round

interface Player {
  audio: HTMLAudioElement;
  level: AudioParam; // its own volume, for the crossover at the seam
}

let context: AudioContext | null = null;
let master: GainNode | null = null;
let players: Player[] = [];
let current = 0;
let shown = false; // the meadow is showing
let muted = (() => {
  try {
    return sessionStorage.getItem('sound') === 'off';
  } catch {
    return false;
  }
})();
let stopping = 0;
let waiting = false;
const listeners = new Set<(muted: boolean) => void>();

const ramp = (param: AudioParam, to: number, seconds: number) => {
  const now = context!.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(to, now + seconds);
};

/** Readies the sound. Call it from inside a click or a key, the only time a browser allows it. */
export function prime() {
  if (context) return;
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return;
  context = new Context();
  master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  players = [1, 0].map((level) => {
    const audio = new Audio(src);
    audio.preload = 'auto';
    const gain = context!.createGain();
    gain.gain.value = level;
    context!.createMediaElementSource(audio).connect(gain).connect(master!);
    audio.addEventListener('timeupdate', () => seam(audio));
    // Started and stopped while the visitor's click still counts: Safari wants each player started so once.
    // Unless, by the time it starts, it's the one that should be playing
    audio.play().then(
      () => {
        if (!(shown && !muted && audio === players[current].audio)) audio.pause();
      },
      () => {},
    );
    return { audio, level: gain.gain };
  });
}

// Near the end of one player, the other starts from the top and they cross over
function seam(audio: HTMLAudioElement) {
  if (!context || !shown || audio !== players[current].audio) return;
  if (!audio.duration || audio.duration - audio.currentTime > SEAM) return;
  const from = players[current];
  current = 1 - current;
  const to = players[current];
  to.audio.currentTime = 0;
  to.audio.play().catch(() => {});
  ramp(to.level, 1, SEAM);
  ramp(from.level, 0, SEAM);
  setTimeout(() => from.audio.pause(), SEAM * 1000 + 250);
}

function play() {
  if (!shown || muted || document.hidden) return;
  if (!context) return wait();
  clearTimeout(stopping);
  context.resume().then(() => {
    players[current].audio.play().catch(() => {});
    ramp(master!.gain, VOLUME, SWELL);
  }, wait);
}

function hush(seconds: number) {
  if (!context || !master) return;
  ramp(master.gain, 0, seconds);
  clearTimeout(stopping);
  stopping = window.setTimeout(() => {
    for (const { audio } of players) audio.pause();
    context!.suspend();
  }, seconds * 1000 + 100);
}

// Until the visitor does something, a browser won't start any sound: start it the moment they do
function wait() {
  if (waiting) return;
  waiting = true;
  const go = () => {
    waiting = false;
    removeEventListener('pointerdown', go, true);
    removeEventListener('keydown', go, true);
    prime();
    play();
  };
  addEventListener('pointerdown', go, true);
  addEventListener('keydown', go, true);
}

/** The meadow shows: the sound swells in. */
export function enter() {
  shown = true;
  play();
}

/** The meadow is gone: the sound dies away, then stops. */
export function leave() {
  shown = false;
  hush(FADE);
}

export function isMuted() {
  return muted;
}

/** Mutes the sound, or brings it back. Also a click, so the sound may start from it. */
export function toggle() {
  muted = !muted;
  try {
    if (muted) sessionStorage.setItem('sound', 'off');
    else sessionStorage.removeItem('sound');
  } catch {}
  if (muted) hush(0.6);
  else {
    prime();
    play();
  }
  for (const listener of listeners) listener(muted);
}

export function onToggle(listener: (muted: boolean) => void) {
  listeners.add(listener);
}

addEventListener('visibilitychange', () => {
  if (document.hidden) hush(0.4);
  else play();
});
