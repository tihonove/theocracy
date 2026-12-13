// Этап 57 (stages/57-realm-wide/out/differences.md) — широкий Realm вводом на /play.html (веб-режим по умолчанию) при окнах
// 1280×720, 1920×1080, 2560×1080: по умолчанию — широкий Realm (список «Realm: во всю ширину»); камень боков собран заранее (в
// меню) и детерминирован — хэши боков (sha256 RGB) те же, что считает node (tests/wide-realm-quilt.test.ts, BG_SHA); кнопки
// верхней полосы слева — по своим местам, кувшины и казна — у правого края (подсказки полосы — их строки), щель и камень —
// мёртвые; окна Realm (Settings, Diplomacy, выход) — по центру поверх, бока не меняются; Province Info — во весь экран, бока —
// тот же камень (этап 60: и меню — тоже; прежде — чёрные поля); переходы провинция ↔ Realm (правый щелчок, Escape): точка игры — по сырой точке окна, камера сама не едет;
// полный экран Alt+Enter (захват вместе с ним): курсор Realm — до краёв окна; ?realmfill=black — прежние чёрные поля, выбор
// списка запоминается (localStorage), адрес его перекрывает. Снимки — THEO_WORK/57-realm-wide/e2e/ (не в git).
// Ожидания — по состоянию страницы (tests/e2e/helpers/wait.ts, expect.poll), без пауз по часам.
// Запуск: npx playwright test -c playwright.wide53.config.ts wide-realm
import { expect as expect0, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { entered, ready, settled, untilFrames } from './helpers/wait.ts';

const expect = expect0.configure({ timeout: 15_000 }); // число: мс — ожидания по состоянию страницы под нагрузкой
type Pt = { x: number; y: number };
type Panels = { mode: number; settings: unknown; diplomacy: unknown; info: number | null; exit?: boolean } | null;
type Shell = { screen: string; pointer: Pt; realmPanels: Panels; prov: { view: Pt; fw?: number } | null };
const SHOTS = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '57-realm-wide', 'e2e');
const theo = <T>(page: Page, f: string) => page.evaluate(n => (window as never as { __theo: Record<string, () => unknown> }).__theo[n]() as never, f) as Promise<T>;
const shell = (page: Page) => theo<Shell>(page, 'shell');
const app = <T>(page: Page, expr: string) => page.evaluate(e => (new Function('t', `return ${e}`))((window as never as { theo: unknown }).theo), expr) as Promise<T>;
const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);

async function pt(page: Page, x: number, y: number): Promise<Pt> {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function move(page: Page, x: number, y: number): Promise<void> { const p = await pt(page, x, y); await page.mouse.move(p.x, p.y); }
/** Щелчок по точке кадра W×600 (без пауз: события мыши страница отдаёт игре по порядку). */
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left'): Promise<void> {
  await move(page, x, y); await page.mouse.down({ button }); await page.mouse.up({ button });
}
/** Точка игры дошла до (x, y) — кадр страницы обработал движение (±1: дробный масштаб k окна 1280×720 округляет точку мыши). */
const pointerAt = (page: Page, x: number, y: number) => expect.poll(async () => { const p = (await shell(page)).pointer; return Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1 ? 'ok' : JSON.stringify(p); }).toBe('ok');
/** sha256 RGB столбцов [x0, x1) строк [y0, y1) canvas (как refs.sha256 этапа 0) — считается в странице (без передачи пикселей). */
const sha = (page: Page, x0: number, x1: number, y0: number, y1: number): Promise<string> => page.locator('#screen').evaluate(async (c, [a, b, t, u]) => {
  const d = (c as HTMLCanvasElement).getContext('2d')!.getImageData(a, t, b - a, u - t).data, rgb = new Uint8Array(d.length / 4 * 3); // число: RGBA → RGB
  for (let i = 0, j = 0; i < d.length; i += 4) { rgb[j++] = d[i]; rgb[j++] = d[i + 1]; rgb[j++] = d[i + 2]; } // число: то же
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', rgb))].map(x => x.toString(16).padStart(2, '0')).join('');
}, [x0, x1, y0, y1]);
/** Не чёрных пикселей в столбцах [x0, x1) (строки через 7). */
const litIn = (page: Page, x0: number, x1: number) => page.locator('#screen').evaluate((c, [a, b]) => {
  const d = (c as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, (c as HTMLCanvasElement).width, 600).data; // число: высота кадра
  let n = 0;
  for (let y = 0; y < 600; y += 7) for (let x = a; x < b; x++) { const i = (y * (c as HTMLCanvasElement).width + x) * 4; if (d[i] | d[i + 1] | d[i + 2]) n++; } // число: RGBA; шаг строк
  return n;
}, [x0, x1]);
const shot = async (page: Page, name: string) => { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `${name}.png`) }); };

