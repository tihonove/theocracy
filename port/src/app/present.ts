// Этап 55: вывод кадра в веб-режиме — холст #out (WebGL 2) поверх #screen. Только браузер (DOM, WebGL) — проходит Playwright
// (tests/e2e/scale-*.spec.ts); логика без DOM — scale.ts, числа — web-mode.ts (SCALE).
//
// #screen (2D, W×600) не меняется: в него идёт putImageData, он — цель мыши и то, что читают тесты этапа 53. #out — в #game
// (обёртка кадра: во всю ширину окна, в полном экране — весь экран), pointer-events: none, буфер — физические пиксели блока.
// Кадр — текстура W×600 из того же RGBA, что ушёл в putImageData; поля — clear, кадр — один треугольник на его прямоугольник; шейдер способа считает
// каждый физический пиксель по месту #screen (scale.ts deviceRect). Нет WebGL (или контекст потерян) — #out скрыт, #screen
// со сглаживанием браузера; «как раньше» — #out скрыт, #screen pixelated.
import { deviceRect, deviceSize, isSoftwareRenderer, scalePath, screenRendering, type DevRect, type ScalePath } from './scale.ts';
import { SCALE, type ScaleMethod } from './web-mode.ts';

type GlMethod = Exclude<ScaleMethod, 'pixelated'>;

const VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Своя программа на каждый способ, без ветвлений по способу; рисуется только прямоугольник кадра (viewport), поля — clear.
// Так в 2–3 раза быстрее на программном WebGL (SwiftShader headless-прогонов: одна программа с ветвлением по способу давала
// 8–19 кадров/с на окне 1000×800, раздельные с аппаратной выборкой — 45–53).
// p — центр физического пикселя от левого верхнего угла кадра; u — та же точка в текселях кадра (u = p / s).
const HEAD = `#version 300 es
precision highp float;
uniform sampler2D tex;
uniform vec4 rect;   // x0, y0, x1, y1 — physical px from the top left corner of #out
uniform vec2 src;    // W, 600
uniform float outH;
out vec4 color;
vec2 texelPos() {
  vec2 p = vec2(gl_FragCoord.x, outH - gl_FragCoord.y) - rect.xy;
  return p * src / (rect.zw - rect.xy);
}
`;
/** Шейдер способа и фильтр текстуры (LINEAR — аппаратная линейная выборка). */
const FS: Record<GlMethod, { text: string; linear: boolean }> = {
  // тексель под центром пикселя
  nearest: { linear: false, text: HEAD + `void main() { color = vec4(texelFetch(tex, ivec2(texelPos()), 0).rgb, 1.0); }` },
  // линейная по расстоянию до центров 2×2 текселей
  bilinear: { linear: true, text: HEAD + `void main() { color = vec4(texture(tex, texelPos() / src).rgb, 1.0); }` },
  // усреднение по площади пикселя: вес соседа — доля площади пикселя за границей текселя, clamp((fr − ½)·s + ½); та же
  // линейная выборка в сдвинутой точке (при s ≥ 1 — точно; целое s — пиксель в пиксель)
  area: { linear: true, text: HEAD + `void main() {
  vec2 s = (rect.zw - rect.xy) / src, c = texelPos() - 0.5, n = floor(c), fr = c - n;
  color = vec4(texture(tex, (n + 0.5 + clamp((fr - 0.5) * s + 0.5, 0.0, 1.0)) / src).rgb, 1.0);
}` },
  // 4×4, ядро Митчелла — Нетравали (B, C)
  bicubic: { linear: false, text: HEAD + `uniform vec2 bc;
float cubic(float x) {
  float B = bc.x, C = bc.y; x = abs(x);
  if (x < 1.0) return ((12.0 - 9.0 * B - 6.0 * C) * x * x * x + (-18.0 + 12.0 * B + 6.0 * C) * x * x + (6.0 - 2.0 * B)) / 6.0;
  if (x < 2.0) return ((-B - 6.0 * C) * x * x * x + (6.0 * B + 30.0 * C) * x * x + (-12.0 * B - 48.0 * C) * x + (8.0 * B + 24.0 * C)) / 6.0;
  return 0.0;
}
void main() {
  vec2 c = texelPos() - 0.5, n = floor(c), fr = c - n;
  ivec2 i = ivec2(n), hi = ivec2(src) - 1;
  vec4 wx = vec4(cubic(fr.x + 1.0), cubic(fr.x), cubic(1.0 - fr.x), cubic(2.0 - fr.x));
  vec4 wy = vec4(cubic(fr.y + 1.0), cubic(fr.y), cubic(1.0 - fr.y), cubic(2.0 - fr.y));
  vec3 acc = vec3(0.0);
  for (int y = 0; y < 4; y++) {
    vec3 row = vec3(0.0);
    for (int x = 0; x < 4; x++) row += texelFetch(tex, clamp(i + ivec2(x - 1, y - 1), ivec2(0), hi), 0).rgb * wx[x];
    acc += row * wy[y];
  }
  color = vec4(clamp(acc, 0.0, 1.0), 1.0);
}` },
};

