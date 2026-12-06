// Этап 55, кусок 1: вывод кадра на /play.html холстом #out (WebGL, src/app/present.ts) — пиксели против эталона на TS
// (src/app/scale.ts scaleRef), буфер в физических пикселях, переключатель способа, запасной путь без WebGL, потеря контекста,
// ввод при devicePixelRatio ≠ 1 на k 1,2–2,4, полный экран, ?classic без #out; кусок 3 — два окна × два dpr со снимками,
// смена размера и полный экран без перезагрузки, классика и лаборатория при dpr 1,5. WebGL headless Chromium — программный (SwiftShader): без
// ?softgl страница уходит на запасной путь (present.ts), поэтому спеки пути WebGL просят ?softgl; без него — свой тест.
// Запуск: npx playwright test -c playwright.scale55.config.ts
import { expect, test, type Browser, type Page } from '@playwright/test';
import { scaleRef, type DevRect } from '../../src/app/scale.ts';
import { ready } from './helpers/wait.ts';

type Info = { method: string; path: string; buf: { w: number; h: number }; dpr: number; rect: DevRect | null; renderer: string; soft: boolean };
const info = (page: Page) => page.evaluate(() => (window as never as { __theo: { scale(): Info | null } }).__theo.scale());

/** Новая вкладка: окно vw × vh CSS-пикс., devicePixelRatio dpr; /play.html?mute&<q>; меню готово к вводу. */
async function open(browser: Browser, vw: number, vh: number, dpr: number, q: string, init?: () => void): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  if (init) await page.addInitScript(init);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  (page as never as { errors: string[] }).errors = errors;
  await page.goto(`/play.html?mute&${q}`);
  await ready(page);
  return page;
}
const errorsOf = (page: Page) => (page as never as { errors: string[] }).errors;

/** В одном вызове страницы (тот же кадр): RGBA #screen (W×600) и пиксели #out (буфер, строки сверху вниз). */
async function grab(page: Page) {
  const r = await page.evaluate(() => {
    const c = document.getElementById('screen') as HTMLCanvasElement, d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let s = '';
    for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000)); // число: кусок
    const t = (window as never as { __theo: { scale(): Info; outPixels(): string | null } }).__theo;
    return { sw: c.width, sh: c.height, src: btoa(s), out: t.outPixels(), info: t.scale() };
  });
  return { ...r, src: new Uint8Array(Buffer.from(r.src, 'base64')), out: r.out === null ? null : new Uint8Array(Buffer.from(r.out, 'base64')) };
}

/** Сколько пикселей отличаются больше чем на tol хотя бы по одному каналу RGB; наибольшее отличие. */
function diff(a: Uint8Array, b: Uint8Array, tol: number): { n: number; max: number } {
  let n = 0, max = 0;
  for (let i = 0; i < a.length; i += 4) { // число: RGBA
    let m = 0;
    for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(a[i + c] - b[i + c])); // число: RGB
    if (m > tol) n++;
    max = Math.max(max, m);
  }
  return { n, max };
}

/** Кадр не пустой (меню нарисовано): ненулевых пикселей много. */
const lit = (d: Uint8Array) => { let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] | d[i + 1] | d[i + 2]) n++; return n; }; // число: RGBA

// целый масштаб k · dpr: пиксели #out = кадр, увеличенный ближайшим соседом, точно (и area, и nearest)
for (const V of [
  { vw: 1600, vh: 1200, dpr: 1, k: 2, s: 2 }, // число: окно 4:3, k 2
  { vw: 800, vh: 600, dpr: 2, k: 1, s: 2 }, // число: k 1, dpr 2
  { vw: 800, vh: 600, dpr: 3, k: 1, s: 3 }, // число: k 1, dpr 3
] as const) {
  test(`целый масштаб: окно ${V.vw}×${V.vh}, dpr ${V.dpr} (k ${V.k}) — #out = кадр ×${V.s} ближайшим соседом, точно`, async ({ browser }) => {
    for (const m of ['area', 'nearest']) {
      const page = await open(browser, V.vw, V.vh, V.dpr, `web&softgl&scale=${m}`);
      expect(await page.evaluate(() => (window as never as { __theo: { frame(): { k: number } } }).__theo.frame().k)).toBe(V.k); // логический k — как был
      const g = await grab(page);
      expect(g.info).toMatchObject({ method: m, path: 'webgl', buf: { w: V.vw * V.dpr, h: V.vh * V.dpr }, dpr: V.dpr });
      expect(g.info.rect).toEqual({ x0: 0, y0: 0, x1: g.sw * V.s, y1: g.sh * V.s });
      expect(lit(g.src)).toBeGreaterThan(10000); // число: меню нарисовано
      const ref = scaleRef('nearest', g.src, g.sw, g.sh, g.info.rect!, g.info.buf.w, g.info.buf.h);
      expect(diff(g.out!, ref, 0)).toEqual({ n: 0, max: 0 });
      expect(errorsOf(page)).toEqual([]);
      await page.context().close();
    }
  });
}

