// Этап 106: копия игры из Steam в сборке «принеси свои файлы» (playwright.steam106.config.ts): лаунчер → импорт (папка или файл, как у
// игрока) → «готово» → Играть → главный экран → Prophecy → провинция → Realm → сутки идут → сохранение → перезагрузка → загрузка →
// та же дата; музыка играет; ролики (если в копии есть movie/): intro и урок 1 перекодированы и показаны, отсутствующий пропущен.
// Копия — STEAM106_COPY; нет — пропуск. Пройденные шаги — STEAM106_RESULT (json) для отчёта проверки. STEAM106_TRACKS — какие
// дорожки должны найтись («2,3,…», пусто — никаких). STEAM106_SHOTS — каталог для снимков экранов (не в git: картинки игры).
import { expect, test, type Page } from '@playwright/test';
import { existsSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const COPY = process.env.STEAM106_COPY, RESULT = process.env.STEAM106_RESULT;
const TRACKS = process.env.STEAM106_TRACKS, SHOTS = process.env.STEAM106_SHOTS;
const steps: string[] = [];
const step = (s: string) => { steps.push(s); console.log(`[steam106] ${s}`); if (RESULT) writeFileSync(RESULT, JSON.stringify({ steps })); };

const screen = (page: Page) => page.locator('#state');
const day = (page: Page) => page.evaluate(() => (window as never as { __theo: { day(): number | null } }).__theo.day());
const settled = (page: Page) => page.evaluate(() => (window as never as { theo: { settled(): Promise<void> } }).theo.settled());
const slots = (page: Page) => page.evaluate(() => (window as never as { theo: { shell: { slots: (string | null)[] } } }).theo.shell.slots);
const music = (page: Page) => page.evaluate(() => (window as never as { __theo: { music(): { tracks: number[]; player: { status: string; track: number | null } } } }).__theo.music());
type V = { now: string | null; t: number; phase: string; name: string | null; size: { w: number; h: number } | null; known: string[]; outcomes: { name: string; outcome: string }[]; subtitle?: string | null };
/** До готовности страницы (перезагрузка) — «ничего не играет». */
const video = (page: Page): Promise<V> => page.evaluate(() => (window as never as { __theo?: { video(): V | null } }).__theo?.video() ?? { now: null, t: -1, phase: 'idle', name: null, size: null, known: [], outcomes: [] });
const clips = (page: Page) => page.evaluate(async () => (await (window as unknown as { __theoVideos?: { store: { list(): Promise<{ name: string; state: string }[]> } } }).__theoVideos?.store.list()) ?? []);
/** Снимок кадра игры — сам canvas, 1:1. */
async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  const url = await page.evaluate(() => (document.getElementById('screen') as HTMLCanvasElement).toDataURL('image/png'));
  writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(url.split(',')[1]!, 'base64'));
}
async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600); // число: кадр 800×600 (классика)
  await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(300); // число: мс
}

