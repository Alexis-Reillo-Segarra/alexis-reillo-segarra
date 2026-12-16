/*
 * The bot's clips, rendered from its Blender scene (assets/bot/bot.blend). Written by scripts/bot.ts: run
 * `npm run bot` again rather than edit this.
 */
import hello from '../assets/bot/hello.mp4';
import greeting from '../assets/bot/greeting.mp4';
import idle from '../assets/bot/idle.mp4';
import hoverIn from '../assets/bot/hover-in.mp4';
import hover from '../assets/bot/hover.mp4';
import hoverOut from '../assets/bot/hover-out.mp4';
import thinkIn from '../assets/bot/think-in.mp4';
import thinking from '../assets/bot/thinking.mp4';
import answerIn from '../assets/bot/answer-in.mp4';
import answering from '../assets/bot/answering.mp4';
import answerOut from '../assets/bot/answer-out.mp4';
import error from '../assets/bot/error.mp4';
import still from '../assets/bot/rest.png';
import sheet from '../assets/bot/look.webp';

/** Where a clip starts or ends: at rest, pleased (hover), thinking, reading; or out of sight */
export type Pose = 'none' | 'rest' | 'hover' | 'think' | 'read';

export interface Clip {
  readonly url: string;
  /** How long it lasts, in s */
  readonly seconds: number;
  /** Over and over, or once */
  readonly loop: boolean;
  readonly from: Pose;
  readonly to: Pose;
  /** When it's at the pose it starts on, in s: another clip can cut in then and no one sees it */
  readonly calm: readonly (readonly [number, number])[];
}

export const clips = {
  'hello': {
    url: hello,
    seconds: 2.858,
    loop: false,
    from: 'none',
    to: 'rest',
    calm: [],
  },
  'greeting': {
    url: greeting,
    seconds: 1.258,
    loop: false,
    from: 'rest',
    to: 'rest',
    calm: [[0.958, 1.25]],
  },
  'idle': {
    url: idle,
    seconds: 12,
    loop: true,
    from: 'rest',
    to: 'rest',
    calm: [[0, 0.9], [2.275, 3.2], [6.567, 6.9], [7.025, 7.067], [7.192, 7.242], [7.358, 8], [9.125, 9.4], [11.475, 11.992]],
  },
  'hover-in': {
    url: hoverIn,
    seconds: 0.325,
    loop: false,
    from: 'rest',
    to: 'hover',
    calm: [],
  },
  'hover': {
    url: hover,
    seconds: 3,
    loop: true,
    from: 'hover',
    to: 'hover',
    calm: [[0, 0.675], [2.425, 2.992]],
  },
  'hover-out': {
    url: hoverOut,
    seconds: 0.308,
    loop: false,
    from: 'hover',
    to: 'rest',
    calm: [],
  },
  'think-in': {
    url: thinkIn,
    seconds: 0.458,
    loop: false,
    from: 'rest',
    to: 'think',
    calm: [[0, 0.042]],
  },
  'thinking': {
    url: thinking,
    seconds: 3,
    loop: true,
    from: 'think',
    to: 'think',
    calm: [[0, 0.267], [2.683, 2.992]],
  },
  'answer-in': {
    url: answerIn,
    seconds: 0.408,
    loop: false,
    from: 'think',
    to: 'read',
    calm: [],
  },
  'answering': {
    url: answering,
    seconds: 3.2,
    loop: true,
    from: 'read',
    to: 'read',
    calm: [[0, 0.2]],
  },
  'answer-out': {
    url: answerOut,
    seconds: 0.558,
    loop: false,
    from: 'read',
    to: 'rest',
    calm: [],
  },
  'error': {
    url: error,
    seconds: 1.108,
    loop: false,
    from: 'rest',
    to: 'rest',
    calm: [[0.867, 1.1]],
  },
} as const satisfies Record<string, Clip>;

export type ClipName = keyof typeof clips;

/** Where a clip's video goes, in heads, for the head in it to sit in a box the head's size: how much
 * bigger than the box it is, and how far left and up of the box's corner it starts */
export const frame = { scale: 1.6, left: -0.3, top: -0.42 } as const;

/** The bot at rest, a picture: before its clips play, or instead of them */
export const rest = still;

/** A frame for each way it can look, laid out in one picture, row by row from looking up to looking down,
 * each from left to right; each frame is the head with this much room round it (in heads, a side). Where
 * it looks reaches this far to a side and up or down (in the head's units: it's 100 across) */
export const look = {
  sheet,
  cols: 21,
  rows: 15,
  reach: { x: 22, y: 14 },
  margin: 0.06,
} as const;