// дробный масштаб: area — усреднение по площади (эталон scaleRef) ±2 на канал; буфер — физический размер
for (const V of [
  { vw: 1920, vh: 1080, dpr: 1 }, // число: k 1,8
  { vw: 1280, vh: 720, dpr: 1.5 }, // число: k 1,2 · dpr 1,5 = 1,8
  { vw: 1536, vh: 864, dpr: 1.25 }, // число: k 1,44 · 1,25 = 1,8
  { vw: 1280, vh: 720, dpr: 1.25 }, // число: k 1,2 · 1,25 = 1,5
] as const) {
  test(`дробный масштаб: окно ${V.vw}×${V.vh}, dpr ${V.dpr} — area = усреднение по площади ±2, буфер ${V.vw * V.dpr}×${V.vh * V.dpr}`, async ({ browser }) => {
    const page = await open(browser, V.vw, V.vh, V.dpr, 'web&softgl&scale=area');
    const g = await grab(page);
    expect(g.info).toMatchObject({ method: 'area', path: 'webgl', buf: { w: Math.round(V.vw * V.dpr), h: Math.round(V.vh * V.dpr) } });
    const r = g.info.rect!;
    expect(r.y0).toBe(0); expect(r.y1).toBe(g.info.buf.h); // кадр на всю высоту
    expect(Math.abs((r.x0 + r.x1) - g.info.buf.w)).toBeLessThanOrEqual(1); // по центру ширины
    const ref = scaleRef('area', g.src, g.sw, g.sh, r, g.info.buf.w, g.info.buf.h);
    const d = diff(g.out!, ref, 2); // число: допуск на канал (точность выборки GPU)
    expect(d.n).toBe(0);
    // не ближайший сосед (смешение на границах текселей есть)
    expect(diff(g.out!, scaleRef('nearest', g.src, g.sw, g.sh, r, g.info.buf.w, g.info.buf.h), 2).n).toBeGreaterThan(10000); // число: много пикселей
    expect(errorsOf(page)).toEqual([]);
    await page.context().close();
  });
}

