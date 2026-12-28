// Этап 54, критерий 6: конфиги Playwright не цепляют лишние спеки по пути worktree. Playwright сверяет RegExp testMatch /
// testIgnore с АБСОЛЮТНЫМ путём файла (node_modules/playwright/lib/common: createFileMatcher — `re.test(filePath)`), а
// testMatch/testIgnore проекта заменяют верхние (takeFirst). Шаблон без якоря совпадает с подстрокой каталога: у этапа 53
// шаблон `wide-` совпал с `…/53-wide-screen/…`. Здесь — тот же сопоставитель Playwright над всеми спеками tests/e2e/ при
// «злых» корнях пути: состав каждого проекта тот же, что при обычном корне; каждый спек общего конфига — ровно в одном
// проекте или осознанно ни в каком (замеры); «широкие» спеки этапа 53 и замеры *-perf не попадают ни в dev, ни в s54.
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PlaywrightTestConfig } from '@playwright/test';

const port = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { createFileMatcher } = createRequire(import.meta.url)('playwright/lib/util') as
  { createFileMatcher(p: unknown): (file: string) => boolean };

/** Все спеки tests/e2e/ (имя файла) и имена, которые придут со слиянием этапа 53 (их в ветке нет — проверяем заранее). */
const SPECS = readdirSync(join(port, 'tests/e2e')).filter(f => f.endsWith('.spec.ts')).sort();
const FUTURE53 = ['wide-province.spec.ts', 'wide-layout.spec.ts', 'wide-matrix.spec.ts', 'wide-fullscreen.spec.ts', 'wide53-perf.spec.ts'];
const ALL = [...new Set([...SPECS, ...FUTURE53])].sort();
/** Осознанно ни в одном проекте общего конфига и не в s54: замеры (*-timing, *-perf), широкие спеки этапа 53 и вывод этапа 55
 *  (scale-*; свои конфиги). */
const OWN_CONFIG = (s: string) => /^(wide|scale-|pages-|cloud67-|deploy64-)|-(timing|perf)\.spec\.ts$/.test(s); // этап 58: pages-* — playwright.pages58.config.ts; этап 67: cloud67-* — свои серверы облака (playwright.cloud67.config.ts)
const BUILD = (s: string) => /^(build-|music-user)/.test(s);

/** Корни, под которыми может лежать port/: обычный и «злые» (имя каталога похоже на имя спека или на шаблон). */
const ROOT = '/home/vscode/workspace/theocracy/port';
const EVIL = [
  '/x/theocracy-worktrees/53-wide-screen/port',
  '/x/game-lab-realm.spec.ts-dir/port',
  '/x/theocracy-worktrees/54-e2e-stable/port',
  '/x/39-province-enter/port',
  '/x/tests/e2e/wide-flow.spec.ts/port', // каталог с именем спека прямо под tests/e2e/
  '/x/build-user.spec.ts/feedback-timing.spec.ts/port',
];

