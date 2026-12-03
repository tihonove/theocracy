// Этап 51, кусок Э, критерий 11 (stages/51-verify-tails-2/out/part-e-emulate.md): автобой Emulate из окна выхода
// (Province_EmulatedBattle 0x81eb450: TransferTribe(…, 1), ChangeOwner(…, 1)) с выжившими не-бойцами побеждённого против
// эталона. Сцены — stages/51-verify-tails-2/src/e_oracle.py (work/51-verify-tails-2/e/scenarios/<сцена>/, срез в git —
// out/records-e/<сцена>.json):
//   e-win  — 15 мечников игрока против 4 мечников племени 1 и 10 его не-бойцов (3 фермера, 2 раба, 2 погонщика, торговец,
//            лама, наместник) в провинции 25: победа игрока;
//   e-lose — 1 мечник и 8 не-бойцов игрока против 10 мечников племени 1: поражение, 25 — племени 1.
// Провинция в момент Emulate ОТКРЫТА (игрок внутри) — TransferTribe делает модуль боя (шов BattleOps.transferTribeMen).
// Порт до этапа 51 переносил людей открытой провинции без понижения — у эталона все не-бойцы побеждённого стали рабами.
import { describe, expect, it } from 'vitest';
import { menOf, PROVINCE_FRAME_US, resolveModules, stepInPlace, type Command, type GameState, type SaveData, type SimContext } from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { playWorld } from './playthrough/lib/play.ts';
import { emulatedBattle, realmCtx, transferTribeFlag } from '../src/realm/index.ts';
import { castesIn, E_MODULES, eRecord, hasERecord, hasEScene, menIn, oracleAfter, playEmulate, preState, PROV, type ERecord } from './lib/e51.ts';
import { ctxOf, man, selap, start } from './lib/realm.ts';

const MAX_SHIFT = 40; // число: вызовов ГСЧ кадра кнопки до автобоя (как findShift этапа 10)
const SLAVE = 25, LAMA = 28, LAMA_DRIVER = 30, FARMER = 15, TRADER = 32, GOVERNOR = 7, SWORDSMAN = 26; // число: касты (castes.gen.ts)

/** Порт по кадру «после» эталона: [племя, каста, HP] людей сцены (как память провинции в окне итогов). */
const lastOf = (s: GameState, r: ERecord): Record<string, number[]> => {
  const by = new Map(s.save.game.realm.provinces.items[PROV].men.flatMap(l => menOf(l)).map(m => [String(m.index), m]));
  return Object.fromEntries(Object.keys(r.lastFrame.men).map(i => { const m = by.get(i); return [i, m ? [m.tribe, m.caste, m.cur[0]] : []]; }));
};
/** Постройки 25 (номер, племя, стадия, стройка) и казна племён 0, 1 — после Emulate. */
const rest = (sv: SaveData) => ({
  buildings: sv.game.realm.provinces.items[PROV].buildings.map(b => [b.index, b.tribe, b.stage, b.underConstruction]),
  jewel: sv.game.tribes.slice(0, 2).map(t => t.jewel), // число: племена 0, 1
});
const turnsOf = (ev: { type: string }[]) => ev.filter(e => e.type === 'battleTurn').map(e => [(e as unknown as { player: number }).player, (e as unknown as { enemy: number }).enemy]);

/** Смещение ГСЧ, при котором ходы и [племя, каста, HP] каждого человека кадра «после» = эталону (первое), и прогон. */
async function exact(id: string) {
  const r = eRecord(id);
  for (let k = 0; k <= MAX_SHIFT; k++) {
    const run = await playEmulate(preState(id, r), 1, r.rng, k);
    if (JSON.stringify(turnsOf(run.ev)) === JSON.stringify(r.turns) && JSON.stringify(lastOf(run.s, r)) === JSON.stringify(r.lastFrame.men)) return { k, r, ...run };
  }
  return { k: -1, r, ...(await playEmulate(preState(id, r), 1, r.rng, 0)) };
}

