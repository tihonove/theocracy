// Этап 55, кусок 2 — разбор способов масштабирования (out/research.md, критерий 1). Без новых зависимостей: playwright из
// port/node_modules, дев-сервер порта (vite) поднимает сам на RESEARCH_PORT (по умолчанию 5188) и гасит в конце.
//
//   node stages/55-scale-filter/src/research.mjs            — всё: кадры игры (если их ещё нет), листы, меры, манифест
//   node stages/55-scale-filter/src/research.mjs capture    — только снять кадры игры заново
//
// 1. capture: /play.html?web&mute, окно 1920×1080 (кадр W 1066), Prophecy → провинция 25: кадр «провинция» (земля, люди,
//    постройки), «панель» (боковая панель открыта кнопкой sp, поверх — окно Province Info с текстом, клавиша i), «realm» (Escape). RGBA W×600 — в work/…/research/frames/.
// 2. render: своя страница (подменённый адрес на дев-сервере) импортирует настоящие app/present.ts (WebGL, ?softgl-путь) и
//    web-mode.ts frameFit, раскладка #game / #screen — как у play.html. Для окон 16:9 высотой 720/900/1080/1200/1440 (k 1,2;
//    1,5; 1,8; 2,0; 2,4 — W всегда 1066, кадр один и тот же) × devicePixelRatio 1 / 1,25 / 1,5 × способов: pixelated (как
//    раньше: браузер, ближайший), nearest / bilinear / area / bicubic (WebGL, физические пиксели — present.read()) и запасной
//    путь (браузер, image-rendering: auto — снимок экрана в физических пикселях, scale: 'device'). Вырезки одной области
//    кадра → листы «способы рядом» (PNG, увеличены ближайшим соседом, чтобы были видны физические пиксели).
// 3. Меры: на синтетическом кадре «тонкие линии» (белые вертикальные линии в 1 пиксель через 7 — все фазы положения линии
//    относительно сетки экрана, то же, что проходит линия при прокрутке по 1 пикселю) и на вырезках игры.
// Выход: work/55-scale-filter/research/{frames,sheets}/, measures.json; stages/55-scale-filter/out/research-manifest.json.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../../..');
const PORT_DIR = join(REPO, 'port');
const WORK = join(process.env.THEO_WORK ?? '/home/vscode/workspace/theocracy/work', '55-scale-filter', 'research');
const OUT = join(REPO, 'stages/55-scale-filter/out');
const PORT = Number(process.env.RESEARCH_PORT ?? 5188);
const BASE = `http://localhost:${PORT}`;
const { chromium } = createRequire(join(PORT_DIR, 'package.json'))('playwright');

const W = 1066, H = 600; // кадр при окне 16:9 (web-mode.ts frameFit)
const KS = [{ k: '1,2', vw: 1280, vh: 720 }, { k: '1,5', vw: 1600, vh: 900 }, { k: '1,8', vw: 1920, vh: 1080 },
  { k: '2,0', vw: 2134, vh: 1200 }, { k: '2,4', vw: 2560, vh: 1440 }];
const DPRS = [1, 1.25, 1.5];
const METHODS = ['pixelated', 'nearest', 'bilinear', 'area', 'bicubic', 'browser'];
/** Вырезки (кадр W×600): x, y, w, h. Подобраны по кадрам (frames/*.png). */
const CROPS = {
  panel: { x: 404, y: 258, w: 96, h: 56 }, // текст: Province Info (Capacity, Monthly, числа в рамках)
  province: { x: 560, y: 262, w: 96, h: 56 }, // угол храма (синяя кайма), ступени, люди, земля
  realm: { x: 470, y: 330, w: 96, h: 56 }, // карта Realm: границы, пирамидки
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = b => createHash('sha256').update(b).digest('hex');

async function startServer() {
  const p = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: PORT_DIR, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let log = '';
  p.stdout.on('data', d => { log += d; }); p.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(BASE + '/play.html'); if (r.ok) return p; } catch { /* ещё нет */ }
    await sleep(500);
  }
  throw new Error('vite не поднялся:\n' + log);
}
const stopServer = p => { try { process.kill(-p.pid, 'SIGTERM'); } catch { /* уже */ } };

