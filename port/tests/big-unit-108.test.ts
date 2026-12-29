// Этап 108: отряд больше 500 (FUN_081e9f00 0x81e9f00, cProvince.c:38370…38508; stages/108-big-unit/out/research.md §2) — юнит:
// край 500/501, порядок «подчинённые, потом командир, потом одиночки», мёртвый командир, k = n, смерть в отряде
// (Man_Die без провинции); отряд 501+ в своей провинции и сохранение (предел людей в постройке .tsg).
import { describe, expect, it } from 'vitest';
import { HP_ALIVE_FLAG, loadGame, menOf, readSave, writeSave, type GameEvent, type GameState, type Man, type ManList } from '../src/core/index.ts';
import { C, CMD, cullUnit, dieInUnit, emulatedEscape, enterOwn, F, liveMen, newCmd, newUnit, pickExtra, realmCtx } from '../src/realm/index.ts';
import { emuOf, takeIntoUnit } from '../src/realm/units.ts';
import { REALM_STATES } from '../states/built/realm.ts';
import { gameFile } from './lib/data.ts';
import { ctxOf, man, selap, start } from './lib/realm.ts';
import { apply, frames, playWorld } from './playthrough/lib/play.ts';

const COMM = 10, SLAVE = 25, HOME = 25; // число: касты Comm1 и раб; своя провинция
let idx = 20000;
const sw = (o: Partial<Man> = {}): Man => man(C.swordsman, 0, idx++, o);
const comm = (o: Partial<Man> = {}): Man => man(COMM, 0, idx++, o);
const many = (n: number, o: Partial<Man> = {}): Man[] => Array.from({ length: n }, () => sw(o));
const ALIVE = { unk1a0: HP_ALIVE_FLAG | 1 }; // число: бит племени 0
const DEAD = { cur: [0, 0, 0, 0], doing: 10 }; // число: призрак
const rcOf = (s: GameState, ev: GameEvent[] = []) => realmCtx(s, ctxOf(s, selap(), ev));

describe('кто гибнет: pickExtra', () => {
  it('подчинённые отряда, потом командир, потом одиночки; мёртвые не считаются', () => {
    const [a, b, dead] = [sw(), sw(), sw(DEAD)], L = comm(), L2 = comm(), s1 = sw(), s2 = sw(DEAD), s3 = sw();
    const l: ManList = { groups: [{ leader: L, members: [a, dead, b] }, { leader: L2, members: [] }], singles: [s1, s2, s3] };
    expect([0, 1, 2, 3, 4, 5].map(k => pickExtra(l, k))).toEqual([a, b, L, L2, s1, s3]);
  });
  it('мёртвый командир пропускается вместе с живыми подчинёнными', () => {
    const L = comm(DEAD), a = sw(), s1 = sw();
    const l: ManList = { groups: [{ leader: L, members: [a] }], singles: [s1] };
    expect(pickExtra(l, 0)).toBe(s1);
    expect(liveMen(l)).toBe(1);
  });
  it('край Rnd (k = n): первый живой одиночка; одиночек нет — первый живой командир; никого — null', () => {
    const L = comm(), a = sw(), s1 = sw(DEAD), s2 = sw();
    expect(pickExtra({ groups: [{ leader: L, members: [a] }], singles: [s1, s2] }, 3)).toBe(s2);
    expect(pickExtra({ groups: [{ leader: comm(DEAD), members: [] }, { leader: L, members: [a] }], singles: [s1] }, 2)).toBe(L);
    expect(pickExtra({ groups: [], singles: [s1] }, 0)).toBeNull();
  });
});

