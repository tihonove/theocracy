// Этап 49, критерий 3: партия целиком своим состоянием (как p2-chain этапа 30) — против новой съёмки эталона (play3_oracle.py,
// work/49-playthrough-3/play/). Дальше — текст этапа 30.
// Этап 30, критерий 3: сквозная партия ЦЕЛИКОМ в порте своим состоянием (как play-chain этапа 13) — против своей съёмки
// эталона со звуком (play2_oracle.py): от новой партии порта (c0: лагерь, лесопилка, рабы, казарма — кадры действий из
// записи ввода, lib/p2-play.ts) до 1424/09/16 (5 лет 2 месяца 12 суток: брифинг миссии 2 «Gardens of Death» 1424/09/13 —
// кусок c7 без `date`), теми же командами, что эталон; на границах кусков — saveGame → loadGame (Load эталона). На каждой
// вехе — control() против среза, каждые сутки — трасса (ГСЧ, владельцы, казна, отношения, мана, ИИ) против day.jsonl.
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, type GameEvent, type GameState } from '../../src/core/index.ts';
import { control, diffPaths, menOf } from './lib/control.ts';
import { apply, chunkRecord, frames, hasPlay, playSave, playWorld, PLAY49, runChunk, setPlaySource, type RunResult } from './lib/play.ts';
import { c0Actions } from './lib/c0.ts';
import { c0Frames } from './lib/p2-play.ts';
import { setSoundSource, SOUND49 } from './lib/p2-sound.ts';
import { start } from '../lib/economy.ts';

setPlaySource(PLAY49);
setSoundSource(SOUND49); // c0Frames — ввод сеанса c0 новой съёмки
const PROV = 32, HOME = 25, SUN2 = 2; // число: провинции, Sun2
const reload = (s: GameState): GameState => loadGame(saveGame(s)); // Load эталона на границе куска

describe.skipIf(!hasPlay('c7', 'before.tsg'))('партия целиком (этап 49): порт своим состоянием 5 лет и миссия 2', () => {
  it('c0 → c7: вехи и трасса суток — побитово', async () => {
    const runs: { chunk: string; r: RunResult }[] = [];
    const ev: GameEvent[] = [];
    let s = start();
    const w = await playWorld(s, [PROV, HOME]);
    c0Actions(s, w, undefined, c0Frames());
    expect(diffPaths(control(s.save), control(playSave('c0', 'c0.tsg')))).toEqual([]);
    // c1: Load c0 + подмостки эталона: темп 200 мс/сутки (meta.json c1 edited — только скорость)
    s = reload(s);
    s.save.game.realm.msPerDay = playSave('c1', 'before.tsg').game.realm.msPerDay;
    runs.push({ chunk: 'c1', r: runChunk('c1', s, chunkRecord('c1').marks.at(-1)!.day, { from: 'before.tsg', cmds: { [s.save.game.realm.day]: [{ type: 'unitEnter', tribe: 0, unit: 0, province: PROV }] } }) });
    // c2: подмостки (армия 32 = 6) → вход → бой → выход; сутки до won2
    s = reload(s);
    s.save.game.empireAI[1]!.provinces[PROV].army = 6; // число: та же правка, что у эталона (meta.json c2 edited)
    ev.push(...apply(s, [{ type: 'enterProvince', province: PROV }], w));
    ev.push(...frames(s, 6000, w, undefined, (_s, e) => e.some(x => x.type === 'battleEnd')).ev); // число: предел кадров
    ev.push(...frames(s, 60, w).ev, ...apply(s, [{ type: 'leaveProvince' }], w)); // число: кадры окна итогов
    runs.push({ chunk: 'c2', r: runChunk('c2', s, chunkRecord('c2').marks.at(-1)!.day, { from: 'before.tsg' }) });
    // c3: подмостки (консоль: жрец Солнца, мана 100); вход → Sun2 → выход
    s = reload(s);
    const no = chunkRecord('c3').extra.priest as number;
    const priest = playSave('c3', 'prespell.tsg').game.realm.provinces.items[HOME].men.flatMap(l => menOf(l)).find(m => m.index === no)!;
    s.save.game.realm.provinces.items[HOME].men[0].singles.push(structuredClone(priest));
    s.save.game.tribes[0].mana = [100, 100, 100, 100, 100]; // число: `mannaking 100`
    ev.push(...apply(s, [{ type: 'enterProvince', province: HOME }], w), ...apply(s, [{ type: 'cast', tribe: 0, spell: SUN2, caster: no }], w));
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
    // c7: сутки до брифинга миссии 2 (без date)
    s = reload(s);
    runs.push({ chunk: 'c7', r: runChunk('c7', s, chunkRecord('c7').marks.at(-1)!.day, { from: 'before.tsg' }) });
    const all = runs.flatMap(({ chunk, r }) => r.marks.map(m => ({ at: `${chunk}/${m.file}`, diff: m.diff })));
    console.log(all.map(m => `${m.at}: ${m.diff.length} ${m.diff.slice(0, 4).join('; ')}`).join('\n'));
    for (const m of all) expect(m.diff.length, `${m.at}: путей меньше предела diffPaths — ничего не обрезано`).toBeLessThan(40); // число: предел diffPaths
    expect(all.filter(m => m.diff.length).map(m => `${m.at}: ${m.diff.join('; ')}`)).toEqual(CHAIN_KNOWN);
    const daily = runs.flatMap(({ chunk, r }) => r.daily.map(d => `${chunk}/${d.day} ${d.diff.join('; ')}`));
    expect(daily).toEqual(CHAIN_DAILY);
    expect(runs.reduce((a, { r }) => a + r.lines, 0)).toBe(483); // число: суток трассы c1, c2, c4, c6 (4 отрезка), c7
    expect(all.length).toBe(20); // число: вех: c1 t1…t4, arr; c2 won2; c4 m01…m07, y1; c6 4 отрезка; c7 n1, m2
    expect(s.save.game.realm.day - 518058).toBeGreaterThanOrEqual(5 * 365); // число: 1419/07/04; 5 лет
    expect(s.flow).toBe('playing');
    expect(s.save.game.missions.missions[0].flags.slice(0, 3)).toEqual([0, 1, 1]); // миссия 1 стартовала 1424/07/04
    expect(s.save.game.missions.missions[1].flags.slice(0, 3)).toEqual([0, 1, 1]); // миссия 2 стартовала 1424/09/13
  }, 900000);
});
/** Расхождения на вехах и в трассе: нет (этап 13: Р-4 и следствия боя c2 закрыты этапом 26 — бой кадр в кадр). */
const CHAIN_KNOWN: string[] = [];
const CHAIN_DAILY: string[] = [];