test('переключатель: способы, «как раньше» — #out скрыт и #screen pixelated, выбор переживает перезагрузку, фокус — не на списке; ?scale= не пишет', async ({ browser }) => {
  const page = await open(browser, 1280, 720, 1, 'web&softgl'); // число: окно
  const sel = page.locator('#sel-scale');
  await expect(sel).toHaveValue('area'); // по умолчанию — SCALE.method
  expect(await sel.locator('option').allTextContents()).toEqual(['Сглаживание: ровные пиксели', 'Сглаживание: линейное',
    'Сглаживание: бикубическое', 'Без сглаживания: ближайший сосед', 'Чёткие пиксели (как раньше)']);
  // список — в строке кнопок под кадром
  expect(await sel.evaluate(s => s.parentElement?.id)).toBe('page-buttons');
  await expect(page.locator('#out')).toBeVisible();
  expect(await info(page)).toMatchObject({ method: 'area', path: 'webgl' });
  const rendering = () => page.locator('#screen').evaluate(c => getComputedStyle(c).imageRendering);
  const focusIsSel = () => page.evaluate(() => document.activeElement?.id === 'sel-scale');

  await sel.selectOption('pixelated');
  expect(await info(page)).toMatchObject({ method: 'pixelated', path: 'pixelated' });
  await expect(page.locator('#out')).toBeHidden();
  expect(await rendering()).toBe('pixelated');
  expect(await focusIsSel()).toBe(false);
  await page.reload(); await ready(page);
  await expect(sel).toHaveValue('pixelated');
  expect(await info(page)).toMatchObject({ method: 'pixelated', path: 'pixelated' });
  await expect(page.locator('#out')).toBeHidden();

  for (const m of ['bicubic', 'bilinear', 'nearest', 'area']) {
    await sel.selectOption(m);
    expect(await info(page)).toMatchObject({ method: m, path: 'webgl' });
    await expect(page.locator('#out')).toBeVisible();
    expect(await focusIsSel()).toBe(false);
    const g = await grab(page);
    expect(lit(g.out!)).toBeGreaterThan(10000); // число: кадр нарисован
  }
  await sel.selectOption('bicubic');
  await page.reload(); await ready(page);
  await expect(sel).toHaveValue('bicubic');
  // ?scale= перекрывает сохранённое и в хранилище не пишет
  await page.goto('/play.html?mute&web&softgl&scale=nearest'); await ready(page);
  await expect(sel).toHaveValue('nearest');
  expect(await page.evaluate(() => localStorage.getItem('theocracy.scale'))).toBe('bicubic');
  // мусор в хранилище — способ по умолчанию
  await page.evaluate(() => localStorage.setItem('theocracy.scale', 'чепуха'));
  await page.goto('/play.html?mute&web&softgl'); await ready(page);
  await expect(sel).toHaveValue('area');
  expect(errorsOf(page)).toEqual([]);
  await page.context().close();
});

test('без WebGL: #out скрыт, #screen со сглаживанием браузера, меню щёлкается; потеря контекста — запасной путь и обратно', async ({ browser }) => {
  const nogl = () => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string, ...a: unknown[]) {
      return /webgl/.test(id) ? null : (orig as (...x: unknown[]) => unknown).call(this, id, ...a);
    } as typeof orig;
  };
  let page = await open(browser, 1280, 720, 1, 'web', nogl); // число: окно
  expect(await info(page)).toMatchObject({ method: 'area', path: 'fallback' });
  await expect(page.locator('#out')).toBeHidden();
  expect(await page.locator('#screen').evaluate(c => getComputedStyle(c).imageRendering)).toBe('auto');
  expect(await page.evaluate(() => (window as never as { __theo: { outPixels(): unknown } }).__theo.outPixels())).toBeNull();
  const b = (await page.locator('#screen').boundingBox())!, w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  await page.mouse.move(b.x + (60 + (w - 800) / 2 + 0.5) * b.width / w, b.y + 261.5 * b.height / 600); // число: Prophecy (картинка по центру)
  await page.mouse.down(); await page.mouse.up();
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
  expect(errorsOf(page)).toEqual([]);
  await page.context().close();

  // потеря контекста WebGL (WEBGL_lose_context): запасной путь; восстановление — снова WebGL, кадр на месте
  page = await open(browser, 1280, 720, 1, 'web&softgl'); // число: окно
  await page.evaluate(() => {
    const gl = (document.getElementById('out') as HTMLCanvasElement).getContext('webgl2')!;
    (window as never as { __lose: WEBGL_lose_context }).__lose = gl.getExtension('WEBGL_lose_context')!;
    (window as never as { __lose: WEBGL_lose_context }).__lose.loseContext();
  });
  await expect.poll(async () => (await info(page))!.path).toBe('fallback');
  await expect(page.locator('#out')).toBeHidden();
  await page.evaluate(() => (window as never as { __lose: WEBGL_lose_context }).__lose.restoreContext());
  await expect.poll(async () => (await info(page))!.path).toBe('webgl');
  await expect(page.locator('#out')).toBeVisible();
  const g = await grab(page);
  expect(diff(g.out!, scaleRef('area', g.src, g.sw, g.sh, g.info.rect!, g.info.buf.w, g.info.buf.h), 2).n).toBe(0); // число: допуск
  expect(errorsOf(page)).toEqual([]);
  await page.context().close();
});

