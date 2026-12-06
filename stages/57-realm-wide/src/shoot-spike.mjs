// Этап 57, спайк: снимки вариантов заполнителя боков Realm (?realmfill=) на /play.html и проверка ввода.
// Нужен дев-сервер порта (свой порт): cd port && npx vite --port 5192 --strictPort
// Запуск: node stages/57-realm-wide/src/shoot-spike.mjs [http://localhost:5192]
// Снимки — /home/vscode/workspace/theocracy/work/57-realm-wide/spike/ (не в git); манифест — stages/57-realm-wide/out/spike-manifest.json.
// Проверяет (бросает при расхождении): середина кадра на canvas та же при любом варианте, бока не чёрные (кроме black) и не
// меняются при открытом окне Realm; правый щелчок по заполнителю — ничего, по своей провинции — вход; полный экран (Alt+Enter)
// перестраивает кадр, заполнитель остаётся.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const { chromium } = createRequire(join(repo, 'port/package.json'))('@playwright/test');
const BASE = process.argv[2] ?? 'http://localhost:5192';
const OUT = '/home/vscode/workspace/theocracy/work/57-realm-wide/spike';
const MANIFEST = join(here, '../out/spike-manifest.json');
const VARIANTS = ['black', 'stone', 'mirror', 'smear', 'frame', 'border', 'wide', 'wide-split'];
const WIDE = new Set(['wide', 'wide-split']);
const WINDOWS = [{ vw: 1280, vh: 720, W: 1066 }, { vw: 1920, vh: 1080, W: 1066 }, { vw: 2560, vh: 1080, W: 1422 }];
mkdirSync(OUT, { recursive: true });

const fail = m => { throw new Error(m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function poll(f, ok, what, ms = 60_000) {
  const t0 = Date.now();
  for (;;) { const v = await f(); if (ok(v)) return v; if (Date.now() - t0 > ms) fail(`${what}: ${JSON.stringify(v)}`); await wait(200); }
}
const screenOf = page => page.locator('#state').getAttribute('data-screen');
const shell = page => page.evaluate(() => window.__theo.shell());
const canvasW = page => page.locator('#screen').evaluate(c => c.width);
async function pt(page, x, y) {
  const b = await page.locator('#screen').boundingBox(), w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 };
}
async function move(page, x, y) { const p = await pt(page, x, y); await page.mouse.move(p.x, p.y); }
async function clickAt(page, x, y, { pic = false, button = 'left' } = {}) {
  const w = await canvasW(page);
  await move(page, pic ? x + (w - 800) / 2 : x, y); await wait(150);
  await page.mouse.down({ button }); await wait(100); await page.mouse.up({ button }); await wait(250);
}
/** Хэш столбцов canvas [x0, x1) и доля не чёрных пикселей. */
const cols = (page, x0, x1, y0 = 0, y1 = 600) => page.locator('#screen').evaluate((c, [a, b, t, u]) => {
  const d = c.getContext('2d').getImageData(a, t, b - a, u - t).data;
  let lit = 0, h = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i] | d[i + 1] | d[i + 2]) lit++; h = (Math.imul(h, 31) + (d[i] << 16 | d[i + 1] << 8 | d[i + 2])) | 0; }
  return { lit: lit / (d.length / 4), h };
}, [x0, x1, y0, y1]);
const setFill = async (page, v) => { await page.selectOption('#sel-realmfill', v); await wait(400); };

const shots = [];
const timings = [];
async function shot(page, name) {
  const p = join(OUT, `${name}.png`);
  await page.screenshot({ path: p });
  shots.push(p);
  console.log('снимок', p);
}

