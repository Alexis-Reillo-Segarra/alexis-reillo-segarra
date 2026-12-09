/*
 * Your birthday, as the page opens on it (scripts/site.ts starts it as the age turns over, and loads this
 * only on the day): confetti bursts from the age and flutters down across the page, and balloons rise
 * from below and float off the top. Drawn on a canvas over everything that takes no clicks, and gone
 * once the last of it has left.
 */

interface Spot {
  readonly x: number;
  readonly y: number;
}

type Shape = 'strip' | 'square' | 'dot';

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  flip: number;
  sway: number;
  /** s from the start before it appears: the shower from the top comes in over a moment */
  readonly wait: number;
  readonly spin: number;
  readonly flipRate: number;
  readonly swayRate: number;
  readonly size: number;
  readonly shape: Shape;
  readonly color: string;
}

interface Balloon {
  y: number;
  readonly x: number;
  readonly wait: number;
  readonly speed: number;
  readonly drift: number;
  readonly driftRate: number;
  readonly phase: number;
  readonly radius: number;
  readonly color: string;
}

const TAU = Math.PI * 2;
const GRAVITY = 320; // px/s²
const DRAG = 1.7; // per s: a piece falls no faster than GRAVITY / DRAG, as confetti flutters
const BURST = 90; // pieces from the age
const SHOWER = 110; // from the top
const BALLOONS = 9;
const LONGEST = 10; // s: whatever's still there by then is cleared
const SHAPES = ['strip', 'strip', 'square', 'dot'] as const;

const random = (from: number, to: number): number => from + Math.random() * (to - from);
const pick = <T>(list: readonly [T, ...T[]]): T => list[Math.floor(Math.random() * list.length)] ?? list[0];

export function celebrate(from: Spot): void {
  const canvas = document.createElement('canvas');
  const drawing = canvas.getContext('2d');
  if (!drawing) return;
  const context = drawing;
  canvas.className = 'party';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);

  // In the page's own colours, and a few soft ones: the accent, the ink, amber, sky, lavender
  const style = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string): string => style.getPropertyValue(name).trim() || fallback;
  const accent = token('--accent', '#ff5b2e');
  const ink = token('--ink', '#edece8');
  const muted = token('--muted', '#85847f');
  const colors = [accent, ink, '#ffc857', '#7cc6fe', '#b8a1ff'] as const;

  let width = 0;
  let height = 0;
  const fit = (): void => {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  fit();
  window.addEventListener('resize', fit);

  const piece = (x: number, y: number, vx: number, vy: number, wait: number): Piece => ({
    x,
    y,
    vx,
    vy,
    wait,
    angle: random(0, TAU),
    flip: random(0, TAU),
    sway: random(0, TAU),
    spin: random(-8, 8),
    flipRate: random(6, 14),
    swayRate: random(2, 4),
    size: random(6, 11),
    shape: pick(SHAPES),
    color: pick(colors),
  });
  const pieces: Piece[] = [];
  // A burst up and out of the age, as from a popper
  for (let i = 0; i < BURST; i++) {
    const towards = random(-Math.PI * 0.95, -Math.PI * 0.05);
    const speed = random(500, 1100);
    pieces.push(piece(from.x, from.y, Math.cos(towards) * speed, Math.sin(towards) * speed, 0));
  }
  // And a shower from above the page, all the way across
  for (let i = 0; i < SHOWER; i++) pieces.push(piece(random(0, width), random(-120, -20), random(-40, 40), random(60, 160), random(0, 1.4)));

  // Spread across the bottom, each its own pace and sway
  const balloons: Balloon[] = Array.from({ length: BALLOONS }, (_, i) => ({
    x: width * ((i + 0.5) / BALLOONS) + random(-30, 30),
    y: height + random(40, 260),
    wait: random(0, 1.2),
    speed: random(150, 220),
    drift: random(10, 26),
    driftRate: random(0.9, 1.6),
    phase: random(0, TAU),
    radius: random(18, 26),
    color: pick(colors),
  }));

  // Pulled down, held back by the air, swaying, turning over as it falls
  const fall = (p: Piece, dt: number): void => {
    p.vy += GRAVITY * dt;
    const held = Math.exp(-DRAG * dt);
    p.vx *= held;
    p.vy *= held;
    p.sway += p.swayRate * dt;
    p.x += (p.vx + Math.sin(p.sway) * 40) * dt;
    p.y += p.vy * dt;
    p.angle += p.spin * dt;
    p.flip += p.flipRate * dt;
  };

  const drawPiece = (p: Piece): void => {
    context.save();
    context.translate(p.x, p.y);
    context.rotate(p.angle);
    context.scale(1, Math.cos(p.flip));
    context.fillStyle = p.color;
    switch (p.shape) {
      case 'strip':
        context.fillRect(-p.size / 2, -p.size / 5, p.size, p.size / 2.5);
        break;
      case 'square':
        context.fillRect(-p.size / 3, -p.size / 3, p.size / 1.5, p.size / 1.5);
        break;
      case 'dot':
        context.beginPath();
        context.arc(0, 0, p.size / 3.2, 0, TAU);
        context.fill();
        break;
    }
    context.restore();
  };

  // A balloon: rounder at the top than the bottom, its knot, a shine, and its string swaying under it
  const drawBalloon = (b: Balloon, t: number): void => {
    const sway = Math.sin(b.phase + t * b.driftRate);
    const across = b.radius;
    const down = b.radius * 1.2;
    context.save();
    context.translate(b.x + sway * b.drift, b.y);
    context.rotate(Math.cos(b.phase + t * b.driftRate) * 0.12);
    context.strokeStyle = muted;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(0, down + 5);
    context.bezierCurveTo(sway * 8, down + 30, -sway * 8, down + 55, sway * 4, down + 85);
    context.stroke();
    context.fillStyle = b.color;
    context.beginPath();
    context.moveTo(-4, down + 6);
    context.lineTo(4, down + 6);
    context.lineTo(0, down - 1);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(0, -down);
    context.bezierCurveTo(across * 1.15, -down, across * 1.1, down * 0.45, 0, down);
    context.bezierCurveTo(-across * 1.1, down * 0.45, -across * 1.15, -down, 0, -down);
    context.fill();
    context.fillStyle = 'rgb(255 255 255 / 0.3)';
    context.beginPath();
    context.ellipse(-across * 0.38, -down * 0.4, across * 0.2, down * 0.28, -0.5, 0, TAU);
    context.fill();
    context.restore();
  };

  const start = performance.now();
  let last = start;
  const frame = (now: number): void => {
    // A frame late (a tab in the background) moves things on no more than one at 20 a second would
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (now - start) / 1000;
    context.clearRect(0, 0, width, height);
    let left = 0;
    for (const p of pieces) {
      if (t < p.wait) {
        left++;
        continue;
      }
      if (p.y > height + 30) continue;
      fall(p, dt);
      drawPiece(p);
      left++;
    }
    for (const b of balloons) {
      if (t < b.wait) {
        left++;
        continue;
      }
      if (b.y < -b.radius * 3 - 100) continue;
      b.y -= b.speed * dt;
      drawBalloon(b, t);
      left++;
    }
    if (left > 0 && t < LONGEST) {
      requestAnimationFrame(frame);
      return;
    }
    window.removeEventListener('resize', fit);
    canvas.remove();
  };
  requestAnimationFrame(frame);
}
