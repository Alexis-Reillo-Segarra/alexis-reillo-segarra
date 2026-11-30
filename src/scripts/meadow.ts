/*
 * The meadow, alive. The photo is drawn through a shader that blows wind through it: gusts roll across
 * the grass and lay it over, bend the tree from its trunk and stir its leaves, and the shadows of clouds
 * drift over the hill. A canvas over it carries the birds that cross the sky.
 */

const SCALE = 1.5; // most pixels per CSS pixel the photo is drawn at: it's soft anyway, and it's a lot of them

const VERTEX = `
attribute vec2 a_pos;
varying vec2 v_pos;
void main() {
  v_pos = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_photo;
uniform vec2 u_view;
uniform vec2 u_image;
uniform float u_x;
uniform float u_time;
varying vec2 v_pos;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float sum = 0.0;
  float weight = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += weight * noise(p);
    p = p * 2.03 + 17.0;
    weight *= 0.5;
  }
  return sum;
}

// The wind: gusts that roll in from the left, as broad as the grass they cross is near
float gustAt(vec2 ip, float near, float t) {
  return fbm(vec2(ip.x / mix(240.0, 720.0, near) - t * 0.5, ip.y / mix(50.0, 240.0, near)));
}

void main() {
  // Laid out as CSS lays out the photo behind it: cover, at the bottom, u_x of the way across
  float scale = max(u_view.x / u_image.x, u_view.y / u_image.y);
  vec2 shown = u_image * scale;
  vec2 origin = vec2((u_view.x - shown.x) * u_x, u_view.y - shown.y);
  vec2 uv = (v_pos * u_view - origin) / shown;
  vec2 ip = uv * u_image;
  float t = u_time;

  // What is growing, told by its colour: greener than it is blue, below the open sky
  vec3 here = texture2D(u_photo, uv).rgb;
  float plant = smoothstep(0.015, 0.07, here.g - here.b) * smoothstep(0.24, 0.3, uv.y);

  // The lone tree, and the sky around it, so its outline moves rather than only what's inside it.
  // It stands 41% to 48% across, from its crown at 52% down to its trunk on the hill at 66%
  float tree = smoothstep(0.392, 0.41, uv.x) * (1.0 - smoothstep(0.478, 0.496, uv.x))
    * smoothstep(0.47, 0.5, uv.y) * (1.0 - smoothstep(0.655, 0.67, uv.y));
  float rise = clamp((0.665 - uv.y) / 0.145, 0.0, 1.0); // 0 at the trunk's foot, 1 at the crown
  float grass = plant * (1.0 - tree);
  float near = clamp((uv.y - 0.64) / 0.36, 0.0, 1.0); // 0 at the horizon, 1 at our feet

  // The grass sways in the gusts, and shivers a little all the while
  float gust = gustAt(ip, near, t);
  float sway = (gust - 0.5) * mix(1.5, 16.0, near * near);
  float flutter = (noise(ip / vec2(14.0, 10.0) + vec2(t * 1.2, t * 0.5)) - 0.5) * mix(0.5, 2.0, near);

  // The same gusts reach the tree as they cross the grass at its foot: it leans away from them,
  // the more the higher up, and its leaves stir the harder the stronger they blow
  float gale = gustAt(vec2(0.444 * u_image.x, 0.66 * u_image.y), 0.0, t);
  float bend = ((gale - 0.42) * 14.0 + sin(t * 1.3) * 0.8) * pow(rise, 1.4);
  float leaves = plant * (noise(ip / vec2(7.0, 5.0) + vec2(t * 1.6, t * 0.4)) - 0.5) * (0.6 + 3.0 * gale) * rise;

  vec2 shift = grass * vec2(sway + flutter, abs(sway) * 0.3) + tree * vec2(bend + leaves, abs(bend) * 0.1 + leaves * 0.4);
  vec3 color = texture2D(u_photo, uv - shift / u_image).rgb;

  // Laid over by a gust, the grass catches the light
  color *= 1.0 + grass * near * smoothstep(0.55, 0.8, gust) * vec3(0.1, 0.11, 0.05);
  // Shadows of clouds passing over
  float shadow = smoothstep(0.5, 0.72, fbm(ip / 1500.0 + vec2(-t * 0.018, 0.3)));
  color *= 1.0 - 0.14 * shadow * plant;
  gl_FragColor = vec4(color, 1.0);
}`;

interface Bird {
  x: number;
  y: number;
  speed: number; // px/s
  size: number; // px from the body to a wing tip, about
  phase: number; // through the wing beat, 0 to 1
  beat: number; // wing beats a second
  gliding: boolean;
  glide: number; // how far into a glide its wings have settled, 0 to 1
  until: number; // s when it next starts or stops flapping
  wander: number;
  climb: number; // px/s, up being negative, as it was last frame
  alpha: number;
}

/**
 * Sets the meadow going in the scene, from its photo (`data-photo`), and holds it still when asked. The
 * birds keep clear of the words `words` finds on their way across.
 */