/** Бока широкого Realm (строки 40…560 — камень и углы рамки, без живых полос; столбцы — без шва 30 пикс.): sha256 RGB. Считано в
 *  node тем же путём (buildRealmWide → frameToRgba) — камень детерминирован (свой ГСЧ, зерно в web-mode.ts). */
const BG_SHA: Record<number, [string, string]> = {
  1066: ['f0d8343c0fed006c44037db6b7833400c3cbd0a325c6c4a7324ced7f3f15898b', '941a51ed12312d8ea3f57ba8a3095b951c89c5fe7bf57e2b6f9534b1298f6e12'], // число: W
  1422: ['a4316b6277518f9a1e29ef596d1083536452dd69f41006039338b2cd977748db', '9bf68f401903b15572d8df6852b563c6df35e2e2d97ff17cf8ca3b5262d2a492'], // число: W
};
const sides = async (page: Page, W: number) => { const cx = (W - 800) / 2; return [await sha(page, 0, cx - 30, 40, 560), await sha(page, W - cx + 30, W, 40, 560)]; }; // число: см. BG_SHA

const WINDOWS = [{ vw: 1280, vh: 720, W: 1066 }, { vw: 1920, vh: 1080, W: 1066 }, { vw: 2560, vh: 1080, W: 1422 }] as const; // число: окна (этап 53, design.md §1)
const CUT = 474; // число: разрез верхней полосы (web-mode.ts REALM_WIDE.top.cut)
const BTN = { exit: 0x53, settings: 0x85, info: 0xaf, diplomacy: 0xe1 }; // число: x кнопок верхней полосы (view/realm/realm.ts REALM_BUTTONS)
const JUG = 0x29a, JUG_STEP = 0x18, JEWEL = 0x208 + 0x1c; // число: кувшины маны, казна (MANA_JUG, JEWEL_AT)

