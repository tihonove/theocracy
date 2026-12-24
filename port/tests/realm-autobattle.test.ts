// Этап 10, кусок К3: автобой Prophecy, вариант A (stages/4-balance/out/balance/autobattle.md): Province_BattleTurn 0x81ea290,
// Province_EmulatedBattle 0x81eb450, Province_EmulatedEscape 0x81eb0f0, Province_StrongestEnemyTribe 0x81eafa0;
// вход отряда Realm в провинцию ИИ (UCMDEnter_Enter 0x81fa910) — армия-число и шов ИИ.
import { describe, expect, it } from 'vitest';
import { rngInit, rndScaled, type GameEvent, type GameState, type Man } from '../src/core/index.ts';
import {
  AB, battleTurn, C, CMD, emulatedBattle, emulatedEscape, enterAi, F, liveMen, newCmd, newUnit, realmCtx, sides, strongestEnemy, unitCross,
} from '../src/realm/index.ts';
import { ctxOf, man, runDays, selap, start } from './lib/realm.ts';

const PROV = 31; // провинция племени 1 рядом с провинцией игрока 25 (дорога 43)
let idx = 20000;
const put = (s: GameState, prov: number, tribe: number, n: number, o: Partial<Man> & { caste?: number } = {}): Man[] => {
  const p = s.save.game.realm.provinces.items[prov];
  const out = Array.from({ length: n }, () => man(o.caste ?? C.swordsman, tribe, idx++, o));
  p.men[tribe].singles.push(...out);
  return out;
};
const clear = (s: GameState, prov: number) => { for (const l of s.save.game.realm.provinces.items[prov].men) { l.groups = []; l.singles = []; } };
/** 10 × 10 мечников-новичков (ATT 40, DEF 30, HP 120 — castes.gen.ts). */
function ten(): GameState {
  const s = start();
  clear(s, PROV);
  put(s, PROV, 0, 10); put(s, PROV, 1, 10);
  return s;
}

describe('Province_BattleTurn — один ход (autobattle.md, пример 10 × 10)', () => {
  it('пулы: Σ ATT · (100 − средняя DEF врага)/100 · p/100 → 280 и 280; урон каждой стороны = пулу; Rnd: цель, удар (×2 при «не больше пула»)', () => {
    const s = ten(), ev: GameEvent[] = [];
    const ctx = ctxOf(s, selap(), ev);
    const P0 = sides(s.save.game.realm.provinces.items[PROV], 0);
    const hp = (a: Man[]) => a.reduce((x, m) => x + m.cur[0], 0);
    const [hpP, hpE] = [hp(P0.P), hp(P0.E)];
    const t = battleTurn(s, s.save.game.realm.provinces.items[PROV], AB.EMULATE_PERCENT, ctx);
    expect([t.poolP, t.poolE]).toEqual([280, 280]);
    expect(t.before).toEqual([10, 10]);
    // урон ≥ пула: при «переливе» (второй Rnd больше остатка пула) следующий удар лечит цель на остаток, но не выше макс. HP —
    // лишнее лечение теряется (на этом зерне у врага 305 — так в коде; повтор вручную — следующий тест)
    expect(hpE - hp(P0.E)).toBeGreaterThanOrEqual(280);
    expect(hpP - hp(P0.P)).toBeGreaterThanOrEqual(280);
    expect(ev.filter(e => e.type === 'battleTurn').map(e => (e as { phase: string }).phase)).toEqual(['before', 'after']);
  });

  it('удар = пул < rnd(1…200) ? пул : rnd(1…200) — второй Rnd; пул без знака: перелив «лечит» цель и обнуляет пул', () => {
    // повторяем удары игрока вручную тем же ГСЧ и сверяем HP врагов
    const s = ten(), p = s.save.game.realm.provinces.items[PROV];
    const E = sides(p, 0).E.map(m => ({ m, hp: m.cur[0] }));
    const r = { ...s.rng.main };
    let pool = 280;
    const hp = E.map(x => x.hp), alive = E.map((_, i) => i);
    while (pool !== 0 && alive.length) {
      const k = rndScaled(r, alive.length), t = alive[k];
      let hit = (pool | 0) < rndScaled(r, AB.MAX_HIT, 1) ? pool : rndScaled(r, AB.MAX_HIT, 1);
      if ((hp[t] | 0) < (hit | 0)) hit = hp[t];
      hp[t] = Math.max(0, Math.min(120, (hp[t] - (hit | 0)) | 0));
      if (hp[t] === 0) alive.splice(k, 1);
      pool = (pool - hit) >>> 0;
    }
    battleTurn(s, p, AB.EMULATE_PERCENT, ctxOf(s));
    expect(E.map(x => x.m.cur[0])).toEqual(hp);
  });

  it('жрецы игрока: за ману — 120 (верховный 300), списание min(мана, 20/40); без маны — 0; жрецы врага — без маны', () => {
    const s = ten(), g = s.save.game, p = g.realm.provinces.items[PROV];
    put(s, PROV, 0, 2, { caste: C.sunPriest, sphere: 0, cur: [90, 6400, 0, 35], max: [90, 6400, 0, 35] });
    g.tribes[0].mana[0] = 100;
    const t = battleTurn(s, p, AB.EMULATE_PERCENT, ctxOf(s));
    expect(t.manaSpent[0]).toBe(2 * AB.PRIEST_MANA);
    expect(g.tribes[0].mana[0]).toBe(100 - 2 * AB.PRIEST_MANA);
    // DEF врага 30 → (100 − 30)% от 400 + 2·120
    expect(t.poolP).toBe(Math.trunc((70 * (400 + 2 * AB.PRIEST_POWER)) / 100));
    g.tribes[0].mana[0] = 30;
    p.men[0].singles.filter(m => m.casteField === C.sunPriest)[0].isHighPriest = 1;
    const t2 = battleTurn(s, p, AB.EMULATE_PERCENT, ctxOf(s));
    expect(t2.manaSpent[0]).toBe(30); // верховный: min(30, 40) = 30; второй — мана 0, силы нет
  });

  it('средняя DEF врага ≥ 101 — пул 0; сила врага — ENEMY_PERCENT; бойцы — vslot2 (рабы не бьются)', () => {
    const s = start(), p = s.save.game.realm.provinces.items[PROV];
    clear(s, PROV);
    put(s, PROV, 0, 3); put(s, PROV, 1, 2, { cur: [100, 1, 50, 150], max: [100, 1, 50, 150] }); put(s, PROV, 1, 5, { caste: 25 });
    const t = battleTurn(s, p, AB.EMULATE_PERCENT, ctxOf(s));
    expect(t.poolP).toBe(0);
    expect(t.before).toEqual([3, 2]);
    expect(t.poolE).toBe(Math.trunc((70 * 100) / 100));
  });
});

