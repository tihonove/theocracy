// Этап 76, замечание человека 45: жрец не заходил в построенную пирамиду (stages/76-pyramid-priest/out/research.md).
// Причина: жрецы (касты 0, 21–24, cMan_JudasPriest*) у оригинала — наследники cWorker (vslot59 «работник» = 1, место работы
// +0x20c), но место работы в сохранение не пишут (cMan_JudasPriest::vslot37 0x823dbd0 зовёт cMan::vslot37); порт выводил
// «работник» из формата сохранения — у жреца поля не было → cProvince::vslot60 (assign) отказывал: «+» MIB, приказ «в здание» и
// выпуск жреца пирамидой его не назначали. Правка: «работник» — по классу касты (isWorkerCaste ядра), у жреца в памяти место
// работы есть (0 при создании и чтении), в файл не пишется. Путь человека вводом — tests/pyramid-priest-76-game.test.ts.
import { describe, expect, it } from 'vitest';
import {
  addManToList, BUILDING_TYPES, CASTES, createManObject, isWorkerCaste, manIndexAllocator, readSave, resolveModules, saveGame, stepInPlace,
  writeSave, type Command, type GameEvent, type GameState, type Man,
} from '../src/core/index.ts';
import { C, assign, isWorker } from '../src/economy/index.ts';
import { emulateProvince } from '../src/economy/pass.ts';
import { mibDismissMan, panelCommand } from '../src/app/economy-panels.ts';
import { mibCastes } from '../src/view/panels/province/palace.ts';
import { REGISTRY } from '../src/registry.ts';
import { PP76_SPHERES } from '../states/built/pyramid-76.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { MEN_EXTRA_STATES } from '../states/built/men-extra.ts';
import { ctxOf, hall, hallIndex, selap, start, typeId } from './lib/economy.ts';

const mods = () => resolveModules('economy=original', REGISTRY);
const run = (s: GameState, ...commands: Command[]): GameEvent[] => stepInPlace(s, { dtUs: 0, commands }, mods(), selap());
const unhandled = (ev: GameEvent[]) => ev.filter(e => e.type === 'unhandled');
const NONE = 0x2a; // число: каста '*'
const PRIESTS = [0, 21, 22, 23, 24]; // число: касты cMan_JudasPriest, …2, …3, …4, …5 (CASTES)
const WORKERS = [8, 14, 15, 19, 20, 25, 29, 30]; // число: Builder, Kezmuves, Farmer, Woodc, Miner, Slave, MoJaguar, LamaDriver

/** Сцена: своя провинция 25, пирамида `pyramid` (готова, если `ready`) и «консольные» люди касты `castes` (createManObject ядра,
 *  как `man <каста> 0 1` эталона). */
function scene(pyramid = 'Pyramc1', castes: number[] = [C.JudasPriest], ready = true) {
  const s = start(), i = hallIndex(s), p = hall(s);
  expect(unhandled(run(s, { type: 'build', tribe: 0, province: i, building: typeId(pyramid), x: 1, y: 1 }))).toEqual([]);
  const pyr = p.buildings.at(-1)!;
  if (ready) { pyr.underConstruction = 0; pyr.stage = 2; pyr.needLeft = pyr.needLeft.map(() => 0); } // готова (как Shift консоли эталона)
  const idx = manIndexAllocator(s.save);
  const men: Man[] = castes.map(c => { const m = createManObject(c, 0, idx(), s.save.game.tribes[0].unkRect, selap(), s.rng.main); addManToList(p.men[0], m); return m; });
  return { s, i, p, pyr, men, priest: men[0]! };
}
const plus = (s: GameState, i: number, b: number, caste: number) =>
  run(s, ...panelCommand({ type: 'assignMen', tribe: 0, province: i, building: b, caste, add: true }, s, mods()));

describe('этап 76: жрец — работник (cWorker)', () => {
  it('классы-работники: 8 каст cWorker и 5 жрецов (cMan_JudasPriest*.c: «базы: cWorker@+0»); прочие — нет', () => {
    for (let c = 0; c < CASTES.length; c++) expect(isWorkerCaste(c), String(CASTES[c])).toBe(WORKERS.includes(c) || PRIESTS.includes(c));
  });
  it('новый жрец: место работы 0 (cWorker::cWorker 0x80b2e40: +0x20c := 0), работник', () => {
    const { men } = scene('Pyramc1', PRIESTS);
    for (const m of men) expect([m.workBuilding, isWorker(m)], String(CASTES[m.caste])).toEqual([0, true]);
  });
});

