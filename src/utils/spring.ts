/*
 * A spring's motion as an easing the browser can play (CSS linear()), for the chat's window as it grows out
 * of the bot and goes back into it, the way macOS opens an app from the Dock.
 */

export interface Spring {
  /** linear(…): the spring's way from 0 to 1, sampled */
  readonly easing: string;
  /** How long it takes to settle, in ms */
  readonly duration: number;
}

/**
 * A spring pulled from 0 to 1: the stiffer it is the faster it goes, and the less damped the further past 1
 * it swings before it settles. Damping at 2√stiffness and over, it doesn't swing past at all.
 */
export const spring = (stiffness: number, damping: number): Spring => {
  // Worked out 600 times a second, kept 60 times a second
  const step = 1 / 600;
  const every = 10;
  const samples: number[] = [];
  let x = 0;
  let v = 0;
  // Until it's still, near enough, or 3 s
  for (let i = 0; i < 3 / step; i++) {
    if (i % every === 0) samples.push(x);
    v += ((1 - x) * stiffness - v * damping) * step;
    x += v * step;
    if (Math.abs(1 - x) < 0.0005 && Math.abs(v) < 0.005 && i * step > 0.05) break;
  }
  samples.push(1);
  return {
    easing: `linear(${samples.map((sample) => String(Math.round(sample * 10_000) / 10_000)).join(', ')})`,
    duration: Math.round((samples.length - 1) * every * step * 1000),
  };
};