test('программный WebGL без ?softgl — запасной путь (сглаживание браузера), игра идёт', async ({ browser }) => {
  const page = await open(browser, 1280, 720, 1, 'web'); // число: окно
  const i = (await info(page))!;
  expect(i.soft).toBe(true); // headless Chromium — SwiftShader
  expect(i.renderer).toMatch(/SwiftShader/);
  expect(i).toMatchObject({ method: 'area', path: 'fallback' });
  await expect(page.locator('#out')).toBeHidden();
  expect(await page.locator('#screen').evaluate(c => getComputedStyle(c).imageRendering)).toBe('auto');
  expect(errorsOf(page)).toEqual([]);
  await page.context().close();
});

// ввод при dpr ≠ 1 (критерий 6): точка мыши на экране → та же точка игры; кадр #out — на месте #screen (меньше физического пикселя)
for (const dpr of [1.25, 1.5]) { // число: devicePixelRatio
  test(`ввод при dpr ${dpr}: точка мыши → та же точка игры при k 1,2; 1,5; 1,8; 2,0; 2,4 (и 1,25 — окно 1:1); кадр #out — на месте #screen`, async ({ browser }) => {
    // окна 16:9 высотой 720 / 900 / 1080 / 1200 / 1440 — k 1,2; 1,5; 1,8; 2,0; 2,4 (критерий 1); 1000×1000 — кадр 800, k 1,25
    for (const V of [{ vw: 1280, vh: 720, k: 1.2 }, { vw: 1600, vh: 900, k: 1.5 }, { vw: 1920, vh: 1080, k: 1.8 }, { vw: 2134, vh: 1200, k: 2 },
      { vw: 2560, vh: 1440, k: 2.4 }, { vw: 1000, vh: 1000, k: 1.25 }]) { // число: окна и их k
      const page = await open(browser, V.vw, V.vh, dpr, 'web&softgl');
      expect(await page.evaluate(() => (window as never as { __theo: { frame(): { k: number } } }).__theo.frame().k)).toBeCloseTo(V.k, 3); // число: точность k
      const b = (await page.locator('#screen').boundingBox())!, w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
      const r = (await info(page))!.rect!;
      for (const [e, f] of [[r.x0, b.x], [r.y0, b.y], [r.x1, b.x + b.width], [r.y1, b.y + b.height]]) expect(Math.abs(e - f * dpr)).toBeLessThanOrEqual(0.5); // число: полпикселя
      for (const [x, y] of [[0, 0], [w - 1, 599], [400, 100], [w >> 1, 300], [123, 457]]) { // число: точки кадра
        // clientX/Y событий мыши Chromium — целые CSS-пиксели (дробное отбрасывается): точка — целая, внутри пикселя кадра
        const px = Math.ceil(b.x + x * b.width / w + 0.01), py = Math.ceil(b.y + y * b.height / 600 + 0.01); // число: высота кадра; зазор от границы
        expect(px).toBeLessThan(b.x + (x + 1) * b.width / w); expect(py).toBeLessThan(b.y + (y + 1) * b.height / 600); // число: то же
        await page.mouse.move(px, py);
        await expect.poll(() => page.evaluate(() => (window as never as { theo: { rawPointer(): unknown } }).theo.rawPointer())).toEqual({ x, y });
      }
      expect(errorsOf(page)).toEqual([]);
      await page.context().close();
    }
  });
}

test('полный экран: #out — весь экран, способ и путь те же, буфер — физический размер', async ({ browser }) => {
  const page = await open(browser, 1280, 720, 1.5, 'web&softgl&scale=bicubic'); // число: окно, dpr
  await page.keyboard.press('Alt+Enter');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id ?? null)).toBe('game');
  const ob = (await page.locator('#out').boundingBox())!;
  expect([ob.x, ob.y, ob.width, ob.height]).toEqual([0, 0, 1280, 720]); // число: экран
  await expect.poll(async () => (await info(page))!.buf).toEqual({ w: 1920, h: 1080 }); // число: 1280 · 1,5 × 720 · 1,5
  expect(await info(page)).toMatchObject({ method: 'bicubic', path: 'webgl' });
  const g = await grab(page);
  expect(lit(g.out!)).toBeGreaterThan(10000); // число: кадр нарисован
  await page.keyboard.press('Alt+Enter');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
  expect(await info(page)).toMatchObject({ method: 'bicubic', path: 'webgl' });
  expect(errorsOf(page)).toEqual([]);
  await page.context().close();
});

