// Этап 60, замечание 28 (stages/60-feedback-11/out/research.md, «28»): стартовое меню /play.html?web — нереализованные пункты
// (всё, кроме Prophecy и Load) серые и не отзываются: наведение — ни фокуса, нажатие — ни нажатого вида, отпускание — ни
// действия (Exit — окна «Are you sure…» нет), журнал звуков страницы (__theo.soundLog) — без новых строк. Prophecy и Load — как
// были. /play.html?classic — как оригинал: пункты красные, Credits нажимается (титры, этап 98), Exit открывает окно.
// Окно 1280×720 → кадр 1066×600. Проект `dev` playwright.config.ts (сервер VITE_PLAY_MODE=classic — режим задан адресом).
// Снимки — THEO_WORK/60-feedback-11/e2e/ (не в git).
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ready } from './helpers/wait.ts';

const SHOTS = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '60-feedback-11', 'e2e');
type Rect = { x: number; y: number; w: number; h: number };
type Btn = { id: string; rect: Rect };
const OFF = ['scenario', 'multi']; // Exit — живой с этапа 102 (замечание 67: на лаунчер — launcher-102-game.spec.ts); пункты, которых в порте нет (корневой CLAUDE.md, «Цель»); Help, Credits, Intro — этап 98, Tutorials — этап 97

const app = <T>(page: Page, expr: string) => page.evaluate(e => (new Function('t', `return ${e}`))((window as never as { theo: unknown }).theo), expr) as Promise<T>;
const soundLog = (page: Page): Promise<string[]> => page.evaluate(() => (window as never as { __theo: { soundLog(): string[] } }).__theo.soundLog());
const buttons = (page: Page) => app<Btn[]>(page, 't.lay.menu.buttons.map(b => ({ id: b.id, rect: b.rect }))');
const look = (page: Page) => app<{ screen: string; focus: string | null; armed: string | null; exit: boolean }>(page,
  '({ screen: t.shell.screen, focus: t.shell.buttons.focus, armed: t.shell.buttons.armed, exit: !!t.shell.windows?.menuExit })');

/** Точка картинки 800×600 (меню — по центру кадра W×600) → точка страницы. */
async function pt(page: Page, x: number, y: number) {
  const c = page.locator('#screen'), b = (await c.boundingBox())!, w = await c.evaluate(e => (e as HTMLCanvasElement).width);
  return { x: b.x + (x + (w - 800) / 2 + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: картинка 800, высота 600
}
const mid = (r: Rect) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
/** Пиксели текста пункта (RGB): яркие точки прямоугольника кнопки — доля серых (|R − G|, |R − B| малы) и красных. */
const tint = (page: Page, r: Rect) => page.locator('#screen').evaluate((c, r) => {
  const cv = c as HTMLCanvasElement, cx = (cv.width - 800) / 2, d = cv.getContext('2d')!.getImageData(r.x + cx, r.y, r.w, r.h).data; // число: картинка 800
  let gray = 0, red = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { // число: RGBA
    const R = d[i], G = d[i + 1], B = d[i + 2];
    if (Math.max(R, G, B) < 45) continue; // число: тёмный фон меню — не текст (серый шрифт ×0,75 — до ~80)
    n++;
    if (Math.abs(R - G) <= 8 && Math.abs(R - B) <= 8) gray++; else if (R > 2 * G && R > 2 * B) red++; // число: допуск 565; «красный»
  }
  return { n, gray: gray / Math.max(1, n), red: red / Math.max(1, n) };
}, r);
const shot = async (page: Page, name: string) => { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `${name}.png`) }); };

/** Курсор в стороне от пунктов. */
async function aside(page: Page) { const p = await pt(page, 600, 590); await page.mouse.move(p.x, p.y); } // число: точка картинки

