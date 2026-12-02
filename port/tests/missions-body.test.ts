// Люди, предметы, файлы .man для миссий (src/missions/body.ts, mancfg.ts; ядро createManObject, freeCellNear) —
// formulas.md §2.0: ManCfg_Load 0x8214ac0, ManCfg_PlaceMen 0x82144c0, cHero::SetHeroId 0x80b23d0, FUN_080a8120,
// Province_FindMissionMan 0x8211e10, Man_Die 0x8098980.
import { describe, expect, it } from 'vitest';
import { parseTextFile } from '@loaders/formats/rsa4096.ts';
import {
  createManObject, freeCellNear, manIndexAllocator, menOf, rngInit,
  type GameEvent, type GameState, type Man, type ProvinceTerrain, type SimContext, type SpellBody,
} from '../src/core/index.ts';
import { newMan } from '../src/ai/index.ts';
import {
  ITEM, M, MAN_CFG_FILES, addJewels, createMan, descrOf, dropItem, findMissionMan, giveItem, killMan, liveMission,
  manByIndex, manCfgIntoList, manCfgPath, mctx as slot, parseManCfg, placeHero, placeManCfg, setHeroId,
} from '../src/missions/index.ts';
import { gameFile } from './lib/data.ts';
import { mctx, selap, start } from './lib/missions.ts';

const P = selap();
const text = (s: string) => new TextEncoder().encode(s);
const gameText = (p: string) => parseTextFile(gameFile(p)).data;
const sum = (n: number) => parseManCfg(gameText(manCfgPath(n))).reduce((a, l) => a + l.count, 0);
type Ctx = SimContext & { events: GameEvent[] };
function ctxWith(s: GameState, o: Partial<SimContext> = {}): Ctx {
  const c = mctx(s, P) as Ctx;
  return Object.assign(c, { gameText, ...o });
}

describe('misiNNN.man (ManCfg_Load 0x8214ac0)', () => {
  it('файлы игры: М3 38, М4 186, М5 20 (племя 0), М8 60 (племя 7), М10 племя 4, М11 14 (племя 0) — formulas §2 ✅ С2, С13, С14', () => {
    expect(MAN_CFG_FILES).toEqual([3, 4, 5, 8, 10, 11].map(manCfgPath)); // число: миссии с файлами
    expect([3, 4, 5, 8, 11].map(sum)).toEqual([38, 186, 20, 60, 14]); // число: суммы строк файлов
    expect(new Set(parseManCfg(gameText(manCfgPath(10))).map(l => l.tribe))).toEqual(new Set([4])); // число: Iztahuacan
    expect(new Set(parseManCfg(gameText(manCfgPath(5))).map(l => l.tribe))).toEqual(new Set([0]));
  });
  it('разбор: \\r выбрасывается; строки с \\0, пробела, #, \\t пропускаются; нет поля — чтение обрывается; последняя без \\n', () => {
    expect(parseManCfg(text('# c\r\n 1 2 3 4 5\n\t1\n26 5  150 242 2\r\n6 5 1 2\n1 0 7 8 9\n'))).toEqual([{ caste: 26, tribe: 5, x: 150, y: 242, count: 2 }]); // число: строка файла
    expect(parseManCfg(text('1 2 3 4 5\n\n1 2 3 4 6'))).toHaveLength(2); // число: последняя строка без \n
    expect(parseManCfg(text('257 x 3 4 5'))[0]).toEqual({ caste: 1, tribe: 0, x: 3, y: 4, count: 5 }); // число: байт касты, strtol «x» = 0
  });
});

