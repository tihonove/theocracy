// Сценарии экономики против эталона, кусок В3 этапа 7 (stages/7-economy/out/scenarios.md, Э10–Э17): снос, склады полны,
// каменоломня, ползунки наместника, лечение, несколько суток за кадр, ювелирка, лама с грузом. Записи —
// work/7-economy/scenarios/<id>/ (stages/7-economy/src/economy_oracle.py: ACTS, govslide, e7-fast).
// Ожидаемое = эталон. Порт: economy=original, остальные модули — заглушки.
import { describe, expect, it } from 'vitest';
import { formatDay, loadGame, readSave, type Command, type GameState, type Params, type SaveData } from '../src/core/index.ts';
import {
  applyCommands, compareEconomy, newbornsSeen, runDays, runDaysWithBirths, scenFile, scenMeta, scenSave, selapParams, showDiff,
  storedWithCargo,
} from './lib/economy-oracle.ts';

const HOME = 25; // число: Halls of Freedom — провинция игрока
const SLAVE = 25; // число: каста раба
const cmd = (x: Record<string, unknown>) => ({ tribe: 0, province: HOME, ...x }) as unknown as Command;
const inProvince = (...cs: Command[]): Command[] => [{ type: 'enterProvince', province: HOME }, ...cs, { type: 'leaveProvince' }];
/** Поля ходьбы людей (открытая провинция, модуль людей этапа 8) — не сравниваются (как К1–К4). */
const WALK: RegExp[] = [/\.(dir|doing|unk100|reason|inside)$/];

interface Step { file: string; day: string; diff: Record<string, [unknown, unknown]> }
/** Порт от `s` идёт по вехам эталона (сутки за кадр, perFrame — суток за кадр), на каждой — сравнение экономики. */
function run(id: string, s: GameState, opts: { ignore?: RegExp[]; params?: Params; from?: number; perFrame?: number } = {}): Step[] {
  const meta = scenMeta(id);
  const afters = meta.saves.slice(opts.from ?? 0).map(sv => scenSave(id, sv.file));
  const seen = newbornsSeen(readSave(scenFile(id, 'before.tsg')), afters);
  const at = new Map(afters.map(a => [a.game.realm.day, a]));
  return afters.map((after, k) => {
    const log: string[] = [];
    if (opts.perFrame && opts.perFrame > 1) runDays(s, after.game.realm.day, opts.params ?? selapParams(), [], opts.perFrame);
    else runDaysWithBirths(s, after.game.realm.day, seen, opts.params ?? selapParams(), log, at);
    const diff = compareEconomy(s.save, after, opts.ignore ?? []);
    for (const l of log) diff[`!${l}`] = ['', ''];
    return { file: meta.saves[k + (opts.from ?? 0)].file, day: formatDay(after.game.realm.day), diff };
  });
}
const report = (id: string, r: Step[]): string =>
  r.map(o => `${id} ${o.file} ${o.day}: разница ${Object.keys(o.diff).length}` + (Object.keys(o.diff).length ? '\n' + showDiff(o.diff, 15) : '')).join('\n');
const clean = (r: Step[]): string[] => r.flatMap(o => Object.keys(o.diff).length ? [`${o.file}: ${showDiff(o.diff, 5)}`] : []);
const prov = (s: SaveData) => s.game.realm.provinces.items[HOME];

describe('Э10 e7-demolish: снос готового склада (Small Store 468) и стройки (лесопилка 629, подвезено 29 дерева) — кнопка dem.raw + «Yes»', () => {
  it('сразу после сноса и 1/10/40 суток', () => {
    const s = loadGame(scenFile('e7-demolish', 'before.tsg'));
    applyCommands(s, inProvince(cmd({ type: 'demolish', building: 468 }), cmd({ type: 'demolish', building: 629 }))); // число: хэндлы эталона
    const r = run('e7-demolish', s, { ignore: WALK });
    console.log(report('Э10', r));
    expect(clean(r)).toEqual([]);
  });
});

// Консольные подмостки эталона (resource, building, man) — не логика игры: порт стартует с сохранения эталона t1 (сразу
// после действий), сверяются сутки после. Действия мышью (стрелки, снос) — командами порта от «до».
const QUARRY = 476; // число: хэндл каменоломни init.dat

