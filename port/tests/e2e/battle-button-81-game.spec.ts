// Этап 81, замечание человека 52 (stages/81-feedback-18/out/research.md): «значок боя — появляется, когда начинается сражение,
// мигает — должен быть внизу справа, на нижней панели, а возникает справа сверху». Путь человека на /play.html: лаборатория
// built/fight-10v10 (в 25 бой 10 на 10 — дольше, чем 1 на 1 hk69-battle: успевают и w, и щелчок) → «сохранить .tsg» → /play.html: Load → слот 1 → Realm → правый щелчок
// по 25 → ждём первый удар по своему (кнопка боя в дереве, крючок theo — только чтение) →
//   (1) на canvas в (610 + dx, 578) — ровно картинка battle0.raw (пиксели в 565), в старом месте (610 + dx, 2) — нет её;
//   (2) клавиша w: камеру увели стрелкой влево — w ведёт её обратно к бою (без w камера стоит);
//   (3) щелчок по кнопке мышью — то же (камера уходит к бою).
// Классика (окно 1000×800, кадр 800) и веб-режим: окно 1000×800 (кадр 800 — узкое), 1920×1080 (1066), 2560×1080 (1422),
// полный экран (Alt+Enter, экран 1280×720 → 1066; полный экран включает захват курсора — щелчок под захватом здесь не
// проверяется, только картинка и w). Снимки страницы — SHOTS81=<каталог> (work/81-feedback-18/after-browser/).
//   E2E_PORT=5340 npx playwright test -c playwright.fb81.config.ts
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, ready, settled } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const PROV_AT = { x: 421, y: 352 }; // число: 25 на карте Realm (OWN_PROVINCE_AT)
const BTN = { x: 610, y: 578 }; // число: cVOBattleButton (0x262, 2) от нижней полосы (0, 0x240) — этап 81
const OLD = { x: 610, y: 2 }; // число: прежнее место (этап 69) — верхняя полоса
const IMG = 'data/panel/battle0.raw';
const BATTLE_GUARD = 240_000; // число: мс — страховка ожидания первого удара (сотни кадров провинции)
const SHOTS = process.env.SHOTS81;

type Pt = { x: number; y: number };
type T = { theo: { frameWidth(): number; shell: { prov: { battle?: unknown; view: Pt } | null } } };
const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
const view = (page: Page): Promise<Pt> => page.evaluate(() => ({ ...(window as never as T).theo.shell.prov!.view }));
const battle = (page: Page): Promise<boolean> => page.evaluate(() => !!(window as never as T).theo.shell.prov?.battle);
/** Для сообщений об ошибке: счётчик кнопки, окно итогов боя, экран, фокус, захват. */
const diag = (page: Page) => page.evaluate(() => {
  const t = (window as never as { theo: { shell: { screen: string; prov: { battle?: { left: number } } | null; windows?: { battleStat?: unknown } } } }).theo.shell;
  return { left: t.prov?.battle?.left ?? null, battleStat: !!t.windows?.battleStat, screen: t.screen, focus: document.hasFocus(), locked: !!document.pointerLockElement, fs: !!document.fullscreenElement };
});

/** Несовпадения canvas с картинкой кнопки (565) в точках `at` кадра: [низ, верх]. */
const mismatch = (page: Page, at: Pt[]) => page.evaluate(([at, img]) => {
  const t = (window as never as { theo: { res: { image(p: string): { width: number; height: number; pixels: Uint8Array; pal: Uint16Array } } } }).theo;
  const im = t.res.image(img), cv = document.getElementById('screen') as HTMLCanvasElement, g = cv.getContext('2d')!;
  return at.map(p => {
    const d = g.getImageData(p.x, p.y, im.width, im.height).data;
    let bad = 0;
    for (let i = 0; i < im.width * im.height; i++) {
      const c = ((d[i * 4] >> 3) << 11) | ((d[i * 4 + 1] >> 2) << 5) | (d[i * 4 + 2] >> 3); // число: RGBA → 565
      if (c !== im.pal[im.pixels[i]]) bad++;
    }
    return bad;
  });
}, [at, IMG] as const);
const size = (page: Page) => page.evaluate(img => { const i = (window as never as { theo: { res: { image(p: string): { width: number; height: number } } } }).theo.res.image(img); return { w: i.width, h: i.height }; }, IMG);

