/*
 * The name, written as a pen writes it, for the page's handwriting (src/data/signature.ts):
 *
 * - the letters' outlines in Pinyon Script, read from the font (opentype.js);
 * - the way a pen goes through them: the letters filled in at a fine resolution and thinned down to the
 *   lines through their middles (Zhang–Suen), those lines followed as a hand would, from the left, on
 *   through each join the way it was going, lifted only where a line ends; each stretch of it as wide as
 *   the letter is there;
 * - a pen's pace along it: slower round tight bends and quicker down straight lines (its speed goes as
 *   the cube root of the bend's radius, the two-thirds power law of handwriting), getting going at the
 *   start of each line and easing off at its end, off the page a moment between lines.
 *
 * The page uncovers the letters along that way at that pace. Nothing of the font reaches the browser.
 * Run it again whenever the name changes (src/data/content.ts); until then, the build stops:
 *
 *   npm run signature
 */
import { readFileSync, writeFileSync } from 'node:fs';
import opentype from 'opentype.js';
import { profile } from '../src/data/content.ts';

const TEXT = profile.name;
const FONT = 'pinyon-script';
const OUT = 'src/data/signature.ts';
const SIZE = 100; // units the letters are drawn at
const SCALE = 8; // pixels per unit, to thin the letters at
const PAD = 4; // units of room round the letters
const START = 0.15; // s after the page opens that the pen starts
const WRITING = 2.3; // s it takes, lifts and all
const LIFT = [0.03, 0.0005, 0.09] as const; // s the pen is off the page between lines: at least, per unit it moves, at most
const BACK = 1.6; // times as fast as it went up, the pen coming back down the upstroke of an i or an l
const BENDS = [0.8, 40] as const; // units: no bend is taken slower than this tight, nor faster than this wide
const REACH = 6; // points either side to judge a bend by, and to even the pace over
const EASE = 3; // units the pen takes to get going at a line's start, and to stop at its end
const RUN = 3; // units: no stretch of the pen's way shorter, however its width changes

type Point = readonly [number, number];

// What has to be there: by how the script works it always is, and if it isn't, the script is wrong and
// stops, saying what it was looking for
function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`No ${what} where there has to be one`);
  return value;
}

// A pixel of a grid; past its edge, paper
const cell = (grid: Uint8Array | Uint16Array, i: number): number => grid[i] ?? 0;

/* ---------------------------------------------------------------- the letters */

const bytes = readFileSync(`node_modules/@fontsource/${FONT}/files/${FONT}-latin-400-normal.woff`);
const font = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
const glyphs = font.getPaths(TEXT, 0, SIZE, SIZE).filter((path) => path.commands.length > 0);

let left = Infinity;
let top = Infinity;
let right = -Infinity;
let bottom = -Infinity;
for (const glyph of glyphs) {
  const box = glyph.getBoundingBox();
  left = Math.min(left, box.x1);
  top = Math.min(top, box.y1);
  right = Math.max(right, box.x2);
  bottom = Math.max(bottom, box.y2);
}
// Where the words part, half way across the space between them
const starts: number[] = [];
const spaces: number[] = [];
font.forEachGlyph(TEXT, 0, SIZE, SIZE, undefined, (glyph, x) => {
  starts.push(x);
  if (glyph.unicode === 32) spaces.push(starts.length - 1);
});
const gaps = spaces.map((k) => ((starts[k] ?? 0) + (starts[k + 1] ?? starts[k] ?? 0)) / 2);

const ox = left - PAD;
const oy = top - PAD;
const W = Math.ceil((right - left + PAD * 2) * SCALE);
const H = Math.ceil((bottom - top + PAD * 2) * SCALE);