/** Наведение, нажатие и отпускание на пункте; ждём кадр страницы (точка игры дошла). */
async function poke(page: Page, b: Btn) {
  const p = await pt(page, mid(b.rect).x, mid(b.rect).y);
  await page.mouse.move(p.x, p.y);
  await expect.poll(async () => Math.abs(await app<number>(page, 't.shell.pointer.x') - mid(b.rect).x)).toBeLessThanOrEqual(1); // точка игры дошла (±1: дробный масштаб окна)
  const hover = await look(page);
  await page.mouse.down();
  await page.waitForTimeout(150); // число: мс — кадр страницы после нажатия (у серого пункта менять нечего — ждать нечего)
  const down = await look(page);
  await page.mouse.up();
  return { hover, down };
}

test('веб: нереализованные пункты меню серые и не отзываются; Prophecy и Load — как были', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 1280, height: 720 }); // число: окно
  await page.goto('/play.html?web');
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', 'web');
  const all = await buttons(page);
  await aside(page);
  await shot(page, 'menu-web');
  for (const b of all) {
    const t = await tint(page, b.rect);
    expect(t.n, b.id).toBeGreaterThan(20); // число: буквы есть
    if (OFF.includes(b.id)) expect(t.gray, `${b.id}: серый`).toBeGreaterThan(0.8); // число: доля (по краям букв — тёмно-красный фон)
    else expect(t.red, `${b.id}: красный`).toBeGreaterThan(0.6); // число: доля (сглаженные края — темнее)
  }
  const snd0 = (await soundLog(page)).length;
  for (const id of OFF) {
    const b = all.find(x => x.id === id)!;
    const { hover, down } = await poke(page, b);
    expect(hover.focus, `${id}: наведение`).toBeNull();
    expect(down.focus ?? down.armed, `${id}: нажатие`).toBeNull();
    await page.waitForTimeout(150); // число: мс — кадр после отпускания
    const after = await look(page);
    expect(after.screen, id).toBe('menu');
    expect(after.exit, `${id}: окно выхода`).toBe(false);
  }
  await page.keyboard.press('Alt+h'); // горячая клавиша Help (h с модификатором — MENU_ITEMS)
  await page.waitForTimeout(300); // число: мс — звук успел бы в журнал
  expect((await look(page)).screen).toBe('menu');
  expect((await soundLog(page)).slice(snd0), 'звуки серых пунктов').toEqual([]);
  // Load и Prophecy — как были
  const load = await poke(page, all.find(x => x.id === 'load')!);
  expect(load.down.armed).toBe('load');
  await expect.poll(async () => (await soundLog(page)).slice(snd0).join('\n')).toMatch(/ev=play/); // контроль: журнал жив — нажатие Load звучит
  await ready(page, 'load');
  await page.keyboard.press('Escape'); await ready(page, 'menu');
  await poke(page, all.find(x => x.id === 'exit')!); // этап 102: окно «Are you sure…»; Escape — No
  await expect.poll(async () => (await look(page)).exit).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await look(page)).exit).toBe(false);
  const pro = await poke(page, all.find(x => x.id === 'single')!);
  expect(pro.down.armed).toBe('single');
  await ready(page, 'intro');
  expect(errors).toEqual([]);
});

test('классика: пункты меню как у оригинала — красные, Credits нажимается, Exit открывает окно', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 }); // число: окно
  await page.goto('/play.html?classic');
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', 'classic');
  expect(await app<unknown>(page, 't.lay.menu.disabled ?? null')).toBeNull();
  const all = await buttons(page);
  await aside(page);
  await shot(page, 'menu-classic');
  for (const b of all) expect((await tint(page, b.rect)).red, `${b.id}: красный`).toBeGreaterThan(0.6); // число: доля
  const cr = await poke(page, all.find(x => x.id === 'credits')!);
  expect(cr.down.armed).toBe('credits');
  await expect.poll(() => app<number>(page, 't.credits?.index ?? -1')).toBe(0); // этап 98: титры
  await page.keyboard.press('Escape');
  await expect.poll(() => app<number>(page, 't.credits?.index ?? -1')).toBe(-1);
  await poke(page, all.find(x => x.id === 'exit')!);
  await expect.poll(async () => (await look(page)).exit).toBe(true);
});
