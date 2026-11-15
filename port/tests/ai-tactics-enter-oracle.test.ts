// Вход в провинцию ИИ против эталона (этап 17, критерий 2): SetupBattleAI + cBattleAI::Init порта против первого кадра записей
// этапа 11 (work/11-ai/scenarios/enter-*/province.json: списки людей по порядку, номера, касты, опыт, сытость, HP, клетки,
// здания). Ход: tests/lib/ai-tactics.ts (как ai-oracle-enter этапа 11 + Setup/Init). Расхождения — scenarios.md «Вход в
// провинцию»: кадр записи — не кадр Init (enter-31-emulate — кадр 3 другого прогона, enter-32 — кадр 611: люди уже шли).
import { describe, expect, it } from 'vitest';
import { flat } from './lib/realm-oracle.ts';
import { aiJson, hasAi } from './lib/ai-oracle.ts';
import { ENTER_CASES, enterWithInit } from './lib/ai-tactics.ts';

interface FMan { index: number; tribe: number; caste: number; xp: number; food: number; hp: number; mhp: number; building: number; x: number; y: number }
interface Snap { frame: number[]; lists: Record<string, { groups: number[][]; singles: number[] }>; men: Record<string, FMan> }
const NO = 0xffff; // число: x = y = 0xffff — без места (в записи −1)
/** Ожидаемые числа совпадений клеток (кадр записи после Init: люди Rest/Guard в первые кадры не шагают). */
const POS: Record<string, number> = { 'enter-31-escape': 181, 'enter-31-emulate': 169, 'enter-32-escape': 120 }; // число: людей ИИ в той же клетке
/** Вызовов ГСЧ в Init (CollectOwn 1 на живого + SortPriests + 2 на команду + 2 на повышение) — 📖, эталон их отдельно не пишет. */
const ENTRY_POS: Record<string, number> = { 'enter-31-escape': 24, 'enter-31-emulate': 24, 'enter-32-escape': 24 }; // число: люди игрока — все 24 в той же клетке
const INIT_RNG: Record<number, number> = { 31: 193, 32: 136 }; // число: 178 + 3 + 3·(2+2) / 126 + 0 + 3·2 + 2·2 (команда героя — без повышения)

describe.each(ENTER_CASES.filter(([id]) => hasAi(id, 'province.json')))('%s: SetupBattleAI + Init (провинция %i)', (id, prov, f) => {
  const run = async () => {
    const r = await enterWithInit(id, prov, f);
    const snap = aiJson<Snap[]>(id, 'province.json')[0];
    const l = r.s.save.game.realm.provinces.items[prov].men[1]; // число: Axocopan
    return { ...r, snap, l, men: flat(l) };
  };
  it('списки людей ИИ — побитово: отряды «Comm1 + члены» по порядку, одиночки (призраки повышенных, рабочие и рабы)', async () => {
    const { snap, l } = await run();
    expect(l.groups.map(g => [g.leader.index, ...g.members.map(m => m.index)])).toEqual(snap.lists['1'].groups);
    expect(l.singles.map(m => m.index)).toEqual(snap.lists['1'].singles);
  });
  it('у каждого человека ИИ: каста, опыт, сытость, живой/мёртвый, здание — как в кадре', async () => {
    const { snap, men } = await run();
    const row = (m: { index: number; caste: number; xp: number; food: number; building: number }, hp: number) => [m.index, m.caste, m.xp, m.food, hp > 0, m.building];
    expect(men.map(m => row(m, m.cur[0]))).toEqual(men.map(m => row(snap.men[String(m.index)], snap.men[String(m.index)].hp)));
  });
  it('Comm1: HP и макс. HP — как в кадре', async () => {
    const { snap, l } = await run();
    expect(l.groups.map(g => [g.leader.cur[0], g.leader.max[0]])).toEqual(l.groups.map(g => [snap.men[String(g.leader.index)].hp, snap.men[String(g.leader.index)].mhp]));
  });
  it(`клетки людей: совпали у ${POS[id]} (остальные успели шагнуть до кадра записи)`, async () => {
    const { snap, men } = await run();
    const same = men.filter(m => { const o = snap.men[String(m.index)]; return o.x === (m.x === NO ? -1 : m.x) && o.y === (m.y === NO ? -1 : m.y); });
    expect([same.length, men.length]).toEqual([POS[id], men.length]);
  });
  it('ГСЧ Init — по коду (раздел 10 notes-battleai.md)', async () => {
    const { before, after } = await run();
    expect(after - before).toBe(INIT_RNG[prov]);
  });
  it('люди игрока из точки входа (FUN_081c6500): списки и клетки — как в кадре', async () => {
    const { s, snap } = await run();
    const l0 = s.save.game.realm.provinces.items[prov].men[0];
    expect({ groups: l0.groups.map(g => [g.leader.index, ...g.members.map(m => m.index)]), singles: l0.singles.map(m => m.index) }).toEqual(snap.lists['0']);
    const men = flat(l0);
    const same = men.filter(m => { const o = snap.men[String(m.index)]; return o && o.x === m.x && o.y === m.y; }).length;
    expect([same, men.length]).toEqual([ENTRY_POS[id], men.length]);
  });
});
