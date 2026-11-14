// Сверка автобоя Prophecy (вариант A) с эталоном (этап 10, критерии 3 и 8; stages/10-realm/out/scenarios.md «Автобой»).
// Состояние: сохранение «до» (Load эталона) + люди провинции из последнего кадра перед Emulate/Escape (records/battles.json
// `preFrame`: HP/ST/ATT/DEF текущие и максимумы, каста, племя, сфера — из памяти игры) + ГСЧ RandomServer {count, x} того же
// кадра. Кадр, в котором нажата кнопка, до автобоя может ещё тратить ГСЧ (кадр провинции) — ищется смещение 0…K вызовов.
// Сверка побитовая: ходы «Before/After P:E» журнала, HP каждого человека в кадре «после», число вызовов ГСЧ за кадр,
// затем итог — владелец, казна обоих, мана, отряд Escape и его поход.
// Порядок людей в списках провинции: одиночки по возрастанию номера (консоль `man` создаёт их по порядку, номера растут).
import { describe, expect, it } from 'vitest';
import { rngNext, type GameEvent, type GameState, type Man } from '../src/core/index.ts';
import { emulatedBattle, emulatedEscape, realmCtx, sweep } from '../src/realm/index.ts';
import { ctxOf, selap } from './lib/realm.ts';
import {
  diff, flat, frameMan, records, runOracleDays, scenSave, scenState, show, tribeUnits, unitView, type Frame, type FrameMan,
} from './lib/realm-oracle.ts';

interface BattleRec {
  how: 'emulate' | 'escape'; mana: string | null;
  turns: { before: [number, number]; after: [number, number] }[];
  preFrame: Frame; lastFrame: Frame;
  after: { jewel: number[]; mana0: number[]; owners: Record<string, number>; men: Record<string, [number, number][]> };
  arrived: { day: number } | null;
}
const B = records<BattleRec>('battles');
const MAX_SHIFT = 40; // число: сколько вызовов ГСЧ кадра провинции перебирать до автобоя
const SUN_MOON = 100; // число: консоль «mannaking 100» (А3) — мана всех сфер

/** Вход Е: отряд Е0 стоит в точках входа провинции 31 — на входе игрок ставит их в провинцию (порядок точек входа);
 *  армия ИИ — из кадра: группы по указателю лидера (лидеры — командиры без лидера, по возрастанию номера ❓). */
function setup(id: string, prov: number, shift: number, aiGroups: boolean): { s: GameState; made: Map<number, Man> } {
  const r = B[id], s = scenState(id), p = s.save.game.realm.provinces.items[prov];
  const order: number[] = [];
  for (const e of p.enterPositions) { order.push(...flat(e.men).map(m => m.index)); e.men = { groups: [], singles: [] }; }
  const ents = Object.entries(r.preFrame.men).filter(([, m]) => m.tribe !== 9).map(([i, m]) => [+i, m] as [number, FrameMan]); // число: племя 9 — предметы
  ents.sort((a, b) => (order.includes(a[0]) && order.includes(b[0]) ? order.indexOf(a[0]) - order.indexOf(b[0]) : a[0] - b[0]));
  const made = new Map(ents.map(([i, m]) => [i, frameMan(i, m)]));
  const used = new Set<number>();
  if (aiGroups) {
    const ptrs = [...new Set(ents.map(([, m]) => m.leader).filter(x => x))].sort((a, b) => a - b);
    const leaders = ents.filter(([, m]) => !m.leader && m.caste === 10).map(([i]) => i); // число: каста 10 — командир
    ptrs.forEach((ptr, k) => {
      const L = made.get(leaders[k])!, members = ents.filter(([, m]) => m.leader === ptr).map(([i]) => made.get(i)!);
      p.men[L.tribe].groups.push({ leader: L, members });
      used.add(L.index); for (const m of members) used.add(m.index);
    });
  }
  for (const [i] of ents) if (!used.has(i)) p.men[made.get(i)!.tribe].singles.push(made.get(i)!);
  if (r.mana) s.save.game.tribes[0].mana = s.save.game.tribes[0].mana.map(() => SUN_MOON);
  s.rng.main = { ...r.preFrame.rng };
  for (let k = 0; k < shift; k++) rngNext(s.rng.main);
  return { s, made };
}

function fight(id: string, prov: number, shift: number, aiGroups = false) {
  const { s, made } = setup(id, prov, shift, aiGroups), ev: GameEvent[] = [];
  const rc = realmCtx(s, ctxOf(s, selap(), ev));
  if (B[id].how === 'escape') emulatedEscape(rc, prov); else emulatedBattle(rc, prov);
  sweep(rc);
  const turns = ev.filter(e => e.type === 'battleTurn').map(e => [(e as { player: number }).player, (e as { enemy: number }).enemy]);
  // в кадре «после» есть те, кто ещё в памяти провинции (А4: ушедшие отрядом в Realm — нет)
  const seen = [...made].filter(([i]) => B[id].lastFrame.men[String(i)]);
  const hp = seen.map(([i, m]) => [i, m.cur[0]]), want = seen.map(([i]) => [i, B[id].lastFrame.men[String(i)].hp]);
  return { s, turns, hp, want, count: s.rng.main.count };
}
const wantTurns = (id: string) => B[id].turns.flatMap(t => [t.before, t.after]);