describe('кр. 11: эталон — не-бойцы побеждённого после Emulate (срез out/records-e)', () => {
  it.skipIf(!hasERecord('e-win'))('e-win: 10 не-бойцов племени 1 → игроку: 9 рабов (фермеры, рабы, погонщики, торговец, наместник), лама — лама', () => {
    const r = eRecord('e-win');
    const pre = Object.values(r.pre).filter(m => m.tribe === 1).map(m => m.caste).sort((a, b) => a - b); // число: племя 1
    expect(pre).toEqual([GOVERNOR, FARMER, FARMER, FARMER, SLAVE, SLAVE, SWORDSMAN, SWORDSMAN, SWORDSMAN, SWORDSMAN, LAMA, LAMA_DRIVER, LAMA_DRIVER, TRADER]);
    expect(r.turns).toEqual([[15, 4], [14, 1], [14, 1], [14, 0]]); // число: ходы журнала «Before/After Player : Enemy»
    expect(r.after.owner).toBe(0);
    expect(r.after.castes).toEqual({ '0:25': 9, '0:26': 14, '0:28': 1, '9:5': 2 }); // число: «племя:каста» живых
    // каждый бывший человек племени 1 под своим номером (Man_CloneAsCaste меняет номера местами): живой — раб или лама
    for (const [i, m] of Object.entries(r.pre)) if (m.tribe === 1 && m.caste !== SWORDSMAN) expect(r.after.men[i]).toEqual([0, m.caste === LAMA ? LAMA : SLAVE, 1]);
  });
  it.skipIf(!hasERecord('e-lose'))('e-lose: 8 не-бойцов игрока → племени 1: 7 рабов, лама — лама; 25 — племени 1', () => {
    const r = eRecord('e-lose');
    expect(r.turns).toEqual([[1, 10], [0, 10]]); // число: один ход
    expect(r.after.owner).toBe(1);
    expect(r.after.castes).toEqual({ '1:25': 7, '1:26': 10, '1:28': 1, '9:5': 2 }); // число: «племя:каста» живых
    for (const [i, m] of Object.entries(r.pre)) if (m.tribe === 0 && m.caste !== SWORDSMAN) expect(r.after.men[i]).toEqual([1, m.caste === LAMA ? LAMA : SLAVE, 1]);
  });
});

describe('кр. 11: порт — вход в 25, окно выхода → Emulate → Yes (провинция открыта; все модули, кроме ИИ) = эталону', () => {
  it.skipIf(!hasEScene('e-win') || !hasERecord('e-win'))('e-win: ходы и HP каждого в кадре «после» = эталону (смещение ГСЧ 3); люди 25 по номерам — племя, каста, жив — = after.tsg', async () => {
    const { k, r, s } = await exact('e-win');
    expect(k).toBe(3); // число: вызовов ГСЧ кадра кнопки до автобоя
    expect(s.save.game.realm.provinces.items[PROV].owner).toBe(r.after.owner);
    expect(castesIn(s.save, PROV)).toEqual(r.after.castes);
    expect(menIn(s.save, PROV)).toEqual(r.after.men); // и призраки: прежние номера — у новых рабов, новые — у призраков
    expect(rest(s.save)).toEqual(rest(oracleAfter('e-win')));
  }, 300_000);
  it.skipIf(!hasEScene('e-lose') || !hasERecord('e-lose'))('e-lose: ход и HP = эталону; 25 — племени 1, люди по номерам = after.tsg', async () => {
    const { k, r, s } = await exact('e-lose');
    expect(k).toBe(0); // число: исход от ГСЧ не зависит — подходит первое
    expect(s.save.game.realm.provinces.items[PROV].owner).toBe(r.after.owner);
    expect(castesIn(s.save, PROV)).toEqual(r.after.castes);
    expect(menIn(s.save, PROV)).toEqual(r.after.men);
    expect(rest(s.save)).toEqual(rest(oracleAfter('e-lose'))); // постройки 25 — племени 1, казна: 25 — доля казны игрока
  }, 300_000);
});

