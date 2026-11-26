// Этап 22, критерии 4, 7, 9 — музыка в браузере (проект dev; дорожки — с дев-сервера `/music/`, если сжаты в work/22-music):
//  - /play.html: журнал CD страницы (__theo.musicLog — вид журнала эталона): меню — 3, Prophecy (заставка) — 6/7, Ok — 2/5,
//    Escape (Realm) — 8; после первого жеста проигрыватель <audio> играет дорожку с сервера;
//  - Settings: ползунок музыки порта — громкость сразу, OK — хранится (IndexedDB), после перезагрузки та же; CD Tracks выкл. — стоп;
//  - нет музыки (сервер без /music/ — запросы отвечают 404): игра идёт, строка #music-note — один раз;
//  - лаборатория, вид «музыка»: меню, Realm, провинция — с музыкой и без.
import { expect, test, type Page } from '@playwright/test';
import { MUSIC_SLIDER, SETTINGS_AT, sliderKnobDx } from '../../src/view/panels/index.ts';

type Music = { mode: number; on: boolean; volume: number; actual: number; player: { status: string; track: number | null; volume: number; unlocked: boolean }; notice: string | null; tracks: number[] };
const theo = (page: Page) => ({
  log: () => page.evaluate(() => (window as never as { __theo: { musicLog(): string[] } }).__theo.musicLog()),
  music: () => page.evaluate(() => (window as never as { __theo: { music(): Music } }).__theo.music()),
});
const plays = async (page: Page) => (await theo(page).log()).flatMap(l => { const m = / ev=play t0=(\d+)/.exec(l); return m ? [Number(m[1])] : []; });
const screen = (page: Page) => page.locator('#state');

async function at(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; // число: экран игры 800×600
}
async function clickAt(page: Page, x: number, y: number) {
  const p = await at(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(150);
}
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}
const noMusic = (page: Page) => page.route('**/music/**', r => r.fulfill({ status: 404, body: 'нет' }));
const realmSettings = (page: Page) => page.evaluate(() => !!(window as never as { __theo: { shell(): { realmPanels?: { settings?: unknown } } } }).__theo.shell().realmPanels?.settings);

async function toRealm(page: Page) {
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
}

test('play.html: меню 3 → заставка 6/7 → провинция 2/5 → Realm 8; дорожка играет после жеста', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await expect.poll(() => plays(page)).toEqual([3]);
  const log = await theo(page).log();
  expect(log[0]).toBe('ms=0 th=main cat=4 on=1 rnd=0 ev=stop'); // конструктор cCDPlayer — первая строка, как у эталона
  const m0 = await theo(page).music();
  expect(m0.player.unlocked).toBe(false); // autoplay: до жеста молчит, но для логики дорожка идёт
  expect(m0.actual).toBe(3);
  await clickAt(page, 60, 261); // Prophecy — первый жест
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await expect.poll(async () => (await plays(page)).length).toBe(2);
  expect([6, 7]).toContain((await plays(page))[1]);
  await clickAt(page, 464, 537); // Ok
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await expect.poll(async () => (await plays(page)).length).toBe(3);
  expect([2, 5]).toContain((await plays(page))[2]);
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await expect.poll(async () => (await plays(page)).at(-1)).toBe(8);
  const m = await theo(page).music();
  expect(m.player.unlocked).toBe(true);
  if (m.tracks.length) { // дорожки сжаты сборкой (npm run gen:music) — <audio> играет дорожку с сервера
    expect(m.notice).toBeNull();
    await expect.poll(async () => (await theo(page).music()).player.status, { timeout: 15_000 }).toBe('playing');
    expect((await theo(page).music()).player.track).toBe(8);
  } else expect(m.notice).toContain('Музыки нет');
  expect(errors).toEqual([]);
});