test('копия игры: импорт → главный экран → Prophecy → первые сутки → сохранение → загрузка', async ({ page }) => {
  test.skip(!COPY, 'нет STEAM106_COPY — путь к копии игры (папка, zip, образ)');
  expect(existsSync(COPY!), `нет ${COPY}`).toBe(true);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));

  await page.goto('/');
  const stage = page.locator('#ln-stage');
  await expect(stage).toHaveAttribute('data-phase', 'need-files', { timeout: 60_000 });
  const dir = statSync(COPY!).isDirectory(), t0 = Date.now();
  await page.locator(dir ? '#ln-pick-dir' : '#ln-pick-any').setInputFiles(COPY!);
  await expect(stage).toHaveAttribute('data-phase', /^(ready|error)$/, { timeout: 600_000 });
  if (await stage.getAttribute('data-phase') === 'error') throw new Error(`лаунчер не принял копию: ${await stage.innerText()}`);
  await page.locator('#ln-sec-files > summary').click();
  const line = page.locator('#ln-files-line');
  step(`импорт (${dir ? 'папка' : 'файл'}): обязательных ${await line.getAttribute('data-ok')} из ${await line.getAttribute('data-total')} совпали, ${Math.round((Date.now() - t0) / 1000)} с`);

  await expect(page.locator('#ln-play')).toBeVisible();
  await page.goto('/play.html?classic&novideo'); // «Играть» ведёт на play.html; классика — кадр 800×600; ролики — не предмет партии (их считает скрипт)
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  await settled(page);
  await shot(page, 'menu');
  step('главный экран открылся');

  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro', { timeout: 60_000 });
  await settled(page);
  await shot(page, 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await settled(page);
  await shot(page, 'province');
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  await settled(page);
  await shot(page, 'realm');
  step('Prophecy: провинция и карта Realm открылись');

  const { tracks } = await music(page);
  if (TRACKS !== undefined) expect(tracks.join(',')).toBe(TRACKS);
  if (tracks.length) {
    await expect.poll(async () => (await music(page)).player, { timeout: 30_000 }).toMatchObject({ status: 'playing', track: 8 }); // карта Realm — дорожка 8
    step(`музыка: дорожки ${tracks.join(', ')}; на карте Realm играет 8`);
  } else step('музыки нет — игра идёт без неё');

  const d0 = (await day(page))!;
  expect(typeof d0).toBe('number');
  await page.keyboard.press('Backspace'); // пуск времени
  await expect.poll(async () => (await day(page)) ?? 0, { timeout: 60_000 }).toBeGreaterThan(d0);
  await page.keyboard.press('Backspace'); // пауза
  await settled(page);
  const d1 = (await day(page))!;
  step(`время идёт: прошло суток ${d1 - d0}`);

  await clickAt(page, 120, 13); // Save
  await expect(screen(page)).toHaveAttribute('data-screen', 'save');
  await settled(page);
  await clickAt(page, 400, 156 + 31); // число: строка второго слота
  const name = await page.evaluate(() => (window as never as { theo: { shell: { saveName: string } } }).theo.shell.saveName);
  expect(name).toBeTruthy();
  await clickAt(page, 364, 330); // Ok
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await settled(page);
  step(`сохранение записано: «${name}»`);

  await page.reload(); // файлы игры и сохранение — уже из хранилища браузера
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  await clickAt(page, 43, 291); // Load
  await expect(screen(page)).toHaveAttribute('data-screen', 'load');
  await settled(page);
  expect((await slots(page))[1]).toBe(name);
  await clickAt(page, 400, 156 + 31);
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  await settled(page);
  expect(await day(page)).toBe(d1);
  step('загрузка после перезагрузки страницы: та же дата');

  await page.goto('/play.html?classic'); // с роликами: библиотека перекодирует найденные фоном
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  const have = (await clips(page)).map(c => c.name);
  if (have.includes('intro') && have.includes('tutorial1')) {
    await page.evaluate(() => (window as unknown as { __theoVideos: { get(n: string): Promise<unknown> } }).__theoVideos.get('tutorial1')); // урок — без очереди
    for (const n of ['tutorial1', 'intro', 'logo'].filter(x => have.includes(x)))
      await expect.poll(async () => (await clips(page)).find(c => c.name === n)?.state, { timeout: 600_000, intervals: [1000] }).toBe('ready');
    await page.reload();
    const want = ['ubi_logo', 'logo', 'intro'].filter(n => have.includes(n));
    for (const n of want) {
      await expect.poll(async () => { const v = await video(page); return v.phase === 'playing' && v.name === n && v.t > 1 ? 'играет' : `${v.name} ${v.phase} ${v.t}`; }, { timeout: 60_000, intervals: [100] }).toBe('играет'); // число: с ролика
      await page.keyboard.press('Escape');
      await expect.poll(async () => (await video(page)).name).not.toBe(n);
    }
    expect((await video(page)).outcomes.map(o => `${o.name}:${o.outcome}`)).toEqual(want.map(n => `${n}:skipped`));
    step(`ролики: в копии ${have.length}; при старте показаны ${want.join(', ')}${have.includes('ubi_logo') ? '' : ' (ubi_logo нет — пропущен)'}`);
    const b = await page.evaluate(() => (window as never as { theo: { lay: { menu: { buttons: { id: string; rect: { x: number; y: number; w: number; h: number } }[] } } } }).theo.lay.menu.buttons.find(x => x.id === 'tutorial')!.rect);
    await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    await clickAt(page, b.x + (b.w >> 1), b.y + (b.h >> 1));
    await clickAt(page, 587, 564); // Start — урок 1
    await expect.poll(async () => { const v = await video(page); return v.name === 'tutorial1' && v.phase === 'playing' && !!v.subtitle; }, { timeout: 60_000, intervals: [100] }).toBe(true);
    const v = await video(page);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, 'tutorial1.png') });
    await page.keyboard.press('Escape');
    step(`урок 1: ролик ${v.size!.w}×${v.size!.h} играет, субтитры идут`);
  } else step('роликов в копии нет — игра идёт без них');

  expect(errors).toEqual([]);
  step('готово: ошибок страницы нет');
});
