/*
 * The page falls like a blanket. What is on screen is painted onto a canvas, stretched over a mesh of
 * points tied to their neighbours (Verlet integration) and let go from the top: gravity pulls it down,
 * the bottom of the window stops it so it folds onto itself, and then it slides away.
 */

const STEP = 1 / 120; // s, one tick of the simulation
const ITERATIONS = 8; // passes that pull the ties back to length each tick
const CELL = 34; // px between points, roughly
const FOCAL = 1100; // px, how close the eye sits: folds that come forward look bigger
const SETTLE = 1.25; // s until the heap is let go of
const END = 1.8; // s until it is gone

/**
 * Drops the element as it is on screen. Paints the first frame before it returns, so the element can be
 * hidden straight away. Resolves once the blanket is gone, or returns null if there's no WebGL to draw
 * it with.
 */
export function fall(sheet: HTMLElement): Promise<void> | null {
  const w = innerWidth;
  const h = innerHeight;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:25;pointer-events:none';
  const gl = canvas.getContext('webgl', { antialias: true, premultipliedAlpha: true });
  if (!gl) return null;

  const picture = paint(sheet, w, h, dpr);
  const back = parseColor(getComputedStyle(sheet).backgroundColor);
  const cloth = weave(w, h);
  const draw = renderer(gl, picture, cloth, w, h, back);
  document.body.append(canvas);

  return new Promise((resolve) => {
    let t = 0;
    let carry = 0;
    let last = performance.now();
    draw(1);
    const frame = (now: number) => {
      carry += Math.min(0.05, (now - last) / 1000);
      last = now;
      while (carry >= STEP) {
        cloth.step(t);
        t += STEP;
        carry -= STEP;
      }
      draw(1 - Math.min(1, Math.max(0, (t - SETTLE - 0.1) / (END - SETTLE - 0.1))));
      if (t < END) {
        requestAnimationFrame(frame);
      } else {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        canvas.remove();
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

/* ---------------------------------------------------------------- the picture */

/**
 * Paints what the element shows: backgrounds, borders, shadows, text and icons, which is all the page is
 * made of, each cut to whatever it scrolls or is clipped in.
 */
function paint(sheet: HTMLElement, w: number, h: number, dpr: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d')!;
  g.scale(dpr, dpr);
  g.textBaseline = 'middle';
  const range = document.createRange();

  const text = (node: Text, style: CSSStyleDeclaration) => {
    const data = node.data;
    if (!data.trim()) return;
    g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    g.fillStyle = style.color;
    // Glyph by glyph, each where the layout put it: wrapping and letter spacing come for free
    for (let i = 0; i < data.length; i++) {
      if (/\s/.test(data[i])) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const box = range.getBoundingClientRect();
      if (box.width) g.fillText(data[i], box.left, box.top + box.height / 2);
    }
  };

  const icon = (svg: SVGSVGElement, box: DOMRect) => {
    const view = svg.viewBox.baseVal;
    if (!view?.width) return;
    g.save();
    g.translate(box.left, box.top);
    g.scale(box.width / view.width, box.height / view.height);
    g.translate(-view.x, -view.y);
    for (const shape of svg.querySelectorAll('path')) {
      const style = getComputedStyle(shape);
      const path = new Path2D(shape.getAttribute('d') ?? '');
      if (style.fill !== 'none') {
        g.fillStyle = style.fill;
        g.fill(path, style.fillRule as CanvasFillRule);
      }
      if (style.stroke !== 'none') {
        g.strokeStyle = style.stroke;
        g.lineWidth = parseFloat(style.strokeWidth);
        g.lineCap = style.strokeLinecap as CanvasLineCap;
        g.lineJoin = style.strokeLinejoin as CanvasLineJoin;
        g.stroke(path);
      }
    }
    g.restore();
  };

  const walk = (el: Element) => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    const box = el.getBoundingClientRect();
    if (box.bottom < 0 || box.top > h || box.right < 0 || box.left > w) return;
    // A pixel's worth is only there for screen readers (`.sr-only`)
    if (box.width <= 1 && box.height <= 1) return;

    const radius = parseFloat(style.borderTopLeftRadius) || 0;
    const outline = () => {
      g.beginPath();
      g.roundRect(box.left, box.top, box.width, box.height, radius);
    };
    const filled = parseColor(style.backgroundColor)[3] > 0;
    if (style.boxShadow !== 'none') {
      g.save();
      g.shadowColor = 'rgba(0, 0, 0, 0.5)';
      g.shadowBlur = 60;
      g.shadowOffsetY = 30;
      g.fillStyle = filled ? style.backgroundColor : '#000';
      outline();
      g.fill();
      g.restore();
    }
    if (filled) {
      g.fillStyle = style.backgroundColor;
      outline();
      g.fill();
    }
    const sides = [
      ['Top', box.left, box.top, box.width, 0],
      ['Bottom', box.left, box.bottom, box.width, -1],
      ['Left', box.left, box.top, 0, box.height],
      ['Right', box.right, box.top, -1, box.height],
    ] as const;
    for (const [side, x, y, across, down] of sides) {
      const width = parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`));
      if (!width || style.getPropertyValue(`border-${side.toLowerCase()}-style`) === 'none') continue;
      g.fillStyle = style.getPropertyValue(`border-${side.toLowerCase()}-color`);
      if (across > 0) g.fillRect(x, down < 0 ? y - width : y, across, width);
      else g.fillRect(across < 0 ? x - width : x, y, width, down);
    }

    if (el instanceof SVGSVGElement) return icon(el, box);
    const clips = style.overflowX !== 'visible' || style.overflowY !== 'visible';
    if (clips) {
      g.save();
      outline();
      g.clip();
    }
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) text(node as Text, style);
      else if (node instanceof Element) walk(node);
    }
    if (clips) g.restore();
  };

  walk(sheet);
  return canvas;
}

function parseColor(css: string): [number, number, number, number] {
  const [r = 0, g = 0, b = 0, a = 1] = (css.match(/[\d.]+/g) ?? []).map(Number);
  return [r / 255, g / 255, b / 255, css.startsWith('rgba') ? a : 1];
}

/* ---------------------------------------------------------------- the cloth */

function weave(w: number, h: number) {
  const cols = Math.min(40, Math.max(12, Math.round(w / CELL))) + 1;
  const rows = Math.min(40, Math.max(12, Math.round(h / CELL))) + 1;
  const n = cols * rows;
  const pos = new Float32Array(n * 3);
  const prev = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  const normal = new Float32Array(n * 3);
  const pinned = new Uint8Array(n);
  const gravity = 2.9 * h; // px/s², so the fall takes as long on any screen

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      pos[i * 3] = prev[i * 3] = (c / (cols - 1)) * w;
      pos[i * 3 + 1] = prev[i * 3 + 1] = (r / (rows - 1)) * h;
      // A breath of depth, so it has a side to fold to
      pos[i * 3 + 2] = Math.random() * 2;
      prev[i * 3 + 2] = pos[i * 3 + 2] - Math.random() * 0.6 * (r / rows);
      uv[i * 2] = c / (cols - 1);
      uv[i * 2 + 1] = r / (rows - 1);
      pinned[i] = r === 0 ? 1 : 0;
    }
  }

  // Ties: to the next point across and down, the diagonals, and two along for some stiffness
  const ties: number[] = [];
  const tie = (a: number, b: number) => {
    const dx = pos[a * 3] - pos[b * 3];
    const dy = pos[a * 3 + 1] - pos[b * 3 + 1];
    ties.push(a, b, Math.hypot(dx, dy));
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (c + 1 < cols) tie(i, i + 1);
      if (r + 1 < rows) tie(i, i + cols);
      if (c + 1 < cols && r + 1 < rows) {
        tie(i, i + cols + 1);
        tie(i + 1, i + cols);
      }
      if (c + 2 < cols) tie(i, i + 2);
      if (r + 2 < rows) tie(i, i + cols * 2);
    }
  }

  const step = (t: number) => {
    // The pins give way from the left to the corner by the cord, a breath apart
    for (let c = 0; c < cols; c++) {
      if (pinned[c] && t >= 0.02 + (c / (cols - 1)) * 0.16) pinned[c] = 0;
    }
    const floor = t < SETTLE ? h - 1 : Infinity;
    const fall = gravity * STEP * STEP;
    for (let i = 0; i < n; i++) {
      if (pinned[i]) continue;
      const k = i * 3;
      for (let a = 0; a < 3; a++) {
        const now = pos[k + a];
        const moved = (now - prev[k + a]) * 0.995;
        prev[k + a] = now;
        pos[k + a] = now + moved + (a === 1 ? fall : 0);
      }
      // A little wind across its face
      pos[k + 2] += (Math.random() - 0.5) * 0.08;
    }
    for (let pass = 0; pass < ITERATIONS; pass++) {
      for (let j = 0; j < ties.length; j += 3) {
        const a = ties[j] * 3;
        const b = ties[j + 1] * 3;
        const dx = pos[b] - pos[a];
        const dy = pos[b + 1] - pos[a + 1];
        const dz = pos[b + 2] - pos[a + 2];
        const length = Math.hypot(dx, dy, dz) || 1;
        const pa = pinned[ties[j]];
        const pb = pinned[ties[j + 1]];
        if (pa && pb) continue;
        const off = (length - ties[j + 2]) / length;
        const sa = pa ? 0 : pb ? 1 : 0.5;
        const sb = pb ? 0 : pa ? 1 : 0.5;
        pos[a] += dx * off * sa;
        pos[a + 1] += dy * off * sa;
        pos[a + 2] += dz * off * sa;
        pos[b] -= dx * off * sb;
        pos[b + 1] -= dy * off * sb;
        pos[b + 2] -= dz * off * sb;
      }
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        // The wall behind keeps it from folding backwards, the floor stops it and drags on it
        if (pos[k + 2] < 0) pos[k + 2] = 0;
        if (pos[k + 1] > floor) {
          pos[k + 1] = floor;
          prev[k] += (pos[k] - prev[k]) * 0.4;
          prev[k + 2] += (pos[k + 2] - prev[k + 2]) * 0.4;
        }
      }
    }
  };

  // Each point's normal, from its neighbours either way: shading by it shows the folds
  const shade = () => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const l = (c > 0 ? i - 1 : i) * 3;
        const rt = (c < cols - 1 ? i + 1 : i) * 3;
        const up = (r > 0 ? i - cols : i) * 3;
        const dn = (r < rows - 1 ? i + cols : i) * 3;
        const ax = pos[rt] - pos[l];
        const ay = pos[rt + 1] - pos[l + 1];
        const az = pos[rt + 2] - pos[l + 2];
        const bx = pos[dn] - pos[up];
        const by = pos[dn + 1] - pos[up + 1];
        const bz = pos[dn + 2] - pos[up + 2];
        normal[i * 3] = ay * bz - az * by;
        normal[i * 3 + 1] = az * bx - ax * bz;
        normal[i * 3 + 2] = ax * by - ay * bx;
      }
    }
  };

  const indices = new Uint16Array((cols - 1) * (rows - 1) * 6);
  let q = 0;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const i = r * cols + c;
      indices.set([i, i + 1, i + cols, i + 1, i + cols + 1, i + cols], q);
      q += 6;
    }
  }

  return { pos, uv, normal, indices, step, shade };
}

/* ---------------------------------------------------------------- drawing it */

const VERTEX = `
attribute vec3 a_pos;
attribute vec2 a_uv;
attribute vec3 a_normal;
uniform vec2 u_size;
uniform float u_focal;
varying vec2 v_uv;
varying float v_light;
void main() {
  float near = u_focal / (u_focal - a_pos.z);
  vec2 p = u_size * 0.5 + (a_pos.xy - u_size * 0.5) * near;
  vec2 clip = p / u_size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, -a_pos.z / 4000.0, 1.0);
  v_light = dot(normalize(a_normal), normalize(vec3(-0.3, -0.5, 0.8)));
  v_uv = a_uv;
}`;

const FRAGMENT = `
precision mediump float;
uniform sampler2D u_picture;
uniform vec3 u_back;
uniform float u_alpha;
varying vec2 v_uv;
varying float v_light;
void main() {
  float light = gl_FrontFacing ? v_light : -v_light;
  float shade = clamp(0.38 + 0.78 * light, 0.3, 1.12);
  vec3 color = gl_FrontFacing ? texture2D(u_picture, v_uv).rgb : u_back * 0.8;
  gl_FragColor = vec4(color * shade * u_alpha, u_alpha);
}`;

function renderer(
  gl: WebGLRenderingContext,
  picture: HTMLCanvasElement,
  cloth: ReturnType<typeof weave>,
  w: number,
  h: number,
  back: number[],
) {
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
  gl.useProgram(program);

  const buffer = (data: Float32Array, name: string, size: number, usage: number) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    const at = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
    return b;
  };
  const pos = buffer(cloth.pos, 'a_pos', 3, gl.DYNAMIC_DRAW);
  const normal = buffer(cloth.normal, 'a_normal', 3, gl.DYNAMIC_DRAW);
  buffer(cloth.uv, 'a_uv', 2, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cloth.indices, gl.STATIC_DRAW);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  gl.uniform2f(gl.getUniformLocation(program, 'u_size'), w, h);
  gl.uniform1f(gl.getUniformLocation(program, 'u_focal'), FOCAL);
  gl.uniform3f(gl.getUniformLocation(program, 'u_back'), back[0], back[1], back[2]);
  const alpha = gl.getUniformLocation(program, 'u_alpha');

  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  // The mesh runs clockwise once y is flipped to point up
  gl.frontFace(gl.CW);
  gl.clearColor(0, 0, 0, 0);

  return (opacity: number) => {
    cloth.shade();
    gl.bindBuffer(gl.ARRAY_BUFFER, pos);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloth.pos);
    gl.bindBuffer(gl.ARRAY_BUFFER, normal);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloth.normal);
    gl.uniform1f(alpha, opacity);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, cloth.indices.length, gl.UNSIGNED_SHORT, 0);
  };
}
