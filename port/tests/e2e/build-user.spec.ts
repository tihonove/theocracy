// Сборка «принеси свои» (dist-user/, VITE_GAME_FILES=user) под vite preview: загрузка папки и zip, сверка, IndexedDB.
import { expect, test, type Page } from '@playwright/test';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { requiredPaths } from '../../src/platform/node/game-manifest.ts';
import { gameDir } from '../../src/platform/node/gamedir.ts';
import { makeZip } from '../lib/zip-write.ts';
import { privacyRoundTrip } from './helpers/privacy.ts';

const REQUIRED = [...requiredPaths()].sort();
const N = REQUIRED.length;
/** Вид «состояние таблицами» стартового состояния (главная лаборатории — список «вид × состояние»). */
const START = '/?view=table&state=init';

async function startState(page: Page) {
  await expect(page.locator('#date')).toHaveText('1419/07/04', { timeout: 30_000 });
  await expect(page.locator('#summary')).toContainText('казна 450');
  await expect(page.locator('#files-bar')).toContainText('загруженные пользователем (IndexedDB');
}

test.describe('сборка «принеси свои»', () => {
  let tmp = '';
  test.beforeAll(() => { tmp = mkdtempSync(join(tmpdir(), 'theo-e2e-')); });
  test.afterAll(() => { rmSync(tmp, { recursive: true, force: true }); });

  test('папка: все обязательные под вложенным корнем с другим регистром → отчёт «всё совпало» → старт; повторный заход из IndexedDB; «забыть файлы»', async ({ page }) => {
    // «Мои игры/THEOCRACY/DATA/...» — корень на глубине 2, каталог data в верхнем регистре; плюс лишний файл
    const root = join(tmp, 'Мои игры', 'THEOCRACY');
    for (const p of REQUIRED) {
      const dst = join(root, p.replace(/^data\//, 'DATA/'));
      mkdirSync(dirname(dst), { recursive: true });
      copyFileSync(join(gameDir(), p), dst);
    }
    mkdirSync(join(tmp, 'Мои игры', 'other'), { recursive: true });
    copyFileSync(join(gameDir(), 'data/selap.txt'), join(tmp, 'Мои игры', 'THEOCRACY', 'notes.txt'));

    await page.goto(START);
    await expect(page.locator('#uploader')).toBeVisible();
    await expect(page.locator('#report-required')).toContainText(`0 из ${N} совпали, не хватает ${N}`);
    await expect(page.locator('#continue')).toBeDisabled();

    await page.locator('#pick-dir').setInputFiles(join(tmp, 'Мои игры'));
    await expect(page.locator('#progress')).toContainText('готово', { timeout: 60_000 });
    await expect(page.locator('#report-required')).toHaveText(`обязательные для Prophecy: ${N} из ${N} совпали`);
    await expect(page.locator('#report')).toContainText('регистр имён исправлен');
    await expect(page.locator('#report')).toContainText('лишних 1');
    await expect(page.locator('#report')).toContainText('корень игры: «Мои игры/THEOCRACY»');
    await expect(page.locator('#continue')).toBeEnabled();
    await page.locator('#continue').click();
    await startState(page);
    await expect(page.locator('#files-bar')).toContainText(`${N} шт.`);

    // повторный заход: без загрузки
    await page.reload();
    await startState(page);
    await expect(page.locator('#uploader')).toHaveCount(0);

    // «забыть файлы» → снова загрузчик, хранилище пусто
    await page.locator('#forget').click();
    await expect(page.locator('#uploader')).toBeVisible();
    await expect(page.locator('#report-required')).toContainText(`0 из ${N} совпали`);
  });

  // этап 59: «отличаются» больше не блокирует (мягкая сверка), блокирует «не хватает»; «продолжить с неполным набором» — только лаборатория
  test('zip с подмножеством: отчёт честно говорит, чего не хватает; продолжить с неполным набором (лаборатория) → старт; повторный заход', async ({ page }) => {
    const subset = ['data/campaign/init.dat', 'data/selap.txt', 'data/8/pointer.raw'];
    const zip = makeZip([
      ...subset.map((p, i) => ({ path: 'theocracy_base/' + (i === 1 ? p.toUpperCase() : p), data: new Uint8Array(readFileSync(join(gameDir(), p))), method: (i % 2 ? 0 : 8) as 0 | 8 })),
      { path: 'theocracy_base/data/8/bird1.sp1', data: new TextEncoder().encode('подмена'), method: 8 },
      { path: 'theocracy_base/ReadME.txt', data: new TextEncoder().encode('readme'), method: 8 },
    ]);
    await page.goto(START);
    await page.locator('#pick-zip').setInputFiles({ name: 'Theocracy.zip', mimeType: 'application/zip', buffer: Buffer.from(zip) });
    await expect(page.locator('#progress')).toContainText('готово', { timeout: 30_000 });
    await expect(page.locator('#report-required')).toHaveText(`обязательные для Prophecy: 3 из ${N} совпали, не хватает ${N - 4}, отличаются 1`);
    await expect(page.locator('#mismatched-required')).toContainText('data/8/bird1.sp1');
    await page.locator('#missing-required summary').click();
    await expect(page.locator('#missing-required')).toContainText('data/8/bird2.sp1');
    await expect(page.locator('#report')).toContainText('корень игры: «theocracy_base»; источник: zip (Theocracy.zip)'); // этап 59: zip раскрывает цепочка источников
    await expect(page.locator('#continue')).toBeDisabled();
    await page.locator('#continue-anyway').click();
    await startState(page);
    await expect(page.locator('#files-bar')).toContainText('4 шт.');

    await page.reload();
    await startState(page);
    await expect(page.locator('#uploader')).toHaveCount(0);
  });

  test('перетаскивание zip на страницу → отчёт', async ({ page }) => {
    const zip = makeZip([{ path: 'g/data/selap.txt', data: new Uint8Array(readFileSync(join(gameDir(), 'data/selap.txt'))) }]);
    await page.goto(START);
    const dt = await page.evaluateHandle(bytes => {
      const d = new DataTransfer();
      d.items.add(new File([new Uint8Array(bytes)], 'g.zip', { type: 'application/zip' }));
      return d;
    }, [...zip]);
    await page.locator('#drop').dispatchEvent('drop', { dataTransfer: dt });
    await expect(page.locator('#progress')).toContainText('готово', { timeout: 30_000 });
    await expect(page.locator('#report-required')).toContainText(`1 из ${N} совпали`);
    await expect(page.locator('#report')).toContainText('корень игры: «g»; источник: zip (g.zip)');
  });

  test('битый zip — понятная ошибка, загрузчик остаётся', async ({ page }) => {
    await page.goto(START);
    await page.locator('#pick-zip').setInputFiles({ name: 'broken.zip', mimeType: 'application/zip', buffer: Buffer.from('это не zip, а просто текст длиннее двадцати двух байт') });
    await expect(page.locator('#progress .err')).toContainText('не zip');
    await expect(page.locator('#uploader')).toBeVisible();
  });
});

// этап 64: privacy.html в сборке под превью — ссылка с игры и обратно
test('privacy.html: со страницы игры и обратно (превью сборки)', async ({ page, baseURL }) => { await privacyRoundTrip(page, baseURL!); });