describe('Emulate / Escape и итог', () => {
  it('Emulate: ходы до исчезновения стороны; победа — люди врагов и провинция игроку (особой клетки нет — отряд в городе)', () => {
    const s = ten(), g = s.save.game, ev: GameEvent[] = [];
    put(s, PROV, 0, 10); // 20 против 10 — победа игрока почти наверняка
    const rc = realmCtx(s, ctxOf(s, selap(), ev));
    const turns = emulatedBattle(rc, PROV);
    expect(turns).toBeGreaterThan(1);
    const p = g.realm.provinces.items[PROV];
    const res = ev.find(e => e.type === 'autobattle') as { won: boolean };
    if (res.won) {
      expect(p.owner).toBe(0);
      expect(p.men[1].singles).toHaveLength(0); // мёртвые и живые враги — игроку (TransferTribe)
    } else expect(p.owner).not.toBe(0);
    expect(ev.filter(e => e.type === 'battleTurn').length).toBe(2 * turns);
  });

  it('Emulate: поражение — провинция и люди игрока сильнейшему врагу; нет никого — нейтралам (7)', () => {
    const s = start(), g = s.save.game;
    clear(s, PROV);
    put(s, PROV, 0, 1, { cur: [1, 1, 1, 1], max: [1, 1, 1, 1] });
    put(s, PROV, 2, 3); put(s, PROV, 1, 5);
    emulatedBattle(realmCtx(s, ctxOf(s)), PROV);
    expect(g.realm.provinces.items[PROV].owner).toBe(1);
    expect(strongestEnemy(g.realm.provinces.items[PROV], 0)).toBe(1);
    clear(s, PROV);
    expect(strongestEnemy(g.realm.provinces.items[PROV], 0)).toBe(11);
  });

  it('Escape: один ход; люди игрока — отряд Realm в городе, к случайному соседнему городу игрока; провинция — врагу', () => {
    const s = ten(), g = s.save.game, r = g.realm;
    r.provinces.items[22].owner = 0; // сосед 31 по дороге 38 — свой (кроме 25)
    const rc = realmCtx(s, ctxOf(s));
    emulatedEscape(rc, PROV);
    const u = r.realmUnits.items[r.realmUnits.items.length - 1];
    expect(unitCross(u)).toBe(r.provinces.items[PROV].town);
    expect(u.cmds.items.map(c => c.cls)).toEqual([CMD.goTown, CMD.wait]);
    expect([r.provinces.items[25].town, r.provinces.items[22].town]).toContain(u.cmds.items[0].unk10 - 1);
    expect(r.provinces.items[PROV].owner).toBe(1);
    expect(r.provinces.items[PROV].men[0].singles).toHaveLength(0);
  });

  it('Escape: в отряд уходят все люди игрока, и мёртвые (FUN_081e9d90 по списку; ✅ эталон А4: 118 = 5 живых + 113 мёртвых); живых нет — отряда нет (FUN_08147e70; ✅ эталон Е2)', () => {
    const s = ten(), r = s.save.game.realm;
    put(s, PROV, 0, 3, { cur: [0, 0, 0, 0] }); // мёртвые игрока
    const n0 = r.realmUnits.items.length;
    emulatedEscape(realmCtx(s, ctxOf(s)), PROV);
    const u = r.realmUnits.items[n0];
    expect(u.men.singles.length).toBe(13); // число: 10 + 3 мёртвых — все
    expect(u.fields[F.bothEaters]).toBe(13); // число: FUN_0812d900 считает едоков без проверки «жив» (А4: +0x14 = 118)
    const s2 = start(), r2 = s2.save.game.realm;
    clear(s2, PROV);
    put(s2, PROV, 0, 4, { cur: [0, 0, 0, 0] }); put(s2, PROV, 1, 3);
    const k0 = r2.realmUnits.items.length;
    emulatedEscape(realmCtx(s2, ctxOf(s2)), PROV);
    expect(r2.realmUnits.items.length).toBe(k0);
    expect(liveMen(r2.provinces.items[PROV].men[1])).toBe(3); // число: враги целы; мёртвые игрока — врагу (TransferTribe)
  });

  it('Escape без боя: у игрока только разведчики — хода нет (ГСЧ не тронут, кроме выбора соседа)', () => {
    const s = start(), r = s.save.game.realm;
    clear(s, PROV);
    put(s, PROV, 0, 2, { caste: C.spy }); put(s, PROV, 1, 3);
    const before = s.rng.main.count;
    emulatedEscape(realmCtx(s, ctxOf(s)), PROV);
    expect(s.rng.main.count - before).toBe(1); // сосед 25 — один свой: Rnd·1
    expect(r.provinces.items[PROV].men[1].singles.every(m => m.cur[0] === 120)).toBe(true);
  });

  it('команды provinceEmulate / provinceEscape (окно выхода) исполняет Realm', () => {
    const s = ten();
    const ev = runDays(s, 1, [{ type: 'provinceEscape', tribe: 0, province: PROV }]);
    expect(ev.some(e => e.type === 'autobattle')).toBe(true);
    const s2 = ten();
    const ev2 = runDays(s2, 1, [{ type: 'provinceEmulate', tribe: 1, province: PROV }]);
    expect(ev2.some(e => e.type === 'unhandled')).toBe(true); // не игрок
  });
});