// A glyph's outlines as closed rings of points, its curves cut into short straight pieces
function rings(path: opentype.Path): Point[][] {
  const all: Point[][] = [];
  let ring: Point[] = [];
  let x = 0;
  let y = 0;
  const pieces = (length: number) => Math.max(4, Math.ceil((length * SCALE) / 2));
  for (const c of path.commands) {
    if (c.type === 'M') {
      if (ring.length) all.push(ring);
      ring = [[c.x, c.y]];
    } else if (c.type === 'L') {
      ring.push([c.x, c.y]);
    } else if (c.type === 'Q') {
      const n = pieces(Math.hypot(c.x1 - x, c.y1 - y) + Math.hypot(c.x - c.x1, c.y - c.y1));
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const u = 1 - t;
        ring.push([u * u * x + 2 * u * t * c.x1 + t * t * c.x, u * u * y + 2 * u * t * c.y1 + t * t * c.y]);
      }
    } else if (c.type === 'C') {
      const n = pieces(Math.hypot(c.x1 - x, c.y1 - y) + Math.hypot(c.x2 - c.x1, c.y2 - c.y1) + Math.hypot(c.x - c.x2, c.y - c.y2));
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const u = 1 - t;
        ring.push([
          u * u * u * x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x,
          u * u * u * y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y,
        ]);
      }
    } else {
      if (ring.length) all.push(ring);
      ring = [];
      continue;
    }
    x = c.x;
    y = c.y;
  }
  if (ring.length) all.push(ring);
  return all;
}

// Filled in, row by row, where the outlines wind round (as fonts are filled: overlapping strokes stay ink)
const ink = new Uint8Array(W * H);
for (const glyph of glyphs) {
  const edges: [number, number, number, number][] = [];
  for (const ring of rings(glyph)) {
    for (const [i, a] of ring.entries()) {
      const b = must(ring[(i + 1) % ring.length], 'next point on the outline');
      edges.push([(a[0] - ox) * SCALE, (a[1] - oy) * SCALE, (b[0] - ox) * SCALE, (b[1] - oy) * SCALE]);
    }
  }
  const box = glyph.getBoundingBox();
  const from = Math.max(0, Math.floor((box.y1 - oy) * SCALE));
  const to = Math.min(H, Math.ceil((box.y2 - oy) * SCALE) + 1);
  for (let r = from; r < to; r++) {
    const y = r + 0.5;
    const hits: { x: number; turn: number }[] = [];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) hits.push({ x: ax + ((y - ay) / (by - ay)) * (bx - ax), turn: by > ay ? 1 : -1 });
    }
    hits.sort((p, q) => p.x - q.x);
    let winding = 0;
    for (const [i, hit] of hits.entries()) {
      const next = hits[i + 1];
      if (!next) break;
      winding += hit.turn;
      if (winding === 0) continue;
      const a = Math.max(0, Math.ceil(hit.x - 0.5));
      const b = Math.min(W - 1, Math.floor(next.x - 0.5));
      for (let c = a; c <= b; c++) ink[r * W + c] = 1;
    }
  }
}

/* ---------------------------------------------------------------- how wide each part is */

// Distance to the paper, in thirds of a pixel (a 3-4 chamfer): half the stroke's width where it's widest
const far = new Uint16Array(W * H);
for (let i = 0; i < W * H; i++) far[i] = ink[i] ? 60000 : 0;
for (let y = 1; y < H - 1; y++) {
  for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    const here = cell(far, i);
    if (!here) continue;
    far[i] = Math.min(here, cell(far, i - 1) + 3, cell(far, i - W) + 3, cell(far, i - W - 1) + 4, cell(far, i - W + 1) + 4);
  }
}
for (let y = H - 2; y > 0; y--) {
  for (let x = W - 2; x > 0; x--) {
    const i = y * W + x;
    const here = cell(far, i);
    if (!here) continue;
    far[i] = Math.min(here, cell(far, i + 1) + 3, cell(far, i + W) + 3, cell(far, i + W + 1) + 4, cell(far, i + W - 1) + 4);
  }
}
const halfWidth = (i: number): number => cell(far, i) / 3; // px

/* ---------------------------------------------------------------- down to the middle lines */

const line = ink.slice();
// The eight pixels round one, clockwise from the one above
type Ring = readonly [number, number, number, number, number, number, number, number];
const around = (i: number): Ring => [
  cell(line, i - W),
  cell(line, i - W + 1),
  cell(line, i + 1),
  cell(line, i + W + 1),
  cell(line, i + W),
  cell(line, i + W - 1),
  cell(line, i - 1),
  cell(line, i - W - 1),
];
let lit: number[] = [];
for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (line[y * W + x]) lit.push(y * W + x);

