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
//  - FORMAT_DIRS — кодеки родных форматов: числа там — раскладка файла (размеры, смещения, пределы проверок), не баланс.
import { describe, expect, it } from 'vitest';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODULES } from '../src/modules.ts';
import { PARAM_DEFS } from '../src/core/params/index.ts';
import { numValue, readText, scan, tsFiles } from './lib/scan.ts';

const port = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const FORMAT_DIRS = ['src/core/save/'];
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
  const sim = MODULES.filter(m => m.layer === 'sim' || m.stage === '6-shell' || m.name === 'sound'); // этап 21: звук — тоже
  const files = sim.flatMap(m => tsFiles(resolve(port, m.dir), port))
    .filter(f => !f.endsWith('.gen.ts') && !FORMAT_DIRS.some(d => f.startsWith(d)));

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
    expect(sim.flatMap(m => tsFiles(resolve(port, m.dir), port)).filter(f => !files.includes(f) && !FORMAT_DIRS.some(d => f.startsWith(d))).sort())
      .toEqual(['src/combat/anims.gen.ts', 'src/combat/castes.gen.ts', 'src/combat/dragon.gen.ts', 'src/combat/formation.gen.ts', 'src/combat/itemclass.gen.ts', 'src/combat/lightning.gen.ts', 'src/core/castes.gen.ts', 'src/core/params/table.gen.ts', 'src/economy/footprints.gen.ts', 'src/magic/sprites.gen.ts', 'src/sound/music.gen.ts', 'src/sound/table.gen.ts', 'src/view/panels/province/tables.gen.ts',
        'src/view/province/anim-tables.gen.ts', 'src/view/province/tables.gen.ts']); // tables.gen — этап 6 (province_tables.py) и этап 14 (panels/province: panel_tables.py); anim-tables.gen — этап 25 (gen_anim_tables.py: .data и список .anim)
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