async function clickPage(page: Page, p: Pt, button: 'left' | 'right' = 'left') {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
/** Курсор посреди карты (не над полосами). */
async function park(page: Page) { const p = await framePoint(page, { x: (await canvasW(page)) >> 1, y: 300 }); await page.mouse.move(p.x, p.y); } // число: середина кадра по x, строка карты
async function picPt(page: Page, x: number, y: number) { return framePoint(page, { x: x + (await canvasW(page) - 800) / 2, y }); } // число: картинка 800

let tsg: string | null = null;
async function stateFile(page: Page, info: TestInfo): Promise<string> {
  if (tsg) return tsg;
  await page.goto(`/?view=play&state=built/fight-10v10&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/fight-10v10', { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const f = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(f);
  return (tsg = f);
}

/** Загрузить партию в слот 1 и войти в 25; ждать первого удара по своему. */
async function toBattle(page: Page, info: TestInfo, mode: 'classic' | 'web', vp: { width: number; height: number }, fullscreen = false) {
  const file = await stateFile(page, info);
  await page.setViewportSize(vp);
  await page.goto(`/play.html?mute&${mode}`);
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', mode);
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickPage(page, await picPt(page, 43, 291)); // Load
  await ready(page, 'load', 30_000);
  await clickPage(page, await picPt(page, 400, 156)); // слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
  await clickPage(page, await framePoint(page, await realmPoint(page, PROV_AT.x, PROV_AT.y)), 'right');
  await entered(page, 25); // число: Halls of Freedom
  await park(page);
  if (fullscreen) { // полный экран — уже в провинции: он включает захват курсора, щелчки меню под захватом не нужны
    await page.keyboard.press('Alt+Enter');
    await expect.poll(() => page.evaluate(() => (window as never as { __theo: { lock(): { fullscreen: string | null } } }).__theo.lock().fullscreen)).toBe('game');
    await page.waitForTimeout(400); // число: мс — раскладка
    // под захватом курсор игры движется относительными событиями (как tests/e2e/wide-fullscreen.spec.ts): в угол, затем
    // посреди карты — иначе он у края кадра и камера ползёт сама
    await page.waitForTimeout(400); // число: мс — пара движений headless после захвата
    await aim(page, { x: (await canvasW(page)) >> 1, y: 300 }); // число: середина кадра по x, строка карты
  }
  await expect.poll(() => battle(page), { timeout: BATTLE_GUARD, intervals: [500] }).toBe(true);
}

type Lock = { locked: boolean; held: boolean; point: Pt };
const lockOf = (page: Page) => page.evaluate(() => (window as never as { __theo: { lock(): Lock } }).__theo.lock());
/** Относительное движение мыши под захватом (как tests/e2e/wide-fullscreen.spec.ts): page.mouse под захватом даёт пары ±Δ. */
const rel = (page: Page, dx: number, dy: number) => page.evaluate(([movementX, movementY]) => { window.dispatchEvent(new MouseEvent('mousemove', { movementX, movementY, bubbles: true })); }, [dx, dy]);
/** Виртуальный курсор игры — в точку кадра p: далеко в угол (0, 0), затем на p·k пикс. страницы; ждём точку. */
async function aim(page: Page, p: Pt) {
  const b = (await page.locator('#screen').boundingBox())!, k = b.width / (await canvasW(page));
  await rel(page, -5000, -5000); // число: далеко в угол
  await rel(page, Math.round((p.x + 0.5) * k), Math.round((p.y + 0.5) * k)); // число: середина пикселя кадра — без потери на округлении
  await expect.poll(async () => (await lockOf(page)).point).toEqual(p);
}
/** Щелчок под захватом: события нажатия на canvas — игре идёт точка виртуального курсора. */
const lockedClick = (page: Page) => page.evaluate(() => {
  const c = document.getElementById('screen')!;
  c.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
  c.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }));
});

/** Кнопка на нижней полосе справа (мигает: ждём кадр с ней), не на верхней; снимок. */
async function pictureCheck(page: Page, name: string) {
  const W = await canvasW(page), dx = W - 800; // число: кадр оригинала
  const { w } = await size(page);
  let got: number[] = [];
  await expect.poll(async () => (got = await mismatch(page, [{ x: BTN.x + dx, y: BTN.y }, { x: OLD.x + dx, y: OLD.y }]))[0], { timeout: 10_000, intervals: [20] }).toBe(0);
  expect(got[1], 'на верхней полосе кнопки нет').toBeGreaterThan(0);
  expect(W - (BTN.x + dx + w), 'от правого края — как у оригинала').toBe(800 - BTN.x - w);
  if (SHOTS) { // снимок для глаз — в кадре с кнопкой (мигает): до и после снимка она на canvas
    mkdirSync(SHOTS, { recursive: true });
    for (let k = 0; k < 150; k++) { // число: попыток
      if ((await mismatch(page, [{ x: BTN.x + dx, y: BTN.y }]))[0]) { await page.waitForTimeout(20); continue; } // число: мс
      await page.screenshot({ path: join(SHOTS, `${name}.png`) });
      if (!(await mismatch(page, [{ x: BTN.x + dx, y: BTN.y }]))[0]) break;
    }
  }
}

/** Камеру — стрелкой влево; затем `act` (w или щелчок) — камера идёт обратно (к бою); без действия стоит. */
async function cameraBack(page: Page, act: () => Promise<void>) {
  expect(await battle(page), 'кнопка в дереве').toBe(true);
  // камеру — стрелкой влево до упора (край карты). w / щелчок двигают камеру на (точка боя − камера)/2 − окно>>сдвиг
  // (cycleScroll = FUN_081e74d0): если камера недалеко от боя (раненые 10 на 10 разбросаны), сдвиг бывает отрицательным —
  // камера честно идёт влево, и «x растёт» не выполняется (так падал прогон полного экрана в проекте dev). От края карты бой
  // заведомо справа дальше окна.
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(500); // число: мс — прокрутка набрала ход
  await expect.poll(async () => { const x = await view(page); await page.waitForTimeout(300); const y = await view(page); return x.x === y.x; }, { timeout: 30_000 }).toBe(true); // число: мс
  await page.keyboard.up('ArrowLeft');
  // прокрутка встала: два чтения камеры через 300 мс совпали (веб — плавная прокрутка с торможением)
  await expect.poll(async () => { const x = await view(page); await page.waitForTimeout(300); const y = await view(page); return x.x === y.x && x.y === y.y; }, { timeout: 10_000 }).toBe(true); // число: мс
  const a = await view(page);
  await page.waitForTimeout(500); // число: мс
  const ptr = await page.evaluate(() => (window as never as { theo: { shell: { pointer: Pt } } }).theo.shell.pointer);
  expect(await view(page), `без действия камера стоит (курсор игры ${JSON.stringify(ptr)})`).toEqual(a);
  const d0 = await diag(page);
  await act();
  const d1 = await diag(page);
  await expect.poll(async () => (await view(page)).x, { timeout: 5_000, message: `камера к бою; до действия ${JSON.stringify(d0)}, после ${JSON.stringify(d1)}` }).toBeGreaterThan(a.x);
}

const RUNS: { name: string; mode: 'classic' | 'web'; vp: { width: number; height: number }; frame: number; fs?: boolean }[] = [
  { name: 'classic-1000x800', mode: 'classic', vp: { width: 1000, height: 800 }, frame: 800 }, // число: окно, кадр
  { name: 'web-1000x800', mode: 'web', vp: { width: 1000, height: 800 }, frame: 800 }, // число: узкое окно — кадр 800
  { name: 'web-1920x1080', mode: 'web', vp: { width: 1920, height: 1080 }, frame: 1066 }, // число: 16:9
  { name: 'web-2560x1080', mode: 'web', vp: { width: 2560, height: 1080 }, frame: 1422 }, // число: 21:9
  { name: 'web-fullscreen-1280x720', mode: 'web', vp: { width: 1280, height: 720 }, frame: 1066, fs: true }, // число: экран
];

for (const r of RUNS) {
  test(`замечание 52 (${r.name}): кнопка боя — на нижней полосе справа, w и щелчок${r.fs ? ' под захватом курсора' : ''} — камера к бою`, async ({ page }, info) => {
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await toBattle(page, info, r.mode, r.vp, r.fs);
    expect(await canvasW(page)).toBe(r.frame);
    await pictureCheck(page, r.name);
    await cameraBack(page, () => page.keyboard.press('w'));
    const { w, h } = await size(page), dx = r.frame - 800; // число: кадр оригинала
    const target = { x: BTN.x + dx + (w >> 1), y: BTN.y + (h >> 1) };
    if (!r.fs) {
      const p = await framePoint(page, target);
      await cameraBack(page, async () => {
        await clickPage(page, p);
        await park(page);
      });
    } else { // полный экран под захватом курсора — как играет человек: виртуальный курсор доведён до кнопки, щелчок
      const l = await lockOf(page);
      expect(l.locked && l.held, 'захват курсора есть').toBe(true);
      await cameraBack(page, async () => {
        await aim(page, target);
        const reg = await page.evaluate(() => (window as never as { theo: { shell: { pointer: Pt } } }).theo.shell.pointer);
        expect(reg, 'курсор игры — на кнопке').toEqual(target);
        await lockedClick(page);
        await aim(page, { x: r.frame >> 1, y: 300 }); // число: курсор обратно на карту
      });
      // курсор доходит до правого нижнего угла кадра (кнопка у правого края нижней полосы достижима при любом кадре)
      await aim(page, { x: r.frame - 1, y: 599 }); // число: последняя точка кадра 600
      await rel(page, 5000, 5000); // число: дальше края
      expect((await lockOf(page)).point, 'курсор прижат к углу кадра').toEqual({ x: r.frame - 1, y: 599 });
    }
    expect(errors).toEqual([]);
  });
}