// Zhang–Suen: peeled from the outside in, a layer at a time, until only the middle is left
for (let changed = true; changed; ) {
  changed = false;
  for (const pass of [0, 1]) {
    const peel: number[] = [];
    for (const i of lit) {
      if (!line[i]) continue;
      const [n, ne, e, se, s, sw, w, nw] = around(i);
      const count = n + ne + e + se + s + sw + w + nw;
      if (count < 2 || count > 6) continue;
      const ring = [n, ne, e, se, s, sw, w, nw, n];
      let steps = 0;
      for (let k = 0; k < 8; k++) if (ring[k] === 0 && ring[k + 1] === 1) steps++;
      if (steps !== 1) continue;
      if (pass === 0 ? n * e * s === 0 && e * s * w === 0 : n * e * w === 0 && n * s * w === 0) peel.push(i);
    }
    for (const i of peel) line[i] = 0;
    if (peel.length) changed = true;
  }
  lit = lit.filter((i) => line[i]);
}

// The inner corner of each two-pixel step, so the lines are one pixel wide everywhere
for (const i of lit) {
  const [n, ne, e, se, s, sw, w, nw] = around(i);
  if ((n && e && !s && !w && !se && !sw && !nw) || (e && s && !n && !w && !ne && !sw && !nw) || (s && w && !n && !e && !ne && !se && !nw) || (w && n && !e && !s && !ne && !se && !sw)) line[i] = 0;
}
lit = lit.filter((i) => line[i]);

/* ---------------------------------------------------------------- the lines as a network */

const NEXT = [-W, -W + 1, 1, W + 1, W, W - 1, -1, -W - 1];
const neighbours = (i: number) => NEXT.map((d) => i + d).filter((j) => line[j]);

// Where lines end or meet: each run of such pixels one meeting point
interface Node {
  readonly pixels: number[];
  x: number;
  y: number;
}
const nodes: Node[] = [];
const nodeOf = new Int32Array(W * H).fill(-1);
const nodeAt = (i: number): number => nodeOf[i] ?? -1;
const nodeNumbered = (id: number): Node => must(nodes[id], `meeting point ${String(id)}`);
for (const i of lit) {
  if (nodeAt(i) >= 0 || neighbours(i).length === 2) continue;
  const node: Node = { pixels: [], x: 0, y: 0 };
  const id = nodes.push(node) - 1;
  const queue = [i];
  nodeOf[i] = id;
  while (queue.length) {
    const p = queue.pop() ?? 0;
    node.pixels.push(p);
    for (const q of neighbours(p)) {
      if (nodeAt(q) < 0 && neighbours(q).length !== 2) {
        nodeOf[q] = id;
        queue.push(q);
      }
    }
  }
  node.x = node.pixels.reduce((sum, p) => sum + (p % W), 0) / node.pixels.length;
  node.y = node.pixels.reduce((sum, p) => sum + Math.floor(p / W), 0) / node.pixels.length;
}

// The lines between them, pixel by pixel
interface Edge {
  a: number;
  b: number;
  pixels: number[];
}
let edges: Edge[] = [];
const walked = new Uint8Array(W * H);
const walk = (from: number, first: number): Edge | null => {
  const pixels = [from, first];
  walked[first] = 1;
  let previous = from;
  let current = first;
  for (;;) {
    const ahead = neighbours(current).filter((q) => q !== previous && !pixels.includes(q));
    const into = ahead.find((q) => nodeAt(q) >= 0 && q !== from) ?? ahead.find((q) => nodeAt(q) >= 0);
    if (into !== undefined && (nodeAt(current) < 0 || current === first)) {
      pixels.push(into);
      return { a: nodeAt(from), b: nodeAt(into), pixels };
    }
    const on = ahead.find((q) => !walked[q] && nodeAt(q) < 0);
    if (on === undefined) return null;
    walked[on] = 1;
    pixels.push(on);
    previous = current;
    current = on;
  }
};
for (const [id, node] of nodes.entries()) {
  for (const p of node.pixels) {
    for (const q of neighbours(p)) {
      if (nodeAt(q) >= 0 || walked[q]) continue;
      const edge = walk(p, q);
      if (edge && !(edge.a === id && edge.b === id && edge.pixels.length < 6)) edges.push(edge);
    }
  }
}
// Loops with no end and no meeting, an o on its own: a point on each to start from
for (const i of lit) {
  if (walked[i] || nodeAt(i) >= 0) continue;
  const id = nodes.push({ pixels: [i], x: i % W, y: Math.floor(i / W) }) - 1;
  nodeOf[i] = id;
  const next = neighbours(i)[0];
  if (next === undefined) continue;
  const edge = walk(i, next);
  if (edge) edges.push({ ...edge, b: id });
}

/* ---------------------------------------------------------------- trimmed of what thinning leaves behind */