describe('вход отряда в провинцию ИИ (Prophecy): армия-число и шов ИИ', () => {
  it('UCMDEnter_Enter: армия = армия-число + живые бойцы верхнего уровня; люди гибнут; > 1 — команда aiUnitEnters', () => {
    const s = start(), g = s.save.game, ev: GameEvent[] = [];
    const u = newUnit(2, newCmd(CMD.enter, g.realm.provinces.items[PROV].town, 1));
    u.fields[F.army] = 5;
    const men = [man(C.swordsman, 2, 30001), man(25, 2, 30002), man(C.archer, 2, 30003, { cur: [0, 0, 0, 0] })];
    u.men.singles.push(...men);
    const rc = realmCtx(s, { ...ctxOf(s, selap(), ev), dispatch: c => { ev.push({ type: 'unhandled', command: c, reason: 'ИИ' }); } });
    enterAi(rc, u, g.realm.provinces.items[PROV], PROV);
    const cmd = ev.find(e => e.type === 'unhandled') as { command: { type: string; armies: number; attacker: number; tribe: number } };
    expect(cmd.command).toMatchObject({ type: 'aiUnitEnters', armies: 5 + 1, attacker: 2, tribe: 1 });
    expect(men[0].cur[0]).toBe(0);
    void rngInit;
  });
});

describe('смерть в автобое закрытой провинции', () => {
  it('убитый внутри постройки выходит из неё (Man_Vaporize 0x80989c0 → cProvince::vslot36 0x81d2ca0) 📖 (этап 95)', () => {
    const s = ten(), p = s.save.game.realm.provinces.items[PROV], b = p.buildings[0], ctx = ctxOf(s, selap(), []);
    const foes = [...p.men[1].singles];
    for (const m of foes) { m.building = b.index; m.cur[0] = 1; }
    b.workers = foes.map(m => m.index); b.menInside = foes.length;
    battleTurn(s, p, AB.EMULATE_PERCENT, ctx);
    const dead = foes.filter(m => m.cur[0] === 0), live = foes.filter(m => m.cur[0] > 0);
    expect(dead.length).toBeGreaterThan(0);
    expect([b.menInside, b.workers]).toEqual([live.length, live.map(m => m.index)]);
    for (const m of dead) expect([m.doing, m.building, m.voidPosReason, m.unk100]).toEqual([10, 0, 2, b.index]); // число: призрак, «вышел из постройки»
  });
});
