// Вход игрока в провинцию ИИ против эталона (этап 11, критерий 3; scenarios.md С7–С9 и «Сверка порта»): армия-число →
// люди (SpawnArmy/ArmyToMen), рабочие и рабы (PlaceWorkers), выход (MenToArmy), досверка автобоя Е1×2, Е2 этапа 10.
// Записи — work/11-ai/scenarios/enter-*/ (province.json: люди из памяти игры на кадре провинции, списки по порядку) и
// work/10-realm/scenarios/e1-*/ (нет — пропуск).
//
// ГСЧ при входе (cProvince::vslot1 0x81c81d0) порт повторяет не весь — это не ИИ, и тест вставляет вызовы сам:
//  • 2 вызова до AISpawnArmy (в обоих входах; ни экономика входа, ни Emulate/EatHealBirth провинции ИИ ГСЧ не тратят — по
//    псевдокоду это до vslot1 или обработчик миссий +0xc ❓);
//  • между AISpawnArmy и AIPlaceWorkers — подготовка карты (cBird ×⌊w·h/100⌋ с ⌊6·Rnd⌋ и др.): 1682 (31) и 1333 (32) вызова,
//    найдено по сытости первых двух рабочих и проверено на всех 20 / 34 подряд.
// Командиры Comm1 и «мёртвые при появлении» — не ArmyToMen: в отряде (ArmyToUnit, arr.tsg) их нет; их делает тактический ИИ
// (cBattleAI::Process 0x8060960 из cProvince::Do) на кадрах провинции — боец по весам становится Comm1 с тем же номером, опытом
// и сытостью, а прежний объект получает новый номер и HP 0 (этап 8, критерий 8 этапа 11).
import { describe, expect, it } from 'vitest';
import { CASTES, rngNext, type GameState, type Man, type ManList } from '../src/core/index.ts';
import { aiDescr, originalAi, placeWorkers, spawnArmy } from '../src/ai/index.ts';
import { aiJson, aiSave, aiView, hasAi, vehicle } from './lib/ai-oracle.ts';
import { e1Fight, oracleLists } from './lib/ai-e1.ts';
import { aiCtx } from './lib/ai.ts';
import { diff, flat, hasScen, records, scenSave, show, wantTurns, type BattleRec } from './lib/realm-oracle.ts';

interface FMan { index: number; tribe: number; caste: number; xp: number; food: number; hp: number; building: number }
interface Snap { frame: number[]; rng: { count: number; x: number }; lists: Record<string, { groups: number[][]; singles: number[] }>; men: Record<string, FMan> }
const BEFORE_SPAWN = 2; // число: вызовов ГСЧ до AISpawnArmy при входе (не ИИ, ❓ чьи)
const MAP_PREP: Record<number, number> = { 31: 1682, 32: 1333 }; // число: вызовов ГСЧ между AISpawnArmy и AIPlaceWorkers (cBird и пр.)
const CASE = [['enter-31-escape', 31, 'before.tsg'], ['enter-31-emulate', 31, 'before.tsg'], ['enter-32-escape', 32, 'arrived.tsg']] as const;
const WORKERS = new Set(['Farmer', 'Woodc', 'Miner', 'Kezmuves', 'Slave']);

/** Вход: веха «до» + ГСЧ эталона перед входом (+2) → SpawnArmy → (+подготовка карты) → PlaceWorkers. */
function enter(id: string, prov: number, f: string): { s: GameState; spawned: Man[]; workers: Man[]; snap: Snap } {
  const s = vehicle(id, f, '-');
  s.rng.main = { ...aiJson<{ rngBefore: { count: number; x: number } }>(id, 'meta.json').rngBefore };
  for (let k = 0; k < BEFORE_SPAWN; k++) rngNext(s.rng.main);
  const ctx = aiCtx(s), ai = s.save.game.empireAI[1]!, d = aiDescr(ctx, 1)!; // число: Axocopan
  spawnArmy(s, ai, d, prov, ctx);
  const spawned = flat(s.save.game.realm.provinces.items[prov].men[1]);
  for (let k = 0; k < MAP_PREP[prov]; k++) rngNext(s.rng.main);
  placeWorkers(s, ai, d, prov, ctx);
  const workers = flat(s.save.game.realm.provinces.items[prov].men[1]).filter(m => !spawned.includes(m));
  return { s, spawned, workers, snap: aiJson<Snap[]>(id, 'province.json')[0] };
}
const row = (m: { index: number; caste?: number; casteField?: number; xp: number; food: number }) => [m.index, CASTES[m.casteField ?? m.caste!], m.xp, m.food];

