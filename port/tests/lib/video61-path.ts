// Этап 61: помощники e2e полного пути роликов (tests/e2e/build-user-video61.spec.ts — синтетика, video61-path-perf.spec.ts —
// настоящий образ): состояние проигрывателя (window.__theo.video), щелчок по кадру, Prophecy в меню, «провести ролик»,
// .tsg состояния каталога из лаборатории и Load на странице игры.
import { expect, type BrowserContext, type Page } from '@playwright/test';

export type Rect = { x: number; y: number; w: number; h: number };
export type Outcome = { name: string; outcome: string; why?: string };
export type VInfo = { now: string | null; t: number; name: string | null; phase: string; muted: boolean; known: string[]; size: { w: number; h: number } | null; outcomes: Outcome[] } | null;
export const vinfo = (page: Page): Promise<VInfo> => page.evaluate(() => (window as never as { __theo?: { video(): VInfo } }).__theo?.video() ?? null);
export const screenAttr = (page: Page) => page.locator('#state');
export async function clickAt(page: Page, x: number, y: number): Promise<void> {
  await page.locator('#screen').scrollIntoViewIfNeeded(); // после длинного экрана импорта страница может быть прокручена вниз
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600);
  await page.waitForTimeout(100);
  await page.mouse.down(); await page.waitForTimeout(80);
  await page.mouse.up(); await page.waitForTimeout(150);
}
export const prophecyAt = (page: Page) => page.evaluate(() => {
  const r = (window as never as { theo: { lay: { menu: { buttons: { id: string; rect: Rect }[] } } } }).theo.lay.menu.buttons.find(b => b.id === 'single')!.rect;
  return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
});
/** Провести ролик `name`: дождаться, что он идёт (время > 0,1 с) или уже кончился (сторож / ошибка); `escape` — пропустить
 *  отпусканием Escape, `end` — дать доиграть. Итог — исход ролика (по журналу проигрывателя). */
export async function passClip(page: Page, name: string, how: 'escape' | 'end', log: string[]): Promise<Outcome> {
  const seen = (v: VInfo) => v?.outcomes.filter(o => o.name === name).length ?? 0;
  const before = seen(await vinfo(page));
  let state = '';
  await expect.poll(async () => {
    const v = await vinfo(page);
    const scr = await page.locator('#state').getAttribute('data-screen');
    state = v?.phase === 'playing' && v.name === name && v.t > 0.1 ? 'playing' : seen(v) > before ? 'done' : `экран ${scr}: ${JSON.stringify(v)}`;
    return state === 'playing' || state === 'done' ? 'ok' : state;
  }, { timeout: 30_000, message: `ролик ${name}: идёт или кончился` }).toBe('ok');
  let size = '';
  if (state === 'playing') {
    const v = (await vinfo(page))!;
    size = v.size ? ` ${v.size.w}×${v.size.h}` : '';
    if (how === 'escape') await page.keyboard.press('Escape');
  }
  await expect.poll(async () => seen(await vinfo(page)), { timeout: 30_000 }).toBeGreaterThan(before);
  const o = (await vinfo(page))!.outcomes.filter(x => x.name === name).at(-1)!;
  log.push(`${name}: ${state === 'playing' ? 'играл' : 'не показан'}${size} → ${o.outcome}${o.why ? ` (${o.why})` : ''}`);
  return o;
}


const MODS = 'modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';

/** Состояние каталога (`built/…`) → .tsg из лаборатории той же сборки (файлы игры — из того же IndexedDB) → файл `out`. */
export async function builtTsg(context: BrowserContext, state: string, out: string, errors: string[]): Promise<void> {
  const lab = await context.newPage();
  lab.on('pageerror', e => errors.push(`лаборатория: ${String(e)}`));
  await lab.goto(`./?view=play&state=${state}&${MODS}`);
  await expect(lab.locator('#status')).toContainText(`открыто: ${state}`, { timeout: 120_000 });
  const [dl] = await Promise.all([lab.waitForEvent('download'), lab.locator('#save').click()]);
  await dl.saveAs(out);
  await lab.close();
}

/** Страница игры в меню: .tsg в слот 1 → Load → слот 1 → Realm → пуск времени. */
export async function loadTsg(page: Page, file: string): Promise<void> {
  await page.locator('#open-slot').selectOption('0');
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await page.evaluate(() => (window as never as { theo: { settled(): Promise<void> } }).theo.settled());
  await clickAt(page, 400, 156); // слот 1
  await expect(screenAttr(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await page.keyboard.press('Backspace'); // пуск времени
}

/** Текст открытого окна миссии (null — нет). */
export const windowText = (page: Page) => page.evaluate(() => (window as never as { theo: { missionWins: { info: { text: string } | null } } }).theo.missionWins.info?.text ?? null);
