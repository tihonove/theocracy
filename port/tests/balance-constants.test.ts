// Сторож критерия 2 «в коде модуля нет констант баланса — только через модуль параметров».
//
// Механика. В файлах модулей симуляции (слой sim в src/modules.ts) каждый числовой литерал, кроме 0, 1 и индекса
// элемента (`a[2]` — номер поля, не величина), запрещён,
// если на его строке нет пометки-комментария «число: <почему это не баланс>» (например, «// число: календарь
// FUN_080b7b00» или «// число: размер поля формата»). Число баланса берётся только как `params.ИМЯ`.
// Так любое число в логике видно на ревью вместе с причиной; без причины тест падает и подсказывает параметры
// selap.txt с тем же значением (вероятно, его и надо взять из модуля параметров).
// Не проверяются (с причиной):
//  - *.gen.ts — сгенерированные таблицы (таблица параметров и есть модуль параметров);
//  - FORMAT_DIRS — кодеки родных форматов: числа там — раскладка файла (размеры, смещения, пределы проверок), не баланс;
//  - NOT_CHECKED — каталоги, где модуль параметров недоступен по правилам слоёв (платформа не знает игры).
// Этап 30 (критерий 2): смотрит и лабораторию (src/lab/**) и корневые файлы src/*.ts; каждый файл port/src/** — проверяется
// или подпадает под исключение с причиной (тест «весь port/src»); новые файлы спринта 4 (этапы 21–32) перечислены явно.
// Этап 49 (критерий 2): так же перечислены новые файлы после этапа 32 (этапы 30, 33–41, 47, 50–55) — SPRINT5_FILES.
import { describe, expect, it } from 'vitest';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODULES } from '../src/modules.ts';
import { PARAM_DEFS } from '../src/core/params/index.ts';
import { numValue, readText, scan, tsFiles } from './lib/scan.ts';