/** Смещение ГСЧ, при котором ходы совпали с журналом эталона (первое), или −1. */
function findShift(id: string, prov: number, aiGroups = false): number {
  for (let k = 0; k <= MAX_SHIFT; k++) if (JSON.stringify(fight(id, prov, k, aiGroups).turns) === JSON.stringify(wantTurns(id))) return k;
  return -1;
}

describe('А: составы в своей провинции 25 (K0 + люди консолью) — ход боя побитово (критерий 8)', () => {
  it.each([
    ['a1-sw10', 0, '10 × 10 мечников: 5 ходов, поражение 0:4'],
    ['a1-sw10-r2', 1, 'то же, другой ГСЧ: 7 ходов, 0:2 (кадр кнопки тратит 1 вызов до автобоя)'],
    ['a1-sw10-r3', 0, 'то же: 8 ходов, 0:1'],
    ['a2-mixed', 0, '5 мечн. + 5 лучн. + 5 копейщ. против 8 мечн. + 4 лучн.: 8 ходов, 0:0'],
    ['a3-priests', 0, '6 мечн. + 2 жреца Солнца + 1 жрец Луны (мана 100) против 10 мечн.: 4 хода, победа 3:0'],
    ['a4-escape', 0, 'Escape 8 против 14: один ход 8:14 → 5:14'],
  ])('%s (смещение ГСЧ %i) — %s: ходы, HP всех людей после, вызовов ГСЧ за кадр', (id, shift) => {
    expect(findShift(id, 25, false)).toBe(shift); // число: провинция 25
    const r = fight(id, 25, shift); // число: провинция 25
    expect(r.turns).toEqual(wantTurns(id));
    expect(r.hp).toEqual(r.want);
    expect(r.count).toBe(B[id].lastFrame.rng.count); // ГСЧ кадра «после» — ни вызовом больше/меньше
  });

  it.each(['a1-sw10', 'a1-sw10-r2', 'a1-sw10-r3', 'a2-mixed', 'a3-priests', 'a4-escape'])('%s — итог: владелец 25, казна игрока и Axocopan, мана, живые по племенам', id => {
    const { s } = fight(id, 25, id === 'a1-sw10-r2' ? 1 : 0); // число: провинция 25; смещение r2
    const g = s.save.game, a = B[id].after;
    const live = (pi: number) => g.realm.provinces.items[pi].men.map((l, t) => [t, flat(l).filter(m => m.cur[0] > 0).length]).filter(x => x[1]);
    const view = { owner: g.realm.provinces.items[25].owner, jewel: g.tribes.slice(0, 2).map(t => t.jewel), mana: g.tribes[0].mana, men25: live(25) }; // число: провинция 25, племена 0–1
    expect(view).toEqual({ owner: a.owners['25'], jewel: a.jewel.slice(0, 2), mana: a.mana0, men25: a.men['25'] }); // число: провинция 25
  });

  it('А4 Escape: отряд Realm из всех людей игрока (и мёртвых) в городе 25 → 19 (GoTown + Wait) — порт = after.tsg; поход 38 суток → arrived.tsg', () => {
    const id = 'a4-escape', { s } = fight(id, 25, 0); // число: провинция 25
    const o = scenSave(id, 'after.tsg');
    expect(show(diff(tribeUnits(s.save, 0).map(unitView), tribeUnits(o, 0).map(unitView)))).toBe('');
    const arr = scenSave(id, 'arrived.tsg');
    runOracleDays(s, arr.game.realm.day, [], 'realm=original,economy=original');
    expect(B[id].arrived?.day).toBe(518096); // число: прибытие в 19 у эталона
    expect(show(diff(tribeUnits(s.save, 0).map(unitView), tribeUnits(arr, 0).map(unitView)))).toBe('');
  });
});

describe('Е: вход в провинцию 31 Axocopan с её армией (24 воина Е0 против 157 бойцов) — один ход, итог', () => {
  // Побитово не сверяется: кадры эталона не дают порядка людей в списках провинции (армию ИИ ставит модуль ИИ, этап 11:
  // группы по командирам, порядок групп и членов неизвестен) — от него зависит, в кого попадает удар. Сверяются: ход один,
  // «Before 24:157», все 24 погибли, число выживших врагов достижимо при каком-то смещении ГСЧ, итог — точно.
  it.each(['e1-emulate', 'e1-emulate-r2', 'e1-escape'])('%s', id => {
    const r = fight(id, 31, 0, true); // число: провинция 31
    expect(r.turns[0]).toEqual(B[id].turns[0].before);
    expect(r.turns.length).toBe(2); // число: один ход — Before/After
    expect(r.turns[1][0]).toBe(0);
    expect(findShift(id, 31, true)).toBeGreaterThanOrEqual(0); // число: провинция 31
    const g = r.s.save.game, a = B[id].after;
    expect({ owner: g.realm.provinces.items[31].owner, jewel: g.tribes.slice(0, 2).map(t => t.jewel), units: tribeUnits(r.s.save, 0).length }) // число: провинция 31, племена 0–1
      .toEqual({ owner: a.owners['31'], jewel: a.jewel.slice(0, 2), units: 0 }); // Axocopan 2833 → 2775: ChangeOwner сам на себя
  });
});