describe('кр. 11: закрытая провинция (автобой без входа — transferTribeChain Realm) — касты = эталону', () => {
  it.each(['e-win', 'e-lose'])('%s: живые «племя:каста» и владелец = after.tsg', id => {
    if (!hasEScene(id) || !hasERecord(id)) return;
    const r = eRecord(id), s = preState(id, r);
    s.rng.main = { ...r.rng };
    emulatedBattle(realmCtx(s, ctxOf(s, selap(), [])), PROV);
    expect(s.save.game.realm.provinces.items[PROV].owner).toBe(r.after.owner);
    expect(castesIn(s.save, PROV)).toEqual(r.after.castes);
  });
});

describe('кр. 11: transferTribeFlag в открытой провинции — шов боя BattleOps.transferTribeMen', () => {
  const PROV31 = 31; // число: провинция племени 1
  const run = (opsOn: boolean, chain: boolean) => {
    const s = start(), p = s.save.game.realm.provinces.items[PROV31], from = p.owner, calls: [number, number, boolean][] = [];
    p.men[from].singles.push(man(LAMA_DRIVER, from, 31502)); // число: номер
    s.screen = { kind: 'province', province: PROV31, accUs: 0, frames: 1 } as never;
    const ctx = { ...ctxOf(s), emit: () => {}, battleOps: opsOn ? () => ({ transferTribeMen: (a: number, b: number, c: boolean) => { calls.push([a, b, c]); } }) : undefined } as unknown as SimContext;
    transferTribeFlag(s, PROV31, from, 0, ctx, chain); // число: игроку
    return { calls, from, p };
  };
  it('открытая, шов есть: перенос — модулем боя с тем же флагом (и флаг 0), Realm список не трогает', () => {
    for (const chain of [true, false]) {
      const { calls, from, p } = run(true, chain);
      expect(calls).toEqual([[from, 0, chain]]);
      expect(menOf(p.men[from]).some(m => m.index === 31502)).toBe(true); // число: номер — остался (шов-заглушка ничего не делал)
    }
  });
  it('открытая, шва нет (бой — заглушка): перенос Realm без понижения', () => {
    const { calls, p } = run(false, true);
    expect(calls).toEqual([]);
    expect(menOf(p.men[0]).find(m => m.index === 31502)?.caste).toBe(LAMA_DRIVER); // число: номер
  });
  it('закрытая: шов не спрашивается, флаг 1 — понижение Realm (погонщик → раб)', () => {
    const s = start(), p = s.save.game.realm.provinces.items[PROV31], from = p.owner;
    p.men[from].singles.push(man(LAMA_DRIVER, from, 31503)); // число: номер
    let asked = 0;
    const ctx = { ...ctxOf(s), emit: () => {}, battleOps: () => { asked++; return { transferTribeMen: () => {} }; } } as unknown as SimContext;
    transferTribeFlag(s, PROV31, from, 0, ctx, true); // число: игроку
    expect(asked).toBe(0);
    expect(menOf(p.men[0]).find(m => m.index === 31503)?.caste).toBe(SLAVE); // число: номер
  });
});

describe('кр. 11: поражение — ChangeOwner(…, 1) понижает людей третьих племён (Province_EmulatedBattle 0x81eb450 📖)', () => {
  it('враг 1 побеждает; погонщик племени 2 (без бойцов) — тоже рабом новому владельцу; ChangeOwner(…, 0) оставил бы погонщиком', () => {
    const s = start(), p = s.save.game.realm.provinces.items[31]; // число: провинция племени 1
    for (const l of p.men) { l.groups = []; l.singles = []; }
    let idx = 31600; // число: номера людей теста
    for (let k = 0; k < 10; k++) p.men[1].singles.push(man(SWORDSMAN, 1, idx++)); // число: 10 мечников врага
    p.men[0].singles.push(man(SWORDSMAN, 0, idx++)); // число: мечник игрока
    const third = idx; // номер погонщика: Man_CloneAsCaste отдаёт его новому человеку
    p.men[2].singles.push(man(LAMA_DRIVER, 2, idx++)); // число: племя 2 — без бойцов: не сильнейший враг
    emulatedBattle(realmCtx(s, ctxOf(s)), 31); // число: провинция
    expect(p.owner).toBe(1);
    expect(menOf(p.men[1]).find(m => m.index === third && m.cur[0] > 0)?.caste).toBe(SLAVE);
  });
});