const browser = await chromium.launch();
try {
  for (const V of WINDOWS) {
    const page = await browser.newPage({ viewport: { width: V.vw, height: V.vh } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(`${BASE}/play.html?mute&web&realmfill=frame`);
    await poll(() => screenOf(page), s => s === 'menu', 'меню');
    if (await page.locator('#sel-realmfill').inputValue() !== 'frame') fail('?realmfill=frame не выбран в списке');
    const W = await canvasW(page), cx = (W - 800) / 2;
    if (W !== V.W) fail(`W ${W} ≠ ${V.W}`);
    // меню: заполнитель чёрный при любом варианте (спайк — только Realm)
    if ((await cols(page, 0, cx)).lit !== 0) fail('меню: бока не чёрные');
    await clickAt(page, 60, 261, { pic: true }); // Prophecy
    await poll(() => screenOf(page), s => s === 'intro', 'заставка');
    await clickAt(page, 464, 537, { pic: true }); // Ok заставки
    await poll(() => screenOf(page), s => s === 'game', 'провинция');
    await move(page, W >> 1, 300); await wait(300);
    await page.keyboard.press('Escape');
    await poll(() => screenOf(page), s => s === 'realm', 'Realm');
    await move(page, cx + 400, 300); await wait(300);
    // ?realmfill=frame подхвачен страницей: бока не чёрные
    if ((await cols(page, 0, cx)).lit < 0.4) fail('?realmfill=frame: бока чёрные');
    let mid0 = null;
    for (const v of VARIANTS) {
      await setFill(page, v);
      const m = await cols(page, cx, cx + 800), l = await cols(page, 0, cx), r = await cols(page, cx + 800, W);
      const band = WIDE.has(v) ? [30, 576] : [0, 600]; // wide: полосы с кнопками (подсветка фокуса) — не бока, сверяем камень
      const lb = await cols(page, 0, cx, ...band), rb = await cols(page, cx + 800, W, ...band);
      if (WIDE.has(v)) { // заход 2: середина своя (края переписаны); побайтно сердцевину сверяет юнит-тест (тут Realm живёт — отряды идут)
        if ((await cols(page, cx + 100, cx + 700)).lit < 0.9) fail(`${v}: сердцевина карты пустая`);
      } else if (mid0 === null) mid0 = m.h; else if (m.h !== mid0) fail(`${v}: середина кадра другая`);
      if (v === 'black' ? l.lit + r.lit !== 0 : l.lit < 0.4 || r.lit < 0.4) fail(`${v}: бока ${l.lit} / ${r.lit}`);
      await shot(page, `realm-${v}-${V.vw}x${V.vh}`);
      // окно Realm (Settings — кнопка полосы 0x85, 3): бока те же; снимок окна — при 1920×1080 у всех, иначе у frame/border/wide
      await clickAt(page, 0x85 + 11, 3 + 11, { pic: v !== 'wide-split' }); // wide-split: левая часть полосы — у левого края окна
      await poll(() => shell(page), s => !!s.realmPanels?.settings, `${v}: окно Settings`, 10_000);
      await move(page, cx + 400, 590); await wait(300);
      const l2 = await cols(page, 0, cx, ...band), r2 = await cols(page, cx + 800, W, ...band);
      if (l2.h !== lb.h || r2.h !== rb.h) fail(`${v}: бока изменились при окне Settings`);
      if (V.vw === 1920 || v === 'frame' || v === 'border' || WIDE.has(v)) await shot(page, `realm-${v}-settings-${V.vw}x${V.vh}`);
      await page.keyboard.press('Escape'); await wait(400);
      await poll(() => shell(page), s => !s.realmPanels?.settings, `${v}: окно закрыто`, 10_000);
      await move(page, cx + 400, 300); await wait(200);
      if (WIDE.has(v)) { // окно Diplomacy (кнопка 0xe1, 3) — бока те же; закрыть — Close окна
        await clickAt(page, 0xe1 + 11, 3 + 11, { pic: v !== 'wide-split' });
        await poll(() => shell(page), s => !!s.realmPanels?.diplomacy, `${v}: окно Diplomacy`, 10_000);
        await move(page, cx + 400, 590); await wait(300);
        const l3 = await cols(page, 0, cx, ...band), r3 = await cols(page, cx + 800, W, ...band);
        if (l3.h !== lb.h || r3.h !== rb.h) fail(`${v}: бока изменились при окне Diplomacy`);
        await shot(page, `realm-${v}-diplomacy-${V.vw}x${V.vh}`);
        await clickAt(page, 398, 462, { pic: true }); // Close
        await poll(() => shell(page), s => !s.realmPanels?.diplomacy, `${v}: Diplomacy закрыто`, 10_000);
        await move(page, cx + 400, 300); await wait(200);
      }
    }
    // заход 3: камень боков wide-split — синтез (по умолчанию) и зеркало заход 2 рядом; левый бок со швом крупно; время сборки
    {
      await setFill(page, 'wide-split');
      if (await page.locator('#sel-realmstone').inputValue() !== 'quilt') fail('камень по умолчанию — не quilt');
      await move(page, cx + 400, 590); await wait(300);
      const side = {};
      for (const st of ['quilt', 'mirror']) {
        await page.selectOption('#sel-realmstone', st); await wait(400);
        side[st] = { l: await cols(page, 0, cx, 40, 560), r: await cols(page, cx + 800, W, 40, 560), m: await cols(page, cx, cx + 800, 40, 560) };
        await shot(page, `realm-wide-split-${st}-${V.vw}x${V.vh}`);
        const a = await pt(page, 0, 20), b = await pt(page, Math.min(W, cx + 80), 580);
        const p = join(OUT, `realm-wide-split-${st}-left-seam-${V.vw}x${V.vh}.png`);
        await page.screenshot({ path: p, clip: { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y } }); shots.push(p);
      }
      if (side.quilt.l.h === side.mirror.l.h || side.quilt.r.h === side.mirror.r.h) fail('заход 3: синтез и зеркало дали те же бока');
      if (side.quilt.l.lit < 0.9 || side.quilt.r.lit < 0.9) fail('заход 3: бока синтеза не заполнены');
      const ms = await page.evaluate(() => window.theo.quiltMs);
      console.log(`заход 3, ${V.vw}×${V.vh} (W ${W}): сборка синтеза ${ms.toFixed(0)} мс`);
      timings.push({ window: `${V.vw}x${V.vh}`, W, quiltMs: Math.round(ms) });
      await page.selectOption('#sel-realmstone', 'quilt'); await wait(300);
      await move(page, cx + 400, 300); await wait(300);
    }
    // заход 2, ввод wide / wide-split: щелчки по камню и по щели полосы — ничего; курсор над камнем; кнопки — по своим местам
    for (const v of ['wide', 'wide-split']) {
      await setFill(page, v);
      for (const [x, y] of [[0, 300], [cx - 1, 14], [W - 1, 590], [cx + 800, 300]]) await clickAt(page, x, y);
      if (v === 'wide-split') await clickAt(page, 474 + ((W - 800) >> 1), 14); // середина щели верхней полосы
      await wait(400);
      const s0 = await shell(page);
      if (await screenOf(page) !== 'realm' || s0.realmPanels?.settings || s0.realmPanels?.diplomacy || s0.realmPanels?.exit) fail(`${v}: щелчок по камню/щели что-то сделал`);
      await move(page, 30, 300); await wait(300);
      if (V.vw === 2560) await shot(page, `realm-${v}-cursor-on-stone-${V.vw}x${V.vh}`);
      await clickAt(page, 0x85 + 11, 14, { pic: v !== 'wide-split' });
      await poll(() => shell(page), s => !!s.realmPanels?.settings, `${v}: Settings по своей кнопке`, 10_000);
      await page.keyboard.press('Escape'); await wait(400);
      await clickAt(page, 421, 352, { pic: true, button: 'right' });
      await poll(() => screenOf(page), s => s === 'game', `${v}: вход в провинцию`);
      await move(page, W >> 1, 300); await wait(300);
      await page.keyboard.press('Escape');
      await poll(() => screenOf(page), s => s === 'realm', `${v}: обратно в Realm`);
      await move(page, cx + 400, 300); await wait(300);
      console.log(`ввод ${v} ${V.vw}×${V.vh}: ок`);
    }
    // ввод: правый щелчок по заполнителю — ничего; по своей провинции — вход (варианты border и mirror; 1280 и 2560)
    if (V.vw !== 1920) for (const v of ['border', 'mirror']) {
      await setFill(page, v);
      for (const x of [0, cx - 1, cx + 800, W - 1]) await clickAt(page, x, 352, { button: 'right' });
      await clickAt(page, cx >> 1, 14); // левый — по заполнителю на высоте кнопок полосы
      await wait(500);
      if (await screenOf(page) !== 'realm' || (await shell(page)).realmPanels?.settings) fail(`${v}: щелчок по заполнителю что-то сделал`);
      await clickAt(page, 421, 352, { pic: true, button: 'right' }); // своя провинция 25
      await poll(() => screenOf(page), s => s === 'game', `${v}: вход в провинцию`);
      await move(page, W >> 1, 300); await wait(300);
      await page.keyboard.press('Escape');
      await poll(() => screenOf(page), s => s === 'realm', `${v}: обратно в Realm`);
      await move(page, cx + 400, 300); await wait(300);
      console.log(`ввод ${v} ${V.vw}×${V.vh}: ок`);
    }
    // полный экран Alt+Enter (только 1920×1080): кадр перестроен, бока заполнены; снимок
    if (V.vw === 1920) {
      await setFill(page, 'border');
      await page.keyboard.press('Alt+Enter');
      const fs = await poll(() => page.evaluate(() => document.fullscreenElement?.id ?? null), v => v !== null, 'полный экран', 10_000);
      await wait(600);
      const Wf = await canvasW(page), cf = (Wf - 800) / 2;
      if (cf > 0 && (await cols(page, 0, cf)).lit < 0.4) fail('полный экран: бока чёрные');
      await shot(page, `realm-border-fullscreen-${V.vw}x${V.vh}`);
      await setFill(page, 'wide'); await wait(300);
      if ((await cols(page, 0, cf || 1)).lit < 0.4) fail('полный экран, wide: бока чёрные');
      await shot(page, `realm-wide-fullscreen-${V.vw}x${V.vh}`);
      console.log(`полный экран: #${fs}, W ${Wf}`);
      await page.keyboard.press('Alt+Enter');
      await poll(() => page.evaluate(() => document.fullscreenElement?.id ?? null), v => v === null, 'выход из полного экрана', 10_000);
    }
    if (errors.length) fail(`ошибки страницы: ${errors.join('; ')}`);
    await page.close();
  }
} finally {
  await browser.close();
}
const files = readdirSync(OUT).filter(f => f.endsWith('.png')).sort();
writeFileSync(MANIFEST, JSON.stringify({ dir: 'work/57-realm-wide/spike', script: 'stages/57-realm-wide/src/shoot-spike.mjs',
  quiltTimings: timings,
  files: files.map(f => ({ path: `work/57-realm-wide/spike/${f}`, sha256: createHash('sha256').update(readFileSync(join(OUT, f))).digest('hex') })) }, null, 2) + '\n');
console.log(`готово: ${shots.length} снимков, манифест ${MANIFEST}`);