// ---------- 1. кадры игры ----------
async function capture(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(BASE + '/play.html?mute&web');
  const st = page.locator('#state');
  const until = async (v, t = 60000) => { for (const t0 = Date.now(); await st.getAttribute('data-screen') !== v;) { if (Date.now() - t0 > t) throw new Error('нет экрана ' + v); await sleep(100); } };
  await until('menu');
  const pt = async (x, y) => { const b = await page.locator('#screen').boundingBox(); return { x: b.x + (x + 0.5) * b.width / W, y: b.y + (y + 0.5) * b.height / H }; };
  const click = async (x, y) => { const p = await pt(x, y); await page.mouse.move(p.x, p.y); await sleep(150); await page.mouse.down(); await sleep(100); await page.mouse.up(); await sleep(300); };
  const dx = (W - 800) / 2;
  await click(dx + 60, 261); await until('intro'); // Prophecy
  await click(dx + 464, 537); await until('game'); // Ok заставки → провинция 25
  await page.waitForFunction(() => window.theo.shell.prov?.fw === 1066, null, { timeout: 60000 });
  const park = await pt(1060, 595); await page.mouse.move(park.x - 8, park.y - 6); // курсор — в угол, не в вырезки (не край прокрутки)
  await sleep(3000);
  const grab = () => page.evaluate(() => { const c = document.getElementById('screen'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = ''; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000)); return btoa(s); });
  const frames = {};
  frames.province = await grab();
  await click(0x26f + (W - 800) + 8, 10); // кнопка sp — боковая панель
  await page.waitForFunction(() => { const p = window.theo.shell.prov; return !!p && p.panel && !p.slide?.anim; }, null, { timeout: 60000 });
  await page.keyboard.press('i'); // Province Info — окно с текстом поверх провинции
  await page.waitForFunction(() => !!window.theo.shell.prov?.panels?.info, null, { timeout: 60000 });
  await page.mouse.move(park.x - 8, park.y - 6); await sleep(1500);
  frames.panel = await grab();
  await page.keyboard.press('Escape'); await sleep(500); // закрыть Province Info
  await page.keyboard.press('Escape'); await until('realm', 30000);
  await page.mouse.move(park.x - 8, park.y - 6); await sleep(2000);
  frames.realm = await grab();
  await ctx.close();
  mkdirSync(join(WORK, 'frames'), { recursive: true });
  for (const [n, b] of Object.entries(frames)) writeFileSync(join(WORK, 'frames', `${n}.rgba`), Buffer.from(b, 'base64'));
}