// Where two strokes cross, thinning leaves two meeting points a hair apart, joined by a sliver: one
// crossing again, so a pen can pass straight through it, twice
const meetings = () => {
  const count = new Array<number>(nodes.length).fill(0);
  for (const e of edges) {
    count[e.a] = (count[e.a] ?? 0) + 1;
    count[e.b] = (count[e.b] ?? 0) + 1;
  }
  return count;
};
for (let changed = true; changed; ) {
  changed = false;
  const count = meetings();
  for (const [k, e] of edges.entries()) {
    if (e.a === e.b || (count[e.a] ?? 0) < 3 || (count[e.b] ?? 0) < 3) continue;
    const keep = nodeNumbered(e.a);
    const gone = nodeNumbered(e.b);
    if (e.pixels.length >= Math.max(10, 2.4 * halfWidth(keep.pixels[0] ?? 0))) continue;
    keep.pixels.push(...gone.pixels, ...e.pixels);
    keep.x = keep.pixels.reduce((sum, q) => sum + (q % W), 0) / keep.pixels.length;
    keep.y = keep.pixels.reduce((sum, q) => sum + Math.floor(q / W), 0) / keep.pixels.length;
    const from = e.b;
    edges.splice(k, 1);
    for (const f of edges) {
      if (f.a === from) f.a = e.a;
      if (f.b === from) f.b = e.a;
    }
    edges = edges.filter((f) => f.a !== f.b || f.pixels.length >= 6);
    changed = true;
    break;
  }
}

// A short spur off a meeting point, where a wide stroke ends, isn't a line a pen drew: gone, and two lines
// that then meet alone joined into one
const degree = () => {
  const count = new Array<number>(nodes.length).fill(0);
  for (const e of edges) {
    count[e.a] = (count[e.a] ?? 0) + 1;
    count[e.b] = (count[e.b] ?? 0) + 1;
  }
  return count;
};
for (let changed = true; changed; ) {
  changed = false;
  const count = degree();
  for (const [k, e] of edges.entries()) {
    const loose = count[e.a] === 1 ? e.a : count[e.b] === 1 ? e.b : -1;
    const fixed = loose === e.a ? e.b : e.a;
    if (loose < 0 || (count[fixed] ?? 0) < 3) continue;
    const meeting = nodeNumbered(fixed).pixels[0] ?? 0;
    if (e.pixels.length < Math.max(6, halfWidth(meeting) * 1.5)) {
      edges.splice(k, 1);
      changed = true;
      break;
    }
  }
  if (changed) continue;
  for (const [id, n] of degree().entries()) {
    if (n !== 2) continue;
    const pair = edges.filter((e) => e.a === id || e.b === id);
    const [first, second] = pair;
    if (pair.length !== 2 || !first || !second || first === second) continue;
    const into = first.b === id ? first.pixels : [...first.pixels].reverse();
    const out = second.a === id ? second.pixels : [...second.pixels].reverse();
    const start = first.b === id ? first.a : first.b;
    const end = second.a === id ? second.b : second.a;
    edges = edges.filter((e) => e !== first && e !== second);
    edges.push({ a: start, b: end, pixels: [...into, ...out.slice(1)] });
    changed = true;
    break;
  }
}

/* ---------------------------------------------------------------- as a hand would write them */

const at = (i: number): Point => [i % W, Math.floor(i / W)];
// The way a line leaves one of its ends, over its first few pixels
const leaving = (pixels: readonly number[], fromStart: boolean): Point => {
  const k = Math.min(pixels.length - 1, 10);
  const [ax, ay] = at(must(fromStart ? pixels[0] : pixels.at(-1), 'end of a line'));
  const [bx, by] = at(must(fromStart ? pixels[k] : pixels[pixels.length - 1 - k], 'pixel along a line'));
  const length = Math.hypot(bx - ax, by - ay) || 1;
  return [(bx - ax) / length, (by - ay) / length];
};

interface Step {
  readonly edge: Edge;
  readonly forward: boolean;
  /** Back down a line just gone up: nothing new to uncover, only the time it takes */
  readonly back: boolean;
}

