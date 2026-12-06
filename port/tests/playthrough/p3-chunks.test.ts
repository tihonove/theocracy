// Этап 49, критерий 3: та же сквозная партия, что у этапа 30 (p2-chunks), снятая с эталона заново после правок спринта 5
// (stages/49-playthrough-3/src/play3_oracle.py, записи work/49-playthrough-3/play/, срез stages/49-playthrough-3/out/records/play.json),
// против порта по кускам — от «до» эталона каждого куска, все модули настоящие (PLAY_MODULES), ИИ оригинальный. Дальше — текст этапа 30.
// Этап 30, критерий 3: сквозная партия эталона СО ЗВУКОМ (своя съёмка той же партии, что у этапа 13: play2_oracle.py,
// записи work/30-playthrough-2/play/, срез stages/30-playthrough-2/out/records/play.json) против порта по кускам — от «до»
// эталона каждого куска (Load: ГСЧ (0, 42); c0 — новая партия), все модули настоящие (PLAY_MODULES). Сверка как у этапа 13:
// каждые сутки — ГСЧ, владельцы, казна, отношения, мана, ИИ (day.jsonl), на вехах — control(). Кадры действий c0 — из ввода
// сеанса по кадрам (срез звука c0.sound.log: «# in … pf=»), а не подбором (этап 13 их не записал).
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../src/core/index.ts';
import { control, diffPaths, isAlive, menOf, provinceMen } from './lib/control.ts';
import {
  apply, chunkRecord, firstDaily, frames, hasPlay, marks, playMeta, playSave, playState, playWorld, PLAY49, runChunk, setPlaySource,
} from './lib/play.ts';
import { c0Actions, HOME } from './lib/c0.ts';
import { c0Frames } from './lib/p2-play.ts';
import { setSoundSource, SOUND49 } from './lib/p2-sound.ts';
import { start } from '../lib/economy.ts';

setPlaySource(PLAY49);
setSoundSource(SOUND49); // c0Frames — ввод сеанса c0 новой съёмки
const PROV = 32, SUN2 = 2; // число: Mirror of Kauni (Axocopan); заклинание Sun2 (spells.ts)

describe.skipIf(!hasPlay('c0', 'c0.tsg'))('c0 (этап 49): новая партия → лагерь, лесопилка, рабы, казарма — кадрами ввода эталона', () => {
  it('кадры действий из записи ввода; control = c0.tsg, порядок людей отряда = c0.tsg', async () => {
    const at = c0Frames();
    expect(at).toEqual({ tent: 168, cmd: 288 }); // число: кадры провинции «down» щелчка лагеря и правого клика по лагерю (c0.sound.log новой съёмки; у этапа 30 — 166, 285: c0 идёт по реальному времени)
    const s = start();
    const w = await playWorld(s, [HOME]);
    const r = c0Actions(s, w, undefined, at);
    expect(r.inCamp).toBe(playMeta('c0').steps[0].inCamp);
    const o = playSave('c0', 'c0.tsg');
    expect(diffPaths(control(s.save), control(o))).toEqual([]);
    const order = (u: typeof o.game.realm.realmUnits.items[0]) => [u.men.groups.map(g => g.leader.index), u.men.singles.map(m => m.index)];
    expect(order(s.save.game.realm.realmUnits.items[0])).toEqual(order(o.game.realm.realmUnits.items[0]));
  }, 300000);
});

describe.skipIf(!hasPlay('c1', 'before.tsg'))('c1 (этап 49): поход 25 → 32 (Attack)', () => {
  it('49 суток и вехи t1…t4, arr — побитово', () => {
    const s = playState('c1', 'before.tsg');
    const r = runChunk('c1', s, marks('c1').at(-1)!.day, { from: 'before.tsg', cmds: { [s.save.game.realm.day]: [{ type: 'unitEnter', tribe: 0, unit: 0, province: PROV }] } });
    expect(firstDaily(r)).toBe('');
    expect(r.lines).toBe(49); // число: суток трассы 518059…518107
    expect(r.marks.map(m => [m.file, m.diff])).toEqual(['t1', 't2', 't3', 't4', 'arr'].map(f => [`${f}.tsg`, []]));
  }, 300000);
});

async function battle(chunk: string, limit: number) {
  const s = playState(chunk, 'before.tsg');
  const w = await playWorld(s, [PROV]);
  const ev: GameEvent[] = apply(s, [{ type: 'enterProvince', province: PROV }], w);
  const p = s.save.game.realm.provinces.items[PROV];
  const enemyAtEnter = provinceMen(p).filter(m => m.tribe === 1 && isAlive(m)).length; // число: Axocopan
  const f = frames(s, limit, w, undefined, (_s, e) => e.some(x => x.type === 'battleEnd'));
  ev.push(...f.ev, ...frames(s, 60, w).ev, ...apply(s, [{ type: 'leaveProvince' }], w)); // число: кадры окна итогов с запасом
  return { s, ev, frames: f.n, enemyAtEnter };
}
export { battle as p2Battle };

