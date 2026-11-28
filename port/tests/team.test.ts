// Этап 32, кусок А: команды отряда/строя окна построений и клавиши групп — по коду theocracy.real (📖, адреса у правил
// в src/combat/team.ts и src/app/keygroups.ts). Против эталона — tests/team-oracle.test.ts.
import { describe, expect, it } from 'vitest';
import { CASTES, type Man } from '../src/core/index.ts';
import {
  FORMATION_TEMPLATES, copyFormation, formPos, gridFor, groupOf, manSetMembers, manSetStore, manSetsOf, manSetsRebuild, moveCtx, placeOf,
  rotate, templatePlaces, MAN_SETS,
} from '../src/combat/index.ts';
import { cycleScroll, cycleStep, groupKeyOf, recallSlots, relayoutCommands, sameCasteSlots, workersSlots } from '../src/app/keygroups.ts';
import { FAR, NEAR } from '../src/view/province/index.ts';
import { field, frame, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
const unhandled = (f: Field) => f.events.filter(e => e.type === 'unhandled');
const C = (n: string) => CASTES.indexOf(n);

/** Командир и трое под ним (GROUP 0x29 — раскладка сеток 1, 2, 3, 0 и сбор). */
function squad(f: Field): { L: Man; a: Man; b: Man; s: Man } {
  const L = put(f, 'Comm1', 60, 60), a = put(f, 'Swordsman', 62, 60), b = put(f, 'Archer', 60, 62), s = put(f, 'Spearman', 64, 60);
  frame(f, [{ type: 'menGroup', tribe: 0, province: f.province, men: [L.index, a.index, b.index, s.index], group: true }]);
  return { L, a, b, s };
}

describe('строй: SetActFormation 0x2f, поворот 0x31/0x32, копия 0x30, раскладка 0x2e, место 0x2d (FUN_081dfdb0)', () => {
  it('0x2f: строй k < 4 — активная сетка k, formationLeading 1, раскладка сетки k по её шаблону; ≥ 4 — без строя', () => {
    const f = field(); const { L, a, b, s } = squad(f);
    // шаблоны нового командира: сетки 0…3 — −1, 0, 1, 4 (cFormationLeader 0x80ae850); сетка 2 — шаблон 1
    frame(f, [{ type: 'formation', tribe: 0, province: f.province, man: L.index, formation: 2, code: 0x2f }]);
    expect([L.unk1bc, L.formationLeading]).toEqual([2, 1]);
    const t1 = templatePlaces(FORMATION_TEMPLATES[1]);
    expect(placeOf(L, 2)).toEqual(t1.leader);
    // ключ раскладки FUN_081a61e0: лучник (50000+) < копейщик (80000+) < мечник (100000+) → места 1, 2, 3
    expect([placeOf(b, 2), placeOf(s, 2), placeOf(a, 2)]).toEqual([t1.places.get(1), t1.places.get(2), t1.places.get(3)]);
    const snd = f.events.filter(e => e.type === 'teamSound');
    expect(snd.at(-1)).toMatchObject({ act: 'set', formation: 2, done: true });
    frame(f, [{ type: 'formation', tribe: 0, province: f.province, man: L.index, formation: 4, code: 0x2f }]);
    expect([L.unk1bc, L.formationLeading]).toEqual([2, 0]);
    expect(unhandled(f)).toEqual([]);
  });
  it('0x2f у не-командира — отказ (Fatal «SetActFormation: not leader»); мёртвому — только звук', () => {
    const f = field(); const { L, a } = squad(f);
    frame(f, [{ type: 'formation', tribe: 0, province: f.province, man: a.index, formation: 1, code: 0x2f }]);
    expect(unhandled(f).length).toBe(1);
    L.cur[0] = 0;
    frame(f, [{ type: 'formation', tribe: 0, province: f.province, man: L.index, formation: 3, code: 0x2f }]);
    expect(L.unk1bc).not.toBe(3);
    expect(f.events.filter(e => e.type === 'teamSound').at(-1)).toMatchObject({ done: false });
  });
  it('0x31 j — +1, 0x32 b — −1 по модулю 8 (7 → 0, 0 → 7); место строя поворачивается (GetFormPosOnMap)', () => {
    const f = field(); const { L, a } = squad(f);
    const c = cOf(f);
    expect(L.unk1bd).toBe(0);
    const p0 = formPos(c, a);
    frame(f, [{ type: 'formation', tribe: 0, province: f.province, man: L.index, turn: 'b', code: 0x32 }]);
    expect(L.unk1bd).toBe(7);
    frame(f, [{ type: 'formation', tribe: 0, province: f.province, man: L.index, turn: 'j', code: 0x31 }]);
    frame(f, [{ type: 'formation', tribe: 0, province: f.province, man: L.index, turn: 'j', code: 0x31 }]);
    expect(L.unk1bd).toBe(1);
    const mp = placeOf(a, L.unk1bc), lp = placeOf(L, L.unk1bc), r = rotate(1, mp.x - lp.x, mp.y - lp.y);
    const pos = formPos(cOf(f), a);
    expect(pos).toEqual({ x: L.x + r.x, y: L.y + 2 * r.y });
    void p0;
    for (let i = 0; i < 6; i++) frame(f, [{ type: 'formation', tribe: 0, province: f.province, man: L.index, turn: 'j', code: 0x31 }]);
    expect(L.unk1bd).toBe(7);
    frame(f, [{ type: 'formation', tribe: 0, province: f.province, man: L.index, turn: 'j', code: 0x31 }]);
    expect(L.unk1bd).toBe(0);
  });
  it('поворот места строя — таблица GetFormPosOnMap FUN_080a79b0 (switch +0x1bd, readable cMan.c): dx = места x, dy = места y', () => {
    // case 0: (dx, dy); 1: (dx − dy, dx + dy); 2: (−dy, dx); 3: (−dy − dx, dx − dy); 4: (−dx, −dy); 5: (dy − dx, −dx − dy);
    // 6: (dy, −dx); 7: (dy + dx, dy − dx) — диагонали не нормированы
    const t: [number, number, number, number, number][] = [ // число: поворот, dx, dy → x, y
      [0, 2, 1, 2, 1], [1, 2, 1, 1, 3], [2, 2, 1, -1, 2], [3, 2, 1, -3, 1], [4, 2, 1, -2, -1], [5, 2, 1, -1, -3], [6, 2, 1, 1, -2], [7, 2, 1, 3, -1],
      [1, 0, -2, 2, -2], [3, -1, 0, 1, -1], [5, 0, 1, 1, -1], [9, 2, 1, 1, 3], // 9 & 7 = 1
    ];
    for (const [o, dx, dy, x, y] of t) expect(rotate(o, dx, dy)).toEqual({ x, y });
  });
  it('0x30 CopyFormation: места подчинённых и клетки сетки from → to; место командира и шаблон сетки to — как были', () => {
    const f = field(); const { L, a, b } = squad(f);
    const tailTo = L.grids!.tail[3], lead3 = placeOf(L, 3);
    copyFormation(cOf(f), L, 1, 3);
    expect(placeOf(a, 3)).toEqual(placeOf(a, 1));
    expect(placeOf(b, 3)).toEqual(placeOf(b, 1));
    expect(L.grids!.cells[3]).toEqual(L.grids!.cells[1]);
    expect(L.grids!.tail[3]).toBe(tailTo);
    expect(placeOf(L, 3)).toEqual(lead3);
    frame(f, [{ type: 'teamCopy', tribe: 0, province: f.province, leader: a.index, from: 0, to: 1 }]);
    expect(unhandled(f).length).toBe(1); // CopyFormation: not leader
  });
  it('0x2e ChangeDefFormation: сетка Num по шаблону Form (FUN_081a62e0); −1 — пометить «своя»', () => {
    const f = field(); const { L, a, b, s } = squad(f);
    frame(f, [{ type: 'teamLayout', tribe: 0, province: f.province, leader: L.index, grid: 0, template: 5 }]);
    const t5 = templatePlaces(FORMATION_TEMPLATES[5]);
    expect(placeOf(L, 0)).toEqual(t5.leader);
    expect([placeOf(b, 0), placeOf(s, 0), placeOf(a, 0)]).toEqual([t5.places.get(1), t5.places.get(2), t5.places.get(3)]);
    expect(L.grids!.tail[0]).toBe(5);
    frame(f, [{ type: 'teamLayout', tribe: 0, province: f.province, leader: L.index, grid: 0, template: -1 }]);
    expect(L.grids!.tail[0]).toBe(0xffffffff);
  });
  it('0x2d ChangePosInForm: в клетку активной сетки; хозяин клетки — на прежнее место (FUN_080a7cf0)', () => {
    const f = field(); const { L, a, b } = squad(f);
    const g = L.unk1bc, pa = placeOf(a, g), pb = placeOf(b, g);
    frame(f, [{ type: 'teamPlace', tribe: 0, province: f.province, man: a.index, x: pb.x, y: pb.y }]);
    expect(placeOf(a, g)).toEqual(pb);
    expect(placeOf(b, g)).toEqual(pa);
    const cells = L.grids!.cells[g];
    expect([cells[pb.x + pb.y * 11], cells[pa.x + pa.y * 11]]).toEqual([a.index, b.index]);
    frame(f, [{ type: 'teamPlace', tribe: 0, province: f.province, man: a.index, x: 0, y: 0 }]);
    expect(placeOf(a, g)).toEqual({ x: 0, y: 0 });
    expect(cells[pb.x + pb.y * 11]).toBe(0);
  });
});

describe('окно построений: радио строя — прямая запись +0x1bc (FUN_08180230)', () => {
  it('teamSetGrid: только активная сетка, без раскладки; не командир / индекс > 3 — отказ', () => {
    const f = field(); const { L, a } = squad(f);
    const before = JSON.stringify(L.grids), pa = placeOf(a, 3);
    frame(f, [{ type: 'teamSetGrid', tribe: 0, province: f.province, leader: L.index, grid: 3 }]);
    expect(L.unk1bc).toBe(3);
    expect(JSON.stringify(L.grids)).toBe(before);
    expect(placeOf(a, 3)).toEqual(pa);
    frame(f, [{ type: 'teamSetGrid', tribe: 0, province: f.province, leader: L.index, grid: 4 }]);
    frame(f, [{ type: 'teamSetGrid', tribe: 0, province: f.province, leader: a.index, grid: 1 }]);
    expect(unhandled(f).length).toBe(2);
  });
});

describe('состав отряда: 0x2b AddInferiorToLeader (CanLead), 0x2c RemoveInferiorFromTeam', () => {
  it('0x2b: каста в строке CanLead командира — вступает (место в 4 сетках); не может вести — ничего', () => {
    const f = field(); const { L } = squad(f);
    const sw = put(f, 'Swordsman', 66, 60), farmer = put(f, 'Farmer', 66, 62);
    frame(f, [{ type: 'teamAdd', tribe: 0, province: f.province, leader: L.index, man: sw.index }]);
    frame(f, [{ type: 'teamAdd', tribe: 0, province: f.province, leader: L.index, man: farmer.index }]);
    const g = prov(f).men[0].groups.find(x => x.leader === L)!;
    expect(g.members[0]).toBe(sw);
    expect(g.members.includes(farmer)).toBe(false);
    for (let i = 0; i < 4; i++) { const p = placeOf(sw, i); expect(L.grids!.cells[i][p.x + p.y * 11]).toBe(sw.index); }
  });
  it('смена командира: 0x2b к другому — выходит из старого отряда', () => {
    const f = field(); const { L, a } = squad(f);
    const L2 = put(f, 'Comm1', 70, 70);
    frame(f, [{ type: 'teamAdd', tribe: 0, province: f.province, leader: L2.index, man: a.index }]);
    const c = cOf(f);
    expect(c.leaderOf(a)).toBe(L2);
    expect(groupOf(c, L)!.members.includes(a)).toBe(false);
    expect(L.grids!.cells.some(cells => cells.includes(a.index))).toBe(false);
  });
  it('0x2c (leaveSquad): по каждому — RemoveFromTeam, в конец одиночек', () => {
    const f = field(); const { L, a, b } = squad(f);
    frame(f, [{ type: 'leaveSquad', tribe: 0, province: f.province, men: [a.index, b.index] }]);
    expect(prov(f).men[0].singles.slice(-2)).toEqual([a, b]);
    expect(groupOf(cOf(f), L)!.members.length).toBe(1);
  });
});

describe('наборы-группы: «труба» 6 FUN_081bf900, «труба» 7 FUN_081bf5d0, вход FUN_081bf6c0 (+0xfa)', () => {
  it('запомнить: бит набора у выделенных и подчинённых командира; прежние члены — бит снят; пустое выделение — ничего', () => {
    const f = field(); const { L, a, b, s } = squad(f);
    const x = put(f, 'Swordsman', 50, 50), y = put(f, 'Archer', 52, 50);
    const p = prov(f);
    manSetStore(p, 0, 3, [x, L]);
    expect(manSetsOf(p, 0)[3]).toEqual([x.index, L.index, ...groupOf(cOf(f), L)!.members.map(m => m.index)]);
    expect([x, L, a, b, s].map(m => m.unkFa)).toEqual([8, 8, 8, 8, 8]);
    manSetStore(p, 0, 3, []);
    expect(manSetsOf(p, 0)[3].length).toBe(5);
    manSetStore(p, 0, 3, [y]);
    expect([x, L, a, y].map(m => m.unkFa)).toEqual([0, 0, 0, 8]);
    manSetStore(p, 0, 0, [y]);
    expect(y.unkFa).toBe(9);
    // команда ядра (Ctrl + цифра)
    frame(f, [{ type: 'manSetStore', tribe: 0, province: f.province, set: 9, men: [x.index] }]);
    expect(x.unkFa).toBe(0x200);
    frame(f, [{ type: 'manSetStore', tribe: 0, province: f.province, set: MAN_SETS, men: [x.index] }]);
    expect(unhandled(f).length).toBe(1);
  });
  it('вызвать: живые члены по порядку — Add к текущему выделению (без сброса); подчинённый при выделенном командире не берётся', () => {
    const f = field(); const { L, a } = squad(f);
    const x = put(f, 'Swordsman', 50, 50), y = put(f, 'Archer', 52, 50);
    const p = prov(f);
    manSetStore(p, 0, 1, [x, L]);
    expect(recallSlots(p, 0, 1, [y.index])).toEqual([y.index, x.index, L.index]);
    x.cur[0] = 0;
    expect(manSetMembers(p, 0, 1).map(m => m.index)).toEqual([L.index, ...groupOf(cOf(f), L)!.members.map(m => m.index)]);
    expect(recallSlots(p, 0, 1, [])).toEqual([L.index]);
    expect(recallSlots(p, 0, 2, [a.index])).toEqual([a.index]); // пустой набор
  });
  it('вход в провинцию: наборы заново по битам 0…8 (бит 9 — клавиша 0 — не восстанавливается); у командира — и подчинённые', () => {
    const f = field(); const { L, a } = squad(f);
    const x = put(f, 'Swordsman', 50, 50);
    x.unkFa = 0x201; L.unkFa = 0x2;
    const p = prov(f);
    manSetsRebuild(p);
    expect(manSetsOf(p, 0)[0]).toEqual([x.index]);
    expect(manSetsOf(p, 0)[9]).toEqual([]);
    expect(manSetsOf(p, 0)[1][0]).toBe(L.index);
    expect(a.unkFa & 2).toBe(2); // подчинённый получил бит командира
  });
  it('Ctrl + d (menKill): Man_Die выделенным', () => {
    const f = field(); const x = put(f, 'Swordsman', 50, 50);
    frame(f, [{ type: 'menKill', tribe: 0, province: f.province, men: [x.index] }]);
    expect(x.cur[0]).toBe(0);
  });
});

describe('клавиши групп (FUN_081e1aa0 / FUN_081e2120): разбор и выделение', () => {
  const SHIFT = 1, ALT = 2, CTRL = 4; // число: биты квалификатора
  it('Alt + цифра — вызвать, Ctrl + цифра — запомнить (код 2…11 → набор 0…9), Alt + i, Alt + пробел, Ctrl + d, Ctrl + Tab', () => {
    expect(groupKeyOf(2, ALT)).toEqual({ kind: 'recall', set: 0 });
    expect(groupKeyOf(11, ALT)).toEqual({ kind: 'recall', set: 9 });
    expect(groupKeyOf(11, CTRL | ALT)).toEqual({ kind: 'store', set: 9 }); // Ctrl — раньше Alt
    expect(groupKeyOf(5, 0)).toEqual({ kind: 'pick', set: 3 }); // этап 34: цифра без Alt/Ctrl — Clear + набор (FUN_081e2330)
    expect(groupKeyOf(5, SHIFT)).toEqual({ kind: 'pick', set: 3 }); // Shift не проверяется
    expect(groupKeyOf(0x14, ALT)).toEqual({ kind: 'workers' });
    expect(groupKeyOf(0x51, ALT | SHIFT)).toEqual({ kind: 'sameCaste' });
    expect(groupKeyOf(0xf, CTRL)).toEqual({ kind: 'kill' });
    expect(groupKeyOf(0x45, CTRL)).toEqual({ kind: 'cycle' });
    expect(groupKeyOf(0xc, ALT)).toBeNull(); // Alt + a — выбор по касте (keysel.ts)
    expect(groupKeyOf(0x4c, 0)).toEqual({ kind: 'relayout' });
    expect(groupKeyOf(0x4c, ALT)).toBeNull();
  });
  it('обратная косая черта (FUN_081e2330 0x4c): один ведущий строй — 0x2e (шаблон активной сетки) и 0x33; иначе ничего', () => {
    const f = field(); const { L, a } = squad(f);
    const p = prov(f);
    expect(relayoutCommands(p, 0, f.province, [L.index])).toEqual([
      { type: 'teamLayout', tribe: 0, province: f.province, leader: L.index, grid: L.unk1bc, template: -1 }, // сетка 0 нового командира — шаблон −1
      { type: 'teamAssemble', tribe: 0, province: f.province, leader: L.index }]);
    expect(relayoutCommands(p, 0, f.province, [L.index, a.index])).toEqual([]);
    expect(relayoutCommands(p, 0, f.province, [a.index])).toEqual([]);
  });
  it('Alt + пробел: выделен один — все живые его касты (подчинённые командиров, командиры, одиночки), без сброса', () => {
    const f = field(); const { L, a } = squad(f);
    const x = put(f, 'Swordsman', 50, 50), y = put(f, 'Archer', 52, 50), dead = put(f, 'Swordsman', 54, 50);
    dead.cur[0] = 0;
    const p = prov(f);
    expect(sameCasteSlots(p, 0, [x.index])).toEqual([x.index, a.index]);
    expect(sameCasteSlots(p, 0, [x.index, y.index])).toEqual([x.index, y.index]); // не один
    expect(sameCasteSlots(p, 0, [L.index])).toEqual([L.index]);
    expect(C('Swordsman')).toBe(x.casteField);
  });
  it('Ctrl + Tab, FUN_081bffc0: счётчик − 1 (меньше нуля — последний выделенный), дыры набора пропускаются; пусто — ничего', () => {
    const f = field(); const a = put(f, 'Swordsman', 50, 50), b = put(f, 'Archer', 52, 51), c = put(f, 'Spearman', 54, 52);
    const p = prov(f), slots = [a.index, null, b.index, c.index];
    expect(cycleStep(p, 0, [], 0)).toBeNull();
    expect(cycleStep(p, 0, slots, 0)).toEqual({ idx: 2, cell: { x: 54, y: 52 } }); // 0 − 1 < 0 → n − 1 = 2: третий непустой (c)
    expect(cycleStep(p, 0, slots, 2)).toEqual({ idx: 1, cell: { x: 52, y: 51 } }); // b (дыра пропущена)
    expect(cycleStep(p, 0, slots, 1)).toEqual({ idx: 0, cell: { x: 50, y: 50 } });
  });
  it('Ctrl + Tab, FUN_081e2120 case 0x45 + FUN_081e74d0: клетка → точка мира → скорость прокрутки (точка − камера)/2 − окно/4', () => {
    // клетка (54, 52): X = 54 + 26 = 80, c = 26 − 54 = −28 → точка ((80 + 29)·16, (80 − 29)·10) = (1744, 510)
    const win = { w: 640, h: 546 };
    expect(cycleScroll({ x: 54, y: 52 }, { x: 1000, y: 200 }, win, false, NEAR, FAR)).toEqual({ x: (1744 - 1000) / 2 - 160, y: (510 - 200) / 2 - 136 });
    // нечётная строка (51, 51): X = 51 + 25 = 76, c = 26 − 51 = −25 → (76 + 26)·16 = 1632, (76 − 26)·10 = 500
    expect(cycleScroll({ x: 51, y: 51 }, { x: 0, y: 0 }, win, false, NEAR, FAR)).toEqual({ x: 816 - 160, y: 250 - 136 });
    // дальний вид: ×0x12/0x60 и ×0xc/0x3c (деление C): 1632·18/96 = 306, 500·12/60 = 100
    expect(cycleScroll({ x: 51, y: 51 }, { x: 0, y: 0 }, win, true, NEAR, FAR)).toEqual({ x: 153 - 160, y: 50 - 136 });
    expect(cycleScroll({ x: -1, y: -1 }, { x: 0, y: 0 }, win, false, NEAR, FAR)).toBeNull();
    // камера после прокрутки (FUN_081e76e0: += скорость, скорость /2 к нулю) подходит к «точка − окно/2»; деление к нулю
    // теряет до 1 пикс. за кадр — не больше ⌈log2 |скорость|⌉
    let v = 1000, mv = (1744 - v) / 2 - 160;
    for (let i = 0; i < 20; i++) { v += mv; mv = Math.trunc(mv / 2); }
    expect(Math.abs(v - (1744 - 320))).toBeLessThanOrEqual(Math.ceil(Math.log2(212)));
  });
  it('Alt + i: одиночки-работники выбранной постройки вне построек; Shift — сначала сброс', () => {
    const f = field();
    const w1 = put(f, 'Farmer', 50, 50), w2 = put(f, 'Farmer', 52, 50), other = put(f, 'Farmer', 54, 50), sw = put(f, 'Swordsman', 56, 50);
    w1.workBuilding = 7; w2.workBuilding = 7; other.workBuilding = 8;
    w2.building = 7;
    const p = prov(f);
    expect(workersSlots(p, 0, 7, [sw.index], false)).toEqual([sw.index, w1.index]);
    expect(workersSlots(p, 0, 7, [sw.index], true)).toEqual([w1.index]);
  });
  it('Alt + i: сброс — только «правый Shift нажат, левый нет» (событие rshift; FUN_081e1aa0 case 0x14, Intuition +0x73/+0x74)', async () => {
    const { AppSession } = await import('../src/app/session.ts');
    const { diskFiles } = await import('../src/platform/node/disk.ts');
    const { PLAY_MODULES, REGISTRY } = await import('../src/registry.ts');
    const { newGame } = await import('./lib/port-saves.ts');
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    const pv = app.game!.state.save.game.realm.provinces.items[25]!;
    const w = pv.men[0]!.singles.find(m => m.workBuilding !== undefined && !m.building)!;
    const other = pv.men[0]!.singles.find(m => m.workBuilding === undefined)!;
    const sel = (slots: number[], bld: number) => { app.shell.prov = { ...app.shell.prov!, selectedMen: slots, selSlots: slots, selectedBuilding: bld }; };
    const press = (rshift?: boolean) => { app.input({ kind: 'key', code: 0x14, qualifier: ALT | (rshift === undefined ? 0 : SHIFT), ...(rshift ? { rshift } : {}) }); app.tick(0); };
    sel([other.index], w.workBuilding!); press(); // без Shift — добавить
    expect(app.shell.prov!.selectedMen).toEqual(expect.arrayContaining([other.index, w.index]));
    sel([other.index], w.workBuilding!); press(false); // Shift без rshift (левый) — тоже без сброса
    expect(app.shell.prov!.selectedMen).toContain(other.index);
    sel([other.index], w.workBuilding!); press(true); // правый Shift — сброс
    expect(app.shell.prov!.selectedMen).not.toContain(other.index);
    expect(app.shell.prov!.selectedMen).toContain(w.index);
  }, 120_000);
  it('Ctrl + Tab в оболочке: камера идёт к выделенному — после кадров прокрутки он в середине окна карты', async () => {
    const { AppSession } = await import('../src/app/session.ts');
    const { diskFiles } = await import('../src/platform/node/disk.ts');
    const { PLAY_MODULES, REGISTRY } = await import('../src/registry.ts');
    const { newGame } = await import('./lib/port-saves.ts');
    const { PROVINCE_FRAME_US } = await import('../src/core/index.ts');
    const { mapWindow } = await import('../src/view/province/index.ts');
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    const pv = app.game!.state.save.game.realm.provinces.items[25]!;
    const a = pv.men[0]!.singles[0], b = pv.men[0]!.singles[5];
    app.shell.prov = { ...app.shell.prov!, selectedMen: [a.index, b.index], selSlots: [a.index, b.index] };
    const v0 = { ...app.shell.prov!.view }, win = mapWindow(app.shell.prov!.panel, app.shell.prov!.slide?.off);
    app.input({ kind: 'key', code: 0x45, qualifier: CTRL }); app.tick(0);
    expect(app.shell.prov!.tabIdx).toBe(1); // 0 − 1 → последний (b)
    const mv0 = cycleScroll({ x: b.x, y: b.y }, v0, win, false, NEAR, FAR)!;
    expect(app.shell.prov!.input!.mv).toEqual(mv0);
    for (let i = 0; i < 30; i++) app.tick(PROVINCE_FRAME_US);
    // ожидаемая камера: v0 + скорость + скорость/2 + … (деление к нулю), если BoundCoord не упёрся
    const sum = (m: number) => { let t = 0; for (; m; m = Math.trunc(m / 2)) t += m; return t; };
    const v = app.shell.prov!.view;
    expect(v).toEqual({ x: v0.x + sum(mv0.x), y: v0.y + sum(mv0.y) });
    const X = b.x + Math.trunc(b.y / 2), c = Math.trunc((b.y + 1) / 2) - b.x, px = (X - (c - 1)) * 16, py = (X + c - 1) * 10;
    expect(Math.abs(v.x + (win.w >> 1) - px)).toBeLessThanOrEqual(10); // число: потеря деления к нулю ≤ log2 |скорость|
    expect(Math.abs(v.y + (win.h >> 1) - py)).toBeLessThanOrEqual(10); // число: то же
    app.input({ kind: 'key', code: 0x45, qualifier: CTRL }); app.tick(0);
    expect(app.shell.prov!.tabIdx).toBe(0);
  }, 120_000);
});