for (const V of WINDOWS) {
  test(`${V.vw}×${V.vh} (W ${V.W}): широкий Realm — бока, кнопки по краям, окна, Province Info, переходы, полный экран`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    const { W } = V, cx = (W - 800) / 2, dx = W - 800; // число: половина добавки; добавка
    const tag = `${V.vw}x${V.vh}`;
    await page.setViewportSize({ width: V.vw, height: V.vh });
    await page.goto('/play.html?mute&web');
    await ready(page, 'menu');
    await expect(page.locator('#state')).toHaveAttribute('data-frame-w', String(W));
    await expect(page.locator('#sel-realmfill')).toHaveValue('wide'); // умолчание страницы
    // камень собирается заранее — в меню, кусками между кадрами
    await expect.poll(() => app<number>(page, 't.quiltStats.wallMs'), { timeout: 60_000 }).toBeGreaterThan(0);
    const qs = await app<{ wallMs: number; busyMs: number; slices: number; maxSliceMs: number }>(page, 't.quiltStats');
    console.log(`${tag}: камень — ${qs.slices} кусков, работа ${qs.busyMs.toFixed(0)} мс, самый долгий кусок ${qs.maxSliceMs.toFixed(1)} мс, всего ${qs.wallMs.toFixed(0)} мс`);
    expect(qs.slices).toBeGreaterThan(10); // число: не одним куском
    await expect.poll(() => litIn(page, 0, cx)).toBeGreaterThan(0.99 * cx * 86); // этап 60: меню — бока камнем (строк через 7 — 86)

    // в провинцию и в Realm
    await clickAt(page, cx + 60, 261); await ready(page, 'intro'); // число: Prophecy
    await clickAt(page, cx + 464, 537); await ready(page, 'game'); // число: Ok заставки
    await entered(page, 25); // число: провинция 25
    await move(page, W >> 1, 300);
    await page.keyboard.press('Escape');
    await ready(page, 'realm', 30_000);
    await settled(page);
    await move(page, cx + 400, 300); await pointerAt(page, 400, 300); // число: середина карты
    await expect.poll(() => sides(page, W)).toEqual(BG_SHA[W]); // бока — тот же камень, что в node
    const stone = () => Promise.all([sha(page, 0, cx - 30, 120, 515), sha(page, W - cx + 30, W, 120, 515)]); // число: этап 60 — камень между углами рамки f1 и d1
    const stone0 = await stone();
    await shot(page, `realm-${tag}`);
    const pic0 = await sha(page, cx + 90, cx + 710, 40, 560); // число: середина карты без краёв

    // ввод верхней полосы: кнопки слева — по своим местам; щель и камень — ничего; кувшины и казна — у правого края
    await move(page, BTN.settings + 11, 14); await pointerAt(page, BTN.settings + 11, 14); // число: середина кнопки
    await move(page, JUG + 10 + dx, 12); await pointerAt(page, JUG + 10, 12); // число: первый кувшин
    await expect.poll(() => app<string | null>(page, 't.realmBar.help')).toMatch(/\d/); // подсказка кувшина — мана сферы
    const jug0 = await app<string>(page, 't.realmBar.help');
    await move(page, JUG + JUG_STEP * 4 + 10 + dx, 12); await pointerAt(page, JUG + JUG_STEP * 4 + 10, 12); // число: пятый кувшин
    await expect.poll(() => app<string | null>(page, 't.realmBar.help')).not.toBe(jug0);
    await move(page, JEWEL + 10 + dx, 12); await pointerAt(page, JEWEL + 10, 12); // число: казна
    await expect.poll(() => app<string | null>(page, 't.realmBar.help')).not.toBeNull();
    await shot(page, `realm-hover-jewel-${tag}`);
    const before = JSON.stringify((await shell(page)).realmPanels);
    for (const [x, y] of [[JUG + 10 + dx, 12], [CUT + (dx >> 1), 14], [0, 300], [cx - 1, 300], [cx + 800, 300], [W - 1, 300]]) { // число: кувшин, щель, камень
      await clickAt(page, x, y); await clickAt(page, x, y, 'right');
    }
    await move(page, cx + 400, 300); await pointerAt(page, 400, 300); // число: середина карты
    await settled(page);
    expect((await shell(page)).screen).toBe('realm');
    expect(JSON.stringify((await shell(page)).realmPanels)).toBe(before);

    // окна Realm кнопками полосы: по центру поверх, бока те же
    await clickAt(page, BTN.settings + 11, 14); // число: кнопка Settings
    await expect.poll(async () => !!(await shell(page)).realmPanels?.settings).toBe(true);
    await move(page, cx + 760, 300); // число: курсор в стороне
    await expect.poll(() => sha(page, cx + 90, cx + 710, 40, 560)).not.toBe(pic0); // число: окно поверх карты
    expect(await sides(page, W)).toEqual(BG_SHA[W]);
    await shot(page, `realm-settings-${tag}`);
    await page.keyboard.press('Escape');
    await expect.poll(async () => !!(await shell(page)).realmPanels?.settings).toBe(false);
    await clickAt(page, BTN.diplomacy + 11, 14); // число: кнопка Diplomacy
    await expect.poll(async () => !!(await shell(page)).realmPanels?.diplomacy).toBe(true);
    await move(page, cx + 760, 300); // число: курсор в стороне
    await expect.poll(() => sides(page, W)).toEqual(BG_SHA[W]);
    await shot(page, `realm-diplomacy-${tag}`);
    await clickAt(page, cx + 398, 462); // число: Close Diplomacy (картинка)
    await expect.poll(async () => !!(await shell(page)).realmPanels?.diplomacy).toBe(false);
    await clickAt(page, BTN.exit + 11, 14); // число: кнопка Exit — окно выхода
    await expect.poll(async () => !!(await shell(page)).realmPanels?.exit).toBe(true);
    await move(page, cx + 760, 300); // число: курсор в стороне
    await expect.poll(() => sides(page, W)).toEqual(BG_SHA[W]);
    await shot(page, `realm-exit-${tag}`);
    await page.keyboard.press('Escape');
    await expect.poll(async () => !!(await shell(page)).realmPanels?.exit).toBe(false);

    // Province Info: режим Info кнопкой, щелчок по своей провинции — во весь экран, бока — тот же камень (этап 60); OK — снова широкий
    await clickAt(page, BTN.info + 11, 14); // число: кнопка Info
    await expect.poll(async () => (await shell(page)).realmPanels?.mode).not.toBe(0);
    await clickAt(page, cx + 421, 352); // число: своя провинция 25
    await expect.poll(async () => (await shell(page)).realmPanels?.info).toBe(25); // число: то же
    await move(page, cx + 760, 300); // число: курсор в стороне
    await expect.poll(() => stone()).toEqual(stone0);
    await shot(page, `realm-info-${tag}`);
    await clickAt(page, cx + 700, 14); // число: OK Province Info (её полоса — по центру)
    await expect.poll(async () => (await shell(page)).realmPanels?.info ?? null).toBeNull();
    await move(page, cx + 400, 300); // число: середина карты
    await expect.poll(() => sides(page, W)).toEqual(BG_SHA[W]);
    if ((await shell(page)).realmPanels?.mode) { await clickAt(page, BTN.info + 11, 14); } // режим Info — снять
    await expect.poll(async () => (await shell(page)).realmPanels?.mode).toBe(0);

    // переходы: правый щелчок по своей провинции — вход; точка игры — сырая точка окна; камера сама не едет; Escape — обратно
    await clickAt(page, cx + 421, 352, 'right'); // число: своя провинция 25
    await ready(page, 'game', 60_000);
    await entered(page, 25); // число: то же
    await expect.poll(async () => (await shell(page)).prov?.fw).toBe(W);
    await pointerAt(page, cx + 421, 352); // число: слой province — точка окна
    const v0 = (await shell(page)).prov!.view;
    await untilFrames(page, 24); // число: 2 с провинции
    expect((await shell(page)).prov!.view).toEqual(v0);
    await page.keyboard.press('Escape');
    await ready(page, 'realm', 30_000);
    await pointerAt(page, 421, 352); // число: слой center — x − cx
    await expect.poll(() => sides(page, W)).toEqual(BG_SHA[W]);

    // полный экран Alt+Enter (захват вместе с ним): кадр тот же, бока те же; курсор Realm под захватом — до края окна
    await page.keyboard.press('Alt+Enter');
    await expect.poll(() => theo<{ fullscreen: string | null; locked: boolean }>(page, 'lock')).toMatchObject({ fullscreen: 'game', locked: true });
    expect(await canvasW(page)).toBe(W);
    await expect.poll(() => sides(page, W)).toEqual(BG_SHA[W]);
    await page.evaluate(([mx]) => { window.dispatchEvent(new MouseEvent('mousemove', { movementX: mx, movementY: 0, bubbles: true })); }, [W * 2]);
    await expect.poll(async () => (await theo<{ point: Pt }>(page, 'lock')).point.x).toBe(W - 1); // область захвата — во всю ширину
    await page.keyboard.press('Alt+Enter');
    await expect.poll(() => theo<{ fullscreen: string | null }>(page, 'lock')).toMatchObject({ fullscreen: null });
    expect((await shell(page)).screen).toBe('realm');
    expect(errors).toEqual([]);
  });
}