test('?classic: #out и переключателя нет, кадр 800×600 pixelated, как до этапа', async ({ browser }) => {
  const page = await open(browser, 1280, 720, 1, 'classic'); // число: окно
  await expect(page.locator('#out')).toHaveCount(0);
  await expect(page.locator('#sel-scale')).toHaveCount(0);
  expect(await info(page)).toBeNull();
  const b = (await page.locator('#screen').boundingBox())!;
  expect([b.width, b.height]).toEqual([800, 600]); // число: CSS прежний
  expect(await page.locator('#screen').evaluate(c => getComputedStyle(c).imageRendering)).toBe('pixelated');
  expect(errorsOf(page)).toEqual([]);
  await page.context().close();
});

// Критерий 7: снимки и сверки ровно «два окна × два devicePixelRatio» одним тестом — путь WebGL (?softgl), способ по умолчанию
// (area): буфер #out — физический размер, кадр на всю высоту, пиксели = эталон усреднения по площади ±2; снимок страницы в
// физических пикселях — вложением отчёта (глазами).
test('два окна × два dpr: буфер в физических пикселях, area = эталон ±2, снимки во вложениях', async ({ browser }, ti) => {
  for (const V of [{ vw: 1280, vh: 720 }, { vw: 1920, vh: 1080 }]) for (const dpr of [1, 1.5]) { // число: окна и dpr
    const page = await open(browser, V.vw, V.vh, dpr, 'web&softgl');
    const g = await grab(page);
    expect(g.info).toMatchObject({ method: 'area', path: 'webgl', dpr, buf: { w: V.vw * dpr, h: V.vh * dpr } });
    expect(g.sw).toBe(1066); // число: кадр 16:9
    const r = g.info.rect!;
    expect([r.y0, r.y1]).toEqual([0, V.vh * dpr]);
    expect(diff(g.out!, scaleRef('area', g.src, g.sw, g.sh, r, g.info.buf.w, g.info.buf.h), 2).n).toBe(0); // число: допуск
    await ti.attach(`${V.vw}x${V.vh}-dpr${dpr}.png`, { body: await page.screenshot({ scale: 'device' }), contentType: 'image/png' });
    expect(errorsOf(page)).toEqual([]);
    await page.context().close();
  }
});

// Критерий 2: смена размера окна и полный экран без перезагрузки — буфер #out следует за размером, способ сохраняется,
// пиксели — эталон (area ±2) после каждой смены.
test('смена размера окна и полный экран без перезагрузки: буфер следует, способ сохраняется', async ({ browser }) => {
  const dpr = 1.5; // число: dpr
  const page = await open(browser, 1280, 720, dpr, 'web&softgl'); // число: окно
  const sel = page.locator('#sel-scale');
  const check = async (vw: number, vh: number, m: string) => {
    await expect.poll(async () => (await info(page))!.buf).toEqual({ w: Math.round(vw * dpr), h: Math.round(vh * dpr) });
    expect(await info(page)).toMatchObject({ method: m, path: 'webgl' });
    await expect(sel).toHaveValue(m);
    const ob = (await page.locator('#out').boundingBox())!;
    expect([ob.width, ob.height]).toEqual([vw, vh]);
    if (m !== 'area') return;
    const g = await grab(page);
    expect(g.info.rect!.y1 - g.info.rect!.y0).toBe(Math.round(vh * dpr)); // кадр на всю высоту
    expect(diff(g.out!, scaleRef('area', g.src, g.sw, g.sh, g.info.rect!, g.info.buf.w, g.info.buf.h), 2).n).toBe(0); // число: допуск
  };
  await sel.selectOption('bicubic');
  await check(1280, 720, 'bicubic'); // число: окно
  await page.setViewportSize({ width: 1000, height: 800 }); // число: окно 5:4 — кадр 800, k 1,25
  await expect(page.locator('#state')).toHaveAttribute('data-frame-w', '800'); // число: ширина кадра
  await check(1000, 800, 'bicubic'); // число: окно
  await sel.selectOption('area');
  await page.setViewportSize({ width: 1700, height: 900 }); // число: окно — кадр 1132, k 1,5
  await expect(page.locator('#state')).toHaveAttribute('data-frame-w', '1132'); // число: чётное_вниз(600 · 1700 / 900)
  await check(1700, 900, 'area'); // число: окно
  await page.keyboard.press('Alt+Enter');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id ?? null)).toBe('game');
  await check(1700, 900, 'area'); // число: экран headless — окно
  await page.keyboard.press('Alt+Enter');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
  await page.setViewportSize({ width: 1280, height: 720 }); // число: окно
  await check(1280, 720, 'area'); // число: окно
  expect(await page.evaluate(() => localStorage.getItem('theocracy.scale'))).toBe('area');
  expect(errorsOf(page)).toEqual([]);
  await page.context().close();
});