// ---------- 2. страница вывода ----------
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
html, body { margin: 0; background: #000; overflow: hidden; }
#game { width: 100vw; height: 100vh; display: flex; align-items: center; justify-content: center; position: relative; }
#screen { display: block; image-rendering: pixelated; }
#out { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; }
#out[hidden] { display: none; }
</style></head><body><div id="game"><canvas id="screen"></canvas></div>
<script type="module">
import { createPresenter } from '/src/app/present.ts';
import { frameFit } from '/src/app/web-mode.ts';
const b64 = s => { const b = atob(s), a = new Uint8ClampedArray(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
const enc = d => { let s = ''; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000)); return btoa(s); };
const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
let pres = null;
const screen = document.getElementById('screen'), game = document.getElementById('game');
window.R = {
  // кадр (RGBA W×600) → #screen (putImageData, CSS-размер по frameFit), #out — WebGL
  async show(src, w, h) {
    const fit = frameFit(document.documentElement.clientWidth, innerHeight);
    if (fit.w !== w) throw new Error('W ' + fit.w);
    screen.width = w; screen.height = h; screen.style.width = fit.cssW + 'px'; screen.style.height = fit.cssH + 'px';
    const img = new ImageData(b64(src), w, h);
    screen.getContext('2d').putImageData(img, 0, 0);
    if (!pres) pres = createPresenter(game, screen, 'area', true);
    pres.setMethod('area'); pres.frame(img); await raf(); pres.place();
    return { k: fit.k, info: pres.info() };
  },
  // способ WebGL: вырезка буфера #out (физ. пикс. [x0, x1) × [y0, y1))
  async gl(m, x0, y0, x1, y1) {
    pres.setMethod(m); await raf();
    const all = pres.read(), bw = pres.info().buf.w, w = x1 - x0, out = new Uint8ClampedArray(w * (y1 - y0) * 4);
    for (let y = y0; y < y1; y++) out.set(all.subarray((y * bw + x0) * 4, (y * bw + x1) * 4), (y - y0) * w * 4);
    return enc(out);
  },
  // способ браузера: #out скрыт, #screen с image-rendering r
  async browser(r) { pres.setMethod('pixelated'); screen.style.imageRendering = r; await raf(); return screen.getBoundingClientRect().toJSON(); },
  // PNG (data URL) → RGBA вырезки [ox, ox + w) × [oy, oy + h)
  async png(url, ox, oy, w, h) {
    const im = new Image(); im.src = url; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    return enc(g.getImageData(ox, oy, w, h).data);
  },
  // лист: rows — [{ label, cells: [{ label, w, h, rgba }] }], увеличение mag (ближайший сосед) → PNG base64
  sheet(title, rows, mag) {
    const pad = 6, top = 22, lh = 16, cols = rows[0].cells.length;
    const cw = Math.max(...rows.flatMap(r => r.cells.map(c => c.w))) * mag;
    const heights = rows.map(r => Math.max(...r.cells.map(c => c.h)) * mag + lh);
    const lw = 110, c = document.createElement('canvas');
    c.width = lw + cols * (cw + pad) + pad; c.height = top + heights.reduce((a, b) => a + b + pad, 0) + pad;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = '#333'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(title, pad, 16);
    let y = top;
    rows.forEach((r, i) => {
      g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.fillText(r.label, pad, y + lh + 14);
      r.cells.forEach((cell, j) => {
        const x = lw + pad + j * (cw + pad);
        g.fillStyle = '#ddd'; g.fillText(cell.label, x, y + 12);
        const t = document.createElement('canvas'); t.width = cell.w; t.height = cell.h;
        t.getContext('2d').putImageData(new ImageData(b64(cell.rgba), cell.w, cell.h), 0, 0);
        g.drawImage(t, x, y + lh, cell.w * mag, cell.h * mag);
      });
      y += heights[i] + pad;
    });
    return c.toDataURL('image/png').slice('data:image/png;base64,'.length);
  },
};
document.title = 'ready';
</script></body></html>`;

async function openPage(browser, vw, vh, dpr) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  await page.route(BASE + '/research55.html', r => r.fulfill({ contentType: 'text/html', body: PAGE }));
  await page.goto(BASE + '/research55.html');
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 });
  return page;
}

/** Вырезка кадра (x, y, w, h) способом m на открытой странице: RGBA физических пикселей и размер. */
async function cut(page, m, info, dpr, c) {
  const r = info.rect, S = (r.x1 - r.x0) / W, T = (r.y1 - r.y0) / H;
  const x0 = r.x0 + Math.floor(c.x * S), y0 = r.y0 + Math.floor(c.y * T), x1 = r.x0 + Math.ceil((c.x + c.w) * S), y1 = r.y0 + Math.ceil((c.y + c.h) * T);
  if (m === 'browser' || m === 'pixelated') {
    await page.evaluate(r => window.R.browser(r), m === 'browser' ? 'auto' : 'pixelated');
    // снимок в физических пикселях: клип в CSS-пикселях, кратных 4 (· 1,25 и · 1,5 — целые физические)
    const cx0 = Math.floor(x0 / dpr / 4) * 4, cy0 = Math.floor(y0 / dpr / 4) * 4, cx1 = Math.ceil(x1 / dpr / 4) * 4, cy1 = Math.ceil(y1 / dpr / 4) * 4;
    const png = await page.screenshot({ clip: { x: cx0, y: cy0, width: cx1 - cx0, height: cy1 - cy0 }, scale: 'device' });
    const rgba = await page.evaluate(a => window.R.png(...a), ['data:image/png;base64,' + png.toString('base64'), Math.round(x0 - cx0 * dpr), Math.round(y0 - cy0 * dpr), x1 - x0, y1 - y0]);
    return { w: x1 - x0, h: y1 - y0, rgba, x0, y0, S, T };
  }
  const rgba = await page.evaluate(a => window.R.gl(...a), [m, x0, y0, x1, y1]);
  return { w: x1 - x0, h: y1 - y0, rgba, x0, y0, S, T };
}

// ---------- 3. меры ----------
/** Кадр «тонкие линии»: чёрный, белые вертикальные линии в 1 пиксель с x = LX0 + 7j (все фазы относительно сетки экрана). */
const LX0 = 300, LSTEP = 7, LN = 60, LY = 200;
function linesFrame() {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let i = 3; i < d.length; i += 4) d[i] = 255;
  for (let j = 0; j < LN; j++) for (let y = 0; y < H; y++) { const o = (y * W + LX0 + LSTEP * j) * 4; d[o] = d[o + 1] = d[o + 2] = 255; }
  return Buffer.from(d.buffer).toString('base64');
}
/** Меры линии по строке вывода (зелёный канал / 255): масса (ширина линии на экране, физ. пикс.; идеал S), центр против
 *  идеального (дрожание положения при прокрутке), пик (мерцание яркости тонкой линии). */
function lineMeasures(row, x0, S) {
  const mass = [], err = [], peak = [];
  for (let j = 0; j < LN; j++) {
    const c = (LX0 + LSTEP * j + 0.5) * S; // идеальный центр линии от x0, физ. пикс.
    const a = Math.max(0, Math.floor(c - 3 * S)), b = Math.min(row.length - 1, Math.ceil(c + 3 * S));
    let m = 0, mx = 0, pk = 0;
    for (let x = a; x <= b; x++) { const v = row[x] / 255; m += v; mx += v * (x + 0.5); pk = Math.max(pk, v); }
    mass.push(m); err.push(m ? mx / m - c : NaN); peak.push(pk);
  }
  const r3 = v => Math.round(v * 1000) / 1000;
  return { S: r3(S), massMin: r3(Math.min(...mass)), massMax: r3(Math.max(...mass)), centerErrMax: r3(Math.max(...err.map(Math.abs))),
    peakMin: r3(Math.min(...peak)), peakMax: r3(Math.max(...peak)) };
}
/** Резкость вырезки: среднеквадратичный перепад яркости соседних пикселей (по x и y). */
function rmsGrad(rgba, w, h) {
  const d = Buffer.from(rgba, 'base64'), L = i => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  let s = 0, n = 0;
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const i = (y * w + x) * 4, gx = L(i + 4) - L(i), gy = L(i + w * 4) - L(i);
    s += gx * gx + gy * gy; n++;
  }
  return Math.sqrt(s / n);
}

async function render(browser) {
  const frames = Object.fromEntries(Object.keys(CROPS).map(n => [n, readFileSync(join(WORK, 'frames', `${n}.rgba`)).toString('base64')]));
  const lines = linesFrame();
  const sheets = {}; // screen → dpr → rows
  const measures = { lines: [], sharp: [] };
  mkdirSync(join(WORK, 'sheets'), { recursive: true });
  for (const dpr of DPRS) for (const K of KS) {
    const page = await openPage(browser, K.vw, K.vh, dpr);
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    for (const [n, c] of Object.entries(CROPS)) {
      const { info } = await page.evaluate(a => window.R.show(...a), [frames[n], W, H]);
      if (info.path !== 'webgl') throw new Error('не WebGL: ' + JSON.stringify(info));
      const cells = [];
      for (const m of METHODS) cells.push({ m, ...(await cut(page, m, info, dpr, c)) });
      const s = cells[0].S;
      const g0 = rmsGrad(cells.find(x => x.m === 'nearest').rgba, cells[0].w, cells[0].h);
      measures.sharp.push({ screen: n, k: K.k, dpr, s: Math.round(s * 1000) / 1000, ...Object.fromEntries(cells.map(x => [x.m, Math.round(rmsGrad(x.rgba, x.w, x.h) / g0 * 100) / 100])) });
      ((sheets[n] ??= {})[dpr] ??= []).push({ label: `k ${K.k} · ${dpr} = ${(Math.round(s * 100) / 100).toString().replace('.', ',')}`, cells: cells.map(x => ({ label: x.m, w: x.w, h: x.h, rgba: x.rgba })) });
    }
    // линии: строка LY, вся ширина кадра
    const { info } = await page.evaluate(a => window.R.show(...a), [lines, W, H]);
    const row = {};
    for (const m of METHODS) {
      const cc = await cut(page, m, info, dpr, { x: 0, y: LY, w: W, h: 1 });
      const d = Buffer.from(cc.rgba, 'base64'), g = new Float64Array(cc.w);
      for (let x = 0; x < cc.w; x++) g[x] = d[x * 4 + 1];
      row[m] = lineMeasures(g, 0, cc.S);
    }
    measures.lines.push({ k: K.k, dpr, row });
    if (errs.length) throw new Error(errs.join('\n'));
    await page.context().close();
    console.log(`k ${K.k} dpr ${dpr}: готово`);
  }
  // листы: на экран и dpr — строки k, столбцы способы; увеличение — чтобы физические пиксели были видны
  const sp = await openPage(browser, 800, 600, 1);
  for (const [n, byDpr] of Object.entries(sheets)) for (const [dpr, rows] of Object.entries(byDpr)) {
    const png = await sp.evaluate(a => window.R.sheet(...a), [`${n}: вырезка ${CROPS[n].w}×${CROPS[n].h} кадра, физ. пиксели ×2 (ближайший сосед); dpr ${dpr}`, rows, 2]);
    writeFileSync(join(WORK, 'sheets', `${n}-dpr${dpr}.png`), Buffer.from(png, 'base64'));
  }
  await sp.context().close();
  writeFileSync(join(WORK, 'measures.json'), JSON.stringify(measures, null, 1));
}

/** Кадры целиком — PNG для глаз (без увеличения), с рамкой вырезки. */
async function framesPng(browser) {
  const sp = await openPage(browser, 800, 600, 1);
  for (const [n, c] of Object.entries(CROPS)) {
    const d = readFileSync(join(WORK, 'frames', `${n}.rgba`));
    for (let x = c.x - 1; x <= c.x + c.w; x++) for (const y of [c.y - 1, c.y + c.h]) { const o = (y * W + x) * 4; d[o] = 255; d[o + 1] = d[o + 2] = 0; }
    for (let y = c.y - 1; y <= c.y + c.h; y++) for (const x of [c.x - 1, c.x + c.w]) { const o = (y * W + x) * 4; d[o] = 255; d[o + 1] = d[o + 2] = 0; }
    const png = await sp.evaluate(a => window.R.sheet(...a), [`${n} (красное — вырезка)`, [{ label: '', cells: [{ label: '', w: W, h: H, rgba: d.toString('base64') }] }], 1]);
    writeFileSync(join(WORK, 'frames', `${n}.png`), Buffer.from(png, 'base64'));
  }
  await sp.context().close();
}

function manifest() {
  const files = [];
  const walk = d => { for (const f of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const p = join(d, f.name); if (f.isDirectory()) walk(p); else files.push({ path: relative(join(WORK, '..', '..'), p), sha256: sha(readFileSync(p)) }); } };
  walk(WORK);
  writeFileSync(join(OUT, 'research-manifest.json'), JSON.stringify({ root: 'work/', script: 'stages/55-scale-filter/src/research.mjs', files }, null, 1) + '\n');
}

const mode = process.argv[2] ?? 'all';
const server = await startServer();
const browser = await chromium.launch();
try {
  if (mode === 'capture' || !existsSync(join(WORK, 'frames', 'realm.rgba'))) await capture(browser);
  await framesPng(browser);
  if (mode !== 'capture') { await render(browser); manifest(); }
} finally {
  await browser.close();
  stopServer(server);
}