describe.skipIf(!hasPlay('c2', 'before.tsg'))('c2 (этап 49): вход в 32 (подмостки: армия 6), бой с боевым ИИ, 32 → игроку', () => {
  it('исход, длительность боя, won.tsg и won2.tsg — как эталон', async () => {
    const { s, ev, frames: n, enemyAtEnter } = await battle('c2', 6000); // число: предел кадров
    const x = chunkRecord('c2').extra;
    expect(enemyAtEnter).toBe(6); // число: 4 бойца + 2 Comm1
    expect(x.battleLog).toContain('Enemy surrenders.');
    expect(ev.filter(e => e.type === 'provinceOwner')).toEqual([{ type: 'provinceOwner', province: PROV, from: 1, to: 0 }]);
    const oracleFrames = x.end.frame[0] - x.enter.frame[0];
    console.log(`c2: кадров боя порт ${n}, эталон (снимок входа → снимок конца) ${oracleFrames}`);
    expect(Math.abs(n - oracleFrames)).toBeLessThan(60); // число: кадров — снимки эталона берутся с задержкой скрипта (~1 с у входа, 1 с у конца)
    expect(diffPaths(control(s.save), control(playSave('c2', 'won.tsg')))).toEqual([]);
    const r = runChunk('c2', s, marks('c2').at(-1)!.day, { from: 'won.tsg' });
    expect(firstDaily(r)).toBe('');
    expect(r.marks.map(m => [m.file, m.diff])).toEqual(C2_WON2);
  }, 600000);
});
/** won → won2 в порте своим состоянием (без Load): побитово (этап 13 — с Load: призраки, Р-4). */
const C2_WON2: [string, string[]][] = [['won2.tsg', []]];

describe.skipIf(!hasPlay('c3', 'prespell.tsg'))('c3 (этап 49): заклинание Sun2 жрецом Солнца', () => {
  it('мана 100 → 70, опыт жреца 9; spell.tsg побитово', async () => {
    const s = playState('c3', 'prespell.tsg');
    const priest = chunkRecord('c3').extra.priest as number;
    const w = await playWorld(s, [HOME]);
    apply(s, [{ type: 'enterProvince', province: HOME }], w);
    expect(apply(s, [{ type: 'cast', tribe: 0, spell: SUN2, caster: priest }], w).filter(e => e.type === 'unhandled')).toEqual([]);
    frames(s, 300, w); // число: кадров — концентрация Солнца 50 (этап 9) с запасом
    apply(s, [{ type: 'leaveProvince' }], w);
    const o = playSave('c3', 'spell.tsg');
    expect(diffPaths(control(s.save), control(o))).toEqual([]);
    const pr = (x: typeof o) => x.game.realm.provinces.items[HOME].men.flatMap(l => menOf(l)).find(m => m.index === priest)!;
    expect([s.save.game.tribes[0].mana[0], pr(s.save).xp]).toEqual([70, 9]); // число: 100 − 30; ⌊33·30/100⌋
    expect(chunkRecord('c3').extra.priestAfter.xp).toBe(9); // число: память эталона
  }, 300000);
});

describe.skipIf(!hasPlay('c4', 'before.tsg'))('c4 (этап 49): год Realm (экономика, стройка, обучение, ИИ)', () => {
  it('314 суток и 8 вех — побитово', () => {
    const s = playState('c4', 'before.tsg');
    const r = runChunk('c4', s, marks('c4').at(-1)!.day, { from: 'before.tsg' });
    expect(firstDaily(r)).toBe('');
    expect(r.marks.filter(m => m.diff.length)).toEqual([]);
    expect(r.marks.length).toBe(chunkRecord('c4').marks.length - 1);
  }, 300000);
});

describe.skipIf(!hasPlay('c6', 'before.tsg'))('c6 (этап 49): годы консолью date, миссия 1 на 1424/07/04', () => {
  it('4 отрезка после прыжков — побитово (кроме суток окна «Starving», Р-3 этапа 13), миссия 1 активна', () => {
    const s = playState('c6', 'before.tsg');
    const out = [];
    for (const m of marks('c6').slice(1)) {
      if (/^j\d+\.tsg$/.test(m.file)) { s.save.game.realm.day = m.day; continue; } // консоль `date`
      out.push(runChunk('c6', s, m.day, { from: 'x' }));
    }
    const daily = out.flatMap(r => r.daily.map(d => `${d.day} ${d.diff.join('; ')}`));
    expect(daily).toEqual(C6_DAILY);
    expect(out.flatMap(r => r.marks.filter(m => m.diff.length))).toEqual([]);
    expect(s.save.game.missions.missions[0].flags.slice(0, 3)).toEqual([0, 1, 1]); // complete 0, active 1, initialized 1
    expect(chunkRecord('c6').events.filter(e => e.kind === 'briefing').map(e => e.date)).toEqual(['1424/07/04']);
  }, 300000);
});
/** Строки трассы c6, снятые посреди прохода провинций (Р-3 этапа 13): в этой съёмке нет — DayTracer снял сутки окна после прохода. */
const C6_DAILY: string[] = [];

describe.skipIf(!hasPlay('c7', 'before.tsg'))('c7 (этап 49): сутки до брифинга миссии 2 «Gardens of Death» (1424/09/13) без date', () => {
  it('сутки и вехи — побитово; миссия 2 стартовала на 1424/09/13', () => {
    const s = playState('c7', 'before.tsg');
    const r = runChunk('c7', s, marks('c7').at(-1)!.day, { from: 'before.tsg' });
    expect(r.daily.map(d => `${d.day} ${d.diff.join('; ')}`)).toEqual(C7_DAILY);
    expect(r.marks.filter(m => m.diff.length)).toEqual([]);
    expect(chunkRecord('c7').events.filter(e => e.kind === 'briefing').map(e => e.date)).toEqual(['1424/09/13']);
    expect(s.save.game.missions.missions[1].flags.slice(0, 3)).toEqual([0, 1, 1]); // миссия 2: active, initialized
  }, 300000);
});
const C7_DAILY: string[] = [];
