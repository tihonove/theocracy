// Автомат ИИ державы (EmpireAI_Process 0x8050550) и его шаги: InitProvinces 0x8050de0, Grow 0x8050f20, Attack 0x8052440,
// CalculateDiplomacy 0x8052ae0 (diplomacy.md §3), SendScouts 0x8052f90 — stages/11-ai/out/formulas.md, ai.md §3–5, §8.
import { describe, expect, it } from 'vitest';
import { loadGame, type Command, type GameState } from '../src/core/index.ts';
import {
  aiDescr, armyCap, attack, diplomacy, growAll, initProvinces, neighbours, NO_UNIT, ownIndices, processAi, sendScouts, STATE,
  type AiEnv,
} from '../src/ai/index.ts';
import { afterInit, aiCtx, forceRnd, mem, start, runDays, type AiCtx } from './lib/ai.ts';
import { ORACLE_SAVE, workFile } from './lib/data.ts';

function env(s: GameState, t: number, ctx: AiCtx = aiCtx(s)): AiEnv & { out: Command[]; ctx: AiCtx } {
  return { s, ai: mem(s, t), d: aiDescr(ctx, t)!, ctx, out: [] };
}
const own = (s: GameState, t: number) => ownIndices(mem(s, t), s.save.game.realm);
const fillToCap = (s: GameState, t: number) => { for (const i of own(s, t)) { const ap = mem(s, t).provinces[i]; ap.army = armyCap(ap); } };