const port = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const FORMAT_DIRS = ['src/core/save/'];
/** Каталоги вне сторожа — с причиной (этап 30). */
export const NOT_CHECKED: Readonly<Record<string, string>> = {
  'src/platform/': 'слой «платформа» не знает игры и не может импортировать модуль параметров (tests/boundaries.test.ts); числа — ' +
    'форматы файлов (WAV/FLAC/CD-образ 2352, zip), коды HTTP, размеры буферов WebAudio — не величины selap.txt',
  'src/app/launcher/': 'этап 102: лаунчер — страница DOM до игры, правил игры не знает (симуляцию и параметры не импортирует); числа — ' +
    'геометрия своих рисунков SVG (art.ts), номера слотов, байты/КБ для подписи — не величины selap.txt',
};
/** Новые файлы .ts спринта 4 (этапы 21–32: `git diff --diff-filter=A s3-20-fixes..s4-32-teamhandler -- port/src port/states`). */
export const SPRINT4_FILES = [
'src/ai/tactics/refs.ts', 'src/app/armoury-lab.ts', 'src/app/battle-exact-lab.ts', 'src/app/charinfo.ts', 'src/app/dragon-lab.ts',
    'src/app/dragon-view.ts', 'src/app/far-orders-lab.ts', 'src/app/food-lab.ts', 'src/app/hover-help.ts', 'src/app/info-help-lab.ts',
    'src/app/info-help.ts', 'src/app/keygroups.ts', 'src/app/keysel.ts', 'src/app/lightning-lab.ts', 'src/app/lightning-view.ts',
    'src/app/magic-exact-lab.ts', 'src/app/msgbar-lab.ts', 'src/app/msgbar.ts', 'src/app/music-lab.ts', 'src/app/music-page.ts',
    'src/app/music.ts', 'src/app/punt-lab.ts', 'src/app/punt-view.ts', 'src/app/selection.ts', 'src/app/side-slide-lab.ts',
    'src/app/side-slide.ts', 'src/app/sound-lab.ts', 'src/app/sound.ts', 'src/app/teamhandler-lab.ts', 'src/app/teamhandler.ts',
    'src/app/tent-lab.ts', 'src/app/warnings.ts', 'src/combat/animufo.ts', 'src/combat/dragon.gen.ts', 'src/combat/dragon.ts',
    'src/combat/enter.ts', 'src/combat/lightning.gen.ts', 'src/combat/lightning.ts', 'src/combat/refs.ts', 'src/combat/team.ts',
    'src/economy/armoury.ts', 'src/economy/food-window.ts', 'src/lab/anim-lab.ts', 'src/lab/battle-exact.ts', 'src/lab/magic-exact.ts',
    'src/missions/punt.ts', 'src/platform/music-formats.ts', 'src/platform/music-idb.ts', 'src/platform/music-image.ts',
    'src/platform/music-import.ts', 'src/platform/music-open.ts', 'src/platform/music.ts', 'src/platform/node/music-manifest.ts',
    'src/platform/node/music-plugin.ts', 'src/platform/webaudio.ts', 'src/platform/webmusic.ts', 'src/sound/buildings.ts',
    'src/sound/formulas.ts', 'src/sound/index.ts', 'src/sound/log.ts', 'src/sound/mixer.ts', 'src/sound/music.gen.ts',
    'src/sound/music.ts', 'src/sound/server.ts', 'src/sound/table.gen.ts', 'src/view/panels/province/bld-select.ts',
    'src/view/panels/province/help.ts', 'src/view/panels/province/info-help.ts', 'src/view/panels/windows/teamhandler.ts',
    'src/view/province/anim-tables.gen.ts', 'src/view/province/anim.ts', 'src/view/province/birds.ts', 'src/view/province/bldanim.ts',
    'src/view/province/msgbar.ts', 'src/view/province/ufoanim.ts', 'states/built/anim.ts', 'states/built/feedback-34b.ts', 'states/built/feedback-35a.ts', 'states/built/feedback-35b.ts', 'states/built/feedback-36a.ts', 'states/built/feedback-36b.ts', 'states/built/keys-34.ts', 'states/built/realm-marks.ts', 'states/built/bldsel.ts',
    'states/built/dragon.ts', 'states/built/far-select.ts', 'states/built/food-window.ts', 'states/built/help-spells.ts',
    'states/built/help.ts', 'states/built/keysel.ts', 'states/built/landing.ts', 'states/built/lightning.ts', 'states/built/msgbar.ts',
    'states/built/music.ts', 'states/built/punt.ts', 'states/built/slide.ts', 'states/built/sound.ts', 'states/built/team.ts',
    'states/built/tent.ts', 'states/built/wonderbow.ts',
];
/** Новые файлы .ts после этапа 32 — этапы 30 (титры, Realm), 33–41, 47, 50–55 (этап 49, критерий 2:
    `git diff --diff-filter=A --name-only s4-32-teamhandler HEAD -- port/src port/states`, без тех, что уже в SPRINT4_FILES).
    Модуля `ai2` в main нет (свой ИИ отложен человеком, `sprints/sprint-5.md`). */
export const SPRINT5_FILES = [
  'src/app/credits.ts', 'src/app/page-keys.ts', 'src/app/pipe.ts', 'src/app/pointer-lock.ts', 'src/app/present.ts',
  'src/app/realm-enter.ts', 'src/app/realm-help-lab.ts', 'src/app/realm-help.ts', 'src/app/scale.ts', 'src/app/wall-view.ts',
  'src/app/web-mode.ts', 'src/combat/fog.ts', 'src/combat/jaguar.ts', 'src/combat/stay.ts', 'src/core/fog.ts',
  'src/core/mapedit.ts', 'src/core/slots.ts', 'src/input/repeat.ts', 'src/view/credits.ts',
  'src/view/province/terrain-cache.ts', 'states/built/feedback-37.ts', 'states/built/feedback-38b.ts',
  'states/built/feedback-39a.ts', 'states/built/feedback-39b.ts', 'states/built/feedback-39c.ts',
  'states/built/feedback-47.ts', 'states/built/feedback-50.ts', 'states/built/hit-foe.ts', 'states/built/k51.ts',
  'states/built/sound-40.ts', 'states/built/tails3-magic.ts', 'states/built/tails3-realm.ts', 'states/built/tails3.ts',
  'states/built/verify-41g.ts',
];
const MARK = /число:/;
const FREE = new Set([0, 1]);