describe('этап 76: «+» / «−» MIB касты жреца (cVOBldMIB::Notify 0x80e1f70 → cProvince::vslot60 → AssignMan)', () => {
  it('MIB пирамиды: [жрец её сферы, —, раб] у всех 10', () => {
    for (const sp of PP76_SPHERES) for (const t of [sp.small, sp.big]) {
      const { p, pyr } = scene(t, []);
      expect(mibCastes(p, pyr, new Map()), t).toEqual([sp.priest, NONE, C.Slave]);
    }
  });
  it('«+» назначает свободного жреца своей сферы — все 10 пирамид: AssignedMen[каста] = 1, место работы — пирамида', () => {
    for (const sp of PP76_SPHERES) for (const t of [sp.small, sp.big]) {
      const { s, i, pyr, priest } = scene(t, [sp.priest]);
      expect(unhandled(plus(s, i, pyr.index, sp.priest)), t).toEqual([]);
      expect([pyr.assignedMen[sp.priest], priest.workBuilding], t).toEqual([1, pyr.index]);
    }
  });
  it('«+» дважды при одном жреце — один назначен (второго нет: warning_noman2assign у сессии)', () => {
    const { s, i, pyr } = scene();
    plus(s, i, pyr.index, C.JudasPriest); plus(s, i, pyr.index, C.JudasPriest);
    expect(pyr.assignedMen[C.JudasPriest]).toBe(1);
  });
  it('«−»: назначенный жрец вне пирамиды — команда manDismiss ему (cProvince::vslot63 0x81d4310); внутри — первый внутри', () => {
    const { s, i, pyr, priest } = scene();
    plus(s, i, pyr.index, C.JudasPriest);
    expect(mibDismissMan(hall(s), pyr, C.JudasPriest)).toBe(priest.index);
    expect(panelCommand({ type: 'assignMen', tribe: 0, province: i, building: pyr.index, caste: C.JudasPriest, add: false }, s, mods()))
      .toEqual([{ type: 'manDismiss', tribe: 0, province: i, man: priest.index }]);
  });
  it('жрец чужой сферы не назначается (AssignMan: только раб и мастер vslot20 = изучаемая каста)', () => {
    const { s, i, p, pyr, men } = scene('Pyramc1', [C.JudasPriest2, C.JudasPriest5]);
    plus(s, i, pyr.index, C.JudasPriest2);
    for (const m of men) { expect(assign(p, m, pyr, selap())).toBe(false); expect(m.workBuilding).toBe(0); }
    expect(pyr.assignedMen.reduce((a, x) => a + x, 0)).toBe(0);
  });
  it('мастер вытесняет раба при полной пирамиде (AssignMan, как у всех зданий ✅ L9/L10)', () => {
    const room = selap().PYRAMIDC1_ROOM_FOR_PEOPLE;
    const { s, i, pyr } = scene('Pyramc1', [C.JudasPriest, ...new Array<number>(room).fill(C.Slave)]);
    run(s, { type: 'assignWorkers', tribe: 0, province: i, building: pyr.index, caste: C.Slave, count: room });
    expect(pyr.assignedMen[C.Slave]).toBe(room);
    plus(s, i, pyr.index, C.JudasPriest);
    expect([pyr.assignedMen[C.JudasPriest], pyr.assignedMen[C.Slave]]).toEqual([1, room - 1]);
  });
});

describe('этап 76: правый щелчок, выпуск, стройка', () => {
  it('приказ выделенным «в здание» (труба 0x1a → FUN_081c0d60: cProvince::vslot60 каждому) — жрец назначен', () => {
    const { s, i, pyr, priest } = scene();
    run(s, { type: 'enterProvince', province: i });
    run(s, { type: 'manToBuilding', tribe: 0, province: i, men: [priest.index], building: pyr.index });
    expect([pyr.assignedMen[C.JudasPriest], priest.workBuilding]).toEqual([1, pyr.index]);
  });
  it('пирамида выпустила жреца — он назначен ей (School_EducationEmulation 0x81b8c60 → Man_CloneAsCaste → cProvince::vslot60)', () => {
    const { s, i, p, pyr } = scene('Pyramc1', []);
    run(s, { type: 'assignWorkers', tribe: 0, province: i, building: pyr.index, caste: C.Slave, count: 1 },
      { type: 'educate', tribe: 0, province: i, building: pyr.index, caste: C.JudasPriest, count: 1 });
    pyr.school!.learnTimer = 1; // подмостки: срок почти истёк (450 суток не ждём)
    const day = s.save.game.realm.day;
    p.lastEmulateDay = day - 1;
    const ctx = ctxOf(s);
    emulateProvince(s, i, day, ctx);
    const ev = ctx.events.find(e => e.type === 'educated') as Extract<GameEvent, { type: 'educated' }> | undefined;
    expect(ev?.caste).toBe(C.JudasPriest);
    const priest = p.men[0].singles.find(m => m.index === ev!.man)!;
    expect([pyr.assignedMen[C.JudasPriest], pyr.assignedMen[C.Slave], priest.workBuilding]).toEqual([1, 0, pyr.index]);
  });
  it('стройка: MIB [строитель, —, раб] — «+» жреца нет; приказ «в здание» — AssignMan смотрит vslot20 и на стройке: назначен 📖 ❓ С5', () => {
    const { s, i, p, pyr, priest } = scene('Pyramc1', [C.JudasPriest], false);
    expect(mibCastes(p, pyr, new Map())).toEqual([C.Builder, NONE, C.Slave]);
    run(s, { type: 'enterProvince', province: i });
    run(s, { type: 'manToBuilding', tribe: 0, province: i, men: [priest.index], building: pyr.index });
    expect(pyr.assignedMen[C.JudasPriest]).toBe(1);
  });
});