describe('смерть в отряде: dieInUnit', () => {
  const item = { sphere: 0, level: 0 } as never;
  it('подчинённый: HP 0, призрак, предметы пропали, в конец одиночек', () => {
    const s = start(), L = comm(), a = sw({ ...ALIVE, items: [item, item] }), b = sw(ALIVE), s1 = sw();
    const l: ManList = { groups: [{ leader: L, members: [a, b] }], singles: [s1] };
    dieInUnit(rcOf(s), l, a);
    expect([a.cur[0], a.doing, a.items.length]).toEqual([0, 10, 0]);
    expect(l.groups[0].members).toEqual([b]);
    expect(l.singles).toEqual([s1, a]);
    expect([a.unk1a0 & HP_ALIVE_FLAG, b.unk1a0 & HP_ALIVE_FLAG]).toEqual([0, HP_ALIVE_FLAG]); // выход из отряда — Man_RecalcStats при HP 0
  });
  it('одиночка и командир: бит «жив» +0x1a0 остаётся (Man_Die без пересчёта) ✅ human-16', () => {
    const s = start(), L = comm(ALIVE), s1 = sw(ALIVE), l: ManList = { groups: [{ leader: L, members: [] }], singles: [s1] };
    dieInUnit(rcOf(s), l, s1); dieInUnit(rcOf(s), l, L);
    expect([s1, L].map(m => [m.doing, m.unk1a0 & HP_ALIVE_FLAG])).toEqual([[10, HP_ALIVE_FLAG], [10, HP_ALIVE_FLAG]]); // число: призрак
  });
  it('командир: остаётся в списке командиров, подчинённые — живые, в конец одиночек по порядку, без процентов командира', () => {
    const s = start(), L = comm(), s1 = sw(), hurt = sw({ cur: [110, 12000, 80, 60], max: [240, 12000, 80, 60] }), b = sw(), ref = sw();
    const l: ManList = { groups: [{ leader: L, members: [hurt, b] }], singles: [s1] };
    dieInUnit(rcOf(s), l, L);
    expect([L.cur[0], L.doing]).toEqual([0, 10]);
    expect(l.groups).toEqual([{ leader: L, members: [] }]);
    expect(l.singles).toEqual([s1, hurt, b]);
    expect(hurt.max).toEqual(ref.max); // мечник-новичок без командира
    expect(hurt.cur[0]).toBe(Math.trunc((110 * ref.max[0]) / 240)); // доля HP та же
  });
  it('пересчёт обнулил HP подчинённого погибшего командира — он тоже гибнет (Man_RecalcStats → FUN_080974d0)', () => {
    const s = start(), L = comm(), weak = sw({ cur: [1, 1, 1, 1], max: [300, 12000, 80, 60], items: [item] });
    const l: ManList = { groups: [{ leader: L, members: [weak] }], singles: [] };
    dieInUnit(rcOf(s), l, L);
    expect([weak.cur[0], weak.doing, weak.items.length]).toEqual([0, 10, 0]);
  });
  it('верховный жрец — флаг племени по его сфере сбрасывается (Man_Vaporize)', () => {
    const s = start(), t = s.save.game.tribes[0];
    t.hasHighPriest = [1, 1, 1, 1, 1];
    const hp = man(C.sunPriest, 0, idx++, { sphere: 0, isHighPriest: 1 }), l: ManList = { groups: [], singles: [hp] };
    dieInUnit(rcOf(s), l, hp);
    expect(t.hasHighPriest).toEqual([0, 1, 1, 1, 1]);
  });
});

describe('цикл выбраковки: cullUnit', () => {
  it.each([[499, 0], [500, 0], [501, 1], [640, 140]])('%i живых — гибнут %i, по одному вызову ГСЧ на каждого', (n, extra) => {
    const s = start(), l: ManList = { groups: [], singles: [...many(3, DEAD), ...many(n)] };
    const before = s.rng.main.count;
    cullUnit(rcOf(s), l);
    expect(s.rng.main.count - before).toBe(extra);
    expect(liveMen(l)).toBe(n - extra);
    expect(l.singles.length).toBe(n + 3); // тела остаются
  });
  it('отряды: гибель командира отпускает подчинённых, в конце — ровно 500 живых, никто не потерян', () => {
    const s = start(), groups = Array.from({ length: 60 }, () => ({ leader: comm(), members: many(10) }));
    const l: ManList = { groups, singles: many(40) }, all = menOf(l).length;
    cullUnit(rcOf(s), l);
    expect(liveMen(l)).toBe(500);
    expect(menOf(l).length).toBe(all);
    expect(l.groups.length).toBe(60);
    for (const g of l.groups) if (g.leader.doing === 10) expect(g.members).toEqual([]); // число: призрак
  });
});

/** Своя провинция 25 с n мечниками игрока и врагом k. */
function crowd(n: number, k = 0): GameState {
  const s = start(), p = s.save.game.realm.provinces.items[HOME];
  for (const l of p.men) { l.groups = []; l.singles = []; }
  p.men[0].singles.push(...many(n));
  p.men[1].singles.push(...Array.from({ length: k }, () => man(C.swordsman, 1, idx++)));
  return s;
}

describe('Escape: отряд', () => {
  it('больше 500 — без события warning, едоки — все вошедшие (погибшие из учёта не выходят)', () => {
    const s = crowd(560, 1), ev: GameEvent[] = [];
    emulatedEscape(rcOf(s, ev), HOME);
    const u = s.save.game.realm.realmUnits.items.at(-1)!;
    expect(liveMen(u.men)).toBe(500);
    expect(u.fields[F.bothEaters] + u.fields[F.meatEaters] + u.fields[F.cornEaters]).toBe(560);
    expect(ev.filter(e => e.type === 'warning')).toEqual([]);
  });
  it('состояние лаборатории realm-big-escape: 640 против 80 — в отряде 500 живых, отряд идёт к своему городу', () => {
    const s = REALM_STATES.find(b => b.id === 'realm-big-escape')!.build(loadGame(gameFile('data/campaign/init.dat'))) as GameState, ev: GameEvent[] = [];
    emulatedEscape(rcOf(s, ev), 31); // число: провинция 31
    const u = s.save.game.realm.realmUnits.items.at(-1)!, after = ev.filter(e => e.type === 'battleTurn').at(-1) as { player: number };
    expect(after.player).toBeGreaterThan(500);
    expect([liveMen(u.men), menOf(u.men).length]).toEqual([500, 640]);
    expect(u.cmds.items[0].cls).toBe(CMD.goTown);
  });
});