/** Нарушения в тексте файла: числа без пометки. */
export function offending(src: string): { line: number; text: string; hint: string }[] {
  const s = scan(src);
  const out: { line: number; text: string; hint: string }[] = [];
  s.tokens.forEach((t, k) => {
    if (t.kind !== 'num') return;
    const v = numValue(t.text);
    if (FREE.has(v) || MARK.test(s.comments.get(t.line) ?? '')) return;
    const p = s.tokens[k - 1], pp = s.tokens[k - 2], n = s.tokens[k + 1];
    if (p?.text === '[' && n?.text === ']' && (pp?.kind === 'id' || pp?.text === ')' || pp?.text === ']')) return; // индекс a[2]
    const same = PARAM_DEFS.filter(d => d[3] === v).slice(0, 3).map(d => d[0]);
    out.push({ line: t.line, text: t.text, hint: same.length ? `то же значение у ${same.join(', ')}…` : '' });
  });
  return out;
}

describe('нет констант баланса в модулях симуляции', () => {
  // модули симуляции + модули этапа 6 (вид, ввод, приложение: числа там — раскладка экранов по коду оригинала)
  // этап 21: звук — тоже; этап 30: лаборатория (src/lab/**) и корневые файлы src/*.ts
  const sim = MODULES.filter(m => m.layer === 'sim' || m.stage === '6-shell' || m.name === 'sound' || m.name === 'lab');
  const rootFiles = tsFiles(resolve(port, 'src'), port).filter(f => /^src\/[^/]+\.ts$/.test(f));
  const files = [...sim.flatMap(m => tsFiles(resolve(port, m.dir), port)), ...rootFiles]
    .filter(f => !f.endsWith('.gen.ts') && !FORMAT_DIRS.some(d => f.startsWith(d)) && !Object.keys(NOT_CHECKED).some(d => f.startsWith(d))); // этап 102: и NOT_CHECKED внутри проверяемых модулей (лаунчер)
  /** Почему файл не проверяется: сгенерирован, кодек формата, каталог вне сторожа; '' — проверяется. */
  const whyNot = (f: string): string => f.endsWith('.gen.ts') ? 'сгенерированная таблица' : FORMAT_DIRS.some(d => f.startsWith(d)) ? 'кодек формата'
    : Object.entries(NOT_CHECKED).find(([d]) => f.startsWith(d))?.[1] ?? '';

  it('проверяемые файлы есть', () => { expect(files.length).toBeGreaterThan(0); });

  it('смотрит модули этапа 6: вид (с подкаталогами), ввод, приложение', () => {
    for (const d of ['src/view/', 'src/view/province/', 'src/view/realm/', 'src/view/saveload/', 'src/input/', 'src/app/'])
      expect(files.some(f => f.startsWith(d)), d).toBe(true);
  });

  it('смотрит файлы этапа 7: экономика, её состояния, ядро (старт партии, расстановка), приложение (вид экономики, карта)', () => {
    for (const f of ['src/economy/formulas.ts', 'src/economy/governor.ts', 'src/economy/work.ts', 'src/economy/place.ts',
      'states/built/economy.ts', 'src/core/newgame.ts', 'src/core/placemen.ts', 'src/app/economy-lab.ts', 'src/app/economy-values.ts',
      'src/app/terrain.ts'])
      expect(files, f).toContain(f);
    // не смотрит только сгенерированные таблицы: params (сам модуль параметров), castes и footprints (.data бинарника —
    // свойства каст и маски следов зданий, в selap.txt их нет; генераторы stages/7-economy/src/gen_*.py)
    expect(sim.flatMap(m => tsFiles(resolve(port, m.dir), port)).filter(f => !files.includes(f) && !FORMAT_DIRS.some(d => f.startsWith(d)) && !f.startsWith('src/app/launcher/')).sort()) // этап 102: лаунчер — NOT_CHECKED
      .toEqual(['src/combat/anims.gen.ts', 'src/combat/castes.gen.ts', 'src/combat/dragon.gen.ts', 'src/combat/formation.gen.ts', 'src/combat/itemclass.gen.ts', 'src/combat/lightning.gen.ts', 'src/core/castes.gen.ts', 'src/core/params/table.gen.ts', 'src/economy/footprints.gen.ts', 'src/magic/sprites.gen.ts', 'src/sound/music.gen.ts', 'src/sound/table.gen.ts', 'src/view/panels/province/charpanel.gen.ts', 'src/view/panels/province/tables.gen.ts',
        'src/view/province/anim-tables.gen.ts', 'src/view/province/tables.gen.ts']); // charpanel.gen — этап 85 (gen_charpanel_ts.py: окно Character Info по касте и героям cHero); tables.gen — этап 6 (province_tables.py) и этап 14 (panels/province: panel_tables.py); anim-tables.gen — этап 25 (gen_anim_tables.py: .data и список .anim)
  });

  // Сгенерированные таблицы боя (не баланс, в selap.txt их нет; генераторы — stages/8-combat/src/):
  //  castes.gen.ts — виртуальные методы классов cMan_* из бинарника (gen_combat_castes.py);
  //  anims.gen.ts — кадры и события анимаций людей из mananim/*.idx и инициализаторов cMan_* (gen_anims.ts);
  //  formation.gen.ts — шаблоны строя из .data 0x84c9780 (gen_formation.py);
  //  itemclass.gen.ts — классы магических предметов и маски каст из конструкторов cMI_* (gen_item_classes.py);
  //  dragon.gen.ts — рамки кадров анимаций дракона М6 из data/8/dragon/*.spn (этап 23, stages/23-mechanics/src/gen_dragon.ts).
  //  lightning.gen.ts — рамки кадров молнии cLightningUFO из data/spell/light.sp0 (этап 23, stages/23-mechanics/src/gen_lightning.ts).
  it('смотрит файлы этапа 8: весь бой (src/combat/**, кроме *.gen.ts), его файлы в приложении (src/app/combat-*), ядро (man, gameend)', () => {
    const combat = tsFiles(resolve(port, 'src/combat'), port);
    expect(combat.filter(f => !f.endsWith('.gen.ts') && !files.includes(f))).toEqual([]);
    expect(combat.filter(f => f.endsWith('.gen.ts')).sort()).toEqual(['src/combat/anims.gen.ts', 'src/combat/castes.gen.ts', 'src/combat/dragon.gen.ts', 'src/combat/formation.gen.ts', 'src/combat/itemclass.gen.ts', 'src/combat/lightning.gen.ts']);
    const app = tsFiles(resolve(port, 'src/app'), port).filter(f => /^src\/app\/combat-/.test(f));
    expect(app.sort()).toEqual(['src/app/combat-lab.ts', 'src/app/combat-orders.ts', 'src/app/combat-stat.ts', 'src/app/combat-view.ts']);
    for (const f of [...app, 'src/combat/fighter.ts', 'src/combat/fight.ts', 'src/core/man.ts', 'src/core/gameend.ts', 'src/view/province/missiles.ts', 'states/built/combat.ts'])
      expect(files, f).toContain(f);
  });

  it('смотрит файлы этапа 9: магия (src/magic/**)', () => {
    const magic = tsFiles(resolve(port, 'src/magic'), port);
    expect(magic.length).toBeGreaterThan(0);
    expect(magic.filter(f => !files.includes(f))).toEqual(['src/magic/sprites.gen.ts']); // рамки кадров .sp0 из файлов игры (stages/9-magic/src/gen_sprites.ts)
  });

  it('смотрит файлы этапов 21, 22: звук и музыка (src/sound/**, кроме table.gen.ts — stages/21-sound/src/gen_port_table.ts, и music.gen.ts — stages/22-music/src/gen_music.ts)', () => {
    const sound = tsFiles(resolve(port, 'src/sound'), port);
    expect(sound.length).toBeGreaterThan(1);
    expect(sound.filter(f => !files.includes(f))).toEqual(['src/sound/music.gen.ts', 'src/sound/table.gen.ts']);
    expect(files).toContain('src/sound/music.ts');
  });

  it('смотрит файлы этапа 12: миссии (src/missions/**), их окна (src/view/missions/), приложение (src/app/missions/), состояния', () => {
    for (const d of ['src/missions', 'src/view/missions', 'src/app/missions']) {
      const all = tsFiles(resolve(port, d), port);
      expect(all.length, d).toBeGreaterThan(0);
      expect(all.filter(f => !files.includes(f)), d).toEqual([]);
    }
    for (const f of ['src/missions/descr/m03.ts', 'states/built/missions.ts', 'states/built/mission-windows.ts']) expect(files, f).toContain(f);
  });

  it('весь port/src и port/states: каждый файл проверяется или подпадает под исключение с причиной (этап 30)', () => {
    const all = [...tsFiles(resolve(port, 'src'), port), ...tsFiles(resolve(port, 'states'), port)];
    expect(all.filter(f => !files.includes(f) && !whyNot(f))).toEqual([]);
    expect(files.some(f => f.startsWith('src/lab/')) && files.includes('src/registry.ts')).toBe(true);
  });

  it('новые файлы спринта 4 (этапы 21–32) — проверяются, иначе исключение с причиной (этап 30, критерий 2)', () => {
    const left = SPRINT4_FILES.filter(f => !files.includes(f));
    for (const f of left) expect(whyNot(f), f).not.toBe('');
    // сгенерированные таблицы и платформа (музыка этапа 22, WebAudio этапа 21) — всё, что вне сторожа
    expect(left.filter(f => !f.endsWith('.gen.ts')).every(f => f.startsWith('src/platform/'))).toBe(true);
    expect(SPRINT4_FILES.length - left.length).toBeGreaterThan(60); // число: проверяемых новых файлов спринта 4 (не меньше)
  });

  it('новые файлы после этапа 32 (этапы 30, 33–41, 47, 50–55) — проверяются, иначе исключение с причиной (этап 49, критерий 2)', () => {
    expect(SPRINT5_FILES.filter(f => SPRINT4_FILES.includes(f))).toEqual([]);
    const left = SPRINT5_FILES.filter(f => !files.includes(f));
    for (const f of left) expect(whyNot(f), f).not.toBe('');
    expect(left).toEqual([]); // все новые файлы — в модулях под сторожем (платформу и *.gen.ts спринт 5 не добавлял)
    expect(SPRINT5_FILES.length).toBeGreaterThanOrEqual(34); // число: новых файлов .ts после этапа 32 (не меньше)
    expect(SPRINT5_FILES.some(f => f.startsWith('src/ai2/'))).toBe(false); // свой ИИ откатан из main
  });

  it('каждое число, кроме 0 и 1, помечено «число: причина»', () => {
    const errors = files.flatMap(f => offending(readText(resolve(port, f))).map(o => `${f}:${o.line} ${o.text} ${o.hint}`));
    expect(errors).toEqual([]);
  });

  it('механика: ловит число без пометки, пропускает пометку, строки, комментарии и регулярные выражения', () => {
    const src = [
      'const a = 200;',                                  // 2: ловится, CORNSTRENGTH по умолчанию 200
      'const b = 365; // число: календарь',              // 3: помечено
      "const c = '250', d = /x{2}/, e = `t${0}`;",       // 4: строка, регэксп, 0 в шаблоне
      '/* 120 */ const f = 1, g = 0x10;',               // 5: 0x10 ловится
      'const h = `a${ 7 }b`;',                          // 6: число в ${} ловится
      'const i = m[2], j = [5];',                       // 7: индекс пропущен, литерал массива [5] ловится
    ].join('\n');
    const o = offending('\n' + src);
    expect(o.map(x => [x.line, x.text])).toEqual([[2, '200'], [5, '0x10'], [6, '7'], [7, '5']]);
    expect(o[0].hint).toMatch(/то же значение/);
  });
});