const CONFIGS = ['playwright.config.ts', 'playwright.s54.config.ts', 'playwright.k50.config.ts', 'playwright.c39.config.ts',
  'playwright.timing.config.ts', 'playwright.anim-timing.config.ts', 'playwright.scroll52.config.ts',
  'playwright.wide53.config.ts', 'playwright.perf53.config.ts', // этапа 53
  'playwright.scale55.config.ts', 'playwright.perf55.config.ts', // этапа 55
  'playwright.pages58.config.ts', // этапа 58
  'playwright.image59.config.ts', // этапа 59
  'playwright.video61p.config.ts', // этапа 61 (проигрыватель)
  'playwright.video61.config.ts', // этапа 61 (платформа: импорт роликов, замер; спайк)
  'playwright.fb63.config.ts', // этапа 63 (ролик в классике 1:1; точечный прогон спеков 61/62/63)
  'playwright.privacy64.config.ts', // этапа 64 (privacy.html на дев-сервере)
  'playwright.fb66.config.ts', // этапа 66 (поля экрана итогов боя; точечный прогон спеков 60/62/66)
  'playwright.re68.config.ts', // этапа 68 (сообщения на Realm; точечный прогон своего спека)
  'playwright.hk69.config.ts', // этапа 69 (клавиши g / u)
  'playwright.hk69k.config.ts', // этапа 69 (остальные клавиши, пачка 1)
  'playwright.hk69x.config.ts', // этапа 69 (остальные клавиши, пачка 2: x, Backspace)
  'playwright.fb69c.config.ts', // этапа 69 (замечание 37: тусклые кружки членов отряда)
  'playwright.cloud67.config.ts', // этапа 67 (облачные сохранения: дев-сервер + сервер облака этапа 65 + подставной Google)
  'playwright.fb71.config.ts', // этапа 71 (замечание 39: ювелир выделяется щелчком)
  'playwright.perf72.config.ts', // этапа 72 (замечание 42: замер боя в провинции с тысячами людей)
  'playwright.perf75.config.ts', // этапа 75 (замечание 42: суток в секунду Realm по шкалам)
  'playwright.fb76c.config.ts', // этапа 76 (замечание 46: «повысить» лучника в командиры)
  'playwright.dl77.config.ts', // этапа 77 (критерий 4: «скачать сохранение» из слота)
  'playwright.fb78s.config.ts', // этапа 78 (замечание 49: прокрутка списков Province Info)
  'playwright.fb78g.config.ts', // этапа 78 (замечание 48: ползунок строителей Province Info при наместнике)
  'playwright.fb80.config.ts', // этапа 80 (замечание 50: бегунок людей каравана в Transportation Panel)
  'playwright.fb83t.config.ts', // этапа 83 (замечание 53: замер темпа зажатых кнопок)
  'playwright.fb83.config.ts', // этапа 83 (замечание 53: кадры окна ящиков ▲/▼ — по часам, классика и веб)
  'playwright.fb84.config.ts', // этапа 84 (замечание 55: рамка и блок того, кто под курсором — классика и веб)
  'playwright.fb86a.config.ts', // этапа 86, А (под Province Info провинция стоит — классика и веб)
  'playwright.fb85.config.ts', // этапа 85 (замечание 56: окно Character Info — классика и веб)
  'playwright.fb89.config.ts', // этапа 89 (замечание 58: Escape закрывает окна каравана — классика, веб, полный экран)
  'playwright.al107.config.ts', // этапа 107 (замечание 76: скорость после загрузки и ход союза)
  'playwright.fb90.config.ts', // этапа 90 (письмо державы о войне — классика, веб, полный экран)
  'playwright.av94.config.ts', // этапа 94 (союзник объявил войну: обзор провинций — классика, веб)
  'playwright.launcher102.config.ts', // этапа 102 (лаунчер — первая страница: файлы с сервера и «принеси свои»)
  'playwright.deploy64.config.ts', // этапа 102, замечание 64 (сохранения переживают выкладку)
  'playwright.fb101.config.ts', // этапа 101 (замечание 61: бросить подобранный предмет кнопкой панели — классика, веб)
  'playwright.dr103.config.ts', // этапа 103 (замечание 62: миссия дракона — порядок потери провинции, ролика и окна)
  'playwright.dr103b.config.ts', // этапа 103 (замечание 63: наложение дракона — классика, веб)
  'playwright.sl105.config.ts', // этапа 105 (замечание 70: ползунки работ Province Info с Realm — классика, веб, полный экран)
  'playwright.c105.config.ts', // этапа 105 (замечание 71: повышенный в разметке отряда — классика, веб, полный экран)
  'playwright.cf106.config.ts', // этапа 106 (сайт в корне домена — Cloudflare; старый адрес пересылает на новый)
  'playwright.steam106.config.ts']; // этапа 106 (копия игры из Steam: импорт → партия → сохранение)
const load = async (f: string) => (await import(join(port, f))).default as PlaywrightTestConfig;

/** Состав проектов конфига: имя проекта → имена спеков, которые он возьмёт, если port/ лежит в `root`. */
function members(c: PlaywrightTestConfig, root: string, files = ALL): Record<string, string[]> {
  const projects = c.projects?.length ? c.projects : [{ name: '' }];
  return Object.fromEntries(projects.map(p => {
    const match = createFileMatcher(p.testMatch ?? c.testMatch ?? '**/*.@(spec|test).?(c|m)[jt]s?(x)');
    const ignore = createFileMatcher(p.testIgnore ?? c.testIgnore ?? []);
    const dir = join(root, (p.testDir ?? c.testDir)!);
    return [p.name ?? '', files.filter(f => { const a = join(dir, f); return !ignore(a) && match(a); })];
  }));
}