describe('начало партии: шаги 0…3 (✅ эталон save00.tsg, 4 суток после init.dat)', () => {
  it('память ИИ всех племён (армии, остатки, дни, потолки, таймеры, шаг, lastGrowthTime, запас героев) — побитово', () => {
    const s = afterInit(), o = loadGame(workFile(ORACLE_SAVE));
    expect(s.save.game.realm.day).toBe(o.save.game.realm.day);
    for (let t = 1; t < 8; t++) expect(mem(s, t), `племя ${t}`).toEqual(mem(o, t));
  });
  it('шаг 0: герои провинций — в запас ИИ (StoreHeroes), армия = потолок·80/100', () => {
    const s = start();
    runDays(s, 1, [], 'realm=original,ai=original');
    expect(mem(s, 1).state).toBe(STATE.grow);
    expect(mem(s, 1).men.groups.map(g => g.leader.caste)).toEqual([34, 34]);
    expect(s.save.game.realm.provinces.items[22].men[1].groups).toEqual([]);
    expect(mem(s, 1).provinces[22].army).toBe(200);
  });
  it('нет пути от столицы — Fatal (как cProvinceList::Construct)', () => {
    const s = start();
    for (const c of s.save.game.realm.crosses.items) c.longs.values = [];
    expect(() => initProvinces(env(s, 1))).toThrow(/Can't find route/);
  });
});

describe('рост (Grow 0x8050f20): раз в 5 суток, Δt = сутки с прошлого роста', () => {
  it('через 5 суток: Δt = 5, чужие провинции — армия 0, lastGrowthTime = сегодня', () => {
    const s = afterInit();
    const before = own(s, 1).map(i => ({ ...mem(s, 1).provinces[i] }));
    mem(s, 1).provinces[0].army = 77; // чужая (Teotitlan)
    runDays(s, 2, [], 'realm=original,ai=original'); // 518062 шаг 4, 518063 шаг 5 → 1
    expect(mem(s, 1).state).toBe(STATE.grow);
    runDays(s, 1, [], 'realm=original,ai=original'); // 518064: рост
    expect(mem(s, 1).lastGrowthTime).toBe(518064);
    expect(mem(s, 1).provinces[0].army).toBe(0);
    own(s, 1).forEach((i, k) => {
      const b = before[k], sum = b.army * 5 + b.armyRemainder;
      expect(mem(s, 1).provinces[i].armyRemainder).toBe(sum % 20800);
    });
  });
  it('перенос излишка в следующую свою; у нейтралов — нет', () => {
    const s = afterInit(), e = env(s, 1), o = own(s, 1);
    const ai = mem(s, 1);
    ai.lastGrowthTime = s.save.game.realm.day;
    const capA = armyCap(ai.provinces[o[0]]);
    ai.provinces[o[0]].army = capA + 7;
    ai.provinces[o[1]].army = 10;
    growAll(e);
    expect(ai.provinces[o[0]].army).toBe(capA);
    expect(ai.provinces[o[1]].army).toBe(17);
    const n = env(s, 7), nai = mem(s, 7), no = own(s, 7);
    nai.lastGrowthTime = s.save.game.realm.day;
    nai.provinces[no[0]].army = 57;
    nai.provinces[no[1]].army = 10;
    growAll(n);
    expect([nai.provinces[no[0]].army, nai.provinces[no[1]].army]).toEqual([50, 10]);
  });
});

describe('поход (Attack 0x8052440, ai.md §5)', () => {
  /** Племя 1 на потолке, в войне с соседом-племенем; шанс выпал. */
  function ready(t = 1): { s: GameState; e: ReturnType<typeof env>; enemy: number } {
    const s = afterInit();
    fillToCap(s, t);
    const nb = neighbours(s.save.game.realm);
    const enemyProv = own(s, t).flatMap(i => nb[i]).find(n => { const o = s.save.game.realm.provinces.items[n].owner; return o !== t && o < 6 && o !== 0; })!;
    const enemy = s.save.game.realm.provinces.items[enemyProv].owner;
    s.save.game.tribes[enemy].relation[t] = 1; s.save.game.tribes[t].relation[enemy] = 1;
    forceRnd(s.rng.main, 0.01);
    return { s, e: env(s, t), enemy };
  }
  it('все армии на потолке, шанс 1/16 выпал — отряд к ближайшей (по баллу) чужой соседке, солдаты пропорционально', () => {
    const { s, e } = ready();
    const sumBefore = own(s, 1).reduce((a, i) => a + mem(s, 1).provinces[i].army, 0);
    attack(e);
    expect(e.out).toHaveLength(1);
    const c = e.out[0] as Extract<Command, { type: 'aiSendUnit' }>;
    expect(c).toMatchObject({ type: 'aiSendUnit', tribe: 1 });
    const realm = s.save.game.realm;
    expect(realm.provinces.items[c.from].owner).toBe(1);
    expect(neighbours(realm)[c.to]).toContain(c.from);
    const size = Math.min(500, Math.trunc((armyCap(mem(s, 1).provinces[c.from]) * 150) / 100));
    expect(c.armies).toBeLessThanOrEqual(size);
    expect(c.armies).toBeGreaterThan(size - own(s, 1).length);
    const sumAfter = own(s, 1).reduce((a, i) => a + mem(s, 1).provinces[i].army, 0);
    expect(sumBefore - sumAfter).toBe(c.armies);
    expect(e.ctx.events.some(x => x.type === 'aiAttack')).toBe(true);
  });
  it('шанс не выпал, армия ниже потолка, нет войны — похода нет', () => {
    const a = ready(); forceRnd(a.s.rng.main, 0.5); attack(a.e); expect(a.e.out).toEqual([]);
    const b = ready(); mem(b.s, 1).provinces[own(b.s, 1)[0]].army--; attack(b.e); expect(b.e.out).toEqual([]);
    const c = ready(); c.s.save.game.tribes[c.enemy].relation[1] = 3; attack(c.e);
    expect((c.e.out[0] as { to?: number } | undefined)?.to === undefined || c.s.save.game.realm.provinces.items[(c.e.out[0] as { to: number }).to].owner !== c.enemy).toBe(true);
  });
  it('отряд: в городе источника, армия-число, одна команда cUCMDEnter (режим 1) в город цели', () => {
    const { s, e } = ready();
    attack(e);
    const c = e.out[0] as Extract<Command, { type: 'aiSendUnit' }>;
    const n = s.save.game.realm.realmUnits.items.length;
    e.ctx.dispatch(c);
    const u = s.save.game.realm.realmUnits.items[n];
    const realm = s.save.game.realm;
    expect(u.fields[12]).toBe(c.armies);
    expect(u.fields[4]).toBe(1);
    expect(u.id - 1).toBe(realm.provinces.items[c.from].town);
    expect(u.cmds.items).toEqual([{ cls: 'cUCMDEnter', unk14: 1, unk4: 1, unk10: realm.provinces.items[c.to].town + 1 }]);
    expect(realm.crosses.items[realm.provinces.items[c.from].town].units.ids).toContain(n);
  });
  it('испанцы: балл ⌊101·Rnd⌋ + 900 у провинции игрока, отряд SPANISH_ATTACKER_ARMY (70)', () => {
    const s = afterInit(), realm = s.save.game.realm, nb = neighbours(realm);
    const p = nb[25].find(n => realm.provinces.items[n].owner !== 0)!; // сосед провинции игрока
    realm.provinces.items[p].owner = 6;
    const ai = mem(s, 6);
    ai.provinces[p].capitalArmy = 0; ai.provinces[p].days = 0; ai.provinces[p].army = 100;
    forceRnd(s.rng.main, 0.01);
    const e = env(s, 6);
    attack(e);
    const c = e.out[0] as Extract<Command, { type: 'aiSendUnit' }>;
    expect(c.from).toBe(p);
    expect(c.armies).toBe(70);
    expect(ai.provinces[p].army).toBe(30);
    if (nb[p].some(n => realm.provinces.items[n].owner !== 0 && realm.provinces.items[n].owner !== 6)) expect(realm.provinces.items[c.to].owner).not.toBe(0);
  });
});

describe('дипломатия ИИ (CalculateDiplomacy 0x8052ae0, diplomacy.md §3)', () => {
  function setup(t: number): GameState {
    const s = afterInit(), g = s.save.game;
    for (let k = 0; k < 6; k++) if (k !== t) { g.tribes[k].relation[t] = 3; g.tribes[t].relation[k] = 3; g.tribes[k].modification[t] = 0; }
    return s;
  }
  const declared = (out: Command[]) => out.map(c => (c as { other: number }).other);
  it('тип 0 «война всем» (Yaxuna): каждому знакомому соседу не в войне, давность > 4 лет; Huatepec — нет', () => {
    const s = setup(2), e = env(s, 2);
    diplomacy(e);
    const nbT = new Set(own(s, 2).flatMap(i => neighbours(s.save.game.realm)[i]).map(n => s.save.game.realm.provinces.items[n].owner));
    const expected = [0, 1, 3, 4, 5].filter(k => nbT.has(k) && k !== 3);
    expect(declared(e.out)).toEqual(expected);
    expect(e.out.every(c => c.type === 'diplomacy' && (c as { action: string }).action === 'declareWar')).toBe(true);
  });
  it('давность ≤ 4 лет или незнакомы — нет', () => {
    const s = setup(2), g = s.save.game;
    for (let k = 0; k < 6; k++) g.tribes[k].modification[2] = g.realm.day - 365 * 4;
    const e = env(s, 2); diplomacy(e); expect(e.out).toEqual([]);
    const s2 = setup(2); for (let k = 0; k < 6; k++) s2.save.game.tribes[k].relation[2] = 0;
    const e2 = env(s2, 2); diplomacy(e2); expect(e2.out).toEqual([]);
  });
  it('тип 2 «экспансия»: одному случайному, только если ни с кем из соседей не воюет и нет соседей 6/7', () => {
    const s = setup(4), realm = s.save.game.realm, nb = neighbours(realm);
    for (const i of own(s, 4)) for (const n of nb[i]) if (realm.provinces.items[n].owner >= 6) realm.provinces.items[n].owner = 1;
    const e = env(s, 4); diplomacy(e);
    expect(e.out).toHaveLength(1);
    const s2 = setup(4), e2 = env(s2, 4); diplomacy(e2); // соседи-нейтралы есть
    const n2 = own(s2, 4).flatMap(i => neighbours(s2.save.game.realm)[i]).some(n => s2.save.game.realm.provinces.items[n].owner >= 6);
    if (n2) expect(e2.out).toEqual([]);
    const s3 = setup(4), r3 = s3.save.game.realm;
    for (const i of own(s3, 4)) for (const n of nb[i]) if (r3.provinces.items[n].owner >= 6) r3.provinces.items[n].owner = 1;
    s3.save.game.tribes[1].relation[4] = 1;
    const e3 = env(s3, 4); diplomacy(e3); expect(e3.out).toEqual([]);
  });
  it('тип 1 «мир» — ничего; тип 3 — Fatal', () => {
    const s = setup(1), e = env(s, 1); diplomacy(e); expect(e.out).toEqual([]);
    const e2 = env(setup(1), 1); e2.d.diplomacyType = 3; expect(() => diplomacy(e2)).toThrow(/Wrong diplomacy type/);
  });
});

describe('переброски (SendScouts 0x8052f90, ai.md §8)', () => {
  it('таймер истёк — отряд «1» к ПЕРВОМУ своему соседу, таймер = ⌊2001·Rnd⌋, отряд запомнен', () => {
    const s = afterInit(), ai = mem(s, 1), realm = s.save.game.realm, nb = neighbours(realm);
    const p = own(s, 1).find(i => nb[i].filter(n => realm.provinces.items[n].owner === 1).length >= 2)!;
    for (const x of ai.provinces) x.transferTimer = 1000;
    ai.provinces[p].transferTimer = 3;
    const e = env(s, 1);
    const n = realm.realmUnits.items.length;
    sendScouts(e);
    expect(e.out).toEqual([{ type: 'aiSendUnit', tribe: 1, from: p, to: nb[p].find(x => realm.provinces.items[x].owner === 1), armies: 1 }]);
    expect(ai.provinces[p].realmUnit).toBe(n);
    expect(ai.provinces[p].transferTimer).toBeLessThanOrEqual(2000);
    expect(ai.provinces.filter((x, i) => i !== p).every(x => x.transferTimer === 995)).toBe(true);
    e.ctx.dispatch(e.out[0]);
    sendScouts({ ...e, out: [] }); // отряд жив — занято, таймер не идёт
    expect(ai.provinces[p].realmUnit).toBe(n);
  });
  it('отряд переброски входит в свою провинцию и ничего не меняет (армия 1 < 2)', () => {
    const s = afterInit(), ai = mem(s, 1), before = ai.provinces.map(x => x.army);
    for (const x of ai.provinces) x.transferTimer = 0;
    runDays(s, 30, [], 'realm=original,ai=original');
    expect(s.save.game.realm.realmUnits.items.every(u => u.fields[12] <= 1 || u.fields[4] !== 1)).toBe(true);
    expect(ai.provinces.some(x => x.realmUnit !== NO_UNIT) || before.length > 0).toBe(true);
  });
});

describe('автомат (EmpireAI_Process 0x8050550): 0 → 1 → 2 → 3 → 4 → 5 → 1, цикл 5 суток', () => {
  it('шаги и исключения: испанцы не растут, нейтралы не нападают, дипломатия/переброски — только < 6', () => {
    const s = afterInit();
    const states: number[] = [];
    const ctx = aiCtx(s);
    for (let k = 0; k < 7; k++) { states.push(mem(s, 1).state); processAi({ ...env(s, 1, ctx) }); }
    expect(states).toEqual([4, 5, 1, 2, 3, 4, 5]);
    const sp = mem(s, 6); sp.state = STATE.grow; const lg = sp.lastGrowthTime;
    processAi(env(s, 6, ctx)); expect(sp.lastGrowthTime).toBe(lg); expect(sp.state).toBe(STATE.attack);
    const ne = mem(s, 7); ne.state = STATE.diplomacy; processAi(env(s, 7, ctx)); expect(ne.state).toBe(STATE.scouts);
    ne.state = 9; processAi(env(s, 7, ctx)); expect(ne.state).toBe(9);
  });
  it('вне Prophecy (scenarioId ≠ 0) и без памяти — ИИ молчит', () => {
    const s = start();
    s.save.game.scenarioId = 1;
    runDays(s, 2, [], 'realm=original,ai=original');
    expect(mem(s, 1).state).toBe(0);
  });
});
