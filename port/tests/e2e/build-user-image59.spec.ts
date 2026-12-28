// Этап 59, критерии 1–5, 7 (быстрая часть): сборка «принеси свои» (проект build-user общего конфига и playwright.image59.config.ts),
// страница игры /play.html. Образы собираются в тесте (tests/lib/disc-write.ts), манифесты файлов игры и музыки подменяются
// маленькими (page.route) — файлы игры на машине не нужны. Проверяется: образ .mdf+.mds одним действием → файлы игры + музыка
// (блок «Музыка» обновился), ход импорта, строки места и наборов, повторный заход без импорта, «забыть файлы» через реестр;
// .iso — «музыки в образе нет», другая версия — предупреждение, игра не блокируется; нет обязательного — не стартует;
// испорченный образ / чужой ISO — понятное сообщение без падения. Настоящие образы — image59-perf.spec.ts.
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { audioTracks, cat, enc, makeIso, makeMds, makeWise, peStub, rawData, rnd } from '../lib/disc-write.ts';
import { AUDIO, manifestJson as musicManifestJson, pcm } from '../platform/music-lib.ts';
import type { GameManifestJson } from '../../src/platform/upload.ts';

/** Этап 59 + 58: IMAGE59_PAGES=1 — сборка для GitHub Pages под /theocracy/: страница игры — корень, классический кадр — ?classic. */
const PAGES = !!process.env.IMAGE59_PAGES;
const START = PAGES ? './?classic' : 'play.html';

const GAME: Record<string, Uint8Array> = {
  'data/campaign/init.dat': rnd(3000, 1).map(x => x & 7), 'data/selap.txt': enc('SELAP'), 'data/8/Map.raw': rnd(500, 2),
  'data/extra/a.raw': enc('A'), 'data/extra/b.raw': enc('B'),
};
const REQUIRED = ['data/campaign/init.dat', 'data/selap.txt', 'data/8/Map.raw'];
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const GAME_MANIFEST: GameManifestJson = { format: 1, source: 'тест этапа 59', files: Object.entries(GAME).map(([p, b]) => [p, sha(b), REQUIRED.includes(p) ? 1 : 0]) };