describe('конфиги e2e: состав не зависит от пути worktree (критерий 6)', () => {
  for (const f of CONFIGS) {
    it(`${f}: при «злых» корнях — тот же состав, что при обычном`, async () => {
      const c = await load(f), base = members(c, ROOT);
      expect(Object.values(base).flat().length).toBeGreaterThan(0);
      for (const r of EVIL) expect(members(c, r), r).toEqual(base);
    });
  }

  it('playwright.config.ts: каждый спек — ровно в одном проекте или осознанно ни в каком (замеры, широкие этапа 53)', async () => {
    const m = members(await load('playwright.config.ts'), ROOT);
    const none = ALL.filter(s => !Object.values(m).some(l => l.includes(s)));
    expect(none).toEqual(ALL.filter(OWN_CONFIG));
    expect(none).toEqual(expect.arrayContaining(['anim-water-timing.spec.ts', 'feedback-timing.spec.ts', 'scroll52-timing.spec.ts', ...FUTURE53]));
    for (const s of ALL) expect(Object.values(m).filter(l => l.includes(s)).length, s).toBeLessThanOrEqual(1);
    expect(m['build-server']).toEqual(['build-server.spec.ts']);
    expect(m['build-user']).toEqual(['build-user-image59.spec.ts', 'build-user-video61.spec.ts', 'build-user.spec.ts', 'music-user.spec.ts']);
    expect(m.dev).toEqual(ALL.filter(s => !OWN_CONFIG(s) && !BUILD(s)));
  });

  it('playwright.s54.config.ts: все, кроме сборок, замеров (*-timing, *-perf) и широких этапа 53', async () => {
    const { '': s54 } = members(await load('playwright.s54.config.ts'), ROOT);
    expect(s54).toEqual(ALL.filter(s => !OWN_CONFIG(s) && !BUILD(s)));
  });

  it('однофайловые конфиги берут ровно свой спек; k50 — три спека этапа 50 в классике', async () => {
    const one: [string, string[]][] = [
      ['playwright.c39.config.ts', ['feedback-39c-game.spec.ts']],
      ['playwright.timing.config.ts', ['feedback-timing.spec.ts']],
      ['playwright.anim-timing.config.ts', ['anim-water-timing.spec.ts']],
      ['playwright.scroll52.config.ts', ['scroll52-timing.spec.ts']],
      ['playwright.perf55.config.ts', ['scale55-perf.spec.ts']],
      ['playwright.image59.config.ts', ['build-user-image59.spec.ts', 'image59-perf.spec.ts']],
      ['playwright.pages58.config.ts', ['pages-site.spec.ts']], // этап 58: три проекта (браузеры) — один спек
      ['playwright.k50.config.ts', ['feedback-50-game.spec.ts', 'feedback-50-n-game.spec.ts', 'feedback-50-t-game.spec.ts']],
      ['playwright.hk69.config.ts', ['hotkeys-69-g-game.spec.ts']], // этап 69
      ['playwright.hk69k.config.ts', ['hotkeys-69-keys-game.spec.ts']], // этап 69 (пачка 1)
      ['playwright.hk69x.config.ts', ['hotkeys-69-keys2-game.spec.ts']], // этап 69 (пачка 2)
      ['playwright.fb69c.config.ts', ['feedback-69-circles-game.spec.ts']], // этап 69 (замечание 37)
      ['playwright.cloud67.config.ts', ['cloud67-sync.spec.ts']], // этап 67
      ['playwright.fb71.config.ts', ['feedback-71-jeweler-game.spec.ts']], // этап 71 (замечание 39)
      ['playwright.pp76.config.ts', ['pyramid-priest-76-game.spec.ts']], // этап 76 (замечание 45)
      ['playwright.dl77.config.ts', ['save-download-77-game.spec.ts']], // этап 77 (критерий 4)
      ['playwright.c77.config.ts', ['commanders-77-game.spec.ts']], // этап 77 (замечание 47)
      ['playwright.fb78s.config.ts', ['info-scroll-78-game.spec.ts']], // этап 78 (замечание 49)
      ['playwright.fb78g.config.ts', ['governor-78-48-game.spec.ts']], // этап 78 (замечание 48)
      ['playwright.fb80.config.ts', ['trade-scroll-80-game.spec.ts']], // этап 80 (замечание 50)
      ['playwright.fb81.config.ts', ['battle-button-81-game.spec.ts']], // этап 81 (замечание 52)
      ['playwright.fb82.config.ts', ['time-slider-82-game.spec.ts']], // этап 82 (замечание 51)
      ['playwright.fb84.config.ts', ['hover-84-game.spec.ts']], // этап 84 (замечание 55)
      ['playwright.fb86a.config.ts', ['info-still-86-game.spec.ts']], // этап 86, А
      ['playwright.fb85.config.ts', ['charpanel-85-game.spec.ts']], // этап 85 (замечание 56)
      ['playwright.fb89.config.ts', ['escape-89-game.spec.ts']], // этап 89 (замечание 58)
      ['playwright.fb90.config.ts', ['power-letter-90-game.spec.ts']], // этап 90 (письмо державы)
      ['playwright.av94.config.ts', ['ally-vision-94-game.spec.ts']], // этап 94 (обзор провинций)
      ['playwright.h96.config.ts', ['help-96-game.spec.ts']], // этап 96 (экран справки)
      ['playwright.mb98.config.ts', ['menu-buttons-98-game.spec.ts', 'menu-buttons-98-intro-perf.spec.ts']], // этап 98 (нижние кнопки меню; intro-perf — настоящий intro.mpg)
      ['playwright.t97.config.ts', ['tutorial-97-game.spec.ts']], // этап 97 (туториал)
      ['playwright.t97p.config.ts', ['tutorial97-movies-perf.spec.ts']], // этап 97 (замер: настоящие ролики уроков)
      ['playwright.launcher102.config.ts', ['launcher-102-game.spec.ts']], // этап 102 (лаунчер; проекты server, user, user-phone, cloud)
      ['playwright.deploy64.config.ts', ['deploy64-saves.spec.ts']], // этап 102, замечание 64
      ['playwright.br100.config.ts', ['battle-reenter-100-game.spec.ts']], // этап 100 (замечание 60)
      ['playwright.fb101.config.ts', ['drop-101-game.spec.ts']], // этап 101 (замечание 61)
      ['playwright.dr103.config.ts', ['dragon-order-62-game.spec.ts']], // этап 103 (замечание 62)
      ['playwright.dr103b.config.ts', ['dragon-blend-63-game.spec.ts']], // этап 103 (замечание 63)
      ['playwright.sl105.config.ts', ['sliders-105-game.spec.ts']], // этап 105 (замечание 70)
      ['playwright.c105.config.ts', ['commander-105-game.spec.ts']], // этап 105 (замечание 71)
      ['playwright.al107.config.ts', ['alliance-107-game.spec.ts']], // этап 107 (замечание 76)
      ['playwright.steam106.config.ts', ['pages-steam106.spec.ts']], // этап 106 (копия игры из Steam)
    ];
    for (const [f, want] of one) for (const got of Object.values(members(await load(f), ROOT))) expect(got, f).toEqual(want);
    // этап 61 (платформа): сборка «принеси свои» — быстрый спек и замер; дев-сервер — спайк
    expect(members(await load('playwright.video61.config.ts'), ROOT)).toEqual({ chromium: ['build-user-video61.spec.ts', 'video61-import-perf.spec.ts', 'video61-path-perf.spec.ts'], 'chromium-spike': ['video61-perf.spec.ts'] });
    // этап 106: сайт в корне домена — спек этапа 58 в трёх браузерах; пересылка, перенос сохранений, облако через Worker — свои спеки
    const site = ['pages-site.spec.ts'];
    expect(members(await load('playwright.cf106.config.ts'), ROOT)).toEqual({ 'root-chromium': site, 'root-firefox': site, 'root-webkit': site, moved: ['pages-moved106.spec.ts'], cloud: ['pages-cloud106.spec.ts'] });
    const k50 = await load('playwright.k50.config.ts');
    expect((Array.isArray(k50.webServer) ? k50.webServer : [k50.webServer])[0]?.env?.VITE_PLAY_MODE).toBe('classic');
  });
});
