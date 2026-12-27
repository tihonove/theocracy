// Тесты: `npm run check` — без эталона; `npm run check:full` (THEO_FULL=1) — плюс tests/full/ (нужен живой эталон).
// Покрытие: модули симуляции из таблицы src/modules.ts и модули этапа 5 (platform, lab) — не ниже 90 % строк каждый.
// Исключены (только браузер: DOM, IndexedDB, выбор файлов) — их проходит Playwright (tests/e2e/), список и причины —
// stages/5-core/out/how-to-run.md, «Покрытие».
import { defineConfig } from 'vitest/config';
import { loadersSrc } from './vite.config.ts';
import { existsSync, readdirSync } from 'node:fs';
import { MODULES } from './src/modules.ts';

const full = !!process.env.THEO_FULL;
// заявленные, но не начатые модули (каталога нет) порог не получают
const sim = MODULES.filter(m => (m.layer === 'sim' || m.name === 'sound') && existsSync(m.dir)); // этап 21: звук — порог 90 %
// этап 6: вид, ввод, приложение (оболочка) — тоже порог 90 %
const shell = MODULES.filter(m => m.stage === '6-shell' && existsSync(m.dir)).map(m => m.dir);
const covered = [...sim.map(m => m.dir), 'src/platform', 'src/lab', ...shell];
// порог по шаблону «каталог/**» считается по всем файлам каталога вместе с подкаталогами; у модулей этапа 6 порог ещё и
// на каждом подкаталоге (view/province, view/realm, view/saveload, view/node), чтобы большой подкаталог не прятал малый
const subdirs = shell.flatMap(d => readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => `${d}/${e.name}`));
// этап 15: связка экономики с панелями — порог 90 % на каждом своём файле (не только на каталоге src/app)
const own15 = ['src/app/economy-panels.ts', 'src/app/economy-values.ts'];
// этап 13: модуль — библиотека сквозной партии и автопрогона tests/playthrough/lib (харнесс, генератор команд) — порог 90 %
const own13 = ['tests/playthrough/lib'];
// этап 67: облачные сохранения — модуль платформы src/platform/cloud (каталог) и связка с сохранениями порта — порог 90 % на каждом
const own67 = ['src/platform/cloud/**/*.ts', 'src/app/cloud-saves.ts'];
/** Только браузер — покрывает Playwright. src/app/main.ts — страница игры (DOM, canvas, requestAnimationFrame). */
export const BROWSER_ONLY = ['src/platform/idb.ts', 'src/platform/cache-idb.ts', 'src/platform/pick.ts', 'src/lab/main.ts', 'src/lab/boot.ts', 'src/app/main.ts', 'src/app/music-page.ts', 'src/app/present.ts', 'src/platform/sets-idb.ts', 'src/platform/video/transcode.ts', 'src/platform/video/transcode-worker.ts', 'src/app/video-spike.ts', 'src/app/video-player.ts', 'src/app/video-page.ts', 'src/app/video-lab.ts', 'src/platform/video/idb.ts', 'src/platform/video/open.ts', 'src/platform/video/worker-transcoder.ts', 'src/app/cloud-page.ts', 'src/app/launcher/main.ts', 'src/app/launcher/entry.ts', 'src/app/launcher/decor.ts', 'src/app/moved-page.ts']; // этап 106: плашка «сайт переехал» (DOM) — tests/e2e/pages-moved106.spec.ts; решение и тексты (moved.ts) — под порогом; // этап 102: страница лаунчера (DOM: сборка страницы, вход; decor.ts — canvas → blob → переменные CSS) — tests/e2e/launcher-102-game.spec.ts; автомат состояний, адреса, тексты, блоки и рисунки — под порогом; // этап 67: облако на странице игры (DOM, скрипт Google) — tests/e2e/cloud67-sync.spec.ts; этап 61: перекодирование роликов (WebCodecs, воркер, страница-спайк) — tests/e2e/video61-spike.spec.ts; ролики в IndexedDB, воркер очереди, библиотека страницы — tests/e2e/build-user-video61.spec.ts; проигрыватель <video>, ролики страницы и их лаборатория — tests/e2e/video61-game.spec.ts; // этап 59: реестр наборов в IndexedDB — image59-*.spec.ts; этап 22: музыка страницы (DOM, <audio>) — tests/e2e/music-*.spec.ts; этап 55: вывод WebGL — scale-*.spec.ts; этап 56: локальная копия в IndexedDB — file-cache56-game.spec.ts

export default defineConfig({
  resolve: { alias: { '@loaders': loadersSrc } },
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: full ? [] : ['tests/full/**'],
    testTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: [...covered, ...own13].map(d => `${d}/**/*.ts`),
      exclude: BROWSER_ONLY,
      reporter: ['text-summary', 'text'],
      reportsDirectory: 'coverage',
      thresholds: Object.fromEntries([...[...covered, ...subdirs, ...own13].map(d => `${d}/**/*.ts`), ...own15, ...own67].map(g => [g, { lines: 90 }])),
    },
  },
});