// Критерий 5: классика (?classic) и лаборатория (/) — без вывода этапа 55 и при dpr ≠ 1: холста #out и списка нет, кадр
// 800×600 CSS, pixelated (классика) — как до этапа.
test('классика и лаборатория при dpr 1,5: нет canvas#out и списка, кадр 800×600', async ({ browser }) => {
  const page = await open(browser, 1280, 720, 1.5, 'classic'); // число: окно, dpr
  await expect(page.locator('canvas#out')).toHaveCount(0);
  await expect(page.locator('#sel-scale')).toHaveCount(0);
  expect(await page.locator('canvas').count()).toBe(1); // только #screen
  const b = (await page.locator('#screen').boundingBox())!;
  expect([b.width, b.height]).toEqual([800, 600]); // число: CSS прежний
  expect(await page.locator('#screen').evaluate(c => [(c as HTMLCanvasElement).width, (c as HTMLCanvasElement).height, getComputedStyle(c).imageRendering])).toEqual([800, 600, 'pixelated']); // число: буфер
  expect(errorsOf(page)).toEqual([]);
  // лаборатория: вид-кадр (canvas#frame 800×600); у лаборатории свой div#out — холста вывода этапа 55 нет
  await page.goto('/?view=menu&state=init');
  const c = page.locator('canvas#frame');
  await expect(c).toHaveAttribute('data-screen', /./, { timeout: 60_000 });
  await expect(page.locator('canvas#out')).toHaveCount(0);
  await expect(page.locator('#sel-scale')).toHaveCount(0);
  expect(await c.evaluate(el => [(el as HTMLCanvasElement).width, (el as HTMLCanvasElement).height])).toEqual([800, 600]); // число: кадр
  expect(await page.evaluate(() => (window as never as { __theo?: unknown }).__theo ?? null)).toBeNull();
  expect(errorsOf(page)).toEqual([]);
  await page.context().close();
});

// Кусок 3: «как раньше» (pixelated) текстуру не грузит, хотя WebGL есть; переход на способ WebGL — сразу текущий кадр.
test('pixelated при WebGL: кадр в текстуру не грузится; смена способа на area — текущий кадр (эталон ±2)', async ({ browser }) => {
  const count = () => {
    const w = window as never as { __tex: number };
    w.__tex = 0;
    const G = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
    for (const name of ['texSubImage2D', 'texImage2D']) { const f = G[name]; G[name] = function (this: unknown, ...a: unknown[]) { w.__tex++; return f.apply(this, a); }; }
  };
  const page = await open(browser, 1280, 720, 1, 'web&softgl&scale=pixelated', count); // число: окно
  expect(await info(page)).toMatchObject({ method: 'pixelated', path: 'pixelated' });
  const b = (await page.locator('#screen').boundingBox())!;
  for (let i = 0; i < 5; i++) await page.mouse.move(b.x + 100 + 40 * i, b.y + 200); // число: курсор игры — новые кадры
  await expect.poll(() => page.evaluate(() => (window as never as { theo: { rawPointer(): { x: number } | null } }).theo.rawPointer()?.x ?? -1)).toBeGreaterThan(200); // число: кадр с курсором дошёл
  expect(await page.evaluate(() => (window as never as { __tex: number }).__tex)).toBe(0);
  await page.locator('#sel-scale').selectOption('area');
  const g = await grab(page);
  expect(g.info).toMatchObject({ method: 'area', path: 'webgl' });
  expect(diff(g.out!, scaleRef('area', g.src, g.sw, g.sh, g.info.rect!, g.info.buf.w, g.info.buf.h), 2).n).toBe(0); // число: допуск
  expect(errorsOf(page)).toEqual([]);
  await page.context().close();
});