/** Состояние вывода для e2e (__theo.scale). */
export interface PresentInfo { method: ScaleMethod; path: ScalePath; buf: { w: number; h: number }; dpr: number; rect: DevRect | null;
  /** Имя WebGL-рендерера ('' — WebGL нет) и программный ли он. */
  renderer: string; soft: boolean }

export interface Presenter {
  /** Новый кадр (тот же RGBA, что ушёл в putImageData): в текстуру и на экран. */
  frame(img: ImageData): void;
  /** Пересчитать размер буфера и место кадра (после раскладки, смены размера окна, полного экрана). */
  place(): void;
  setMethod(m: ScaleMethod): void;
  info(): PresentInfo;
  /** Пиксели #out (RGBA, строки сверху вниз) сразу после перерисовки; не WebGL — null. */
  read(): Uint8Array | null;
}

interface Prog { pr: WebGLProgram; linear: boolean; u: Record<'rect' | 'src' | 'outH', WebGLUniformLocation | null> }
interface Gl { gl: WebGL2RenderingContext; tex: WebGLTexture; progs: Record<GlMethod, Prog>; tw: number; th: number }

function initGl(gl: WebGL2RenderingContext): Gl | null {
  const sh = (type: number, text: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, text); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('present: shader', gl.getShaderInfoLog(s)); return null; }
    return s;
  };
  const vs = sh(gl.VERTEX_SHADER, VS);
  if (!vs) return null;
  const progs = {} as Record<GlMethod, Prog>;
  for (const [m, f] of Object.entries(FS) as [GlMethod, { text: string; linear: boolean }][]) {
    const fs = sh(gl.FRAGMENT_SHADER, f.text);
    if (!fs) return null;
    const pr = gl.createProgram()!;
    gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn('present: program', gl.getProgramInfoLog(pr)); return null; }
    gl.useProgram(pr);
    gl.uniform1i(gl.getUniformLocation(pr, 'tex'), 0);
    if (m === 'bicubic') gl.uniform2f(gl.getUniformLocation(pr, 'bc'), SCALE.bicubic.b, SCALE.bicubic.c);
    progs[m] = { pr, linear: f.linear, u: { rect: gl.getUniformLocation(pr, 'rect'), src: gl.getUniformLocation(pr, 'src'), outH: gl.getUniformLocation(pr, 'outH') } };
  }
  gl.bindVertexArray(gl.createVertexArray());
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.clearColor(0, 0, 0, 1);
  return { gl, tex, progs, tw: 0, th: 0 };
}

/** Холст #out в game поверх screen; способ m. Без WebGL — путь fallback (#out скрыт). Программный WebGL (SwiftShader, llvmpipe:
 *  нет GPU или драйвер в чёрном списке) — тоже fallback: шейдер на процессоре — 20–60 мс на кадр 1920×1080 (замер в headless
 *  Chromium), браузер растягивает дешевле; allowSoft (адрес ?softgl) — всё же WebGL (e2e и снимки в headless). */