// Этап 51 (доводка e2e, out/part-fix-e2e.md): Province_EmulatedBattle 0x81eb450 и Province_EmulatedEscape 0x81eb0f0 в конце
// ставят +0x40aad := 1 📖 — цикл кадров провинции (0x8181b..: cProvince::Do, затем проверка флага) прерывается после следующего
// кадра; бой ещё идёт — после цикла FUN_081ecab0 → FUN_081d85d0: окно итогов сразу («Show battlestat, becouse you not waited for
// visualization.» ✅ журнал эталона e-lose, e-win; кадр «после» эталона — f + 1, один кадр). Порт до правки жил в провинции до
// конца боя (50 кадров без врагов) — бойцы победителя добивали бывших не-бойцов побеждённого (e2e e-lose: 6 рабов вместо 7).
describe('кр. 11: после Emulate / Escape из окна выхода — ещё один кадр провинции и выход в Realm, окно итогов сразу', () => {
  const run = async (id: string, cmd: 'provinceEmulate' | 'provinceEscape', frames: number) => {
    const s = preState(id, eRecord(id)), world = await playWorld(s, [PROV]), mods = resolveModules(E_MODULES, REGISTRY), P = selap();
    const tick = (cmds: Command[], dt: number) => stepInPlace(s, { dtUs: dt, commands: cmds }, mods, P, world);
    s.timer.locks = 0;
    tick([{ type: 'enterProvince', province: PROV }], 0);
    for (let k = 0; k < frames; k++) tick([], PROVINCE_FRAME_US);
    const atCmd = tick([{ type: cmd, tribe: s.save.game.playerTribe, province: PROV } as Command], 0);
    const kindAfterCmd = s.screen.kind;
    const ev = tick([], PROVINCE_FRAME_US);
    return { s, atCmd, kindAfterCmd, ev };
  };
  it.skipIf(!hasEScene('e-lose') || !hasERecord('e-lose'))('e-lose, Emulate: команда — провинция ещё открыта; следующий кадр — выход, событие конца боя (окно итогов); 7 рабов + лама живы', async () => {
    const { s, atCmd, kindAfterCmd, ev } = await run('e-lose', 'provinceEmulate', 3); // число: кадров боя до кнопки
    expect(atCmd.some(e => e.type === 'battleEnd')).toBe(false);
    expect(kindAfterCmd).toBe('province'); // Do ещё будет
    expect(s.screen.kind).toBe('realm');
    expect(ev.filter(e => e.type === 'battleEnd')).toHaveLength(1); // FUN_081d85d0 → FUN_081d81d0
    expect(castesIn(s.save, PROV)).toEqual(eRecord('e-lose').after.castes);
  }, 120_000);
  it.skipIf(!hasEScene('e-win') || !hasERecord('e-win'))('e-win, Emulate: следующий кадр — выход и окно итогов', async () => {
    const { s, kindAfterCmd, ev } = await run('e-win', 'provinceEmulate', 3); // число: кадров боя до кнопки
    expect(kindAfterCmd).toBe('province');
    expect(s.screen.kind).toBe('realm');
    expect(ev.filter(e => e.type === 'battleEnd')).toHaveLength(1);
  }, 120_000);
  it.skipIf(!hasEScene('e-lose') || !hasERecord('e-lose'))('e-lose, Escape: следующий кадр — выход и окно итогов (Province_EmulatedEscape — тот же флаг)', async () => {
    const { s, kindAfterCmd, ev } = await run('e-lose', 'provinceEscape', 3); // число: кадров боя до кнопки
    expect(kindAfterCmd).toBe('province');
    expect(s.screen.kind).toBe('realm');
    expect(ev.filter(e => e.type === 'battleEnd')).toHaveLength(1);
  }, 120_000);
});
