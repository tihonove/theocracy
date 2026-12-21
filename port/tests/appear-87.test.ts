// Этап 87 (Б): cProvince::Appear (vslot32 0x81d1a80, cProvince.c 23882…23983) 📖 — постановка на карту в реальном режиме ставит
// «в лесу» +0xe8 := байт [0] клетки карты == 3 и в лесу при hideTime 0 (не каста 5) hideTime := 1. Кроме входа (этап 77,
// tests/combat-appear-forest.test.ts) Appear зовут: LeaveBuilding vslot36 (24418), TransferTribe vslot45 (25174, 25187),
// Step с переносом не в соседнюю клетку (24301 — телепорт), Man_PlaceOnMap (cMan.c 1142: CreateManAt vslot55 — люди заклинаний и
// миссий, Man_CloneAsCaste 0x81bed40; ветка патруля). Порт ставил +0xe8 только шагом — вышедший из постройки, клон и
// телепортированный в лесу смотрели полным обзором (Man_UpdateVision: в лесу ·VRADIUS_PERCENT_IN_FOREST) до первого шага.
// Сверка с эталоном (выход из хижины 462, консоль `win` в 19) — tests/appear-87-oracle.test.ts.
import { describe, expect, it } from 'vitest';
import { CASTES, type Building, type Man } from '../src/core/index.ts';
import { cloneAsCaste, transferMan } from '../src/combat/capture.ts';
import { bodyOf, teleportMode, teleportOrder } from '../src/combat/cast.ts';
import { gridFor, manToMapCell, removeFromGrid } from '../src/combat/grid.ts';
import { liveOf } from '../src/combat/live.ts';
import { appear, type MoveCtx } from '../src/combat/move.ts';
import { moveCtx } from '../src/combat/frame.ts';
import { leaveBuilding } from '../src/combat/orders.ts';
import { patrolPlace } from '../src/combat/patrol.ts';
import { updateVision } from '../src/combat/formulas.ts';
import { battleOps } from '../src/combat/tactics-ops.ts';
import { field, FOREST, put, setCell, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const cOf = (f: Field): MoveCtx => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
/** Лес в клетках карты с x ≥ X0 (левее — трава): клетки людей x ≥ 3·X0 + 2 — лес. */
const X0 = 20; // число: граница леса (клетка карты)
function woods(f: Field): void { for (let Y = 0; Y < f.t.h; Y++) for (let X = X0; X < f.t.w; X++) setCell(f, X, Y, FOREST); }
const flags = (m: Man) => [liveOf(m).rt.inForest, liveOf(m).rt.hideTime];
const isWood = (f: Field, m: Man) => { const q = manToMapCell(m.x, m.y); return q.x >= X0 && q.y >= 0 && q.y < f.t.h; };

describe('cProvince::Appear вне входа — «в лесу» +0xe8 и hideTime (этап 87, Б)', () => {
  it('appear: в лесу — 1 и hideTime 1; на траве — 0 (hideTime не трогается); в постройке и призрак — ничего', () => {
    const f = field(); woods(f);
    const a = put(f, 'Archer', 90, 30), b = put(f, 'Archer', 30, 30), d = put(f, 'Archer', 93, 30), e = put(f, 'Archer', 96, 30);
    const c = cOf(f);
    liveOf(b).rt.inForest = 1; liveOf(b).rt.hideTime = 3; // число: признак от прежней клетки
    d.building = 77; e.doing = 10; // число: номер постройки; doing 10 — призрак
    for (const m of [a, b, d, e]) appear(c, m);
    expect([flags(a), flags(b), flags(d), flags(e)]).toEqual([[1, 1], [0, 3], [0, 0], [0, 0]]);
  });

  it('LeaveBuilding (orders.ts leaveBuilding, vslot36 → Appear): вышедший в лес — «в лесу» сразу, обзор ·40 %, до первого шага', () => {
    const f = field(); woods(f);
    const bld = { type: 1, index: 300, tribe: 0, x: 30, y: 10, w: 1, h: 1, menInside: 1, workers: [] } as unknown as Building; // число: постройка
    prov(f).buildings.push(bld);
    const m = put(f, 'Swordsman', 92, 30); // число: клетка до входа (лес) — у порта без шва экономики выход — рядом с ней
    m.building = bld.index;
    const c = cOf(f);
    removeFromGrid(c.g, m);
    expect(flags(m)).toEqual([0, 0]); // вошёл с травы или с входа провинции — признака нет
    expect(leaveBuilding(c, m)).toBe(true);
    expect(isWood(f, m)).toBe(true);
    expect(flags(m)).toEqual([1, 1]);
    const fm = { man: m, rt: liveOf(m).rt, leader: null, members: [] };
    expect(updateVision(fm, true, true, f.params)).toBe(Math.max(1, Math.trunc((Math.min(m.visionBase, 20) * f.params.VRADIUS_PERCENT_IN_FOREST) / 100))); // число: CAP_VISION 20, проценты
  });

  it('LeaveBuilding на траву — признак, оставшийся от клетки входа в лесу, снят', () => {
    const f = field(); woods(f);
    const bld = { type: 1, index: 301, tribe: 0, x: 5, y: 10, w: 1, h: 1, menInside: 1, workers: [] } as unknown as Building; // число: постройка
    prov(f).buildings.push(bld);
    const m = put(f, 'Swordsman', 30, 30);
    m.building = bld.index;
    const c = cOf(f);
    removeFromGrid(c.g, m);
    liveOf(m).rt.inForest = 1; // число: шагнул в постройку с лесной клетки
    leaveBuilding(c, m);
    expect(isWood(f, m)).toBe(false);
    expect(liveOf(m).rt.inForest).toBe(0);
  });

  it('Man_CloneAsCaste (понижение при смене владельца, повышение): клон в лесу — «в лесу» 1, hideTime 1, обзор — лесной', () => {
    const f = field(); woods(f);
    const sw = put(f, 'Swordsman', 90, 30, 1);
    const c = cOf(f);
    const n = cloneAsCaste(c, sw, CASTES.indexOf('Slave'));
    expect(flags(n)).toEqual([1, 1]);
    const full = Math.min(n.visionBase, 20); // число: CAP_VISION
    expect(liveOf(n).rt.vision).toBe(Math.max(1, Math.trunc((full * f.params.VRADIUS_PERCENT_IN_FOREST) / 100))); // число: проценты
  });

  it('Man_CloneAsCaste: hideTime и revealTime — прежнего (FUN_0809c410), Appear на траве их не трогает', () => {
    const f = field(); woods(f);
    const sw = put(f, 'Swordsman', 30, 30, 1);
    const c = cOf(f);
    liveOf(sw).rt.hideTime = 5; liveOf(sw).rt.revealTime = 7; // число: таймеры прежнего
    const n = cloneAsCaste(c, sw, CASTES.indexOf('Slave'));
    expect([liveOf(n).rt.inForest, liveOf(n).rt.hideTime, liveOf(n).rt.revealTime]).toEqual([0, 5, 7]);
  });

  it('TransferTribe (vslot45: Disappear, племя, Appear): стоящий в лесу с hideTime 0 — hideTime 1; подчинённые — тоже', () => {
    const f = field(); woods(f);
    const cm = put(f, 'Comm1', 90, 30, 1), a = put(f, 'Swordsman', 93, 30, 1);
    const l = prov(f).men[1];
    l.singles.splice(l.singles.indexOf(a), 1); l.groups[0].members.push(a);
    const c = cOf(f);
    for (const m of [cm, a]) { liveOf(m).rt.inForest = 1; liveOf(m).rt.hideTime = 0; } // засвечен (hideTime дошёл до 0)
    transferMan(c, cm, 0, true);
    expect([cm.tribe, a.tribe]).toEqual([0, 0]);
    expect([flags(cm), flags(a)]).toEqual([[1, 1], [1, 1]]);
  });

  it('телепорт (mode 9: Step не в соседнюю клетку → Disappear + Appear): с травы в лес — «в лесу» в кадре переноса', () => {
    const f = field(); woods(f);
    const m = put(f, 'Swordsman', 30, 30);
    const c = cOf(f);
    teleportOrder(c, m, 100, 40); // число: клетка в лесу
    teleportMode(c, m);
    expect(isWood(f, m)).toBe(true);
    expect(flags(m)).toEqual([1, 1]);
  });

  it('CreateManAt vslot55 → Man_PlaceOnMap → Appear (тело заклинаний и миссий): созданный в лесу — «в лесу»', () => {
    const f = field(); woods(f);
    const c = cOf(f);
    const m = bodyOf(c).createMan(100, 40, CASTES.indexOf('Jaguar'), 0)!; // число: клетка в лесу
    expect(m).toBeTruthy();
    expect(flags(m)).toEqual([1, 1]);
  });

  it('Man_PlaceOnMap, ветка патруля: «в лесу» и hideTime — по клетке после переноса, не по клетке входа', () => {
    const f = field(); woods(f);
    const m = put(f, 'Swordsman', 90, 30); // число: стоит в лесу (вход поставил «в лесу» и hideTime 1)
    const c = cOf(f);
    liveOf(m).rt.inForest = 1; liveOf(m).rt.hideTime = 1;
    const pt = (i: number, x: number, y: number) => { for (let k = 0; k < 4; k++) { m.patrol[2 + 8 * i + k] = (x >>> (8 * k)) & 0xff; m.patrol[6 + 8 * i + k] = (y >>> (8 * k)) & 0xff; } }; // число: [2…] точки по 8 байт
    m.patrol[0] = 1; m.patrol[1] = 0; pt(0, 12, 30); pt(1, 30, 30); // число: патруль по траве
    removeFromGrid(c.g, m);
    patrolPlace(c, m);
    expect(isWood(f, m)).toBe(false);
    expect(flags(m)).toEqual([0, 0]);
  });

  it('шов BattleOps.appear (выход экономики из постройки, economy/work.ts leaveBuildingOpen)', () => {
    const f = field(); woods(f);
    const m = put(f, 'Slave', 90, 30);
    const ops = battleOps(f.s, f.province, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never)!;
    ops.appear!(m);
    expect(flags(m)).toEqual([1, 1]);
  });
});