describe('новый человек (ядро createManObject = newMan ИИ)', () => {
  it('те же поля и тот же расход ГСЧ (2 Rnd), что у копии ИИ', () => {
    const s = start();
    for (const c of [1, 6, 10, 25, 26, 31, 33, 35, 3, 0]) { // число: касты (копейщик, лучник, Comm1, раб, мечник, разведчик, герои, Shadow, жрец)
      const r1 = rngInit(), r2 = rngInit();
      const a = createManObject(c, 5, 77, s.save.game.tribes[5].unkRect, P, r1); // число: племя 5, номер 77
      const b = newMan(s, c, 5, 77, { ...mctx(s, P), rng: r2 }); // число: те же
      expect(a).toEqual(b);
      expect(r1.count).toBe(2); // число: направление и сытость
    }
    expect(() => createManObject(9, 0, 1, [100, 100, 100, 100], P, rngInit())).toThrow(/Unknown caste/); // число: касты 9 нет
    const next = manIndexAllocator(s.save);
    const used = new Set(s.save.game.realm.provinces.items.flatMap(p => p.men.flatMap(menOf)).map(m => m.index));
    const i = next();
    expect(used.has(i)).toBe(false);
    expect(next()).toBeGreaterThan(i);
  });
});

/** Карта 4×4 клетки (12×12 клеток людей), всё проходимо (тип 1). */
const flat: ProvinceTerrain = { w: 4, h: 4, flags: new Uint8Array(20).fill(1), tiles: new Uint16Array(20) }; // число: 4×4 (+ строки чётности)

describe('клетка у точки (freeCellNear) и правка людей без модуля боя', () => {
  it('свободна — сама; занята — ближайшая; вне карты — null', () => {
    const s = start(), p = s.save.game.realm.provinces.items[28]; // число: провинция
    p.men = p.men.map(() => ({ groups: [], singles: [] }));
    expect(freeCellNear(s.save, 28, flat, 4, 4)).toEqual({ x: 4, y: 4 }); // число: клетка
    const c = ctxWith(s, { terrain: () => flat });
    const m = createMan({ s, ctx: c, n: 3 }, 28, 26, 5, 4, 4)!; // число: мечник племени 5 в (4,4)
    expect([m.x, m.y]).toEqual([4, 4]);
    const m2 = createMan({ s, ctx: c, n: 3 }, 28, 26, 5, 4, 4)!; // число: та же точка
    expect([m2.x, m2.y]).not.toEqual([4, 4]);
    expect(freeCellNear(s.save, 28, flat, 99, 99)).toBeNull(); // число: вне карты
    expect(createMan({ s, ctx: c, n: 3 }, 28, 26, 5, 99, 99)).toBeNull(); // число: вне карты
    expect(c.events).toContainEqual({ type: 'missionWarning', mission: 3, text: 'Failed to place man to (99,99)' });
  });
  it('гибель без модуля боя: командир — его люди в одиночки; призрак; второй раз — ничего', () => {
    const s = start(), c = ctxWith(s), b = { s, ctx: c, n: 2 };
    const p = s.save.game.realm.provinces.items[26], g = p.men.flatMap(l => l.groups).find(x => x.members.length)!; // число: провинция 26
    const l = p.men[g.leader.tribe], n0 = l.singles.length, k = g.members.length;
    killMan(b, 26, g.leader, true); // число: провинция
    expect([g.leader.cur[0], g.leader.doing, l.singles.length - n0]).toEqual([0, 10, k]); // число: призрак
    killMan(b, 26, g.leader, true); // число: провинция
    expect(l.singles.length - n0).toBe(k);
  });
  it('герой: SetHeroId — бонусы HERO<N>_MOD_*, иммунитет, №6 — сопротивление всем, №12 — обзор; два предмета, третий — нет', () => {
    const s = start(), q = s.save.game.tribes[0].unkRect;
    const h = createManObject(33, 0, 1, q, P, rngInit()); // число: Swordsman_Hero
    setHeroId(s, h, 10, P); // число: Garkuna — Nature
    expect([h.heroId, h.bonus[0], h.magicRes[3]]).toEqual([10, P.HERO10_MOD_HP, 100]); // число: сфера 3, 100 %
    const h6 = createManObject(34, 0, 1, q, P, rngInit()); setHeroId(s, h6, 6, P); // число: Chimoki
    expect(h6.magicRes).toEqual([1, 2, 3, 4, 5].map(() => P.HERO6_MAGICRESISTANCE)); // число: 5 сфер
    const h12 = createManObject(35, 0, 1, q, P, rngInit()); const v = h12.visionBase; setHeroId(s, h12, 12, P); // число: Turmoth
    expect(h12.visionBase).toBe((v + P.HERO12_VIS_MOD) & 0xff); // число: байт
    expect([giveItem(h, 1), giveItem(h, 2), giveItem(h, 3)]).toEqual([true, true, false]); // число: типы предметов
    expect(h.items.map(i => i.flag)).toEqual([0, 0]); // не надеты ❓ (assumptions.md, «Не реализовано»)
  });
  it('герой не встал — «Failed to place hero», предметов нет; предмет на землю — cMitemObj племени 9', () => {
    const s = start(), c = ctxWith(s, { terrain: () => flat }), b = { s, ctx: c, n: 4 };
    expect(placeHero(b, 28, 35, 999, 999, 0, [ITEM.Mask_of_Death])).toBeNull(); // число: вне карты
    expect(c.events.map(e => (e as { text?: string }).text)).toContain('Failed to place hero');
    const o = dropItem({ s, ctx: ctxWith(s), n: 4 }, 28, 5, 5, ITEM.Axe_of_Flame)!; // число: точка
    expect([o.caste, o.tribe, o.mitem?.item?.type]).toEqual([5, 9, ITEM.Axe_of_Flame]); // число: cMitemObj
  });
  it('драгоценности — в казну владельца; «человек миссии» — по маске man+0x28', () => {
    const s = start();
    const p = s.save.game.realm.provinces.items[23], owner = p.owner, j = s.save.game.tribes[owner].jewel; // число: провинция 23
    addJewels(s, 23, 500); // число: сумма
    expect(s.save.game.tribes[owner].jewel - j).toBe(500); // число: сумма
    expect(findMissionMan(p, 3)?.caste).toBe(39); // число: маска 3 — BigVampire
    expect(findMissionMan(p, 0x80)).toBeNull(); // число: маски нет ни у кого
    const q = s.save.game.realm.provinces.items[2]; // число: провинция 2 — отмеченные жрецы
    expect(findMissionMan(q, 1)?.caste).toBe(24); // число: JudasPriest5
    expect(manByIndex(p, 0xfffe)).toBeNull(); // число: нет такого номера
  });
  it('нет файла .man (шов не дал) — предупреждение, никого; ManCfg_PlacementIntoArmy — без места', () => {
    const s = start(), c = ctxWith(s, { gameText: () => null }), b = { s, ctx: c, n: 3 };
    expect(placeManCfg(b, 28)).toEqual([]); // число: провинция
    expect(manCfgIntoList(b, { groups: [], singles: [] })).toBe(0);
    expect(c.events.filter(e => e.type === 'missionWarning')).toHaveLength(2); // число: два вызова
    const l = { groups: [], singles: [] as Man[] };
    expect(manCfgIntoList({ s, ctx: ctxWith(s), n: 4 }, l)).toBe(186); // число: misi004
    expect(menOf(l).every(m => m.x === 0xffff)).toBe(true); // число: без места
  });
});