// Each line's word, and whether it's a dot on an i, something small and on its own: the dots go down once
// the rest of their word is written, as a hand puts them
const root = nodes.map((_, i) => i);
const find = (start: number): number => {
  let i = start;
  for (let parent = root[i] ?? i; parent !== i; parent = root[i] ?? i) {
    const grandparent = root[parent] ?? parent;
    root[i] = grandparent;
    i = grandparent;
  }
  return i;
};
for (const e of edges) root[find(e.a)] = find(e.b);
const extent = new Map<number, [number, number, number, number]>();
for (const e of edges) {
  const box = extent.get(find(e.a)) ?? [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of e.pixels) {
    const [x, y] = [q % W, Math.floor(q / W)];
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  extent.set(find(e.a), box);
}
const isDot = (e: Edge) => {
  const box = extent.get(find(e.a));
  return box !== undefined && Math.max(box[2] - box[0], box[3] - box[1]) / SCALE < 9;
};
const wordOf = (e: Edge) => {
  const x = ox + e.pixels.reduce((sum, q) => sum + (q % W), 0) / e.pixels.length / SCALE;
  return gaps.filter((g) => x > g).length;
};
const phaseOf = (e: Edge) => wordOf(e) * 2 + (isDot(e) ? 1 : 0);

const strokes: Step[][] = [];
const done = new Set<Edge>();
const phases = [...new Set(edges.map(phaseOf))].sort((a, b) => a - b);
for (const phase of phases) {
  const mine = edges.filter((e) => phaseOf(e) === phase);
  while (mine.some((e) => !done.has(e))) {
    // Down at the leftmost loose end left (where a line starting leaves the fewest to come back for), or
    // failing one, the leftmost point a line still to write meets
    const rest = mine.filter((e) => !done.has(e));
    const remaining = new Array<number>(nodes.length).fill(0);
    for (const e of rest) {
      remaining[e.a] = (remaining[e.a] ?? 0) + 1;
      remaining[e.b] = (remaining[e.b] ?? 0) + 1;
    }
    const ends = [...new Set(rest.flatMap((e) => [e.a, e.b]))];
    const odd = ends.filter((n) => (remaining[n] ?? 0) % 2 === 1);
    const pool = odd.length ? odd : ends;
    let node = must(pool[0], 'point to start a line at');
    for (const n of pool) if (nodeNumbered(n).x < nodeNumbered(node).x) node = n;
    let heading: Point | null = null;
    const stroke: Step[] = [];
    for (;;) {
      const options = rest.filter((e) => !done.has(e) && (e.a === node || e.b === node));
      if (!options.length) break;
      // Up to a loose end, steeply, from where there's more to write: the upstroke of an i or an l, thinned
      // into one line with its downstroke. Up it and straight back down, as a pen goes, then on the way it
      // was going before
      const live = new Array<number>(nodes.length).fill(0);
      for (const e of rest) {
        if (done.has(e)) continue;
        live[e.a] = (live[e.a] ?? 0) + 1;
        live[e.b] = (live[e.b] ?? 0) + 1;
      }
      const spike = options.find((e) => {
        const other = e.a === node ? e.b : e.a;
        return options.length > 1 && other !== node && live[other] === 1 && leaving(e.pixels, e.a === node)[1] < -0.7;
      });
      if (spike) {
        const forward = spike.a === node;
        stroke.push({ edge: spike, forward, back: false }, { edge: spike, forward: !forward, back: true });
        done.add(spike);
        continue;
      }
      // On the way it was going; from a standstill, rightward
      let best = must(options[0], 'way on');
      let bestScore = -Infinity;
      for (const e of options) {
        const forward = e.a === node;
        const [dx, dy] = leaving(e.pixels, forward);
        const score = heading ? dx * heading[0] + dy * heading[1] : dx * 0.9 + dy * 0.2;
        if (score > bestScore) {
          bestScore = score;
          best = e;
        }
      }
      const forward = best.a === node;
      stroke.push({ edge: best, forward, back: false });
      done.add(best);
      const [ex, ey] = leaving(best.pixels, !forward);
      heading = [-ex, -ey];
      node = forward ? best.b : best.a;
    }
    if (stroke.length) strokes.push(stroke);
  }
}

/* ---------------------------------------------------------------- at a pen's pace */

const toUnits = (i: number): Point => [ox + ((i % W) + 0.5) / SCALE, oy + (Math.floor(i / W) + 0.5) / SCALE];
const distance = (p: Point, q: Point) => Math.hypot(q[0] - p[0], q[1] - p[1]);
const smoothstep = (span: number, x: number) => {
  const t = Math.min(1, Math.max(0, x / span));
  return t * t * (3 - 2 * t);
};

// Smoothed of the pixel steps, its ends where they were
const soften = (points: readonly Point[]): Point[] =>
  points.map((p, i) => {
    if (i === 0 || i === points.length - 1) return p;
    const from = Math.max(0, i - 3);
    const to = Math.min(points.length - 1, i + 3);
    let x = 0;
    let y = 0;
    for (const [px, py] of points.slice(from, to + 1)) {
      x += px;
      y += py;
    }
    return [x / (to - from + 1), y / (to - from + 1)];
  });

// As few points as keep its shape, to about a tenth of a unit (Douglas–Peucker)
function simplify(points: readonly Point[]): Point[] {
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const split = (a: number, b: number) => {
    const [ax, ay] = must(points[a], 'point to simplify from');
    const [bx, by] = must(points[b], 'point to simplify to');
    const length = Math.hypot(bx - ax, by - ay) || 1;
    let worst = 0;
    let worstAt = -1;
    for (let k = a + 1; k < b; k++) {
      const [px, py] = must(points[k], 'point to simplify');
      const off = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length;
      if (off > worst) {
        worst = off;
        worstAt = k;
      }
    }
    if (worst > 0.12 && worstAt > 0) {
      keep[worstAt] = true;
      split(a, worstAt);
      split(worstAt, b);
    }
  };
  split(0, points.length - 1);
  return points.filter((_, i) => keep[i]);
}

const svg = (points: readonly Point[]) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

// How tight the bend through three points is: the radius of the circle through them
const radius = (a: Point, b: Point, c: Point) => {
  const twice = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]));
  return twice < 1e-9 ? Infinity : (distance(a, b) * distance(b, c) * distance(a, c)) / (2 * twice);
};

