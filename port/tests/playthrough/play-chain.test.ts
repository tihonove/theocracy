// Сквозная партия ЦЕЛИКОМ в порте (критерий 7): одна партия своим состоянием, без подмены вехами эталона — от новой партии
// (c0 порта: лагерь, лесопилка, рабы, казарма — `lib/c0.ts`; лагерь сделан этапом 20, Р-1) до 1424/07/08 (5 лет 4 суток),
// теми же командами, что эталон; на границах кусков — то же «сохранение → загрузка», что у эталона (saveGame → loadGame:
// ГСЧ (0, 42), члены отрядов в обратном порядке, Д-1). На каждой вехе эталона — control() против среза, каждые сутки — трасса
// (ГСЧ, владельцы, казна, отношения, мана, ИИ) против day.jsonl. Оставшиеся расхождения — узкий список ниже (KNOWN), каждое
// объяснено (stages/13-playthrough/out/scenarios.md, «Партия целиком»; stages/20-fixes/out/fixes.md, «Что осталось»).
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, type GameEvent, type GameState } from '../../src/core/index.ts';
import { control, diffPaths, menOf } from './lib/control.ts';
import { apply, chunkRecord, frames, hasPlay, playSave, playWorld, runChunk, type RunResult } from './lib/play.ts';
import { c0Actions } from './lib/c0.ts';
import { start } from '../lib/economy.ts';

const PROV = 32, HOME = 25, PRIEST = 275, SUN2 = 2; // число: провинции, жрец c3, Sun2
const reload = (s: GameState): GameState => loadGame(saveGame(s)); // Load эталона на границе куска
// Масок нет (этап 26, критерий 7): старт c2 цепочки = before.tsg эталона (лагерь c0 кадр в кадр — C0_AT, выход из
// провинции — tests/playthrough/lib/c0.ts, notes-rng.md §5 этапа 26), бой c2 кадр в кадр — вехи c2…c6 без расхождений.
describe.skipIf(!hasPlay('c6', 'before.tsg'))('партия целиком: порт своим состоянием 5 лет', () => {
  it('c0 → c6: вехи без расхождений, трасса — кроме ГСЧ 518786 c6 (Р-3)', async () => {
    const runs: { chunk: string; r: RunResult }[] = [];
    const ev: GameEvent[] = [];
    // c0: новая партия порта → действия эталона (лагерь, лесопилка, рабы, казарма) → Escape; = c0.tsg (c0-start)
    let s = start();
    const w = await playWorld(s, [PROV, HOME]);
    c0Actions(s, w);
    expect(diffPaths(control(s.save), control(playSave('c0', 'c0.tsg')))).toEqual([]);
    // c1: Load c0 (ГСЧ (0, 42)) + подмостки эталона: темп 200 мс/сутки (meta.json c1 edited — только скорость)
    s = reload(s);
    s.save.game.realm.msPerDay = playSave('c1', 'before.tsg').game.realm.msPerDay;
    // c1: поход
    runs.push({ chunk: 'c1', r: runChunk('c1', s, chunkRecord('c1').marks.at(-1)!.day, { from: 'before.tsg', cmds: { [s.save.game.realm.day]: [{ type: 'unitEnter', tribe: 0, unit: 0, province: PROV }] } }) });
    // c2: подмостки эталона (армия 32 = 6) → вход → бой → выход; 3 суток
    s = reload(s);
    s.save.game.empireAI[1]!.provinces[PROV].army = 6; // число: та же правка, что у эталона (meta.json c2 edited)
    ev.push(...apply(s, [{ type: 'enterProvince', province: PROV }], w));
    ev.push(...frames(s, 6000, w, undefined, (_s, e) => e.some(x => x.type === 'battleEnd')).ev); // число: предел кадров
    ev.push(...frames(s, 60, w).ev, ...apply(s, [{ type: 'leaveProvince' }], w)); // число: кадры окна итогов
    runs.push({ chunk: 'c2', r: runChunk('c2', s, chunkRecord('c2').marks.at(-1)!.day, { from: 'before.tsg' }) });
    // c3: подмостки эталона (консоль: жрец Солнца, мана 100) → Realm; вход → Sun2 → выход
    s = reload(s);
    const priest = playSave('c3', 'prespell.tsg').game.realm.provinces.items[HOME].men.flatMap(l => menOf(l)).find(m => m.index === PRIEST)!;
    s.save.game.realm.provinces.items[HOME].men[0].singles.push(structuredClone(priest));
    s.save.game.tribes[0].mana = [100, 100, 100, 100, 100]; // число: `mannaking 100`
    ev.push(...apply(s, [{ type: 'enterProvince', province: HOME }], w), ...apply(s, [{ type: 'cast', tribe: 0, spell: SUN2, caster: PRIEST }], w));
    ev.push(...frames(s, 300, w).ev, ...apply(s, [{ type: 'leaveProvince' }], w)); // число: кадров заклинания
    expect(s.save.game.tribes[0].mana[0]).toBe(70); // число: 100 − 30
    // c4: год
    s = reload(s);
    runs.push({ chunk: 'c4', r: runChunk('c4', s, chunkRecord('c4').marks.at(-1)!.day, { from: 'before.tsg' }) });
    // c6: прыжки date
    s = reload(s);
    for (const m of chunkRecord('c6').marks.slice(1)) {
      if (/^j\d+\.tsg$/.test(m.file)) { s.save.game.realm.day = m.day; continue; }
      runs.push({ chunk: 'c6', r: runChunk('c6', s, m.day, { from: 'x' }) });
    }
    const all = runs.flatMap(({ chunk, r }) => r.marks.map(m => ({ at: `${chunk}/${m.file}`, diff: m.diff })));
    console.log(all.map(m => `${m.at}: ${m.diff.length} ${m.diff.slice(0, 4).join('; ')}`).join('\n'));
    for (const m of all) expect(m.diff.length, `${m.at}: путей меньше предела diffPaths — ничего не обрезано`).toBeLessThan(40); // число: предел diffPaths
    expect(all.filter(m => m.diff.length).map(m => `${m.at}: ${m.diff.join('; ')}`)).toEqual([]);
    // трасса по суткам: только ГСЧ суток 518786 c6 (Р-3: строка эталона снята
    // посреди прохода; событие message тех же суток = порт — c6-years.test.ts); казна, владельцы, мана, ИИ — побитово
    const daily = runs.flatMap(({ chunk, r }) => r.daily.map(d => ({ at: `${chunk}/${d.day}`, diff: d.diff })));
    expect(daily.filter(d => d.diff.some(x => !/^rng\./.test(x))).map(d => `${d.at} ${d.diff.join('; ')}`)).toEqual([]);
    expect(daily.map(d => d.at)).toEqual(['c6/518786']); // сутки c2 после боя — ГСЧ = эталону (этап 26)
    expect(runs.reduce((a, { r }) => a + r.lines, 0)).toBe(49 + 3 + 314 + 21 * 3 + 10); // число: суток трассы c1, c2, c4, c6 (4 отрезка)
    expect(all.length).toBe(5 + 1 + 8 + 4); // число: вех: c1 t1…t4, arr; c2 won2; c4 m01…m07, y1; c6 4 отрезка
    expect(s.save.game.realm.day).toBe(519887); // число: 1424/07/08 — конец партии эталона
    expect(s.flow).toBe('playing');
    expect(s.save.game.missions.missions[0].flags.slice(0, 3)).toEqual([0, 1, 1]); // миссия 1 стартовала 1424/07/04
  }, 600000);
});