describe.each(CASE.filter(([id]) => hasAi(id, 'province.json')))('%s: армия → люди при входе игрока (провинция %i)', (id, prov, f) => {
  it('SpawnArmy: n = армия, люди по весам — номера, касты, опыт, сытость = кадр эталона (кроме ставших Comm1 — у них те же номер, опыт, сытость)', () => {
    const { s, spawned, snap } = enter(id, prov, f);
    const om = snap.men, fighters = spawned.filter(m => m.casteField !== CASTES.indexOf('Spearman_Hero'));
    expect(s.save.game.empireAI[1]!.provinces[prov].army).toBe(0);
    const comm = Object.values(om).filter(m => m.tribe === 1 && CASTES[m.caste] === 'Comm1');
    const dead = Object.values(om).filter(m => m.tribe === 1 && m.hp <= 0);
    const promoted = new Set(comm.map(m => m.index));
    expect(fighters.filter(m => !promoted.has(m.index)).map(row)).toEqual(fighters.filter(m => !promoted.has(m.index)).map(m => row(om[String(m.index)])));
    // Comm1 — бывший боец по весам: тот же номер, опыт, сытость; его прежняя каста — у «мёртвого при появлении» с новым номером
    expect(comm.map(m => [m.index, m.xp, m.food])).toEqual(fighters.filter(m => promoted.has(m.index)).map(m => [m.index, m.xp, m.food]));
    expect(dead.map(m => [CASTES[m.caste], m.xp, m.food]).sort()).toEqual(fighters.filter(m => promoted.has(m.index)).map(m => [CASTES[m.casteField], m.xp, m.food]).sort());
    expect({ fighters: fighters.length, comm: comm.length }).toEqual(prov === 31 ? { fighters: 158, comm: 3 } : { fighters: 91, comm: 2 }); // число: С7/С8, С9
  });
  it('герои запаса: каждый с шансом p (⌊101·Rnd⌋ ≤ p) — в 31 никто, в 32 — Spearman_Hero №1200 (как в кадре)', () => {
    const { s, spawned, snap } = enter(id, prov, f);
    const heroes = spawned.filter(m => CASTES[m.casteField] === 'Spearman_Hero').map(m => m.index);
    const want = Object.values(snap.men).filter(m => m.tribe === 1 && CASTES[m.caste] === 'Spearman_Hero').map(m => m.index);
    expect(heroes).toEqual(want);
    expect(s.save.game.empireAI[1]!.men.groups).toHaveLength(2 - want.length); // число: в запасе Axocopan было 2 героя
  });
  it('PlaceWorkers: рабочие (каста по ресурсу постройки) и рабы — номера, касты, сытость = кадр эталона, по порядку', () => {
    const { workers, snap } = enter(id, prov, f);
    const want = Object.values(snap.men).filter(m => m.tribe === 1 && WORKERS.has(CASTES[m.caste] ?? '')).sort((a, b) => a.index - b.index);
    expect(workers.map(m => [m.index, CASTES[m.casteField], m.food])).toEqual(want.map(m => [m.index, CASTES[m.caste], m.food]));
    expect(workers.length).toBe(prov === 31 ? 20 : 34); // число: 10 + 10 (31), 17 + 17 (32)
    // в кадре все они — в Star Pyramid: туда их уводит бой (кадры провинции), а PlaceWorkers ставит в добывающие постройки
    expect(new Set(want.map(m => m.building)).size).toBe(1);
  });
});

const B = records<BattleRec>('battles');
const E1 = [['e1-emulate', 'enter-31-emulate', 154], ['e1-emulate-r2', 'enter-31-emulate', 153], ['e1-escape', 'enter-31-escape', 153]] as const;