// One step of a line, point by point: where it goes, how wide the letter is at each point (half, in px)
interface Leg {
  readonly points: readonly Point[];
  readonly half: readonly number[];
  readonly back: boolean;
}

// A line, as the pen goes along it: its steps, and when it's at each of their points (from the line's
// start, in a time of its own, to be fitted to the time there is)
interface Line {
  readonly legs: readonly Leg[];
  readonly times: readonly (readonly number[])[];
  readonly took: number;
}

const lines: Line[] = strokes.map((stroke) => {
  const legs = stroke.map(({ edge, forward, back }): Leg => {
    const pixels = forward ? edge.pixels : [...edge.pixels].reverse();
    return { points: soften(pixels.map(toUnits)), half: pixels.map(halfWidth), back };
  });
  const all = legs.flatMap((leg) => leg.points);
  const backs = legs.flatMap((leg) => leg.points.map(() => leg.back));
  const point = (i: number): Point => must(all[i], `point ${String(i)} of a line`);
  const along = [0];
  for (let i = 1; i < all.length; i++) along.push((along[i - 1] ?? 0) + distance(point(i - 1), point(i)));
  const length = along.at(-1) ?? 0;
  const last = all.length - 1;
  const speed = all.map((p, i) => {
    const bend = radius(point(Math.max(0, i - REACH)), p, point(Math.min(last, i + REACH)));
    const pace = Math.cbrt(Math.min(BENDS[1], Math.max(BENDS[0], bend)));
    const so = along[i] ?? 0;
    const going = 0.3 + 0.7 * smoothstep(EASE, so);
    const stopping = 0.3 + 0.7 * smoothstep(EASE, length - so);
    return pace * going * stopping * (backs[i] ? BACK : 1);
  });
  const even = speed.map((_, i) => {
    const from = Math.max(0, i - REACH);
    const to = Math.min(last, i + REACH);
    let sum = 0;
    for (const v of speed.slice(from, to + 1)) sum += v;
    return sum / (to - from + 1);
  });
  const clock = [0];
  for (let i = 1; i < all.length; i++) {
    const pace = ((even[i - 1] ?? 1) + (even[i] ?? 1)) / 2;
    clock.push((clock[i - 1] ?? 0) + distance(point(i - 1), point(i)) / pace);
  }
  const times: number[][] = [];
  let offset = 0;
  for (const leg of legs) {
    times.push(clock.slice(offset, offset + leg.points.length));
    offset += leg.points.length;
  }
  return { legs, times, took: clock[last] ?? 0 };
});