const setupOf = (g: Record<string, Uint8Array>) => makeWise(Object.entries(g).map(([p, data]) => ({ target: '%MAINDIR%\\' + p.replace(/\//g, '\\'), data })));
const isoOf = (g: Record<string, Uint8Array> = GAME) => makeIso([{ path: 'setup.EXE', data: setupOf(g) }, { path: 'Autorun.exe', data: peStub() },
  { path: 'Addon/data/selap.txt', data: enc('другая версия') }], { joliet: true, label: 'THEOCRACY' });
function mdfDisc() {
  const iso = isoOf(), n = iso.length / 2048; // число: сектор ISO
  const audio = [2, 3, 4].map(t => audioTracks([AUDIO[t]]).bytes);
  for (const [k, t] of [2, 3, 4].entries()) audio[k].set(pcm(t));
  return { mdf: cat(rawData(iso), ...audio), mds: makeMds([{ audio: false, sectors: n }, ...[2, 3, 4].map(t => ({ audio: true, sectors: AUDIO[t] }))]) };
}
const file = (name: string, b: Uint8Array) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(b) });

async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (PAGES) { // под Pages: все запросы к своему хосту — под подпутём, ответов ≥ 400 нет
    const base = new URL(test.info().project.use.baseURL!);
    page.on('request', r => { const u = new URL(r.url()); if (/^https?:$/.test(u.protocol) && u.origin === base.origin && !u.pathname.startsWith(base.pathname)) errors.push(`вне подпути: ${r.url()}`); });
    page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  }
  await page.route('**/game-manifest.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(GAME_MANIFEST) }));
  await page.route('**/music-manifest.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(musicManifestJson()) }));
  await page.goto(START);
  await expect(page.locator('#uploader')).toBeVisible({ timeout: 30_000 });
  return errors;
}

test.describe('этап 59: образ диска на стартовой странице (собранные в тесте образы)', () => {
  test('.mdf + .mds одним действием → файлы игры + музыка; ход; место и наборы; повторный заход без импорта; «забыть» через реестр', async ({ page }) => {
    const errors = await open(page);
    await expect(page.locator('#uploader')).toContainText('disc image');
    await expect(page.locator('#pick-any')).toHaveAttribute('multiple', '');
    await expect(page.locator('#storage-line')).toContainText('storage: ');
    await expect(page.locator('#continue-anyway')).toHaveCount(0); // страница игры: без обязательных не стартует
    await page.evaluate(() => { // ход импорта: все тексты #progress
      const w = window as unknown as { __seen: string[] }, el = document.getElementById('progress')!;
      w.__seen = [];
      new MutationObserver(() => w.__seen.push(el.textContent ?? '')).observe(el, { childList: true, characterData: true, subtree: true });
      // на время импорта «забыть», «продолжить» и поля выбора выключены
      const fg = document.getElementById('forget') as HTMLButtonElement, pick = document.getElementById('pick-any') as HTMLInputElement;
      new MutationObserver(() => { if (fg.disabled) w.__seen.push(`заперто: забыть ${fg.disabled}, выбор ${pick.disabled}`); }).observe(fg, { attributes: true });
    });
    const { mdf, mds } = mdfDisc();
    await page.locator('#pick-any').setInputFiles([file('DISC.mdf', mdf), file('DISC.mds', mds)]);
    await expect(page.locator('#progress')).toContainText('done: 5 of 5 files checked (mdf+mds (DISC.mdf) → iso9660', { timeout: 60_000 });
    const seen = await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen);
    expect(seen).toContain('заперто: забыть true, выбор true');
    await expect(page.locator('#forget')).toBeEnabled();
    await expect(page.locator('#pick-any')).toBeEnabled();
    for (const re of [/^unpacking: Wise: opening/, /^game files: \d of 5/, /^music: \d of 3/]) expect(seen.some(t => re.test(t)), seen.join(' | ')).toBe(true);
    await expect(page.locator('#report-required')).toHaveText('required for Prophecy: 3 of 3 match');
    await expect(page.locator('#report-origin')).toHaveText('mdf+mds (DISC.mdf) → iso9660 (DISC (data track).iso) → Wise (setup.EXE)');
    await expect(page.locator('#report-version')).toHaveCount(0);
    await expect(page.locator('#import-music')).toContainText('imported: tracks 2, 3, 4; exact matches: 3');
    await expect(page.locator('#music-summary')).toContainText('tracks 2–8: 3 of 3'); // блок «Музыка» обновился тем же действием
    await expect(page.locator('#sets-line')).toHaveAttribute('data-sets', 'game,music');
    await expect(page.locator('#sets-line')).toContainText('game — 5 files');
    await expect(page.locator('#sets-line')).toContainText('music — 3 files');
    await expect(page.locator('#continue')).toBeEnabled();
    await page.locator('#continue').click();
    await expect(page.locator('#files-bar')).toContainText('your files (IndexedDB');
    expect(errors).toEqual([]);

    await page.reload(); // повторный заход — без импорта
    await expect(page.locator('#files-bar')).toContainText('5 files', { timeout: 30_000 });
    await expect(page.locator('#uploader')).toHaveCount(0);
    await expect(page.locator('#sets-line')).toContainText('game — 5 files');
    await expect(page.locator('#music-summary')).toContainText('tracks 2–8: 3 of 3');
    await page.locator('#forget').click(); // реестр: удалить набор «игра» — файлы и запись; музыка остаётся
    await expect(page.locator('#uploader')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#report-required')).toContainText('0 of 3 match');
    await expect(page.locator('#sets-line')).toHaveAttribute('data-sets', 'music');
  });

  test('.iso: музыки в образе нет — без ошибки; другая версия файла — предупреждение, игра не блокируется', async ({ page }) => {
    const errors = await open(page);
    await page.locator('#pick-any').setInputFiles([file('THEO.iso', isoOf({ ...GAME, 'data/selap.txt': enc('SELAP 1.1') }))]);
    await expect(page.locator('#progress')).toContainText('done', { timeout: 60_000 });
    await expect(page.locator('#import-music')).toContainText('no music in the image');
    await expect(page.locator('#report-required')).toHaveText('required for Prophecy: 2 of 3 match, different 1');
    await expect(page.locator('#report-required')).toHaveClass('ok');
    await expect(page.locator('#report-version')).toContainText('reference copy (sha256): 1');
    await expect(page.locator('#mismatched-required')).toContainText('data/selap.txt');
    await expect(page.locator('#continue')).toBeEnabled();
    await expect(page.locator('#music-summary')).toContainText('tracks 2–8: 0 of 3');
    // затем битый диск (setup.EXE — мусор, рядом Addon/data): набор не тронут
    const sets = await page.locator('#sets-line').textContent();
    const broken = makeIso([{ path: 'setup.EXE', data: cat(peStub(), rnd(5000, 9)) }, { path: 'Addon/data/selap.txt', data: enc('другая версия') }], { joliet: true });
    await page.locator('#pick-any').setInputFiles([file('BROKEN.iso', broken)]);
    await expect(page.locator('#progress .err')).toContainText('Nothing was saved', { timeout: 30_000 });
    await expect(page.locator('#report-required')).toHaveText('required for Prophecy: 2 of 3 match, different 1');
    await expect(page.locator('#sets-line')).toHaveText(sets!);
    await expect(page.locator('#continue')).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('нет обязательного файла — понятно каких, игра не стартует', async ({ page }) => {
    await open(page);
    const { ['data/8/Map.raw']: _, ...noMap } = GAME;
    await page.locator('#pick-any').setInputFiles([file('cut.iso', isoOf(noMap))]);
    await expect(page.locator('#progress')).toContainText('done', { timeout: 60_000 });
    await expect(page.locator('#report-blocked')).toContainText('The game will not start: required files missing: 1');
    await page.locator('#missing-required summary').click();
    await expect(page.locator('#missing-required')).toContainText('data/8/Map.raw');
    await expect(page.locator('#continue')).toBeDisabled();
  });

  test('испорченный образ, чужой ISO, не тот exe — понятное сообщение, страница жива', async ({ page }) => {
    const errors = await open(page);
    const { mdf, mds } = mdfDisc();
    await page.locator('#pick-any').setInputFiles([file('DISC.mdf', mdf.subarray(0, 20 * 2352)), file('DISC.mds', mds)]); // число: 20 секторов
    await expect(page.locator('#progress .err')).toContainText('No Theocracy game files were found in your selection', { timeout: 30_000 });
    await expect(page.locator('#progress .err')).toContainText('truncated');
    const foreign = makeIso([{ path: 'photos/cat.jpg', data: rnd(5000, 1) }, { path: 'tool.exe', data: peStub() }]);
    await page.locator('#pick-any').setInputFiles([file('other.iso', foreign)]);
    await expect(page.locator('#progress .err')).toContainText('Wise (TOOL.EXE)', { timeout: 30_000 });
    // тот же файл ещё раз — снова импорт (поле сбрасывается после выбора)
    await page.evaluate(() => { document.getElementById('progress')!.textContent = ''; });
    await page.locator('#pick-any').setInputFiles([file('other.iso', foreign)]);
    await expect(page.locator('#progress .err')).toContainText('Wise (TOOL.EXE)', { timeout: 30_000 });
    await page.locator('#pick-any').setInputFiles([file('setup.exe', cat(peStub(), rnd(5000, 9)))]);
    await expect(page.locator('#progress .err')).toContainText('Wise (setup.exe)', { timeout: 30_000 });
    await expect(page.locator('#uploader')).toBeVisible();
    await expect(page.locator('#sets-line')).toContainText('stored: nothing');
    expect(errors).toEqual([]);
  });
});