describe('этап 76: формат сохранения и повторяемость', () => {
  it('место работы жреца в файл не пишется (cMan_JudasPriest::vslot37), при чтении — 0; AssignedMen пирамиды сохраняется', () => {
    const { s, i, pyr, priest } = scene();
    plus(s, i, pyr.index, C.JudasPriest);
    const bytes = saveGame(s);
    const was = priest.workBuilding;
    priest.workBuilding = 0;
    expect(saveGame(s)).toEqual(bytes); // поле не влияет на байты
    priest.workBuilding = was;
    const back = readSave(bytes);
    const p2 = back.game.realm.provinces.items[i], m2 = p2.men[0].singles.find(m => m.index === priest.index)!;
    expect([m2.workBuilding, p2.buildings.find(b => b.index === pyr.index)!.assignedMen[C.JudasPriest]]).toEqual([0, 1]);
    expect(writeSave(back)).toEqual(bytes); // круг save → load → save — те же байты
  });
  it('выход из провинции снимает жрецов с работы (ChangeToEmuMode: vslot42 = 6 → UnassignMan), в пирамиде они остаются; раб — назначен', () => {
    const { s, i, p, pyr, priest } = scene('Pyramc1', [C.JudasPriest]);
    run(s, { type: 'enterProvince', province: i });
    plus(s, i, pyr.index, C.JudasPriest); plus(s, i, pyr.index, C.Slave);
    const slave = p.men[0].singles.find(m => m.caste === C.Slave && m.workBuilding === pyr.index)!; // «+» взял первого свободного
    priest.building = pyr.index; // внутри (как вошёл)
    expect([priest.workBuilding, slave.workBuilding, pyr.assignedMen[C.JudasPriest], pyr.assignedMen[C.Slave]]).toEqual([pyr.index, pyr.index, 1, 1]);
    run(s, { type: 'leaveProvince' });
    // ✅ запись a-newgame этапа 76: after.tsg — жрецы внутри (+0xe9), AssignedMen пирамид пусты
    expect([priest.building, priest.workBuilding, pyr.assignedMen[C.JudasPriest]]).toEqual([pyr.index, 0, 0]);
    expect([slave.workBuilding, pyr.assignedMen[C.Slave]]).toEqual([pyr.index, 1]);
  });
  it('собранные состояния каталога: у жреца, сделанного правкой касты, место работы 0 (как после чтения .tsg), «+» его берёт', () => {
    const wrapped = MEN_EXTRA_STATES.find(b => b.id === 'panels-man-priests')!;
    expect(BUILT_STATES).toContain(wrapped); // тот же объект — обёртка сборки на месте
    const priestsOf = (s: ReturnType<typeof start>) => s.save.game.realm.provinces.items[0x19].men[0].singles.filter(m => [0, 21, 22, 23, 24].includes(m.caste)); // число: провинция 25, касты жрецов
    const s = wrapped.build(start()), ps = priestsOf(s);
    expect(ps.map(m => m.workBuilding)).toEqual([0, 0, 0, 0, 0]);
    expect(ps.every(isWorker)).toBe(true);
    expect(readSave(saveGame(s))).toEqual(s.save); // без потерь: в файл место работы жреца не пишется, при чтении — 0
  });
  it('тот же ввод — то же состояние (байты сохранения)', () => {
    const once = () => { const { s, i, pyr } = scene('Pyrame2', [C.JudasPriest3, C.Slave]); plus(s, i, pyr.index, C.JudasPriest3); plus(s, i, pyr.index, C.Slave); return saveGame(s); };
    expect(once()).toEqual(once());
  });
  it('имена типов пирамид — в BUILDING_TYPES', () => {
    for (const sp of PP76_SPHERES) for (const t of [sp.small, sp.big]) expect(BUILDING_TYPES.indexOf(t), t).toBeGreaterThanOrEqual(0);
  });
});