// Off the page between one line and the next, longer the further it moves
const ends = lines.map(({ legs }) => [legs[0]?.points[0] ?? [0, 0], legs.at(-1)?.points.at(-1) ?? [0, 0]] as const);
const lifts = ends.slice(1).map(([next], k) => {
  const [, previous] = must(ends[k], 'end of the line before');
  return Math.min(LIFT[2], LIFT[0] + LIFT[1] * distance(previous, next));
});
const lifted = lifts.reduce((sum, t) => sum + t, 0);
const fit = (WRITING - lifted) / lines.reduce((sum, written) => sum + written.took, 0);

// Stretches of a step about as wide all along, so the pen is no wider than the letter where it's thin
function stretches(leg: Leg): [number, number][] {
  const n = leg.points.length;
  const near = leg.half.map((_, i) => Math.max(...leg.half.slice(Math.max(0, i - 6), Math.min(n, i + 7))));
  const step = near.map((h) => Math.round(Math.log(h + 1.5) / Math.log(1.35)));
  const cuts = [0];
  for (let i = 1; i < n - 1; i++) if (step[i] !== step[i - 1]) cuts.push(i);
  cuts.push(n - 1);
  let parts: [number, number][] = cuts.slice(1).map((b, k) => [cuts[k] ?? 0, b]);
  const point = (i: number): Point => must(leg.points[i], `point ${String(i)} of a step`);
  const long = ([a, b]: [number, number]) => {
    let sum = 0;
    for (let i = a + 1; i <= b; i++) sum += distance(point(i - 1), point(i));
    return sum;
  };
  // Too short a stretch goes in with the one beside it
  for (let k = parts.findIndex((part) => long(part) < RUN); k >= 0 && parts.length > 1; k = parts.findIndex((part) => long(part) < RUN)) {
    const [a, b] = must(parts[k], 'stretch too short');
    const before = parts[k - 1];
    const after = parts[k + 1];
    if (before) parts[k - 1] = [before[0], b];
    else if (after) parts[k + 1] = [a, after[1]];
    parts = parts.filter((_, j) => j !== k);
  }
  return parts;
}

interface Trace {
  d: string;
  width: number;
  at: number;
  duration: number;
}
const traces: Trace[] = [];
let clock = START;
for (const [k, written] of lines.entries()) {
  if (k > 0) clock += lifts[k - 1] ?? 0;
  for (const [j, leg] of written.legs.entries()) {
    if (leg.back) continue;
    const times = written.times[j] ?? [];
    for (const [a, b] of stretches(leg)) {
      const points = leg.points.slice(a, b + 1);
      const when = times.slice(a, b + 1);
      const widest = Math.max(...leg.half.slice(Math.max(0, a - 6), Math.min(leg.half.length, b + 7)));
      traces.push({
        d: svg(simplify(points)),
        width: Number((((widest + 1.5) * 2 * 1.12) / SCALE).toFixed(2)),
        at: Number((clock + (when[0] ?? 0) * fit).toFixed(3)),
        duration: Number((((when.at(-1) ?? 0) - (when[0] ?? 0)) * fit).toFixed(3)),
      });
    }
  }
  clock += written.took * fit;
}
const end = clock;

const viewBox = [left - PAD / 2, top - PAD / 2, right - left + PAD, bottom - top + PAD].map((n) => n.toFixed(1)).join(' ');
const outlines = glyphs.map((glyph) => glyph.toPathData(2));

writeFileSync(
  OUT,
  `/*
 * ${TEXT}, in ${FONT.replace(/-/g, ' ')}, as a pen writes it: the letters' outlines, and the way through them a
 * pen takes, stretch by stretch. Written by scripts/signature.ts: run it again rather than edit this.
 */

export interface Trace {
  /** Where the pen goes, in the letters' units */
  readonly d: string;
  /** How wide the letter is there */
  readonly width: number;
  /** When the pen gets there, and how long it takes over it (steadily: the pace changes from one
   * stretch to the next), in s from the page opening */
  readonly at: number;
  readonly duration: number;
}

export interface Signature {
  readonly text: string;
  readonly viewBox: string;
  readonly ink: readonly string[];
  readonly traces: readonly Trace[];
  /** When the pen has finished, in s from the page opening */
  readonly end: number;
}

export const signature: Signature = ${JSON.stringify({ text: TEXT, viewBox, ink: outlines, traces, end: Number(end.toFixed(3)) }, null, 2)};
`,
);

console.log(`${TEXT}: ${String(lines.length)} lines, ${String(traces.length)} stretches, done at ${end.toFixed(2)} s`);
