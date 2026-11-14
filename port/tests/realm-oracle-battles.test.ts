// Сверка автобоя Prophecy (вариант A) с эталоном (этап 10, критерии 3 и 8; stages/10-realm/out/scenarios.md «Автобой»).
// Состояние: сохранение «до» (Load эталона) + люди провинции из последнего кадра перед Emulate/Escape (records/battles.json
// `preFrame`: HP/ST/ATT/DEF текущие и максимумы, каста, племя, сфера — из памяти игры) + ГСЧ RandomServer {count, x} того же
// кадра. Кадр, в котором нажата кнопка, до автобоя может ещё тратить ГСЧ (кадр провинции) — ищется смещение 0…K вызовов.
// Сверка побитовая: ходы «Before/After P:E» журнала, HP каждого человека в кадре «после», число вызовов ГСЧ за кадр,
// затем итог — владелец, казна обоих, мана, отряд Escape и его поход.
// Порядок людей в списках провинции: одиночки по возрастанию номера (консоль `man` создаёт их по порядку, номера растут).
import { describe, expect, it } from 'vitest';
import {
  diff, fight, findShift, flat, records, runOracleDays, scenSave, show, tribeUnits, unitView, wantTurns, type BattleRec,
} from './lib/realm-oracle.ts';

const B = records<BattleRec>('battles');

describe('А: составы в своей провинции 25 (K0 + люди консолью) — ход боя побитово (критерий 8)', () => {
  it.each([
    ['a1-sw10', 0, '10 × 10 мечников: 5 ходов, поражение 0:4'],
    ['a1-sw10-r2', 1, 'то же, другой ГСЧ: 7 ходов, 0:2 (кадр кнопки тратит 1 вызов до автобоя)'],
    ['a1-sw10-r3', 0, 'то же: 8 ходов, 0:1'],
    ['a2-mixed', 0, '5 мечн. + 5 лучн. + 5 копейщ. против 8 мечн. + 4 лучн.: 8 ходов, 0:0'],
    ['a3-priests', 0, '6 мечн. + 2 жреца Солнца + 1 жрец Луны (мана 100) против 10 мечн.: 4 хода, победа 3:0'],
    ['a4-escape', 0, 'Escape 8 против 14: один ход 8:14 → 5:14'],
  ])('%s (смещение ГСЧ %i) — %s: ходы, HP всех людей после, вызовов ГСЧ за кадр', (id, shift) => {
    expect(findShift(id, B[id], 25, false)).toBe(shift); // число: провинция 25
    const r = fight(id, B[id], 25, shift); // число: провинция 25
    expect(r.turns).toEqual(wantTurns(B[id]));
    expect(r.hp).toEqual(r.want);
    expect(r.count).toBe(B[id].lastFrame.rng.count); // ГСЧ кадра «после» — ни вызовом больше/меньше
  });

  it.each(['a1-sw10', 'a1-sw10-r2', 'a1-sw10-r3', 'a2-mixed', 'a3-priests', 'a4-escape'])('%s — итог: владелец 25, казна игрока и Axocopan, мана, живые по племенам', id => {
    const { s } = fight(id, B[id], 25, id === 'a1-sw10-r2' ? 1 : 0); // число: провинция 25; смещение r2
    const g = s.save.game, a = B[id].after;
    const live = (pi: number) => g.realm.provinces.items[pi].men.map((l, t) => [t, flat(l).filter(m => m.cur[0] > 0).length]).filter(x => x[1]);
    const view = { owner: g.realm.provinces.items[25].owner, jewel: g.tribes.slice(0, 2).map(t => t.jewel), mana: g.tribes[0].mana, men25: live(25) }; // число: провинция 25, племена 0–1
    expect(view).toEqual({ owner: a.owners['25'], jewel: a.jewel.slice(0, 2), mana: a.mana0, men25: a.men['25'] }); // число: провинция 25
  });

  it('А4 Escape: отряд Realm из всех людей игрока (и мёртвых) в городе 25 → 19 (GoTown + Wait) — порт = after.tsg; поход 38 суток → arrived.tsg', () => {
    const id = 'a4-escape', { s } = fight(id, B[id], 25, 0); // число: провинция 25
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
    const r = fight(id, B[id], 31, 0, true); // число: провинция 31
    expect(r.turns[0]).toEqual(B[id].turns[0].before);
    expect(r.turns.length).toBe(2); // число: один ход — Before/After
    expect(r.turns[1][0]).toBe(0);
    expect(findShift(id, B[id], 31, true)).toBeGreaterThanOrEqual(0); // число: провинция 31
    const g = r.s.save.game, a = B[id].after;
    expect({ owner: g.realm.provinces.items[31].owner, jewel: g.tribes.slice(0, 2).map(t => t.jewel), units: tribeUnits(r.s.save, 0).length }) // число: провинция 31, племена 0–1
      .toEqual({ owner: a.owners['31'], jewel: a.jewel.slice(0, 2), units: 0 }); // Axocopan 2833 → 2775: ChangeOwner сам на себя
  });
});