describe('Э11 e7-full: склады полны (консоль resource wood до вместимости всех 4 складов и лесопилки), каменоломня 8 рабов', () => {
  it('10/30/60 суток: излишек — в здание-производитель/шахту, затем теряется', () => {
    const s = loadGame(scenFile('e7-full', 't1.tsg'));
    const r = run('e7-full', s, { from: 1 });
    console.log(report('Э11', r));
    expect(clean(r)).toEqual([]);
    const t1 = scenSave('e7-full', 't1.tsg');
    console.log('Э11 эталон t1: Stored', storedWithCargo(prov(t1)).join(','), '; каменоломня', prov(t1).buildings.find(b => b.index === QUARRY)?.assignedMen[SLAVE]);
  });
});

describe('Э12 e7-quarry: каменоломня 8 рабов (стрелки панели), 20/60/120 суток — камень, остаток месторождения', () => {
  it('порт: assignWorkers от «до»', () => {
    const s = loadGame(scenFile('e7-quarry', 'before.tsg'));
    applyCommands(s, inProvince(cmd({ type: 'assignWorkers', building: QUARRY, caste: SLAVE, count: 8 })));
    const r0 = run('e7-quarry', s, { ignore: WALK }).slice(0, 1);
    // сутки — от t1 эталона: стадия шахты 0 → 1 (MineBuilding_Produce 0x81ba700) смотрит, кто внутри (+0x94); у эталона
    // рабы за секунды в провинции дошли до каменоломни, у порта ходьбы нет (поля ходьбы — этап 8)
    const r = [...r0, ...run('e7-quarry', loadGame(scenFile('e7-quarry', 't1.tsg')), { from: 1 })];
    console.log(report('Э12', r));
    expect(clean(r)).toEqual([]);
    for (const sv of scenMeta('e7-quarry').saves) {
      const q = prov(scenSave('e7-quarry', sv.file)).buildings.find(b => b.index === QUARRY)!;
      console.log(`Э12 эталон ${sv.file}: месторождение ${q.deposit}, progress ${q.progress}, запас ${q.stock.join(',')}`);
    }
  });
});

const jobsOf = (s: SaveData) => prov(s).jobs.map(j => ({ type: j.type, value: j.value, flag: j.flag, unk10: j.unk10 }));

describe('Э13 e7-govslide: ползунки наместника (перетаскивание ручки) — веса SetJobKeepSum, раздача Governor_Run, 0/1/10 суток', () => {
  it('порт: governor on, jobSlider(работа, вес эталона) по очереди', () => {
    const meta = scenMeta('e7-govslide') as ReturnType<typeof scenMeta> & { notes: Record<string, { row: number }> };
    const s = loadGame(scenFile('e7-govslide', 'before.tsg'));
    applyCommands(s, [cmd({ type: 'governor', on: true })]);
    const ROW_JOB: Record<number, number> = { 290: 0, 315: 1, 348: 2, 375: 3, 492: 7, 520: 8 }; // число: строки ползунков Province Info → работа (кукуруза, мясо, дерево, камень, стройка, отдых)
    const out: string[] = [];
    meta.saves.forEach((sv, k) => {
      const after = scenSave('e7-govslide', sv.file);
      const slide = meta.notes[`slide${k + 1}`];
      if (slide) {
        const job = ROW_JOB[slide.row];
        // ползунок шлёт положение в процентах ×100 (cVOJobWindow: param·100): ручку нажали — SetJobKeepSum с текущим
        // положением (остальные пересчитываются с усечением), повели — с новым ✅ (вес эталона — с поправкой SetJobKeepSum)
        const pct = (x: number) => Math.round(x / 100) * 100; // число: проценты ×100
        const v = pct(prov(after).jobs.find(j => j.type === job)!.value);
        const cur = pct(prov(s.save).jobs.find(j => j.type === job)!.value);
        applyCommands(s, [cmd({ type: 'jobSlider', job, value: cur }), cmd({ type: 'jobSlider', job, value: v })]);
        expect(jobsOf(s.save), `веса после ползунка ${sv.file}`).toEqual(jobsOf(after));
      }
      runDays(s, after.game.realm.day);
      const d = compareEconomy(s.save, after);
      out.push(`Э13 ${sv.file} ${formatDay(after.game.realm.day)}: веса ${prov(after).jobs.map(j => `${j.type}:${j.value}`).join(' ')}; разница ${Object.keys(d).length}\n${showDiff(d, 12)}`);
      expect(showDiff(d), sv.file).toBe('');
    });
    console.log(out.join('\n'));
  });
});