export function createPresenter(game: HTMLElement, screen: HTMLCanvasElement, m: ScaleMethod, allowSoft = false): Presenter {
  const out = document.createElement('canvas');
  out.id = 'out';
  game.append(out);
  let method = m, img: ImageData | null = null, rect: DevRect | null = null;
  let ro: { w: number; h: number; cssW: number; cssH: number } | null = null; // последний размер от ResizeObserver
  const opts: WebGLContextAttributes = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false };
  let renderer = '', soft = false;
  const open = (): Gl | null => {
    const gl = out.getContext('webgl2', opts);
    if (!gl) return null;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    renderer = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    soft = isSoftwareRenderer(renderer);
    return soft && !allowSoft ? null : initGl(gl);
  };
  let g = open();
  const path = (): ScalePath => scalePath(method, !!g);
  const apply = () => {
    const p = path();
    out.hidden = p !== 'webgl';
    screen.style.imageRendering = screenRendering(method, p);
  };
  // кадр в текстуру — только когда его показывает WebGL («как раньше» и запасной путь текстуру не грузят; смена способа на
  // WebGL — загрузка последнего кадра в setMethod)
  const upload = () => {
    if (!g || !img || path() !== 'webgl') return;
    const { gl } = g;
    if (g.tw !== img.width || g.th !== img.height) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, img.width, img.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, img.data);
      g.tw = img.width; g.th = img.height;
    } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, img.width, img.height, gl.RGBA, gl.UNSIGNED_BYTE, img.data);
  };
  const draw = () => {
    if (!g || path() !== 'webgl' || !rect || !g.tw) return;
    const { gl } = g, p = g.progs[method as GlMethod], f = p.linear ? gl.LINEAR : gl.NEAREST;
    gl.viewport(0, 0, out.width, out.height);
    gl.clear(gl.COLOR_BUFFER_BIT); // поля вокруг кадра — чёрные
    gl.viewport(rect.x0, out.height - rect.y1, rect.x1 - rect.x0, rect.y1 - rect.y0); // только кадр (GL — снизу вверх)
    gl.useProgram(p.pr);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.uniform4f(p.u.rect, rect.x0, rect.y0, rect.x1, rect.y1);
    gl.uniform2f(p.u.src, g.tw, g.th);
    gl.uniform1f(p.u.outH, out.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3); // число: один треугольник на весь viewport
  };
  const place = () => {
    const ob = out.getBoundingClientRect(), sb = screen.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    // размер от ResizeObserver — пока он про тот же CSS-размер (иначе — расчёт, до следующего вызова наблюдателя)
    const dev = ro && ro.cssW === ob.width && ro.cssH === ob.height ? ro : null;
    const { w, h } = deviceSize(ob.width, ob.height, dpr, dev);
    if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
    rect = deviceRect({ x: sb.left - ob.left, y: sb.top - ob.top, w: sb.width, h: sb.height }, dpr);
    draw();
  };
  try {
    new ResizeObserver(es => {
      const e = es[es.length - 1], d = e.devicePixelContentBoxSize?.[0], c = e.contentBoxSize?.[0];
      ro = d && c ? { w: d.inlineSize, h: d.blockSize, cssW: c.inlineSize, cssH: c.blockSize } : null;
      place();
    }).observe(out, { box: 'device-pixel-content-box' });
  } catch { /* нет device-pixel-content-box — размер расчётом (place) */ }
  out.addEventListener('webglcontextlost', e => { e.preventDefault(); g = null; apply(); });
  out.addEventListener('webglcontextrestored', () => { g = open(); apply(); upload(); place(); });
  apply();
  return {
    frame(i) { img = i; upload(); draw(); },
    place,
    setMethod(x) { method = x; apply(); upload(); place(); },
    info: () => ({ method, path: path(), buf: { w: out.width, h: out.height }, dpr: window.devicePixelRatio || 1, rect, renderer, soft }),
    read() {
      if (!g || path() !== 'webgl') return null;
      draw();
      const { gl } = g, w = out.width, h = out.height, px = new Uint8Array(w * h * 4), row = w * 4; // число: RGBA
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const top = new Uint8Array(px.length);
      for (let y = 0; y < h; y++) top.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row); // GL — снизу вверх
      return top;
    },
  };
}