/** Подставной модуль боя (SpellBody): создаёт и убивает в списках, осмотр — все в радиусе. */
function fakeBody(s: GameState, prov: number, seen: (m: Man) => boolean): SpellBody & { died: Man[] } {
  const died: Man[] = [];
  const p = s.save.game.realm.provinces.items[prov];
  return {
    died,
    createMan: (x: number, y: number, caste: number, tribe: number) => {
      if (x === 0 && y === 0) return null;
      const m = createManObject(caste, tribe, manIndexAllocator(s.save)(), [100, 100, 100, 100], P, rngInit()); // число: качество
      m.x = x; m.y = y; p.men[tribe].singles.push(m); return m;
    },
    die: (m: Man) => { died.push(m); m.cur[0] = 0; m.doing = 2; }, // число: умирает
    lookAll: () => menOf(p.men.flat().reduce((a, l) => ({ groups: [...a.groups, ...l.groups], singles: [...a.singles, ...l.singles] }), { groups: [], singles: [] })).filter(seen),
    vision: () => 8, // число: обзор
  } as unknown as SpellBody & { died: Man[] };
}

describe('открытая провинция — люди через модуль боя (SimContext.spellBody)', () => {
  it('создание и гибель идут через тело боя; не встал — предупреждение', () => {
    const s = start();
    s.screen = { kind: 'province', province: 28, accUs: 0, frames: 0 }; // число: провинция 28
    const body = fakeBody(s, 28, () => false);
    const c = ctxWith(s, { spellBody: () => body }), b = { s, ctx: c, n: 3 };
    const m = createMan(b, 28, 26, 5, 10, 10)!; // число: мечник в (10,10)
    expect([m.x, m.y, m.tribe]).toEqual([10, 10, 5]); // число: клетка, племя
    expect(createMan(b, 28, 26, 5, 0, 0)).toBeNull(); // число: тело отказало
    killMan(b, 28, m, true); // число: провинция
    expect(body.died).toEqual([m]);
    expect(m.doing).toBe(10); // число: Vaporize — призрак
  });
  it('М3 успех: видимые игроку враги остаются (туман ядра — core/fog.ts, этап 41), невидимые и в засаде гибнут', () => {
    const s = start();
    s.screen = { kind: 'province', province: 28, accUs: 0, frames: 0 }; // число: провинция 28
    const p = s.save.game.realm.provinces.items[28]; // число: провинция
    p.men = p.men.map(() => ({ groups: [], singles: [] }));
    p.buildings = [];
    const mk = (t: number, x: number) => { const m = createManObject(26, t, manIndexAllocator(s.save)(), [100, 100, 100, 100], P, rngInit()); m.x = x; m.y = 60; p.men[t].singles.push(m); return m; }; // число: мечник, строка людей 60 (клетка карты 20)
    mk(0, 30); const near = mk(5, 33), far = mk(5, 90), ambush = mk(5, 36); // число: клетки людей (карта 10, 11, 30, 12)
    const body = { ...fakeBody(s, 28, () => false), hide: (m: Man) => ({ hideTime: m === ambush ? 1 : 0, revealTime: 0 }) }; // число: засада
    const W = 40, H = 60; // число: карта 40 × 60
    const terrain = () => ({ w: W, h: H, flags: new Uint8Array(W * H + H / 2), tiles: new Uint16Array(W * H + H / 2) });
    const c = ctxWith(s, { spellBody: () => body, terrain });
    const sc = slot(s, c, M.scroll);
    sc.m.flags[0] = 1; // число: complete 1 — успех
    sc.live.finished = false;
    descrOf(M.scroll).finish(sc);
    expect(body.died).toContain(far); // обзор 8 (fakeBody) — до клетки 30 не достаёт
    expect(body.died).toContain(ambush); // клетка видна, но hideTime ≠ 0 и revealTime = 0 — Man_IsVisibleToPlayer 2
    expect(body.died).not.toContain(near);
  });
  it('М3 Check: вор идёт (бой: manOrdered) — проверка ждёт; Start на занятой клетке — вора нет, Check — успех', () => {
    const s = start();
    s.screen = { kind: 'province', province: 28, accUs: 0, frames: 0 }; // число: провинция 28
    const p = s.save.game.realm.provinces.items[28]; // число: провинция
    p.men[0].singles.push(createManObject(26, 0, manIndexAllocator(s.save)(), [100, 100, 100, 100], P, rngInit())); // число: мечник игрока
    const c = ctxWith(s, { manOrdered: () => true });
    const sc = slot(s, c, M.scroll);
    descrOf(M.scroll).start(sc);
    expect(descrOf(M.scroll).check(sc)).toBe(0);
    expect(liveMission(s, P, M.scroll).sub.point).toBe(0);
    const body = fakeBody(s, 28, () => false);
    const c2 = ctxWith(s, { spellBody: () => ({ ...body, createMan: () => null }) });
    const sc2 = slot(s, c2, M.scroll);
    descrOf(M.scroll).start(sc2);
    expect(liveMission(s, P, M.scroll).sub.thief).toBe(0);
    expect(descrOf(M.scroll).check(sc2)).toBe(1); // вора нет — успех (ссылка пуста)
  });
});