describe('уход из провинции в отряд: takeIntoUnit (FUN_081e9d90)', () => {
  it('слот постройки и место работы освобождены, выносливость полная; мёртвому её не дают', () => {
    const s = start(), p = s.save.game.realm.provinces.items[HOME], b = p.buildings[0], l: ManList = { groups: [], singles: [] };
    const inside = b.menInside, slots = b.workers.length, jobs = b.assignedMen[C.swordsman];
    const L = comm(), a = sw({ building: b.index, workBuilding: b.index, cur: [80, 100, 25, 10], max: [80, 8000, 25, 10] });
    const dead = sw({ ...DEAD, max: [80, 8000, 25, 10] });
    b.workers.push(a.index); b.menInside++; b.assignedMen[C.swordsman]++;
    l.groups.push({ leader: L, members: [a] }); l.singles.push(dead);
    const u = newUnit(0, newCmd(CMD.wait, -1)), rc = rcOf(s), emu = emuOf(rc, HOME);
    takeIntoUnit(u, p, l, L, rc.params, emu); takeIntoUnit(u, p, l, dead, rc.params, emu);
    expect([b.menInside, b.workers.length, b.assignedMen[C.swordsman]]).toEqual([inside, slots, jobs]);
    expect([a.building, a.workBuilding, a.voidPosReason, a.unk100, a.cur[1]]).toEqual([0, 0, 2, b.index, 8000]); // число: +0xfc = 2 — вышел из постройки
    expect(dead.cur[1]).toBe(0);
    // раб с грузом: снят с работы — картинка груза 0 (cMan_Slave::vslot61 → FUN_082509d0(7)) ✅ этап 108; прочим поле не трогается
    const slave = man(SLAVE, 0, idx++, { workBuilding: b.index, unkB1: 3 }), free = man(SLAVE, 0, idx++, { unkB1: 3 }); // число: 3 — кукуруза
    l.singles.push(slave, free);
    for (const m of [slave, free]) takeIntoUnit(u, p, l, m, rc.params, () => {});
    expect([slave.workBuilding, slave.unkB1, free.unkB1]).toEqual([0, 0, 3]); // число: 3 — без работы vslot61 не зовётся
    u.men.singles = [dead];
    expect([u.men.groups.length, u.men.groups[0].members, u.men.singles, l]).toEqual([1, [a], [dead], { groups: [], singles: [] }]);
  });
});

describe('отряд 501+ в своей провинции: оригинал падает (abort), порт — нет; сохранение пишется и читается', () => {
  it.each([501, 1200])('%i человек: вход палаткой, .tsg туда-обратно, вход в провинцию, выход — все живы', async n => {
    const s0 = crowd(0), realm = s0.save.game.realm, p0 = realm.provinces.items[HOME];
    const u = newUnit(0, newCmd(CMD.wait, -1));
    u.men.singles.push(...many(n));
    enterOwn(rcOf(s0), u, p0, HOME);
    expect(p0.buildings.at(-1)!.menInside).toBe(n);
    const bytes = writeSave(s0.save);
    expect(Buffer.from(writeSave(readSave(bytes))).equals(Buffer.from(bytes))).toBe(true);
    const s = loadGame(bytes), p = s.save.game.realm.provinces.items[HOME];
    expect([p.buildings.at(-1)!.menInside, p.buildings.at(-1)!.workers.length]).toEqual([n, n]);
    const w = await playWorld(s, [HOME]);
    s.timer.locks = 0;
    apply(s, [{ type: 'enterProvince', province: HOME }], w);
    frames(s, 50, w); // число: кадры провинции
    apply(s, [{ type: 'leaveProvince' }], w);
    // при входе люди палатки встают на карту (так же и у малого отряда); никто не потерян и не остался «без места»
    const men = menOf(p.men[0]);
    expect(men.filter(m => m.cur[0] > 0 && m.building === 0 && m.x !== 0xffff).length).toBe(n); // число: 0xffff — без места
    expect(new Set(men.map(m => `${m.x},${m.y}`)).size).toBe(n); // каждый в своей клетке
    expect(s.screen.kind).toBe('realm');
    readSave(writeSave(s.save));
  }, 120_000);
});