test('play.html: ползунок музыки в Settings — сразу и после перезагрузки; CD Tracks выкл. — стоп', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/play.html');
  await toRealm(page);
  await page.keyboard.press('o');
  await expect.poll(() => realmSettings(page)).toBe(true);
  const w = await page.evaluate(([t, k]) => { const r = (window as never as { theo: { res: { image(p: string): { width: number } } } }).theo.res; return [r.image(t).width, r.image(k).width]; },
    [MUSIC_SLIDER.track, MUSIC_SLIDER.knob] as const);
  const v0 = (await theo(page).music()).volume;
  expect(v0).toBe(255); // умолчание порта
  const kx = SETTINGS_AT.x + MUSIC_SLIDER.x + sliderKnobDx(MUSIC_SLIDER, v0, w[0], w[1]) + 2, ky = SETTINGS_AT.y + MUSIC_SLIDER.y + 2; // число: внутрь бегунка
  const p0 = await at(page, kx, ky), p1 = await at(page, kx - 50, ky); // число: на 50 пикселей влево
  await page.mouse.move(p0.x, p0.y); await page.waitForTimeout(100);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move(p1.x, p1.y, { steps: 5 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(200);
  await expect.poll(async () => (await theo(page).music()).volume).toBeLessThan(v0);
  const v = (await theo(page).music()).volume;
  expect((await theo(page).music()).player.volume).toBe(v); // проигрыватель — сразу
  await page.keyboard.press('Enter'); // OK — .gamesettings и громкость музыки порта
  await expect.poll(() => realmSettings(page)).toBe(false);
  await page.waitForTimeout(500); // запись в IndexedDB
  await page.reload();
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await expect.poll(async () => (await theo(page).music()).volume).toBe(v); // читается в очереди открытия
  expect((await theo(page).music()).player.volume).toBe(v);
  await toRealm(page);
  await page.keyboard.press('o');
  await expect.poll(() => realmSettings(page)).toBe(true);
  // флажок CD Tracks (0x26, 0xb9) — выкл.: режим 4, CDROMSTOP
  await clickAt(page, SETTINGS_AT.x + 0x26 + 4, SETTINGS_AT.y + 0xb9 + 4); // число: внутрь флажка
  await expect.poll(async () => (await theo(page).music()).on).toBe(false);
  const m = await theo(page).music();
  expect([m.mode, m.actual]).toEqual([1, 0]); // выкл.: режим 4 и STOP; следующий кадр Realm вернул режим 1 — без музыки ✅ records/settings
  expect((await theo(page).log()).slice(-3)).toEqual([expect.stringMatching(/cat=4 on=0 .*ev=cat$/), expect.stringMatching(/cat=4 on=0 .*ev=stop$/), expect.stringMatching(/cat=1 on=0 .*ev=cat$/)]);
  expect(['stopped', 'none']).toContain(m.player.status);
  expect(errors).toEqual([]);
});

test('нет музыки (сервер без /music/): игра идёт, сообщение — один раз', async ({ page }) => {
  const errors = watchErrors(page);
  await noMusic(page);
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await expect(page.locator('#music-note')).toBeVisible();
  await expect(page.locator('#music-note')).toContainText('Музыки нет');
  const said = await page.locator('#music-note').textContent();
  await toRealm(page); // экраны меняются, логика выбирает дорожки — немой проигрыватель
  expect(await plays(page)).toEqual(expect.arrayContaining([3, 8]));
  await page.waitForTimeout(6000); // число: мс — больше опроса (5 с): перевыбора и повторного сообщения нет
  expect(await page.locator('#music-note').textContent()).toBe(said);
  const m = await theo(page).music();
  expect(m.tracks).toEqual([]);
  expect(m.notice).toBe(said);
  expect((await plays(page)).at(-1)).toBe(8);
  expect(errors).toEqual([]);
});

for (const [state, id, want] of [['built/music-menu', 'mus-track', '3'], ['built/music-realm', 'mus-track', '8'], ['built/music-province', 'mus-mode', '3']] as const) {
  for (const without of [false, true]) {
    test(`лаборатория, вид «музыка»: ${state}${without ? ' без файлов музыки' : ''}`, async ({ page }) => {
      const errors = watchErrors(page);
      if (without) await noMusic(page);
      await page.goto(`/?view=music&state=${state}&t=5`);
      await expect(page.locator(`#${id}`)).toHaveText(want, { timeout: 60_000 });
      await expect(page.locator('#mus-ticks')).toContainText('ev=play');
      await expect(page.locator('#mus-source')).toContainText(without ? 'нет — вид идёт без звука' : 'дорожки:');
      expect(errors).toEqual([]);
    });
  }
}