export function meadow(scene: HTMLElement, words: () => HTMLElement | null) {
  const photo = scene.querySelector<HTMLElement>('.photo')!;
  const live = scene.querySelector<HTMLCanvasElement>('[data-live]')!;
  const air = scene.querySelector<HTMLCanvasElement>('[data-air]')!;
  const g = air.getContext('2d')!;
  let draw: ((time: number) => void) | null = null;
  let across = 0; // the photo's background-position-x, as a fraction
  let loading: Promise<void> | null = null;
  let frame = 0;
  let w = 0;
  let h = 0;
  let last = 0;
  const birds: Bird[] = [];
  let nextFlock = 0;

  const fit = () => {
    w = innerWidth;
    h = innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    air.width = Math.round(w * ratio);
    air.height = Math.round(h * ratio);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    const scale = Math.min(devicePixelRatio || 1, SCALE);
    live.width = Math.round(w * scale);
    live.height = Math.round(h * scale);
    across = parseFloat(getComputedStyle(photo).backgroundPositionX) / 100;
  };

  // The photo goes on the GPU once, the first time the meadow is shown
  const load = () =>
    (loading ??= (async () => {
      const image = new Image();
      image.src = scene.dataset.photo!;
      await image.decode();
      draw = paint(live, image, () => across);
      if (draw) live.classList.add('is-ready');
    })().catch(() => {}));

  const tick = (now: number) => {
    const time = now / 1000;
    const dt = Math.min(0.05, time - last);
    last = time;
    draw?.(time % 3600);
    g.clearRect(0, 0, w, h);
    fly(time, dt);
    frame = requestAnimationFrame(tick);
  };

  // Open sky to fly through: above the words, or between them and the treetops
  const lane = () => {
    const box = words()?.getBoundingClientRect();
    const treetops = h * 0.48;
    const lanes = box
      ? ([
          [24, box.top - 24],
          [box.bottom + 28, treetops],
        ] as const).filter(([from, to]) => to - from > 40)
      : [];
    const [from, to] = lanes.length ? lanes[Math.floor(Math.random() * lanes.length)] : [h * 0.08, h * 0.34];
    return from + Math.random() * (to - from);
  };

  const flock = (time: number) => {
    const far = Math.random(); // 0 near, 1 far
    const size = (15 + Math.random() * 4) * (1 - far * 0.45);
    const count = 3 + Math.floor(Math.random() * 5);
    const top = lane();
    const speed = Math.min(120, Math.max(50, w * 0.06)) * (0.7 + (1 - far) * 0.4);
    // Bigger birds beat their wings slower
    const beat = 4.6 - size * 0.1;
    for (let i = 0; i < count; i++) {
      // A loose V, the leader out in front
      const side = i % 2 ? 1 : -1;
      const rank = Math.ceil(i / 2);
      birds.push({
        x: -40 - rank * (2.2 + Math.random()) * size,
        y: top + side * rank * (0.9 + Math.random() * 0.5) * size + (Math.random() - 0.5) * 6,
        speed: speed * (0.97 + Math.random() * 0.06),
        size: size * (0.9 + Math.random() * 0.2),
        phase: Math.random(),
        beat: beat * (0.92 + Math.random() * 0.16),
        gliding: false,
        glide: 0,
        until: time + 1 + Math.random() * 2,
        wander: Math.random() * 10,
        climb: 0,
        alpha: 0.88 - far * 0.32,
      });
    }
    nextFlock = time + 11 + Math.random() * 12;
  };

  const fly = (time: number, dt: number) => {
    if (!nextFlock) nextFlock = time + 2;
    if (time > nextFlock) flock(time);
    for (let i = birds.length - 1; i >= 0; i--) {
      const b = birds[i];
      // Bursts of beating, then a glide on held wings; a glide only starts at the top of a beat
      if (time > b.until && (b.gliding || b.phase % 1 > 0.92)) {
        b.gliding = !b.gliding;
        b.phase = 0;
        b.until = time + (b.gliding ? 0.7 + Math.random() * 1.3 : 1.2 + Math.random() * 2);
      }
      if (!b.gliding) b.phase += dt * b.beat;
      // The wings settle into a glide, and out of it, rather than snap
      b.glide += ((b.gliding ? 1 : 0) - b.glide) * Math.min(1, dt * 7);
      // Beating carries it up a touch, gliding lets it sink, and it drifts on the air besides
      b.climb += ((b.gliding ? 7 : -5) + Math.sin(time * 0.6 + b.wander) * 9 - b.climb) * Math.min(1, dt * 2);
      b.x += b.speed * dt;
      b.y += b.climb * dt;
      if (b.x > w + 60) {
        birds.splice(i, 1);
        continue;
      }
      g.save();
      g.translate(b.x, b.y);
      g.rotate(Math.atan2(b.climb, b.speed) * 0.8);
      g.fillStyle = `rgba(28, 36, 46, ${b.alpha})`;
      bird(g, b.size, pose(b.phase % 1, b.glide));
      g.restore();
    }
  };

  addEventListener('resize', () => frame && fit());

  return {
    start() {
      if (frame) return;
      fit();
      load();
      last = performance.now() / 1000;
      frame = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}

/* ---------------------------------------------------------------- a bird */

const YAW = 0.62; // it flies a little away from us
const TILT = 0.3; // and we see it a little from below
const UP = 0.95; // radians the wings rise to
const DOWN = -0.48; // and sweep down to
const STROKE = 0.52; // of the beat on the way down: the stronger, quicker half

/**
 * Where the wings are at a point in the beat: how high, how far folded at the wrist, and how the body
 * bobs. `glide` eases them towards wings held out level.
 */
function pose(at: number, glide: number) {
  const ease = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * u);
  let beat;
  if (at < STROKE) {
    const u = at / STROKE;
    beat = { lift: UP + (DOWN - UP) * ease(u), fold: 0, bob: Math.sin(u * Math.PI) * 0.05 };
  } else {
    const u = (at - STROKE) / (1 - STROKE);
    beat = { lift: DOWN + (UP - DOWN) * ease(u), fold: Math.sin(Math.PI * u), bob: -Math.sin(u * Math.PI) * 0.03 };
  }
  return {
    lift: beat.lift + (0.14 - beat.lift) * glide,
    fold: beat.fold + (0.1 - beat.fold) * glide,
    bob: beat.bob * (1 - glide),
  };
}

/**
 * Draws a bird about the origin, facing right, `size` px from body to wing tip. Each wing is an arm and
 * a hand that hinge at the shoulder and the wrist in 3D, so they foreshorten as they beat, and the hand
 * folds back on the way up as a bird's does. Seen turned a little away and from a little below.
 */
function bird(g: CanvasRenderingContext2D, size: number, { lift, fold, bob }: ReturnType<typeof pose>) {
  type Point = [number, number, number];
  const cy = Math.cos(YAW);
  const sy = Math.sin(YAW);
  const ct = Math.cos(TILT);
  const st = Math.sin(TILT);
  const flat = ([x, y, z]: Point): [number, number] => {
    const x1 = x * cy - z * sy;
    const z1 = x * sy + z * cy;
    return [x1 * size, -(y * ct - z1 * st + bob) * size];
  };
  const add = (a: Point, b: Point, k = 1): Point => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const shape = (points: Point[], sharp = -1) => {
    const p = points.map(flat);
    g.beginPath();
    g.moveTo(...p[0]);
    // Through the midpoints, so the outline comes out curved rather than faceted
    for (let i = 1; i < p.length; i++) {
      const [x0, y0] = p[i];
      const [x1, y1] = p[(i + 1) % p.length];
      if (i === sharp) g.lineTo(x0, y0);
      else g.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
    }
    g.closePath();
    g.fill();
  };

  const wing = (side: number) => {
    const shoulder: Point = [0.06, 0.02, side * 0.05];
    const arm: Point = [0, Math.sin(lift), side * Math.cos(lift)];
    const elbow = add(shoulder, arm, 0.2);
    const wrist = add(shoulder, arm, 0.4);
    const bend = lift - fold;
    const sweep = 0.28 + fold * 0.7;
    const length = Math.hypot(sweep, 1);
    const hand: Point = [-sweep / length, Math.sin(bend) / length, (side * Math.cos(bend)) / length];
    const reach = 0.66 * (1 - fold * 0.32);
    // Leading edge out to the tip, then back along the trailing edge of the feathers
    shape(
      [
        add(shoulder, [0.08, 0, 0]),
        add(elbow, [0.1, 0, 0]),
        add(wrist, [0.06, 0, 0]),
        add(wrist, hand, reach),
        add(add(wrist, hand, reach * 0.8), [-0.1, 0, 0]),
        add(add(wrist, hand, reach * 0.55), [-0.19, 0, 0]),
        add(wrist, [-0.26, 0, 0]),
        add(elbow, [-0.27, 0, 0]),
        add(shoulder, [-0.2, 0, 0]),
      ],
      3,
    );
  };

  wing(-1);
  // The body, from the beak back to a forked tail
  shape([
    [0.44, 0.03, 0],
    [0.36, 0.07, 0],
    [0.2, 0.07, 0],
    [-0.1, 0.05, 0],
    [-0.3, 0.03, 0],
    [-0.52, 0.06, 0],
    [-0.5, -0.03, 0],
    [-0.28, -0.03, 0],
    [-0.05, -0.06, 0],
    [0.22, -0.05, 0],
    [0.36, -0.01, 0],
  ]);
  wing(1);
}

/** Readies the shader on the photo, or returns null with no WebGL, which leaves the plain photo showing. */
function paint(canvas: HTMLCanvasElement, image: HTMLImageElement, across: () => number) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return null;
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, 'a_pos');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const view = gl.getUniformLocation(program, 'u_view');
  const x = gl.getUniformLocation(program, 'u_x');
  const time = gl.getUniformLocation(program, 'u_time');
  gl.uniform2f(gl.getUniformLocation(program, 'u_image'), image.naturalWidth, image.naturalHeight);

  return (seconds: number) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(view, canvas.width, canvas.height);
    gl.uniform1f(x, across());
    gl.uniform1f(time, seconds);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}
