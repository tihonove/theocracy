// Этап 41, критерий 3 (аудит мутаций, stages/41-verify-tails/out/mutations.md): регрессии Realm — Province_TransferTribe в
// закрытой провинции (выход из постройки vslot36, снятие с работы vslot61 — part-a-annex.md, кусок А) и автобой
// (Province_EmulatedBattle 0x81eb450 / EmulatedEscape 0x81eb0f0: TransferTribe(…, 1), FUN_081eaf10 — Man_Die; кусок Б, Д).
import { describe, expect, it } from 'vitest';
import { IS_LEADER_CASTE, menOf, type Man, type SimContext, type SpellBody } from '../src/core/index.ts';
import { C, changeOwner, emulatedBattle, emulatedEscape, realmCtx, transferTribe, transferTribeFlag } from '../src/realm/index.ts';
import { mctx, selap, start } from './lib/missions.ts';
import { ctxOf, man } from './lib/realm.ts';

const PROV = 19; // число: «9 холмов» (init.dat — племя 7, постройки есть)
const LEADER = IS_LEADER_CASTE.indexOf(true); // первая каста командира (castes.gen IS_LEADER_CASTE)
const SLAVE = 25, NO_LOAD = 0; // число: каста раба; +0xb1 — картинка груза «нет» (cMan_Slave::vslot61 0x8251e20 → FUN_082509d0(7) → 0; до этапа 108 ждали 0xff 📖, эталон — 0 ✅)

/** Командир отряда племени-владельца 19 в постройке 0 (работники постройки, menInside). */
function leaderInBuilding() {
  const s = start(), p = s.save.game.realm.provinces.items[PROV];
  const from = p.owner, b = p.buildings[0];
  const lead = man(LEADER, from, 31000, { building: b.index, unkF8: 0x37 }); // число: номер; +0xf8 с подклеткой
  p.men[from].groups.push({ leader: lead, members: [] });
  b.workers.push(lead.index); b.menInside++;
  return { s, p, from, b, lead };
}

describe('M90 / M96 / M101: TransferTribe в закрытой провинции — командир в постройке выходит (vslot 0x98 — командиру после)', () => {
  it('M90 / M96: флаг 0 — командир вне постройки: причина 2, +0x100 — постройка, место (−1, −1), +0xf8 без подклетки', () => {
    const { p, from, b, lead } = leaderInBuilding();
    const inside = b.menInside;
    transferTribe(p, from, 0); // число: игроку
    expect([lead.building, lead.voidPosReason, lead.unk100, lead.x, lead.y]).toEqual([0, 2, b.index, 0xffff, 0xffff]); // число: причина «вышел», (−1, −1)
    expect(lead.unkF8).toBe(0x30); // число: & 0xf0
    expect(b.workers).not.toContain(lead.index);
    expect(b.menInside).toBe(inside - 1);
  });
  it('M101: флаг 1 (changeOwner chain, закрытая) — командир тоже выходит до понижения', () => {
    const { s, b, lead } = leaderInBuilding();
    s.screen = { kind: 'realm' } as never;
    changeOwner(s, PROV, 0, { ...ctxOf(s), emit: () => {} } as SimContext, () => {}, true); // число: игроку
    expect(b.workers).not.toContain(lead.index);
    expect(lead.building).toBe(0);
  });
});

describe('M99: снятие с работы раба (cMan_Slave::vslot61) — +0xb1 «груз» := 0', () => {
  it('раб с местом работы переходит к игроку: работа снята, +0xb1 = 0', () => {
    const s = start(), p = s.save.game.realm.provinces.items[PROV], from = p.owner, w = p.buildings[1];
    const sl = man(SLAVE, from, 31001, { workBuilding: w.index, unkB1: 3 }); // число: номер; +0xb1 — нагружен
    p.men[from].singles.push(sl); w.assignedMen[SLAVE] = 1;
    transferTribe(p, from, 0); // число: игроку
    expect([sl.workBuilding, sl.unkB1, w.assignedMen[SLAVE]]).toEqual([0, NO_LOAD, 0]);
  });
});

describe('M100: transferTribeFlag — понижение «до упора» только в закрытой провинции', () => {
  it('открытая (игрок внутри): флаг 1 — перенос без понижения (люди открытой провинции — модуль боя); закрытая — погонщик → раб', () => {
    for (const open of [true, false]) {
      const s = start(), p = s.save.game.realm.provinces.items[PROV], from = p.owner;
      p.men[from].singles.push(man(C.lamaDriver, from, 31002)); // число: номер
      s.screen = open ? { kind: 'province', province: PROV, accUs: 0, frames: 1 } as never : { kind: 'realm' } as never;
      transferTribeFlag(s, PROV, from, 0, { ...ctxOf(s), emit: () => {} } as SimContext, true); // число: игроку
      const got = menOf(p.men[0]).find(m => m.index === 31002)!; // число: номер
      expect(got.caste, open ? 'открытая' : 'закрытая').toBe(open ? C.lamaDriver : SLAVE);
    }
  });
});

describe('M88: Emulate — поражение игрока: TransferTribe(игрок → враг, 1) понижает уцелевших не-бойцов игрока', () => {
  it('бойцов у игрока нет, погонщики лам живы — враг получает рабов (каста 25)', () => {
    const s = start(), g = s.save.game, prov = 31, p = g.realm.provinces.items[prov]; // число: провинция племени 1
    for (const l of p.men) { l.groups = []; l.singles = []; }
    let idx = 32000; // число: номера людей теста
    for (let k = 0; k < 3; k++) p.men[1].singles.push(man(C.swordsman, 1, idx++)); // число: 3 мечника врага
    for (let k = 0; k < 40; k++) p.men[0].singles.push(man(C.lamaDriver, 0, idx++)); // число: 40 погонщиков игрока (не бойцы)
    emulatedBattle(realmCtx(s, ctxOf(s)), prov);
    expect(p.owner).toBe(1);
    const got = menOf(p.men[1]).filter(m => m.index >= 32003 && m.cur[0] > 0); // число: бывшие люди игрока, живые
    expect(got.length).toBeGreaterThan(0);
    expect(got.every(m => m.caste === SLAVE)).toBe(true);
  });
});

describe('M83: FUN_081eaf10 — одиночные ягуары гибнут через Man_Die модуля боя в открытой провинции', () => {
  it('Escape из открытой 25: ягуар-одиночка врага — SpellBody.die (не сразу призрак)', () => {
    const s = start(), P = selap(), p = s.save.game.realm.provinces.items[25]; // число: Halls of Freedom
    for (const l of p.men) { l.groups = []; l.singles = []; }
    s.screen = { kind: 'province', province: 25 } as typeof s.screen; // число: та же
    const j = man(C.jaguar, 1, 33000); // число: ягуар племени 1
    p.men[1].singles.push(j);
    const died: number[] = [];
    const body = { die: (m: Man) => { died.push(m.index); m.cur[0] = 0; m.doing = 2; } } as unknown as SpellBody; // число: doing 2 — умирает
    const ctx = Object.assign(mctx(s, P), { spellBody: () => body }) as unknown as SimContext;
    emulatedEscape(realmCtx(s, ctx), 25); // число: та же
    expect(died).toEqual([33000]); // число: ягуар
    expect(j.doing).toBe(2); // число: умирает (Man_Die), не призрак 10
  });
});