describe.each(E1.filter(([id10, id11]) => hasScen(id10, 'after.tsg') && hasAi(id11, 'province.json')))('досверка %s этапа 10: автобой в 31 с армией ИИ в порядке списков эталона', (id10, id11, after) => {
  it('ход «24:157 → 0:154 / 0:153» — при смещении ГСЧ 0 (этап 10 без порядка: 0:156)', () => {
    const r = e1Fight(id10, B[id10], 31, oracleLists(id11), 0); // число: провинция 31, смещение 0
    expect(r.turns).toEqual(wantTurns(B[id10]));
  });
  it('выход: MenToArmy — армия 31 = живые бойцы после хода; память ИИ всех племён, владелец, казна = after.tsg эталона', () => {
    const r = e1Fight(id10, B[id10], 31, oracleLists(id11), 0); // число: провинция 31
    const s = r.s;
    s.save.game.empireAI[1]!.provinces[31].army = 0; // SpawnArmy при входе (сверен выше: n = 158, армия 0)
    originalAi().provinceLeave!(s, 31, 1, aiCtx(s)); // число: провинция 31, владелец при входе Axocopan
    const o = scenSave(id10, 'after.tsg');
    expect(s.save.game.empireAI[1]!.provinces[31].army).toBe(after);
    expect(show(diff(aiView(s.save), aiView(o)), 10)).toBe('');
    // живых людей Axocopan после MenToArmy нет ни в порте, ни в эталоне; эталон держит мёртвых в списке (205 с HP 0 в after.tsg,
    // в т. ч. перешедших к Axocopan людей игрока), порт убирает призраков сразу ❓ (assumptions.md); умиравший до боя шпион №621
    // (кадры провинции) в порте остаётся телом
    const live = (l: ManList) => flat(l).filter(m => m.cur[0] > 0).length;
    expect([live(s.save.game.realm.provinces.items[31].men[1]), live(o.game.realm.provinces.items[31].men[1])]).toEqual([0, 0]); // число: провинция 31
    expect(flat(o.game.realm.provinces.items[31].men[1])).toHaveLength(205); // число: 181 Axocopan + 24 игрока (ChangeOwner сам на себя)
  });
  it('ГСЧ: кадр «после» эталона — на 4 вызова дальше порта (выход из провинции в реальном режиме, ❓ не ИИ: MenToArmy ГСЧ не тратит)', () => {
    const r = e1Fight(id10, B[id10], 31, oracleLists(id11), 0); // число: провинция 31
    expect(B[id10].lastFrame.rng.count - r.count).toBe(4); // число: остаток (scenarios.md «Сверка порта», Е1)
  });
});

describe.skipIf(!hasAi('enter-31-escape', 'meta.json'))('MenToArmy при выходе (С7–С9): в армию — только живые бойцы', () => {
  it('эталон: армия после = «Enemy After» (151, 150), у 32 — на 1 меньше (89 → 88: герой ушёл в запас StoreHeroes)', () => {
    const m = (id: string) => aiJson<{ exitLog: string[]; armyAfter: number }>(id, 'meta.json');
    const enemyAfter = (id: string) => +/After\.\.\.\s+Player : \d+\s+Enemy : (\d+)/.exec(m(id).exitLog.find(l => l.includes('After'))!)![1];
    expect([['enter-31-escape', 0], ['enter-31-emulate', 0], ['enter-32-escape', 1]].map(([id, hero]) => enemyAfter(id as string) - (hero as number) - m(id as string).armyAfter)).toEqual([0, 0, 0]);
  });
  it('порт: после входа в 32 живые бойцы → армия, герой — в запас, рабочие и рабы — не в армию', () => {
    const { s } = enter('enter-32-escape', 32, 'arrived.tsg'); // число: провинция 32
    const n = originalAi();
    const before = s.save.game.empireAI[1]!.men.groups.length;
    n.provinceLeave!(s, 32, 1, aiCtx(s)); // число: провинция 32, владелец Axocopan
    expect(s.save.game.empireAI[1]!.provinces[32].army).toBe(91); // число: 91 боец по весам (Comm1 делает бой — их здесь нет); герой — не в армию
    expect(s.save.game.empireAI[1]!.men.groups.length).toBe(before + 1);
    expect(flat(s.save.game.realm.provinces.items[32].men[1])).toHaveLength(0); // число: провинция 32
  });
});