test('?realmfill=black — прежние чёрные поля; выбор списка запоминается, адрес его перекрывает', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 }); // число: окно
  const W = 1066, cx = (W - 800) / 2; // число: W окна 1920×1080
  const toRealm = async () => {
    await ready(page, 'menu');
    await clickAt(page, cx + 60, 261); await ready(page, 'intro'); // число: Prophecy
    await clickAt(page, cx + 464, 537); await ready(page, 'game'); // число: Ok заставки
    await entered(page, 25); // число: провинция 25
    await move(page, W >> 1, 300);
    await page.keyboard.press('Escape');
    await ready(page, 'realm', 30_000);
    await move(page, cx + 400, 300); await pointerAt(page, 400, 300); // число: середина карты
  };
  await page.goto('/play.html?mute&web&realmfill=black');
  await expect(page.locator('#sel-realmfill')).toHaveValue('black');
  await toRealm();
  await expect.poll(() => litIn(page, 0, cx)).toBe(0);
  expect(await litIn(page, cx + 800, W)).toBe(0); // число: картинка 800
  expect(await app<boolean>(page, 't.pointerFullWidth()')).toBe(false);
  // список: широкий — сразу; запоминается
  await page.selectOption('#sel-realmfill', 'wide');
  await expect.poll(() => sides(page, W)).toEqual(BG_SHA[W]);
  expect(await page.evaluate(() => localStorage.getItem('theocracy.realmfill'))).toBe('wide');
  await page.selectOption('#sel-realmfill', 'black');
  await expect.poll(() => litIn(page, 0, cx)).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem('theocracy.realmfill'))).toBe('black');
  // без параметра — сохранённое (black); с параметром — он, хранилище не трогается
  await page.goto('/play.html?mute&web');
  await expect(page.locator('#sel-realmfill')).toHaveValue('black');
  await page.goto('/play.html?mute&web&realmfill=wide');
  await expect(page.locator('#sel-realmfill')).toHaveValue('wide');
  expect(await page.evaluate(() => localStorage.getItem('theocracy.realmfill'))).toBe('black');
  // классика — без списка и без широкого Realm
  await page.goto('/play.html?mute&classic&realmfill=wide');
  await ready(page, 'menu');
  await expect(page.locator('#sel-realmfill')).toHaveCount(0);
});
